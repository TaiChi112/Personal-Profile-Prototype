import { getBridgeAlertDispatcher } from "@/app/lib/ai/alertDispatcher";
import { getBridgeArchiveRepository } from "@/app/lib/ai/auditArchive";
import {
  type AiBridgeAuditEvent,
  type AiBridgeAuditEventType,
  KNOWN_AI_BRIDGE_ROUTES,
} from "@/app/lib/ai/healthContract";
import {
  getBridgeStateStore,
  type PersistedCircuitState,
} from "@/app/lib/ai/stateStore";

export type AiExecutionMode = "AUTO" | "LOCAL_ONLY";
export type AiRuntimeSource =
  | "IDLE"
  | "LIVE_GEMINI"
  | "LOCAL_FALLBACK"
  | "LOCAL_ONLY";
export type BridgeCircuitState = "CLOSED" | "OPEN";
export type BridgeFallbackReason =
  | "MISSING_API_KEY"
  | "CIRCUIT_OPEN"
  | "BUDGET_EXCEEDED"
  | "UPSTREAM_ERROR"
  | "TIMEOUT";

export interface TokenUsageInput {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  inputTokens?: number;
  outputTokens?: number;
}

export interface NormalizedTokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface BridgeExecuteHelpers {
  reportUsage: (usage: TokenUsageInput) => void;
}

export interface CircuitBreakerOptions {
  failureThreshold?: number;
  cooldownMs?: number;
}

export interface CircuitBreakerStats {
  state: BridgeCircuitState;
  failures: number;
  failureThreshold: number;
  remainingCooldownMs: number;
}

export interface RouteTelemetryRecord {
  totalRequests: number;
  liveSuccessCount: number;
  fallbackCount: number;
  timeoutCount: number;
  missingKeyCount: number;
  circuitOpenRejectedCount: number;
  budgetExceededCount: number;
  upstreamErrorCount: number;
  piiRedactedCount: number;
  totalTokens: number;
  costUsdMicros: number;
  totalLatencyMs: number;
  lastLatencyMs: number | null;
  lastOutcome: "IDLE" | "LIVE_GEMINI" | "FALLBACK_TRIGGERED";
  lastFallbackReason: BridgeFallbackReason | null;
  lastUpdatedAt: string | null;
}

export interface AuditEventInput {
  routeKey: string;
  eventType: AiBridgeAuditEventType;
  outcome?: "IDLE" | "LIVE_GEMINI" | "FALLBACK_TRIGGERED";
  fallbackReason?: BridgeFallbackReason | null;
  latencyMs?: number;
  piiRedactedCount?: number;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  costUsdMicros?: number;
  actor?: string;
  detail?: string;
}

export class BridgeCircuitBreaker {
  private readonly failureThreshold: number;
  private readonly cooldownMs: number;
  private failures = 0;
  private openedAt: number | null = null;

  constructor(options: CircuitBreakerOptions = {}) {
    this.failureThreshold = options.failureThreshold ?? 3;
    this.cooldownMs = options.cooldownMs ?? 60_000;
  }

  canAttempt(now = Date.now()): boolean {
    if (this.openedAt === null) return true;
    if (now - this.openedAt >= this.cooldownMs) {
      // Allow half-open recovery probe after cooldown expires
      this.openedAt = null;
      this.failures = Math.max(0, this.failureThreshold - 1);
      return true;
    }
    return false;
  }

  recordSuccess(): void {
    this.failures = 0;
    this.openedAt = null;
  }

  recordFailure(now = Date.now()): BridgeCircuitState {
    this.failures += 1;
    if (this.failures >= this.failureThreshold) {
      this.openedAt = now;
      return "OPEN";
    }
    return "CLOSED";
  }

  getState(now = Date.now()): BridgeCircuitState {
    if (this.openedAt === null) return "CLOSED";
    if (now - this.openedAt >= this.cooldownMs) return "CLOSED";
    return "OPEN";
  }

  getStats(now = Date.now()): CircuitBreakerStats {
    const state = this.getState(now);
    const remainingCooldownMs =
      state === "OPEN" && this.openedAt !== null
        ? Math.max(0, this.cooldownMs - (now - this.openedAt))
        : 0;
    return {
      state,
      failures: this.failures,
      failureThreshold: this.failureThreshold,
      remainingCooldownMs,
    };
  }

  reset(): void {
    this.failures = 0;
    this.openedAt = null;
  }

  getCooldownMs(): number {
    return this.cooldownMs;
  }

  exportState(now = Date.now()): PersistedCircuitState {
    return {
      failures: this.failures,
      openedAt: this.openedAt,
      updatedAtMs: now,
    };
  }

  hydrate(state: PersistedCircuitState, now = Date.now()): void {
    if (state.openedAt !== null && now - state.openedAt >= this.cooldownMs) {
      this.failures = Math.max(0, this.failureThreshold - 1);
      this.openedAt = null;
      return;
    }
    this.failures = Math.max(0, state.failures);
    this.openedAt = state.openedAt;
  }
}

const routeCircuits = new Map<string, BridgeCircuitBreaker>();
const routeTelemetry = new Map<string, RouteTelemetryRecord>();

export function createEmptyTelemetryRecord(): RouteTelemetryRecord {
  return {
    totalRequests: 0,
    liveSuccessCount: 0,
    fallbackCount: 0,
    timeoutCount: 0,
    missingKeyCount: 0,
    circuitOpenRejectedCount: 0,
    budgetExceededCount: 0,
    upstreamErrorCount: 0,
    piiRedactedCount: 0,
    totalTokens: 0,
    costUsdMicros: 0,
    totalLatencyMs: 0,
    lastLatencyMs: null,
    lastOutcome: "IDLE",
    lastFallbackReason: null,
    lastUpdatedAt: null,
  };
}

export function getOrCreateTelemetryRecord(
  routeKey: string,
): RouteTelemetryRecord {
  let record = routeTelemetry.get(routeKey);
  if (!record) {
    record = createEmptyTelemetryRecord();
    routeTelemetry.set(routeKey, record);
  }
  return record;
}

export function getRouteTelemetryRecord(
  routeKey: string,
): RouteTelemetryRecord | undefined {
  return routeTelemetry.get(routeKey);
}

export function listTrackedCircuitRouteKeys(): string[] {
  return Array.from(routeCircuits.keys());
}

export function listTrackedTelemetryRouteKeys(): string[] {
  return Array.from(routeTelemetry.keys());
}

export function getRouteCircuitBreaker(routeKey: string): BridgeCircuitBreaker {
  let breaker = routeCircuits.get(routeKey);
  if (!breaker) {
    breaker = new BridgeCircuitBreaker();
    routeCircuits.set(routeKey, breaker);
  }
  return breaker;
}

export function buildAuditEvent(params: AuditEventInput): AiBridgeAuditEvent {
  const id =
    typeof globalThis.crypto?.randomUUID === "function"
      ? globalThis.crypto.randomUUID()
      : `audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    id,
    timestamp: new Date().toISOString(),
    ...params,
  };
}

export async function appendAndArchiveAuditEvent(
  params: AuditEventInput,
): Promise<AiBridgeAuditEvent> {
  const event = buildAuditEvent(params);
  await getBridgeStateStore().appendAuditEvent(event);
  void getBridgeArchiveRepository().archiveEvents([event]);
  return event;
}

export function normalizeTokenUsage(
  input?: TokenUsageInput | null,
): NormalizedTokenUsage | null {
  if (!input) return null;
  const promptTokens = Math.max(
    0,
    Math.round(input.promptTokens ?? input.inputTokens ?? 0),
  );
  const completionTokens = Math.max(
    0,
    Math.round(input.completionTokens ?? input.outputTokens ?? 0),
  );
  const totalTokens = Math.max(
    promptTokens + completionTokens,
    Math.round(input.totalTokens ?? promptTokens + completionTokens),
  );
  if (totalTokens === 0 && promptTokens === 0 && completionTokens === 0) {
    return null;
  }
  return { promptTokens, completionTokens, totalTokens };
}

export function recordBridgeOutcome(params: {
  routeKey: string;
  outcome: "LIVE_GEMINI" | "FALLBACK_TRIGGERED";
  latencyMs: number;
  reason?: BridgeFallbackReason;
}): void {
  const record = getOrCreateTelemetryRecord(params.routeKey);
  record.totalRequests += 1;
  record.totalLatencyMs += Math.max(0, params.latencyMs);
  record.lastLatencyMs = Math.max(0, params.latencyMs);
  record.lastOutcome = params.outcome;
  record.lastUpdatedAt = new Date().toISOString();

  if (params.outcome === "LIVE_GEMINI") {
    record.liveSuccessCount += 1;
    record.lastFallbackReason = null;
    return;
  }

  record.fallbackCount += 1;
  record.lastFallbackReason = params.reason ?? "UPSTREAM_ERROR";
  if (params.reason === "MISSING_API_KEY") record.missingKeyCount += 1;
  else if (params.reason === "CIRCUIT_OPEN") record.circuitOpenRejectedCount += 1;
  else if (params.reason === "BUDGET_EXCEEDED") record.budgetExceededCount += 1;
  else if (params.reason === "TIMEOUT") record.timeoutCount += 1;
  else record.upstreamErrorCount += 1;
}

function resolveKnownAndTrackedKeys(
  source: Map<string, unknown>,
  routeKey?: string,
): string[] {
  if (routeKey) return [routeKey];
  return Array.from(
    new Set<string>([
      ...KNOWN_AI_BRIDGE_ROUTES.map((route) => route.routeKey),
      ...source.keys(),
    ]),
  );
}

export function resetAllBridgeCircuits(): void {
  routeCircuits.clear();
  routeTelemetry.clear();
  getBridgeStateStore().clearAllSync();
  getBridgeArchiveRepository().clearSync?.();
  getBridgeAlertDispatcher().resetStats();
}

export function resetRouteBridgeCircuit(
  routeKey?: string,
  actor?: string,
): string[] {
  const store = getBridgeStateStore();
  const affected = resolveKnownAndTrackedKeys(routeCircuits, routeKey);
  for (const key of affected) {
    getRouteCircuitBreaker(key).reset();
    void store.deleteRouteCircuit(key);
  }
  void store.appendAuditEvent(
    buildAuditEvent({
      routeKey: routeKey ?? "ALL",
      eventType: "ADMIN_RESET",
      actor: actor ?? "SYSTEM",
      detail: `RESET_CIRCUIT (${routeKey ?? "ALL"})`,
    }),
  );
  return affected;
}

export async function resetRouteBridgeCircuitAsync(
  routeKey?: string,
  actor?: string,
): Promise<string[]> {
  const store = getBridgeStateStore();
  const affected = resolveKnownAndTrackedKeys(routeCircuits, routeKey);
  for (const key of affected) {
    getRouteCircuitBreaker(key).reset();
    await store.deleteRouteCircuit(key);
  }
  await store.appendAuditEvent(
    buildAuditEvent({
      routeKey: routeKey ?? "ALL",
      eventType: "ADMIN_RESET",
      actor: actor ?? "SYSTEM",
      detail: `RESET_CIRCUIT (${routeKey ?? "ALL"})`,
    }),
  );
  return affected;
}

export function resetBridgeTelemetry(
  routeKey?: string,
  actor?: string,
): string[] {
  const affected = resolveKnownAndTrackedKeys(routeTelemetry, routeKey);
  if (routeKey) routeTelemetry.set(routeKey, createEmptyTelemetryRecord());
  else routeTelemetry.clear();
  void getBridgeStateStore().appendAuditEvent(
    buildAuditEvent({
      routeKey: routeKey ?? "ALL",
      eventType: "ADMIN_RESET",
      actor: actor ?? "SYSTEM",
      detail: `RESET_TELEMETRY (${routeKey ?? "ALL"})`,
    }),
  );
  return affected;
}

export async function resetBridgeTelemetryAsync(
  routeKey?: string,
  actor?: string,
): Promise<string[]> {
  const affected = resolveKnownAndTrackedKeys(routeTelemetry, routeKey);
  if (routeKey) routeTelemetry.set(routeKey, createEmptyTelemetryRecord());
  else routeTelemetry.clear();
  await getBridgeStateStore().appendAuditEvent(
    buildAuditEvent({
      routeKey: routeKey ?? "ALL",
      eventType: "ADMIN_RESET",
      actor: actor ?? "SYSTEM",
      detail: `RESET_TELEMETRY (${routeKey ?? "ALL"})`,
    }),
  );
  return affected;
}
