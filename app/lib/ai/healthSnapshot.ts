import { getBridgeAlertDispatcher } from "@/app/lib/ai/alertDispatcher";
import { getBridgeArchiveRepository } from "@/app/lib/ai/auditArchive";
import {
  createEmptyTelemetryRecord,
  getOrCreateTelemetryRecord,
  getRouteCircuitBreaker,
  getRouteTelemetryRecord,
  listTrackedCircuitRouteKeys,
  listTrackedTelemetryRouteKeys,
  type NormalizedTokenUsage,
} from "@/app/lib/ai/circuitBreaker";
import {
  type AiBridgeArchiveStatus,
  type AiBridgeAuditEvent,
  type AiBridgeFinOpsSummary,
  type AiBridgeGlobalStatus,
  type AiBridgeHealthSnapshot,
  type AiBridgeRouteHealthEntry,
  calculateModelCostMicros,
  getAiBridgeAlertingPolicy,
  getAiBridgeFinOpsPolicy,
  getUtcDateKey,
  isAiBridgeAdminGuardEnforced,
  KNOWN_AI_BRIDGE_ROUTES,
  microsToUsd,
} from "@/app/lib/ai/healthContract";
import {
  type DailyBudgetUsage,
  getBridgeStateStore,
} from "@/app/lib/ai/stateStore";

export function hasGoogleGeminiKey(): boolean {
  const key =
    process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ||
    process.env.GEMINI_API_KEY?.trim();
  return typeof key === "string" && key.length > 0;
}

export function hasGlmLineKey(): boolean {
  const key = (
    process.env.GLM_API_KEY ||
    process.env.gGLM_API_KEY ||
    ""
  ).trim();
  return key.length > 0 && key !== "dummy_key_for_build";
}

export function buildFinOpsSummary(
  usage: DailyBudgetUsage,
): AiBridgeFinOpsSummary {
  const policy = getAiBridgeFinOpsPolicy();
  const estimatedCostUsd = microsToUsd(usage.costUsdMicros);
  const remainingTokens =
    policy.dailyTokenLimit > 0
      ? Math.max(0, policy.dailyTokenLimit - usage.totalTokens)
      : 0;
  const tokenPct =
    policy.dailyTokenLimit > 0
      ? (usage.totalTokens / policy.dailyTokenLimit) * 100
      : 0;
  const costPct =
    policy.dailyCostUsdLimit > 0
      ? (estimatedCostUsd / policy.dailyCostUsdLimit) * 100
      : 0;
  const budgetUtilizationPct = Math.max(
    0,
    Number(Math.max(tokenPct, costPct).toFixed(1)),
  );
  const isBudgetExceeded =
    policy.enforced &&
    ((policy.dailyTokenLimit > 0 &&
      usage.totalTokens >= policy.dailyTokenLimit) ||
      (policy.dailyCostMicrosLimit > 0 &&
        usage.costUsdMicros >= policy.dailyCostMicrosLimit));

  return {
    dateKey: usage.dateKey,
    enforced: policy.enforced,
    dailyTokenLimit: policy.dailyTokenLimit,
    tokensUsed: usage.totalTokens,
    remainingTokens,
    dailyCostUsdLimit: policy.dailyCostUsdLimit,
    estimatedCostUsd,
    budgetUtilizationPct,
    isBudgetExceeded,
  };
}

export async function evaluateDailyBudgetGuard(dateKey: string): Promise<{
  exceeded: boolean;
  dailyUsage: DailyBudgetUsage;
  quotaDetail: string;
}> {
  const policy = getAiBridgeFinOpsPolicy();
  const dailyUsage = await getBridgeStateStore().getDailyUsage(dateKey);
  const exceededTokens =
    policy.dailyTokenLimit > 0 &&
    dailyUsage.totalTokens >= policy.dailyTokenLimit;
  const exceededCost =
    policy.dailyCostMicrosLimit > 0 &&
    dailyUsage.costUsdMicros >= policy.dailyCostMicrosLimit;
  const quotaDetail = exceededCost
    ? `Daily cost quota reached ($${microsToUsd(dailyUsage.costUsdMicros)} / $${policy.dailyCostUsdLimit})`
    : `Daily token quota reached (${dailyUsage.totalTokens} / ${policy.dailyTokenLimit})`;
  return {
    exceeded: policy.enforced && (exceededTokens || exceededCost),
    dailyUsage,
    quotaDetail,
  };
}

export function archiveRouteDailyUsage(params: {
  dateKey: string;
  routeKey: string;
  liveSuccessCount: number;
  fallbackCount: number;
  usage?: NormalizedTokenUsage;
  costUsdMicros?: number;
}): void {
  void getBridgeArchiveRepository().upsertDailyUsage({
    dateKey: params.dateKey,
    routeKey: params.routeKey,
    requestCount: 1,
    liveSuccessCount: params.liveSuccessCount,
    fallbackCount: params.fallbackCount,
    promptTokens: params.usage?.promptTokens ?? 0,
    completionTokens: params.usage?.completionTokens ?? 0,
    totalTokens: params.usage?.totalTokens ?? 0,
    costUsdMicros: params.costUsdMicros ?? 0,
  });
}

export async function recordFinOpsTokenAccounting(params: {
  routeKey: string;
  modelName?: string;
  usage: NormalizedTokenUsage;
  outcome: "LIVE_GEMINI" | "FALLBACK_TRIGGERED";
  onBudgetWarning?: (warning: {
    dateKey: string;
    tokensUsed: number;
    estimatedCostUsd: number;
    summary: string;
  }) => void;
}): Promise<number> {
  const costUsdMicros = calculateModelCostMicros({
    modelName: params.modelName,
    promptTokens: params.usage.promptTokens,
    completionTokens: params.usage.completionTokens,
  });
  const record = getOrCreateTelemetryRecord(params.routeKey);
  record.totalTokens += params.usage.totalTokens;
  record.costUsdMicros += costUsdMicros;

  const dateKey = getUtcDateKey();
  const updatedUsage = await getBridgeStateStore().recordDailyUsage({
    dateKey,
    routeKey: params.routeKey,
    promptTokens: params.usage.promptTokens,
    completionTokens: params.usage.completionTokens,
    totalTokens: params.usage.totalTokens,
    costUsdMicros,
  });

  archiveRouteDailyUsage({
    dateKey,
    routeKey: params.routeKey,
    liveSuccessCount: params.outcome === "LIVE_GEMINI" ? 1 : 0,
    fallbackCount: params.outcome === "FALLBACK_TRIGGERED" ? 1 : 0,
    usage: params.usage,
    costUsdMicros,
  });

  const finopsPolicy = getAiBridgeFinOpsPolicy();
  const alertPolicy = getAiBridgeAlertingPolicy();
  if (finopsPolicy.enforced && params.onBudgetWarning) {
    const finopsSummary = buildFinOpsSummary(updatedUsage);
    if (
      !finopsSummary.isBudgetExceeded &&
      finopsSummary.budgetUtilizationPct >= alertPolicy.warningThresholdPct
    ) {
      params.onBudgetWarning({
        dateKey,
        tokensUsed: updatedUsage.totalTokens,
        estimatedCostUsd: finopsSummary.estimatedCostUsd,
        summary: `Daily FinOps utilization reached ${finopsSummary.budgetUtilizationPct}% (${updatedUsage.totalTokens} tokens, $${finopsSummary.estimatedCostUsd.toFixed(4)})`,
      });
    }
  }
  return costUsdMicros;
}

export function buildAiBridgeSnapshotCore(params: {
  filters?: {
    routeKey?: string;
    status?: "ALL" | "OPEN" | "CLOSED";
    includeAudit?: boolean;
  };
  recentAuditEvents: AiBridgeAuditEvent[];
  dailyUsage: DailyBudgetUsage;
  archiveStatus: AiBridgeArchiveStatus;
}): AiBridgeHealthSnapshot {
  const { filters, recentAuditEvents, dailyUsage, archiveStatus } = params;
  const now = Date.now();
  const store = getBridgeStateStore();
  const knownMap = new Map(
    KNOWN_AI_BRIDGE_ROUTES.map((d) => [d.routeKey, d]),
  );

  const orderedRouteKeys = new Set<string>([
    ...KNOWN_AI_BRIDGE_ROUTES.map((route) => route.routeKey),
    ...listTrackedCircuitRouteKeys(),
    ...listTrackedTelemetryRouteKeys(),
  ]);

  const allEntries: AiBridgeRouteHealthEntry[] = [];
  for (const routeKey of orderedRouteKeys) {
    const meta = knownMap.get(routeKey);
    const circuitStats = getRouteCircuitBreaker(routeKey).getStats(now);
    const t = getRouteTelemetryRecord(routeKey) ?? createEmptyTelemetryRecord();
    const avgLatencyMs =
      t.totalRequests > 0 ? Math.round(t.totalLatencyMs / t.totalRequests) : 0;

    allEntries.push({
      routeKey,
      endpoint: meta?.endpoint ?? `/api/custom/${routeKey}`,
      provider: meta?.provider ?? "gemini",
      description: meta?.description ?? "Dynamic AI bridge route handler",
      circuit: circuitStats,
      telemetry: {
        totalRequests: t.totalRequests,
        liveSuccessCount: t.liveSuccessCount,
        fallbackCount: t.fallbackCount,
        timeoutCount: t.timeoutCount,
        missingKeyCount: t.missingKeyCount,
        circuitOpenRejectedCount: t.circuitOpenRejectedCount,
        budgetExceededCount: t.budgetExceededCount,
        upstreamErrorCount: t.upstreamErrorCount,
        piiRedactedCount: t.piiRedactedCount,
        totalTokens: t.totalTokens,
        estimatedCostUsd: microsToUsd(t.costUsdMicros),
        avgLatencyMs,
        lastLatencyMs: t.lastLatencyMs,
        lastOutcome: t.lastOutcome,
        lastFallbackReason: t.lastFallbackReason,
        lastUpdatedAt: t.lastUpdatedAt,
      },
    });
  }

  const finops = buildFinOpsSummary(dailyUsage);
  const openCircuitsAll = allEntries.filter(
    (e) => e.circuit.state === "OPEN",
  ).length;
  const geminiKeyConfigured = hasGoogleGeminiKey();
  const glmKeyConfigured = hasGlmLineKey();
  const hasGlmRoutes = allEntries.some((e) => e.provider === "openai-glm");
  const hasRecentFallback = allEntries.some(
    (e) => e.telemetry.fallbackCount > 0,
  );

  let status: AiBridgeGlobalStatus = "HEALTHY";
  if (openCircuitsAll > 0) {
    status = "CRITICAL";
  } else if (
    !geminiKeyConfigured ||
    (hasGlmRoutes && !glmKeyConfigured) ||
    hasRecentFallback ||
    finops.isBudgetExceeded
  ) {
    status = "DEGRADED";
  }

  const filteredEntries = allEntries.filter((entry) => {
    if (filters?.routeKey && entry.routeKey !== filters.routeKey) return false;
    if (
      filters?.status &&
      filters.status !== "ALL" &&
      entry.circuit.state !== filters.status
    ) {
      return false;
    }
    return true;
  });

  let totalRequests = 0;
  let liveSuccessCount = 0;
  let fallbackCount = 0;
  let totalPiiRedacted = 0;
  let totalTokens = 0;
  let totalCostUsd = 0;
  let weightedLatencySum = 0;

  for (const entry of filteredEntries) {
    totalRequests += entry.telemetry.totalRequests;
    liveSuccessCount += entry.telemetry.liveSuccessCount;
    fallbackCount += entry.telemetry.fallbackCount;
    totalPiiRedacted += entry.telemetry.piiRedactedCount;
    totalTokens += entry.telemetry.totalTokens;
    totalCostUsd += entry.telemetry.estimatedCostUsd;
    weightedLatencySum +=
      entry.telemetry.avgLatencyMs * entry.telemetry.totalRequests;
  }

  const openCircuits = filteredEntries.filter(
    (e) => e.circuit.state === "OPEN",
  ).length;
  const avgLatencyMs =
    totalRequests > 0 ? Math.round(weightedLatencySum / totalRequests) : 0;

  return {
    version: "1.0",
    status,
    timestamp: new Date(now).toISOString(),
    environment: {
      geminiKeyConfigured,
      glmKeyConfigured,
      adminGuardEnforced: isAiBridgeAdminGuardEnforced(),
      nodeEnv: process.env.NODE_ENV ?? "development",
    },
    persistence: store.getPersistenceStatus(),
    finops,
    archive: archiveStatus,
    alerting: getBridgeAlertDispatcher().getStatus(),
    summary: {
      totalRoutes: filteredEntries.length,
      openCircuits,
      closedCircuits: filteredEntries.length - openCircuits,
      totalRequests,
      liveSuccessCount,
      fallbackCount,
      totalPiiRedacted,
      totalTokens,
      estimatedCostUsd: Number(totalCostUsd.toFixed(6)),
      avgLatencyMs,
    },
    routes: filteredEntries,
    recentAuditEvents,
  };
}

export function getAiBridgeHealthSnapshot(filters?: {
  routeKey?: string;
  status?: "ALL" | "OPEN" | "CLOSED";
  includeAudit?: boolean;
}): AiBridgeHealthSnapshot {
  const store = getBridgeStateStore();
  const archive = getBridgeArchiveRepository();
  const recentAuditEvents =
    filters?.includeAudit === false
      ? []
      : store.getCachedAuditEvents(50, filters?.routeKey);
  return buildAiBridgeSnapshotCore({
    filters,
    recentAuditEvents,
    dailyUsage: store.getCachedDailyUsage(getUtcDateKey()),
    archiveStatus: archive.getCachedArchiveStatus(),
  });
}

export async function getAiBridgeHealthSnapshotAsync(filters?: {
  routeKey?: string;
  status?: "ALL" | "OPEN" | "CLOSED";
  includeAudit?: boolean;
  auditSource?: "hot" | "archive";
  limit?: number;
}): Promise<AiBridgeHealthSnapshot> {
  const store = getBridgeStateStore();
  const archive = getBridgeArchiveRepository();
  const limit = filters?.limit ?? 50;

  if (store.getPersistenceStatus().driver === "redis") {
    const keysToSync = filters?.routeKey
      ? [filters.routeKey]
      : Array.from(
          new Set([
            ...KNOWN_AI_BRIDGE_ROUTES.map((route) => route.routeKey),
            ...listTrackedCircuitRouteKeys(),
          ]),
        );
    await Promise.all(
      keysToSync.map(async (routeKey) => {
        const remote = await store.loadRouteCircuit(routeKey);
        if (remote) getRouteCircuitBreaker(routeKey).hydrate(remote);
      }),
    );
  }

  const [dailyUsage, archiveStatus, recentAuditEvents] = await Promise.all([
    store.getDailyUsage(getUtcDateKey()),
    archive.getArchiveStatus(),
    filters?.includeAudit === false
      ? Promise.resolve([])
      : filters?.auditSource === "archive"
        ? archive.listArchivedEvents({ limit, routeKey: filters?.routeKey })
        : store.listAuditEvents(limit, filters?.routeKey),
  ]);

  return buildAiBridgeSnapshotCore({
    filters,
    recentAuditEvents,
    dailyUsage,
    archiveStatus,
  });
}
