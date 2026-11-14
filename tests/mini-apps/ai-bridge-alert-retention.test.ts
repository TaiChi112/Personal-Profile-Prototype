import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import { POST as healthPost } from "@/app/api/health/ai-bridge/route";
import {
  AiBridgeAlertDispatcher,
  MemoryAlertTransport,
  WebhookAlertTransport,
  setBridgeAlertDispatcher,
} from "@/app/lib/ai/alertDispatcher";
import {
  MemoryBridgeArchiveRepository,
  setBridgeArchiveRepository,
} from "@/app/lib/ai/auditArchive";
import {
  resetAllBridgeCircuits,
  runWithCircuitGuard,
  waitForPendingBridgeAlertsAsync,
} from "@/app/lib/ai/bridgeRuntime";
import {
  MemoryBridgeStateStore,
  RedisBridgeStateStore,
  type RedisClientLike,
  setBridgeStateStore,
} from "@/app/lib/ai/stateStore";
import { runMaintenanceCli } from "@/scripts/maintenance/ai-bridge-maintenance";

const ENV_KEYS = [
  "AI_BRIDGE_ADMIN_TOKEN",
  "AI_BRIDGE_ENFORCE_ADMIN_GUARD",
  "AI_BRIDGE_DAILY_TOKEN_LIMIT",
  "AI_BRIDGE_DAILY_COST_USD_LIMIT",
  "AI_BRIDGE_ALERT_COOLDOWN_MS",
  "AI_BRIDGE_ALERT_WARNING_PCT",
  "AI_BRIDGE_AUDIT_RETENTION_DAYS",
] as const;

const savedEnv: Record<string, string | undefined> = {};

function createPostRequest(body: unknown, headers?: Record<string, string>) {
  return new NextRequest("http://localhost:3000/api/health/ai-bridge", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(headers ?? {}),
    },
    body: JSON.stringify(body),
  });
}

describe("EPIC-036 Proactive Alert Dispatcher & Cold Archive Retention", () => {
  let stateStore: MemoryBridgeStateStore;
  let archiveRepo: MemoryBridgeArchiveRepository;
  let memoryTransport: MemoryAlertTransport;
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    for (const key of ENV_KEYS) {
      savedEnv[key] = process.env[key];
      delete process.env[key];
    }
    originalFetch = globalThis.fetch;

    stateStore = new MemoryBridgeStateStore();
    archiveRepo = new MemoryBridgeArchiveRepository();
    memoryTransport = new MemoryAlertTransport({ channel: "webhook" });

    setBridgeStateStore(stateStore);
    setBridgeArchiveRepository(archiveRepo);
    setBridgeAlertDispatcher(
      new AiBridgeAlertDispatcher([memoryTransport], () => stateStore),
    );
    resetAllBridgeCircuits();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    setBridgeAlertDispatcher(null);
    setBridgeArchiveRepository(null);
    setBridgeStateStore(null);
    for (const key of ENV_KEYS) {
      if (savedEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = savedEnv[key];
      }
    }
  });

  it("scrubs PII, attaches HMAC signature on WebhookAlertTransport, and enforces anti-storm cooldown", async () => {
    const first = await new AiBridgeAlertDispatcher(
      [memoryTransport],
      () => stateStore,
    ).notify({
      alertType: "CIRCUIT_OPENED",
      severity: "CRITICAL",
      routeKey: "stateflow:intent",
      cooldownMs: 300_000,
      summary:
        "Alert for user john@example.com phone 081-234-5678 id 1234567890123",
    });
    expect(first.delivered).toBe(true);
    expect(first.suppressed).toBe(false);
    expect(memoryTransport.sentPayloads).toHaveLength(1);
    expect(memoryTransport.sentPayloads[0]?.summary).toContain(
      "[REDACTED_EMAIL]",
    );
    expect(memoryTransport.sentPayloads[0]?.summary).toContain(
      "[REDACTED_PHONE]",
    );
    expect(memoryTransport.sentPayloads[0]?.summary).toContain(
      "[REDACTED_THAI_ID]",
    );

    // Second alert inside 5m cooldown must be suppressed
    const suppressed = await new AiBridgeAlertDispatcher(
      [memoryTransport],
      () => stateStore,
    ).notify({
      alertType: "CIRCUIT_OPENED",
      severity: "CRITICAL",
      routeKey: "stateflow:intent",
      cooldownMs: 300_000,
      summary: "Duplicate alert inside cooldown",
    });
    expect(suppressed.delivered).toBe(false);
    expect(suppressed.suppressed).toBe(true);
    expect(memoryTransport.sentPayloads).toHaveLength(1);

    // Verify WebhookAlertTransport HMAC signature and fail-open behavior
    const capturedHeaders: Record<string, string> = {};
    let capturedBody = "";
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      capturedBody = String(init?.body ?? "");
      const h = (init?.headers ?? {}) as Record<string, string>;
      Object.assign(capturedHeaders, h);
      return new Response("ok", { status: 200 });
    }) as typeof globalThis.fetch;

    const signedDispatcher = new AiBridgeAlertDispatcher(
      [
        new WebhookAlertTransport(
          "https://hooks.example.test/ai",
          "top-secret",
        ),
      ],
      () => stateStore,
    );
    const signedRes = await signedDispatcher.notify({
      alertType: "TEST_ALERT",
      severity: "INFO",
      routeKey: "ALL",
      bypassCooldown: true,
      summary: "Signed check",
    });
    expect(signedRes.delivered).toBe(true);
    const expectedSig = createHmac("sha256", "top-secret")
      .update(capturedBody)
      .digest("hex");
    expect(capturedHeaders["x-ai-bridge-signature"]).toBe(
      `sha256=${expectedSig}`,
    );

    // Failing transport never throws to callers
    memoryTransport.setFailure("ECONNREFUSED webhook down");
    const failedRes = await new AiBridgeAlertDispatcher(
      [memoryTransport],
      () => stateStore,
    ).notify({
      alertType: "TEST_ALERT",
      severity: "INFO",
      routeKey: "ALL",
      bypassCooldown: true,
      summary: "Simulated webhook failure",
    });
    expect(failedRes.delivered).toBe(false);
    expect(failedRes.failedChannels).toEqual(["webhook"]);
  });

  it("coordinates Redis SET PX NX alert cooldowns and fails open to L1 memory", async () => {
    const kv = new Map<string, string>();
    let shouldFail = false;

    const mockRedis: RedisClientLike = {
      status: "ready",
      async get(key) {
        return kv.get(key) ?? null;
      },
      async set(key, value, _mode, _ttl, nxFlag) {
        if (shouldFail) throw new Error("Redis timeout");
        if (nxFlag === "NX" && kv.has(key)) return null;
        kv.set(key, value);
        return "OK";
      },
      async del() {
        return 0;
      },
      async lpush() {
        return 1;
      },
      async ltrim() {
        return "OK";
      },
      async lrange() {
        return [];
      },
      async llen() {
        return 0;
      },
    };

    const redisStore = new RedisBridgeStateStore(mockRedis);
    expect(
      await redisStore.acquireAlertCooldown("CIRCUIT_OPENED:pms", 60_000),
    ).toBe(true);
    expect(
      await redisStore.acquireAlertCooldown("CIRCUIT_OPENED:pms", 60_000),
    ).toBe(false);

    // Simulate Redis outage -> fail-open to L1 cooldown map cleanly
    shouldFail = true;
    expect(
      await redisStore.acquireAlertCooldown("BUDGET_EXCEEDED:ALL", 60_000),
    ).toBe(true);
    expect(
      await redisStore.acquireAlertCooldown("BUDGET_EXCEEDED:ALL", 60_000),
    ).toBe(false);
  });

  it("emits 80% BUDGET_WARNING once per UTC day before 100% BUDGET_EXCEEDED and CIRCUIT_OPENED", async () => {
    process.env.AI_BRIDGE_DAILY_TOKEN_LIMIT = "1000";
    process.env.AI_BRIDGE_DAILY_COST_USD_LIMIT = "10.0";
    process.env.AI_BRIDGE_ALERT_WARNING_PCT = "80";

    // Hit 850/1000 (85%) -> emits 1 BUDGET_WARNING
    await runWithCircuitGuard({
      routeKey: "stateflow:intent",
      hasKey: true,
      execute: async () => "ok-1",
      extractUsage: () => ({ promptTokens: 450, completionTokens: 400 }),
    });
    await waitForPendingBridgeAlertsAsync();

    // Hit 900/1000 (90%) -> suppressed same UTC day (max 1x/day)
    await runWithCircuitGuard({
      routeKey: "stateflow:intent",
      hasKey: true,
      execute: async () => "ok-2",
      extractUsage: () => ({ promptTokens: 25, completionTokens: 25 }),
    });
    await waitForPendingBridgeAlertsAsync();

    const warningPayloads = memoryTransport.sentPayloads.filter(
      (item) => item.alertType === "BUDGET_WARNING",
    );
    expect(warningPayloads).toHaveLength(1);
    expect(warningPayloads[0]?.severity).toBe("WARNING");

    // Cross 100% (1000/1000) and trigger next request -> emits BUDGET_EXCEEDED
    await runWithCircuitGuard({
      routeKey: "stateflow:intent",
      hasKey: true,
      execute: async () => "ok-3",
      extractUsage: () => ({ promptTokens: 50, completionTokens: 50 }),
    });
    const blocked = await runWithCircuitGuard({
      routeKey: "stateflow:intent",
      hasKey: true,
      execute: async () => "should-not-run",
    });
    await waitForPendingBridgeAlertsAsync();

    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.reason).toBe("BUDGET_EXCEEDED");
    }
    expect(
      memoryTransport.sentPayloads.some(
        (item) => item.alertType === "BUDGET_EXCEEDED",
      ),
    ).toBe(true);

    // Raise token cap or reset daily budget before testing circuit breaker open alert
    process.env.AI_BRIDGE_DAILY_TOKEN_LIMIT = "100000";

    // Trip circuit OPEN after 3 failures on another route -> emits CIRCUIT_OPENED
    for (let i = 0; i < 3; i += 1) {
      await runWithCircuitGuard({
        routeKey: "terminal:stream",
        hasKey: true,
        execute: async () => {
          throw new Error("Upstream 503");
        },
      });
    }
    await waitForPendingBridgeAlertsAsync();
    const circuitAlerts = memoryTransport.sentPayloads.filter(
      (item) => item.alertType === "CIRCUIT_OPENED",
    );
    expect(circuitAlerts).toHaveLength(1);
    expect(circuitAlerts[0]?.severity).toBe("CRITICAL");

    const auditEvents = await stateStore.listAuditEvents(50);
    expect(auditEvents.some((ev) => ev.eventType === "ALERT_DISPATCHED")).toBe(
      true,
    );
  });

  it("handles PRUNE_ARCHIVE and TEST_ALERT on consolidated POST /api/health/ai-bridge with role guard", async () => {
    process.env.AI_BRIDGE_ADMIN_TOKEN = "ops-secret-036";

    // Seed old and recent archived events
    await archiveRepo.archiveEvents([
      {
        id: "old-ev-1",
        timestamp: "2020-01-01T00:00:00.000Z",
        routeKey: "stateflow:intent",
        eventType: "REQUEST_COMPLETED",
        detail: "stale archive item",
      },
      {
        id: "fresh-ev-1",
        timestamp: new Date().toISOString(),
        routeKey: "stateflow:intent",
        eventType: "REQUEST_COMPLETED",
        detail: "fresh archive item",
      },
    ]);

    // Unauthorized request must get RFC 7807 403
    const unauthRes = await healthPost(
      createPostRequest({ action: "PRUNE_ARCHIVE", retentionDays: 30 }),
    );
    expect(unauthRes.status).toBe(403);

    // Invalid retentionDays must get RFC 7807 400
    const badBoundsRes = await healthPost(
      createPostRequest(
        { action: "PRUNE_ARCHIVE", retentionDays: 999 },
        { "x-ai-bridge-admin-token": "ops-secret-036" },
      ),
    );
    expect(badBoundsRes.status).toBe(400);

    // Valid PRUNE_ARCHIVE deletes only stale event
    const pruneRes = await healthPost(
      createPostRequest(
        { action: "PRUNE_ARCHIVE", retentionDays: 30 },
        { "x-ai-bridge-admin-token": "ops-secret-036" },
      ),
    );
    expect(pruneRes.status).toBe(200);
    const pruneBody = (await pruneRes.json()) as {
      ok: boolean;
      actionApplied: string;
      deletedCount: number;
      retentionDays: number;
      snapshot: { archive: { archivedEventCount: number } };
    };
    expect(pruneBody.ok).toBe(true);
    expect(pruneBody.actionApplied).toBe("PRUNE_ARCHIVE");
    expect(pruneBody.deletedCount).toBe(1);
    expect(pruneBody.retentionDays).toBe(30);

    // Valid TEST_ALERT delivers synthetic alert & returns summary
    const testAlertRes = await healthPost(
      createPostRequest(
        { action: "TEST_ALERT" },
        { "x-ai-bridge-admin-token": "ops-secret-036" },
      ),
    );
    expect(testAlertRes.status).toBe(200);
    const testAlertBody = (await testAlertRes.json()) as {
      ok: boolean;
      actionApplied: string;
      alertResult: { delivered: boolean; channels: string[] };
      snapshot: { alerting: { dispatchedCount: number; enabled: boolean } };
    };
    expect(testAlertBody.ok).toBe(true);
    expect(testAlertBody.actionApplied).toBe("TEST_ALERT");
    expect(testAlertBody.alertResult.delivered).toBe(true);
    expect(testAlertBody.snapshot.alerting.enabled).toBe(true);
    expect(testAlertBody.snapshot.alerting.dispatchedCount).toBe(1);
  });

  it("executes ai-bridge-maintenance CLI runner flags safely in memory/mock mode", async () => {
    await archiveRepo.archiveEvents([
      {
        id: "cli-old-1",
        timestamp: "2021-06-01T00:00:00.000Z",
        routeKey: "chat:assistant",
        eventType: "REQUEST_COMPLETED",
        detail: "old row",
      },
    ]);

    const report = await runMaintenanceCli([
      "--check",
      "--flush",
      "--prune",
      "--days=30",
      "--test-alert",
      "--summary",
    ]);

    expect(report.check?.persistenceDriver).toBe("memory");
    expect(report.check?.archiveDriver).toBe("memory");
    expect(typeof report.flushedCount).toBe("number");
    expect(report.pruned?.deletedCount).toBe(1);
    expect(report.pruned?.retentionDays).toBe(30);
    expect(report.testAlert?.delivered).toBe(true);
    expect(report.summary?.alertingEnabled).toBe(true);

    await expect(runMaintenanceCli(["--prune", "--days=999"])).rejects.toThrow(
      "Invalid --days value",
    );
  });
});
