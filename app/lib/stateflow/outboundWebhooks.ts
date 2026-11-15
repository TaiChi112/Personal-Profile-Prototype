import { createHmac, randomBytes } from "node:crypto";
import {
  ALL_WORKSPACE_WEBHOOK_EVENTS,
  getStateFlowWebhookRepository,
  MAX_DELIVERIES_PER_WORKSPACE,
  MAX_WEBHOOK_ENDPOINTS_PER_WORKSPACE,
  type PublicWorkspaceWebhookEndpoint,
  type StateFlowWebhookRepository,
  type StoredWorkspaceWebhookEndpoint,
  type WebhookDeliveryRecord,
  type WebhookDeliveryStatus,
  type WorkspaceWebhookEnvelope,
  type WorkspaceWebhookEventType,
  WorkspaceWebhookEventTypeSchema,
} from "@/app/lib/stateflow/webhookRepository";

export {
  ALL_WORKSPACE_WEBHOOK_EVENTS,
  MAX_DELIVERIES_PER_WORKSPACE,
  MAX_WEBHOOK_ENDPOINTS_PER_WORKSPACE,
  WorkspaceWebhookEventTypeSchema,
};
export type {
  PublicWorkspaceWebhookEndpoint,
  WebhookDeliveryRecord,
  WebhookDeliveryStatus,
  WorkspaceWebhookEnvelope,
  WorkspaceWebhookEventType,
};

export const DEFAULT_QUOTA_WEBHOOK_COOLDOWN_MS = 60_000;
const DEFAULT_OUTBOUND_TIMEOUT_MS = 2_000;
const DEFAULT_MAX_ATTEMPTS = 3;
const DEFAULT_RETRY_BASE_MS = 500;
const MAX_RETRY_DELAY_MS = 30_000;
const MAX_REPLAY_BATCH = 20;

const quotaCooldownByKey = new Map<string, number>();
const pendingRetryTimers = new Map<string, ReturnType<typeof setTimeout>>();

export type WebhookFetchFn = (
  url: string,
  init?: RequestInit,
) => Promise<Response>;

let testWebhookFetchOverride: WebhookFetchFn | null = null;

/** Injects deterministic HTTP transport cleanly inside non-production tests. */
export function setOutboundWebhookFetchForTest(
  fn: WebhookFetchFn | null,
): void {
  if (process.env.NODE_ENV === "production") {
    return;
  }
  testWebhookFetchOverride = fn;
}

/** Returns bounded retry policy configuration derived from env vars. */
export function getOutboundWebhookRetryConfig(): {
  maxAttempts: number;
  baseDelayMs: number;
} {
  const rawMax = Number(process.env.STATEFLOW_WEBHOOK_MAX_ATTEMPTS);
  const rawBase = Number(process.env.STATEFLOW_WEBHOOK_RETRY_BASE_MS);
  const maxAttempts =
    Number.isFinite(rawMax) && rawMax >= 1 && rawMax <= 10
      ? Math.trunc(rawMax)
      : DEFAULT_MAX_ATTEMPTS;
  const baseDelayMs =
    Number.isFinite(rawBase) && rawBase >= 5 && rawBase <= 10_000
      ? Math.trunc(rawBase)
      : DEFAULT_RETRY_BASE_MS;
  return { maxAttempts, baseDelayMs };
}

/** Computes capped exponential backoff in ms for a failed attempt number (1-indexed). */
export function computeRetryDelayMs(
  attemptCount: number,
  baseDelayMs = getOutboundWebhookRetryConfig().baseDelayMs,
): number {
  const exponent = Math.max(0, attemptCount - 1);
  return Math.min(MAX_RETRY_DELAY_MS, baseDelayMs * 2 ** exponent);
}

/** Returns true when private network / localhost outbound targets are allowed. */
export function isPrivateWebhookNetAllowed(
  nodeEnv: string | undefined = process.env.NODE_ENV,
): boolean {
  if (process.env.STATEFLOW_WEBHOOK_ALLOW_PRIVATE_NET === "true") {
    return true;
  }
  if (process.env.STATEFLOW_WEBHOOK_ALLOW_PRIVATE_NET === "false") {
    return false;
  }
  return nodeEnv !== "production";
}

function getOutboundTimeoutMs(): number {
  const parsed = Number(process.env.STATEFLOW_OUTBOUND_WEBHOOK_TIMEOUT_MS);
  if (Number.isFinite(parsed) && parsed >= 100 && parsed <= 15_000) {
    return Math.trunc(parsed);
  }
  return DEFAULT_OUTBOUND_TIMEOUT_MS;
}

function isAlwaysBlockedMetadataHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === "metadata.google.internal" ||
    lower === "metadata.goog" ||
    lower.startsWith("169.254.")
  ) {
    return true;
  }
  const cleanV6 = lower.replace(/^\[|\]$/g, "");
  return cleanV6.startsWith("fe80:");
}

function isLoopbackOrPrivateHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "::1" ||
    lower === "0.0.0.0" ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal")
  ) {
    return true;
  }
  if (lower.startsWith("10.") || lower.startsWith("192.168.")) {
    return true;
  }
  if (lower.startsWith("fc") || lower.startsWith("fd") || lower === "::") {
    return true;
  }
  const match172 = /^172\.(\d{1,3})\./.exec(lower);
  if (match172) {
    const secondOctet = Number(match172[1]);
    if (secondOctet >= 16 && secondOctet <= 31) {
      return true;
    }
  }
  return false;
}

export type WebhookUrlValidationResult =
  | { ok: true; normalizedUrl: string }
  | { ok: false; reason: string };

/**
 * Validates an outbound webhook target URL against SSRF rules:
 * - Always rejects non-HTTP(S), embedded URL credentials, and cloud link-local metadata hosts.
 * - Requires HTTPS and blocks private/loopback hosts in production unless explicitly permitted.
 */
export function validateWebhookTargetUrl(
  rawUrl: string,
  options?: { allowPrivateNet?: boolean; nodeEnv?: string },
): WebhookUrlValidationResult {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, reason: "Webhook URL is malformed." };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return {
      ok: false,
      reason: "Webhook URL must use http:// or https:// protocol.",
    };
  }

  if (parsed.username || parsed.password) {
    return {
      ok: false,
      reason: "Webhook URL must not embed credentials.",
    };
  }

  if (isAlwaysBlockedMetadataHost(parsed.hostname)) {
    return {
      ok: false,
      reason: `Webhook target '${parsed.hostname}' is blocked by cloud metadata SSRF guard.`,
    };
  }

  const allowPrivate =
    options?.allowPrivateNet ?? isPrivateWebhookNetAllowed(options?.nodeEnv);

  if (!allowPrivate) {
    if (parsed.protocol !== "https:") {
      return {
        ok: false,
        reason: "HTTPS is required for outbound webhooks in production.",
      };
    }
    if (isLoopbackOrPrivateHost(parsed.hostname)) {
      return {
        ok: false,
        reason: `Private/loopback host '${parsed.hostname}' is blocked when private webhook networking is disabled.`,
      };
    }
  }

  return { ok: true, normalizedUrl: parsed.toString() };
}

function sanitizeEndpoint(
  endpoint: StoredWorkspaceWebhookEndpoint,
): PublicWorkspaceWebhookEndpoint {
  const { signingSecret: _secret, ...rest } = endpoint;
  return {
    ...rest,
    subscribedEvents: [...rest.subscribedEvents],
  };
}

function maskWebhookSecret(secret: string): string {
  const tail = secret.slice(-4);
  return `${secret.slice(0, 10)}...${tail}`;
}

export async function listWorkspaceWebhookEndpoints(
  workspaceId: string,
  repo: StateFlowWebhookRepository = getStateFlowWebhookRepository(),
): Promise<PublicWorkspaceWebhookEndpoint[]> {
  const list = await repo.listEndpoints(workspaceId);
  return list.map(sanitizeEndpoint);
}

export async function listWebhookDeliveries(
  workspaceId: string,
  repo: StateFlowWebhookRepository = getStateFlowWebhookRepository(),
): Promise<WebhookDeliveryRecord[]> {
  return repo.listDeliveries(workspaceId);
}

function clearRetryTimer(deliveryId: string): void {
  const timer = pendingRetryTimers.get(deliveryId);
  if (timer) {
    clearTimeout(timer);
    pendingRetryTimers.delete(deliveryId);
  }
}

export function resetOutboundWebhooks(workspaceId?: string): void {
  getStateFlowWebhookRepository().resetWebhooksSync(workspaceId);
  if (!workspaceId) {
    quotaCooldownByKey.clear();
    for (const timer of pendingRetryTimers.values()) {
      clearTimeout(timer);
    }
    pendingRetryTimers.clear();
    return;
  }
  for (const key of quotaCooldownByKey.keys()) {
    if (key.startsWith(`${workspaceId}:`)) {
      quotaCooldownByKey.delete(key);
    }
  }
  for (const [key, timer] of pendingRetryTimers.entries()) {
    if (key.startsWith(`${workspaceId}:`)) {
      clearTimeout(timer);
      pendingRetryTimers.delete(key);
    }
  }
}

export async function createWorkspaceWebhookEndpoint(
  input: {
    workspaceId: string;
    label: string;
    url: string;
    subscribedEvents: WorkspaceWebhookEventType[];
    secret?: string;
  },
  repo: StateFlowWebhookRepository = getStateFlowWebhookRepository(),
): Promise<
  | {
      ok: true;
      webhook: PublicWorkspaceWebhookEndpoint;
      signingSecret: string;
    }
  | { ok: false; status: 409 | 422; detail: string }
> {
  const urlCheck = validateWebhookTargetUrl(input.url);
  if (!urlCheck.ok) {
    return { ok: false, status: 422, detail: urlCheck.reason };
  }

  const existing = await repo.listEndpoints(input.workspaceId);
  if (existing.length >= MAX_WEBHOOK_ENDPOINTS_PER_WORKSPACE) {
    return {
      ok: false,
      status: 409,
      detail: `Workspace '${input.workspaceId}' reached max ${MAX_WEBHOOK_ENDPOINTS_PER_WORKSPACE} outbound webhook subscriptions.`,
    };
  }

  const rawSecret =
    input.secret?.trim() || `whsec_out_${randomBytes(16).toString("hex")}`;
  const created: StoredWorkspaceWebhookEndpoint = {
    id: `wh_${crypto.randomUUID().slice(0, 10)}`,
    workspaceId: input.workspaceId,
    label: input.label.trim(),
    url: urlCheck.normalizedUrl,
    subscribedEvents: [...new Set(input.subscribedEvents)],
    secretPreview: maskWebhookSecret(rawSecret),
    signingSecret: rawSecret,
    enabled: true,
    createdAt: new Date().toISOString(),
    lastDeliveryAt: null,
  };

  const saved = await repo.createEndpoint(created);
  return {
    ok: true,
    webhook: sanitizeEndpoint(saved),
    signingSecret: rawSecret,
  };
}

export async function toggleWorkspaceWebhookEndpoint(
  workspaceId: string,
  webhookId: string,
  enabled: boolean,
  repo: StateFlowWebhookRepository = getStateFlowWebhookRepository(),
): Promise<PublicWorkspaceWebhookEndpoint | null> {
  const updated = await repo.toggleEndpoint(workspaceId, webhookId, enabled);
  return updated ? sanitizeEndpoint(updated) : null;
}

export async function deleteWorkspaceWebhookEndpoint(
  workspaceId: string,
  webhookId: string,
  repo: StateFlowWebhookRepository = getStateFlowWebhookRepository(),
): Promise<boolean> {
  return repo.deleteEndpoint(workspaceId, webhookId);
}

function signOutboundPayload(
  rawBody: string,
  secret: string,
  timestampSec: number,
): string {
  const digest = createHmac("sha256", secret)
    .update(`${timestampSec}.${rawBody}`, "utf8")
    .digest("hex");
  return `t=${timestampSec},v1=${digest}`;
}

function isRetryableStatus(httpStatus: number | null): boolean {
  if (httpStatus === null) return true;
  return httpStatus === 429 || httpStatus >= 500;
}

function scheduleRetryTimer(
  workspaceId: string,
  deliveryId: string,
  delayMs: number,
  options: { fetchFn?: WebhookFetchFn; repo: StateFlowWebhookRepository },
): void {
  const timerKey = `${workspaceId}:${deliveryId}`;
  clearRetryTimer(timerKey);
  const timer = setTimeout(() => {
    pendingRetryTimers.delete(timerKey);
    void executeRetryDelivery(workspaceId, deliveryId, options).catch(() => {
      // Errors are persisted inside executeRetryDelivery; never reject unhandled timers.
    });
  }, delayMs);
  pendingRetryTimers.set(timerKey, timer);
}

async function performSingleAttempt(params: {
  deliveryId: string;
  endpoint: StoredWorkspaceWebhookEndpoint;
  envelope: WorkspaceWebhookEnvelope;
  attemptCount: number;
  maxAttempts: number;
  fetchFn?: WebhookFetchFn;
  repo: StateFlowWebhookRepository;
}): Promise<WebhookDeliveryRecord> {
  const { deliveryId, endpoint, envelope, attemptCount, maxAttempts, repo } =
    params;
  const startedAt = Date.now();
  const rawBody = JSON.stringify(envelope);
  const timestampSec = Math.floor(startedAt / 1000);
  const timeoutMs = getOutboundTimeoutMs();
  const activeFetch = params.fetchFn ?? testWebhookFetchOverride ?? fetch;

  let status: WebhookDeliveryStatus = "dead_letter";
  let httpStatus: number | null = null;
  let errorDetail: string | null = null;
  let nextRetryAt: string | null = null;

  const urlCheck = validateWebhookTargetUrl(endpoint.url);
  if (!urlCheck.ok) {
    errorDetail = urlCheck.reason;
  } else {
    const signature = signOutboundPayload(
      rawBody,
      endpoint.signingSecret,
      timestampSec,
    );
    try {
      const res = await activeFetch(endpoint.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "StateFlow-AI-Webhooks/1.0",
          "X-StateFlow-Event-Type": envelope.eventType,
          "X-StateFlow-Event-Id": envelope.id,
          "X-StateFlow-Workspace": endpoint.workspaceId,
          "X-StateFlow-Attempt": String(attemptCount),
          "X-StateFlow-Signature": signature,
        },
        body: rawBody,
        signal: AbortSignal.timeout(timeoutMs),
      });
      httpStatus = res.status;
      if (res.ok) {
        status = "delivered";
      } else {
        errorDetail = `Remote endpoint returned HTTP ${res.status}`;
      }
    } catch (err) {
      errorDetail =
        err instanceof Error ? err.message : "Webhook delivery failed";
    }
  }

  let delayToScheduleMs: number | null = null;
  if (status !== "delivered") {
    if (
      urlCheck.ok &&
      attemptCount < maxAttempts &&
      isRetryableStatus(httpStatus)
    ) {
      delayToScheduleMs = computeRetryDelayMs(attemptCount);
      status = "pending_retry";
      nextRetryAt = new Date(Date.now() + delayToScheduleMs).toISOString();
    } else {
      status = "dead_letter";
      nextRetryAt = null;
    }
  }

  const attemptedAt = new Date().toISOString();
  await repo.touchEndpointLastDelivery(
    endpoint.workspaceId,
    endpoint.id,
    attemptedAt,
  );

  const saved = await repo.upsertDelivery({
    deliveryId,
    workspaceId: endpoint.workspaceId,
    webhookId: endpoint.id,
    endpointLabel: endpoint.label,
    targetUrl: endpoint.url,
    eventId: envelope.id,
    eventType: envelope.eventType,
    status,
    attemptCount,
    maxAttempts,
    nextRetryAt,
    httpStatus,
    durationMs: Math.max(0, Date.now() - startedAt),
    errorDetail,
    payloadJson: envelope,
    attemptedAt,
  });

  if (delayToScheduleMs !== null) {
    scheduleRetryTimer(endpoint.workspaceId, deliveryId, delayToScheduleMs, {
      fetchFn: params.fetchFn,
      repo,
    });
  } else {
    clearRetryTimer(`${endpoint.workspaceId}:${deliveryId}`);
  }

  return saved;
}

async function executeRetryDelivery(
  workspaceId: string,
  deliveryId: string,
  options: { fetchFn?: WebhookFetchFn; repo?: StateFlowWebhookRepository } = {},
): Promise<WebhookDeliveryRecord | null> {
  const repo = options.repo ?? getStateFlowWebhookRepository();
  const existing = await repo.getDeliveryById(workspaceId, deliveryId);
  if (!existing || existing.status === "delivered" || !existing.payloadJson) {
    return existing;
  }
  const endpoint = await repo.getEndpoint(workspaceId, existing.webhookId);
  if (!endpoint) {
    return repo.upsertDelivery({
      ...existing,
      status: "dead_letter",
      nextRetryAt: null,
      errorDetail: "Webhook endpoint was deleted before retry completed.",
      attemptedAt: new Date().toISOString(),
    });
  }
  return performSingleAttempt({
    deliveryId: existing.deliveryId,
    endpoint,
    envelope: existing.payloadJson,
    attemptCount: existing.attemptCount + 1,
    maxAttempts: existing.maxAttempts,
    fetchFn: options.fetchFn,
    repo,
  });
}

export interface DispatchWebhookOptions {
  workspaceId: string;
  eventType: WorkspaceWebhookEventType;
  data: Record<string, unknown>;
  targetWebhookId?: string;
  deduplicateCooldownMs?: number;
  nowMs?: number;
  fetchFn?: WebhookFetchFn;
  repo?: StateFlowWebhookRepository;
}

/**
 * Dispatches a signed HMAC-SHA256 webhook event to matching active workspace subscriptions.
 * Runs bounded fail-open and schedules exponential backoff retries for transient failures.
 */
export async function dispatchWorkspaceWebhookEvent(
  options: DispatchWebhookOptions,
): Promise<WebhookDeliveryRecord[]> {
  const nowMs = options.nowMs ?? Date.now();
  const repo = options.repo ?? getStateFlowWebhookRepository();

  if (
    options.deduplicateCooldownMs &&
    options.deduplicateCooldownMs > 0 &&
    !options.targetWebhookId
  ) {
    const cooldownKey = `${options.workspaceId}:${options.eventType}`;
    const lastFiredAt = quotaCooldownByKey.get(cooldownKey);
    if (
      lastFiredAt !== undefined &&
      nowMs - lastFiredAt < options.deduplicateCooldownMs
    ) {
      return [];
    }
    quotaCooldownByKey.set(cooldownKey, nowMs);
  }

  const allEndpoints = await repo.listEndpoints(options.workspaceId);
  const endpoints = allEndpoints.filter((endpoint) => {
    if (options.targetWebhookId) {
      return endpoint.id === options.targetWebhookId;
    }
    return (
      endpoint.enabled && endpoint.subscribedEvents.includes(options.eventType)
    );
  });

  if (endpoints.length === 0) {
    return [];
  }

  const eventId = `whevt_${crypto.randomUUID().slice(0, 12)}`;
  const envelope: WorkspaceWebhookEnvelope = {
    id: eventId,
    eventType: options.eventType,
    workspaceId: options.workspaceId,
    timestamp: new Date(nowMs).toISOString(),
    data: options.data,
  };
  const { maxAttempts } = getOutboundWebhookRetryConfig();

  const settled = await Promise.allSettled(
    endpoints.map((endpoint) =>
      performSingleAttempt({
        deliveryId: `whdel_${crypto.randomUUID().slice(0, 10)}`,
        endpoint,
        envelope,
        attemptCount: 1,
        maxAttempts,
        fetchFn: options.fetchFn,
        repo,
      }),
    ),
  );

  return settled
    .filter(
      (item): item is PromiseFulfilledResult<WebhookDeliveryRecord> =>
        item.status === "fulfilled",
    )
    .map((item) => item.value);
}

/** Manually replays a single failed/dead-letter/pending webhook delivery immediately. */
export async function replayWebhookDelivery(params: {
  workspaceId: string;
  deliveryId: string;
  fetchFn?: WebhookFetchFn;
  repo?: StateFlowWebhookRepository;
}): Promise<
  | { ok: true; delivery: WebhookDeliveryRecord }
  | { ok: false; status: 404 | 422; detail: string }
> {
  const repo = params.repo ?? getStateFlowWebhookRepository();
  const existing = await repo.getDeliveryById(
    params.workspaceId,
    params.deliveryId,
  );
  if (!existing) {
    return {
      ok: false,
      status: 404,
      detail: `Delivery '${params.deliveryId}' was not found in workspace '${params.workspaceId}'.`,
    };
  }
  if (!existing.payloadJson) {
    return {
      ok: false,
      status: 422,
      detail: `Delivery '${params.deliveryId}' has no stored payload envelope to replay.`,
    };
  }

  const endpoint = await repo.getEndpoint(
    params.workspaceId,
    existing.webhookId,
  );
  if (!endpoint) {
    return {
      ok: false,
      status: 404,
      detail: `Target webhook subscription '${existing.webhookId}' no longer exists.`,
    };
  }

  const nextAttempt = existing.attemptCount + 1;
  const record = await performSingleAttempt({
    deliveryId: existing.deliveryId,
    endpoint,
    envelope: existing.payloadJson,
    attemptCount: nextAttempt,
    maxAttempts: Math.max(existing.maxAttempts, nextAttempt),
    fetchFn: params.fetchFn,
    repo,
  });

  return { ok: true, delivery: record };
}

/** Replays up to MAX_REPLAY_BATCH dead-letter or failed deliveries in a workspace. */
export async function replayAllDeadLetterDeliveries(params: {
  workspaceId: string;
  fetchFn?: WebhookFetchFn;
  repo?: StateFlowWebhookRepository;
  maxBatch?: number;
}): Promise<WebhookDeliveryRecord[]> {
  const repo = params.repo ?? getStateFlowWebhookRepository();
  const cap = Math.min(MAX_REPLAY_BATCH, Math.max(1, params.maxBatch ?? 20));
  const deliveries = await repo.listDeliveries(params.workspaceId);
  const targets = deliveries
    .filter((d) => d.status === "dead_letter" || d.status === "failed")
    .slice(0, cap);

  const replayed: WebhookDeliveryRecord[] = [];
  for (const target of targets) {
    const res = await replayWebhookDelivery({
      workspaceId: params.workspaceId,
      deliveryId: target.deliveryId,
      fetchFn: params.fetchFn,
      repo,
    });
    if (res.ok) {
      replayed.push(res.delivery);
    }
  }
  return replayed;
}

/** Sweeps persisted due `pending_retry` rows (useful after worker/server restart). */
export async function processDueWebhookRetries(
  params: {
    nowIso?: string;
    limit?: number;
    fetchFn?: WebhookFetchFn;
    repo?: StateFlowWebhookRepository;
  } = {},
): Promise<WebhookDeliveryRecord[]> {
  const repo = params.repo ?? getStateFlowWebhookRepository();
  const due = await repo.listDueRetryDeliveries(
    params.nowIso ?? new Date().toISOString(),
    params.limit ?? MAX_REPLAY_BATCH,
  );
  const results: WebhookDeliveryRecord[] = [];
  for (const row of due) {
    const updated = await executeRetryDelivery(
      row.workspaceId,
      row.deliveryId,
      {
        fetchFn: params.fetchFn,
        repo,
      },
    );
    if (updated) results.push(updated);
  }
  return results;
}
