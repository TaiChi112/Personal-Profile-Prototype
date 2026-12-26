import { google } from "@ai-sdk/google";
import { generateObject } from "ai";
import type { z } from "zod";
import {
  type DispatchBridgeAlertResult,
  getBridgeAlertDispatcher,
  type NotifyBridgeAlertInput,
} from "@/app/lib/ai/alertDispatcher";
import { getBridgeArchiveRepository } from "@/app/lib/ai/auditArchive";
import {
  appendAndArchiveAuditEvent,
  type BridgeCircuitState,
  type BridgeExecuteHelpers,
  type BridgeFallbackReason,
  buildAuditEvent,
  getRouteCircuitBreaker,
  type NormalizedTokenUsage,
  normalizeTokenUsage,
  recordBridgeOutcome,
  type TokenUsageInput,
} from "@/app/lib/ai/circuitBreaker";
import {
  type AiBridgeAuditEventType,
  getAiBridgeAlertingPolicy,
  getUtcDateKey,
  microsToUsd,
} from "@/app/lib/ai/healthContract";
import {
  archiveRouteDailyUsage,
  evaluateDailyBudgetGuard,
  hasGoogleGeminiKey,
  recordFinOpsTokenAccounting,
} from "@/app/lib/ai/healthSnapshot";
import { getBridgeStateStore } from "@/app/lib/ai/stateStore";

// Backward-compatible barrel re-exports for all extracted SRP modules
export * from "@/app/lib/ai/circuitBreaker";
export * from "@/app/lib/ai/healthSnapshot";
export * from "@/app/lib/ai/piiFirewall";

export type ExecuteGeminiBridgeResult<T> =
  | {
      ok: true;
      source: "LIVE_GEMINI";
      data: T;
      circuitState: "CLOSED";
      latencyMs: number;
    }
  | {
      ok: false;
      source: "FALLBACK_TRIGGERED";
      reason: BridgeFallbackReason;
      detail: string;
      circuitState: BridgeCircuitState;
      latencyMs: number;
    };

const pendingAlertTasks = new Set<Promise<void>>();

export async function waitForPendingBridgeAlertsAsync(): Promise<void> {
  while (pendingAlertTasks.size > 0) {
    await Promise.allSettled(Array.from(pendingAlertTasks));
  }
}

function scheduleOperationalAlert(input: NotifyBridgeAlertInput): void {
  const task = emitOperationalAlertAsync(input).finally(() => {
    pendingAlertTasks.delete(task);
  });
  pendingAlertTasks.add(task);
}

async function emitOperationalAlertAsync(
  input: NotifyBridgeAlertInput,
): Promise<void> {
  try {
    const result = await getBridgeAlertDispatcher().notify(input);
    if (!result.delivered) return;
    await appendAndArchiveAuditEvent({
      routeKey: input.routeKey,
      eventType: "ALERT_DISPATCHED",
      actor: input.actor ?? "SYSTEM",
      totalTokens: input.tokensUsed,
      costUsdMicros:
        typeof input.estimatedCostUsd === "number"
          ? Math.round(input.estimatedCostUsd * 1_000_000)
          : undefined,
      detail: `${input.alertType} via [${result.deliveredChannels.join(",")}]`,
    });
  } catch {
    // Fail-open guarantee: operational alert failure never affects bridge execution.
  }
}

function persistRouteTokenAccounting(
  routeKey: string,
  modelName: string | undefined,
  usage: NormalizedTokenUsage,
): Promise<number> {
  return recordFinOpsTokenAccounting({
    routeKey,
    modelName,
    usage,
    outcome: "LIVE_GEMINI",
    onBudgetWarning: (w) =>
      scheduleOperationalAlert({
        alertType: "BUDGET_WARNING",
        severity: "WARNING",
        routeKey,
        dedupKey: `BUDGET_WARNING:${w.dateKey}`,
        cooldownMs: 86_400_000,
        tokensUsed: w.tokensUsed,
        estimatedCostUsd: w.estimatedCostUsd,
        summary: w.summary,
      }),
  });
}

async function recordFallbackResult<T>(
  routeKey: string,
  reason: BridgeFallbackReason,
  detail: string,
  auditDetail: string,
  circuitState: BridgeCircuitState,
  latencyMs: number,
  extra?: {
    eventType?: AiBridgeAuditEventType;
    totalTokens?: number;
    costUsdMicros?: number;
    archiveDateKey?: string;
  },
): Promise<ExecuteGeminiBridgeResult<T>> {
  recordBridgeOutcome({
    routeKey,
    outcome: "FALLBACK_TRIGGERED",
    reason,
    latencyMs,
  });
  await appendAndArchiveAuditEvent({
    routeKey,
    eventType: extra?.eventType ?? "REQUEST_COMPLETED",
    outcome: "FALLBACK_TRIGGERED",
    fallbackReason: reason,
    latencyMs,
    totalTokens: extra?.totalTokens,
    costUsdMicros: extra?.costUsdMicros,
    detail: auditDetail,
  });
  if (extra?.archiveDateKey) {
    archiveRouteDailyUsage({
      dateKey: extra.archiveDateKey,
      routeKey,
      liveSuccessCount: 0,
      fallbackCount: 1,
    });
  }
  return {
    ok: false,
    source: "FALLBACK_TRIGGERED",
    reason,
    detail,
    circuitState,
    latencyMs,
  };
}

function raceWithAbortTimeout<T>(signal: AbortSignal, work: Promise<T>): Promise<T> {
  return Promise.race([
    work,
    new Promise<never>((_, reject) => {
      signal.addEventListener("abort", () => reject(new Error("BRIDGE_TIMEOUT")), { once: true });
    }),
  ]);
}

/**
 * Shared circuit breaker + FinOps quota + timeout executor for all LLM routes.
 */
export async function runWithCircuitGuard<T>(params: {
  routeKey: string;
  hasKey?: boolean;
  timeoutMs?: number;
  modelName?: string;
  extractUsage?: (data: NoInfer<T>) => TokenUsageInput | null | undefined;
  execute: (
    abortSignal: AbortSignal,
    helpers: BridgeExecuteHelpers,
  ) => Promise<T>;
}): Promise<ExecuteGeminiBridgeResult<T>> {
  const startedAt = Date.now();
  const store = getBridgeStateStore();
  const breaker = getRouteCircuitBreaker(params.routeKey);
  const remoteState = await store.loadRouteCircuit(params.routeKey);
  if (remoteState) breaker.hydrate(remoteState, startedAt);

  if (!(params.hasKey ?? hasGoogleGeminiKey())) {
    return recordFallbackResult(
      params.routeKey,
      "MISSING_API_KEY",
      "GOOGLE_GENERATIVE_AI_API_KEY is not configured; using deterministic local engine.",
      "Served local deterministic fallback (no upstream key)",
      breaker.getState(startedAt),
      Date.now() - startedAt,
    );
  }

  if (!breaker.canAttempt(startedAt)) {
    return recordFallbackResult(
      params.routeKey,
      "CIRCUIT_OPEN",
      "Circuit breaker is OPEN due to repeated upstream failures; serving local fallback.",
      "Short-circuited via OPEN circuit breaker",
      "OPEN",
      Date.now() - startedAt,
    );
  }

  const dateKey = getUtcDateKey(new Date(startedAt));
  const budgetGuard = await evaluateDailyBudgetGuard(dateKey);
  if (budgetGuard.exceeded) {
    scheduleOperationalAlert({
      alertType: "BUDGET_EXCEEDED",
      severity: "WARNING",
      routeKey: params.routeKey,
      tokensUsed: budgetGuard.dailyUsage.totalTokens,
      estimatedCostUsd: microsToUsd(budgetGuard.dailyUsage.costUsdMicros),
      summary: budgetGuard.quotaDetail,
    });
    return recordFallbackResult(
      params.routeKey,
      "BUDGET_EXCEEDED",
      "Daily AI Bridge FinOps budget cap reached; serving deterministic local fallback.",
      budgetGuard.quotaDetail,
      breaker.getState(startedAt),
      Date.now() - startedAt,
      {
        eventType: "BUDGET_EXCEEDED",
        totalTokens: budgetGuard.dailyUsage.totalTokens,
        costUsdMicros: budgetGuard.dailyUsage.costUsdMicros,
        archiveDateKey: dateKey,
      },
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 12_000);
  let reportedUsage: NormalizedTokenUsage | null = null;
  let usagePromise: Promise<number> | null = null;
  const helpers: BridgeExecuteHelpers = {
    reportUsage: (usageInput) => {
      const normalized = normalizeTokenUsage(usageInput);
      if (!normalized || usagePromise) return;
      reportedUsage = normalized;
      usagePromise = persistRouteTokenAccounting(params.routeKey, params.modelName, normalized);
    },
  };

  try {
    const data = await raceWithAbortTimeout(
      controller.signal,
      params.execute(controller.signal, helpers),
    );
    breaker.recordSuccess();
    const latencyMs = Date.now() - startedAt;
    await store.saveRouteCircuit(params.routeKey, breaker.exportState(), breaker.getCooldownMs());
    recordBridgeOutcome({ routeKey: params.routeKey, outcome: "LIVE_GEMINI", latencyMs });

    const extracted = reportedUsage ?? normalizeTokenUsage(params.extractUsage?.(data));
    let costUsdMicros: number | undefined;
    if (usagePromise) costUsdMicros = await usagePromise;
    else if (extracted) {
      costUsdMicros = await persistRouteTokenAccounting(params.routeKey, params.modelName, extracted);
    } else {
      archiveRouteDailyUsage({ dateKey, routeKey: params.routeKey, liveSuccessCount: 1, fallbackCount: 0 });
    }

    await appendAndArchiveAuditEvent({
      routeKey: params.routeKey,
      eventType: "REQUEST_COMPLETED",
      outcome: "LIVE_GEMINI",
      fallbackReason: null,
      latencyMs,
      promptTokens: extracted?.promptTokens,
      completionTokens: extracted?.completionTokens,
      totalTokens: extracted?.totalTokens,
      costUsdMicros,
      detail: extracted
        ? `Upstream inference completed (${extracted.totalTokens} tokens)`
        : "Upstream inference completed",
    });
    return { ok: true, source: "LIVE_GEMINI", data, circuitState: "CLOSED", latencyMs };
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    const circuitState = breaker.recordFailure();
    const reason: BridgeFallbackReason =
      detail.includes("BRIDGE_TIMEOUT") || detail.toLowerCase().includes("abort")
        ? "TIMEOUT"
        : "UPSTREAM_ERROR";

    await store.saveRouteCircuit(params.routeKey, breaker.exportState(), breaker.getCooldownMs());
    if (circuitState === "OPEN") {
      scheduleOperationalAlert({
        alertType: "CIRCUIT_OPENED",
        severity: "CRITICAL",
        routeKey: params.routeKey,
        summary: `Circuit breaker opened after ${reason}`,
      });
    }
    return recordFallbackResult(
      params.routeKey,
      reason,
      detail,
      circuitState === "OPEN"
        ? `Circuit tripped OPEN after ${reason}`
        : `Fallback triggered due to ${reason}`,
      circuitState,
      Date.now() - startedAt,
      {
        eventType: circuitState === "OPEN" ? "CIRCUIT_OPENED" : "REQUEST_COMPLETED",
        archiveDateKey: dateKey,
      },
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function executeGeminiBridge<TSchema extends z.ZodTypeAny>(params: {
  routeKey: string;
  schema: TSchema;
  system: string;
  prompt: string;
  timeoutMs?: number;
  modelName?: string;
}): Promise<ExecuteGeminiBridgeResult<z.infer<TSchema>>> {
  const modelName = params.modelName ?? "gemini-2.5-flash";
  let capturedUsage: TokenUsageInput | null = null;

  return runWithCircuitGuard({
    routeKey: params.routeKey,
    timeoutMs: params.timeoutMs,
    modelName,
    extractUsage: () => capturedUsage,
    execute: async (abortSignal) => {
      const result = await generateObject({
        model: google(modelName),
        schema: params.schema,
        system: params.system,
        prompt: params.prompt,
        abortSignal,
      });
      const rawUsage = (result as { usage?: TokenUsageInput }).usage;
      capturedUsage = normalizeTokenUsage(rawUsage) ?? {
        promptTokens: Math.max(1, Math.ceil((params.system.length + params.prompt.length) / 4)),
        completionTokens: Math.max(1, Math.ceil(JSON.stringify(result.object ?? "").length / 4)),
      };
      return result.object as z.infer<TSchema>;
    },
  });
}

function appendAdminAudit(eventType: AiBridgeAuditEventType, detail: string, actor?: string) {
  return appendAndArchiveAuditEvent({ routeKey: "ALL", eventType, actor: actor ?? "SYSTEM", detail });
}

export async function flushBridgeAuditArchiveAsync(actor?: string): Promise<number> {
  const hotEvents = await getBridgeStateStore().listAuditEvents(100);
  const archivedCount = await getBridgeArchiveRepository().archiveEvents(hotEvents);
  const marker = buildAuditEvent({
    routeKey: "ALL",
    eventType: "AUDIT_ARCHIVED",
    actor: actor ?? "SYSTEM",
    detail: `Flushed ${archivedCount} event(s) to cold archive`,
  });
  await getBridgeStateStore().appendAuditEvent(marker);
  await getBridgeArchiveRepository().archiveEvents([marker]);
  return archivedCount;
}

export async function resetBridgeDailyBudgetAsync(actor?: string): Promise<string[]> {
  const dateKey = getUtcDateKey();
  await getBridgeStateStore().resetDailyUsage(dateKey);
  await appendAdminAudit("ADMIN_RESET", `RESET_DAILY_BUDGET (${dateKey})`, actor);
  return [dateKey];
}

export async function pruneBridgeAuditArchiveAsync(
  retentionDays?: number,
  actor?: string,
): Promise<{ deletedCount: number; retentionDays: number }> {
  const effectiveDays = Math.min(
    365,
    Math.max(1, Math.floor(retentionDays ?? getAiBridgeAlertingPolicy().retentionDays)),
  );
  const deletedCount = await getBridgeArchiveRepository().pruneOlderThan(effectiveDays);
  await appendAdminAudit(
    "ADMIN_RESET",
    `PRUNE_ARCHIVE (${effectiveDays}d): removed ${deletedCount} record(s)`,
    actor,
  );
  return { deletedCount, retentionDays: effectiveDays };
}

export async function dispatchTestBridgeAlertAsync(
  actor?: string,
): Promise<DispatchBridgeAlertResult> {
  const result = await getBridgeAlertDispatcher().notify({
    alertType: "TEST_ALERT",
    severity: "INFO",
    routeKey: "ALL",
    bypassCooldown: true,
    actor: actor ?? "SYSTEM",
    summary: "Synthetic admin verification alert triggered via AI Bridge Observatory",
  });
  await appendAdminAudit(
    "ALERT_DISPATCHED",
    `TEST_ALERT via [${result.deliveredChannels.join(",") || "none"}]`,
    actor,
  );
  return result;
}
