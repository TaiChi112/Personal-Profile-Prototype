import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { NextRequest } from "next/server";
import { POST as replayWebhookPost } from "@/app/api/stateflow/webhooks/outbound/replay/route";
import { StrictDatabaseUnavailableError } from "@/app/lib/platform/resilientRepo";
import {
  type BillingReceipt,
  setStateFlowBillingUsageRepository,
  type UsageLedgerEntry,
} from "@/app/lib/stateflow/billingUsageRepository";
import { verifyStripeSignatureHeader } from "@/app/lib/stateflow/billingWebhook";
import { getStateFlowGovernanceRepository } from "@/app/lib/stateflow/governanceRepository";
import {
  computeRetryDelayMs,
  createWorkspaceWebhookEndpoint,
  dispatchWorkspaceWebhookEvent,
  listWebhookDeliveries,
  resetOutboundWebhooks,
  setOutboundWebhookFetchForTest,
} from "@/app/lib/stateflow/outboundWebhooks";
import {
  type PrismaBillingEventRow,
  type PrismaBillingUsageClientLike,
  type PrismaUsageLedgerRow,
  ResilientStateFlowBillingUsageRepository,
} from "@/app/lib/stateflow/prismaBillingUsageAdapter";
import {
  type PrismaWebhookClientLike,
  type PrismaWebhookDeliveryRow,
  type PrismaWebhookEndpointRow,
  ResilientStateFlowWebhookRepository,
} from "@/app/lib/stateflow/prismaWebhookAdapter";
import { setStateFlowSessionResolverForTest } from "@/app/lib/stateflow/sessionAuth";
import {
  decryptWebhookSecret,
  encryptWebhookSecret,
  setStateFlowWebhookRepository,
} from "@/app/lib/stateflow/webhookRepository";

function makeInMemoryPrismaBillingClient(): {
  client: PrismaBillingUsageClientLike;
  billingRows: PrismaBillingEventRow[];
  usageRows: PrismaUsageLedgerRow[];
} {
  const billingRows: PrismaBillingEventRow[] = [];
  const usageRows: PrismaUsageLedgerRow[] = [];
  const client: PrismaBillingUsageClientLike = {
    stateFlowBillingEvent: {
      async findUnique(args: unknown) {
        const where = (args as { where: { eventId: string } }).where;
        return billingRows.find((r) => r.eventId === where.eventId) ?? null;
      },
      async findMany(args: unknown) {
        const where = (args as { where?: { workspaceId?: string } }).where;
        return billingRows
          .filter(
            (r) => !where?.workspaceId || r.workspaceId === where.workspaceId,
          )
          .reverse();
      },
      async upsert(args: unknown) {
        const { where, create } = args as {
          where: { eventId: string };
          create: Omit<PrismaBillingEventRow, "id">;
        };
        const existing = billingRows.find((r) => r.eventId === where.eventId);
        if (existing) return existing;
        const row: PrismaBillingEventRow = {
          id: `be_${billingRows.length + 1}`,
          ...create,
        };
        billingRows.push(row);
        return row;
      },
    },
    stateFlowUsageLedgerEntry: {
      async create(args: unknown) {
        const { data } = args as { data: PrismaUsageLedgerRow };
        const row = { ...data };
        usageRows.push(row);
        return row;
      },
      async findMany(args: unknown) {
        const where = (args as { where?: { workspaceId?: string } }).where;
        return usageRows
          .filter(
            (r) => !where?.workspaceId || r.workspaceId === where.workspaceId,
          )
          .reverse();
      },
    },
  };
  return { client, billingRows, usageRows };
}

function makeInMemoryPrismaWebhookClient(): {
  client: PrismaWebhookClientLike;
  endpoints: PrismaWebhookEndpointRow[];
  deliveries: PrismaWebhookDeliveryRow[];
} {
  const endpoints: PrismaWebhookEndpointRow[] = [];
  const deliveries: PrismaWebhookDeliveryRow[] = [];
  const client: PrismaWebhookClientLike = {
    stateFlowWebhookEndpoint: {
      async findMany(args: unknown) {
        const where = (args as { where?: { workspaceId?: string } }).where;
        return endpoints.filter(
          (e) => !where?.workspaceId || e.workspaceId === where.workspaceId,
        );
      },
      async findFirst(args: unknown) {
        const where = (args as { where: { id: string; workspaceId: string } })
          .where;
        return (
          endpoints.find(
            (e) => e.id === where.id && e.workspaceId === where.workspaceId,
          ) ?? null
        );
      },
      async create(args: unknown) {
        const { data } = args as { data: PrismaWebhookEndpointRow };
        const row = { ...data };
        endpoints.unshift(row);
        return row;
      },
      async update(args: unknown) {
        const { where, data } = args as {
          where: { id: string };
          data: Partial<PrismaWebhookEndpointRow>;
        };
        const match = endpoints.find((e) => e.id === where.id);
        if (!match) throw new Error("Not found");
        Object.assign(match, data);
        return match;
      },
      async updateMany(args: unknown) {
        const { where, data } = args as {
          where: { id: string; workspaceId: string };
          data: Partial<PrismaWebhookEndpointRow>;
        };
        let count = 0;
        for (const item of endpoints) {
          if (item.id === where.id && item.workspaceId === where.workspaceId) {
            Object.assign(item, data);
            count += 1;
          }
        }
        return { count };
      },
      async deleteMany(args: unknown) {
        const { where } = args as {
          where: { id: string; workspaceId: string };
        };
        const before = endpoints.length;
        const remaining = endpoints.filter(
          (e) => !(e.id === where.id && e.workspaceId === where.workspaceId),
        );
        endpoints.splice(0, endpoints.length, ...remaining);
        return { count: before - remaining.length };
      },
    },
    stateFlowWebhookDelivery: {
      async upsert(args: unknown) {
        const { where, create, update } = args as {
          where: { deliveryId: string };
          create: PrismaWebhookDeliveryRow;
          update: Partial<PrismaWebhookDeliveryRow>;
        };
        const existing = deliveries.find(
          (d) => d.deliveryId === where.deliveryId,
        );
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const row = { ...create };
        deliveries.unshift(row);
        return row;
      },
      async findFirst(args: unknown) {
        const { where } = args as {
          where: { deliveryId: string; workspaceId: string };
        };
        return (
          deliveries.find(
            (d) =>
              d.deliveryId === where.deliveryId &&
              d.workspaceId === where.workspaceId,
          ) ?? null
        );
      },
      async findMany(args: unknown) {
        const { where } = (args ?? {}) as {
          where?: { workspaceId?: string; status?: string };
        };
        return deliveries.filter((d) => {
          if (where?.workspaceId && d.workspaceId !== where.workspaceId) {
            return false;
          }
          if (where?.status && d.status !== where.status) {
            return false;
          }
          return true;
        });
      },
    },
  };
  return { client, endpoints, deliveries };
}

describe("EPIC-052 Durable Prisma Billing/Webhook Persistence & Async Retries", () => {
  const prevMaxAttempts = process.env.STATEFLOW_WEBHOOK_MAX_ATTEMPTS;
  const prevRetryBase = process.env.STATEFLOW_WEBHOOK_RETRY_BASE_MS;
  const prevEnforceAuth = process.env.STATEFLOW_ENFORCE_AUTH;

  beforeEach(() => {
    setStateFlowBillingUsageRepository(null);
    setStateFlowWebhookRepository(null);
    setOutboundWebhookFetchForTest(null);
    setStateFlowSessionResolverForTest(null);
    resetOutboundWebhooks();
    getStateFlowGovernanceRepository().resetToSeedSync();
    process.env.STATEFLOW_ENFORCE_AUTH = "false";
    process.env.STATEFLOW_WEBHOOK_MAX_ATTEMPTS = "3";
    process.env.STATEFLOW_WEBHOOK_RETRY_BASE_MS = "10";
  });

  afterAll(() => {
    resetOutboundWebhooks();
    setOutboundWebhookFetchForTest(null);
    setStateFlowBillingUsageRepository(null);
    setStateFlowWebhookRepository(null);
    setStateFlowSessionResolverForTest(null);
    if (prevMaxAttempts === undefined) {
      delete process.env.STATEFLOW_WEBHOOK_MAX_ATTEMPTS;
    } else {
      process.env.STATEFLOW_WEBHOOK_MAX_ATTEMPTS = prevMaxAttempts;
    }
    if (prevRetryBase === undefined) {
      delete process.env.STATEFLOW_WEBHOOK_RETRY_BASE_MS;
    } else {
      process.env.STATEFLOW_WEBHOOK_RETRY_BASE_MS = prevRetryBase;
    }
    if (prevEnforceAuth === undefined) {
      delete process.env.STATEFLOW_ENFORCE_AUTH;
    } else {
      process.env.STATEFLOW_ENFORCE_AUTH = prevEnforceAuth;
    }
  });

  test("ResilientStateFlowBillingUsageRepository uses Prisma primary, supports fail-open timeout fallback, and enforces strict mode 503", async () => {
    const mock = makeInMemoryPrismaBillingClient();
    const repo = new ResilientStateFlowBillingUsageRepository({
      prismaClient: mock.client,
      hasDatabaseConnection: () => true,
      strictMode: false,
      timeoutMs: 100,
    });

    const receipt: BillingReceipt = {
      eventId: "evt_prisma_52_1",
      eventType: "checkout.session.completed",
      workspaceId: "default-workspace",
      previousTier: "COMMUNITY",
      appliedTier: "PRO",
      appliedQuotaPoints: 5000,
      resetApplied: true,
      amountUsdCents: 4900,
      currency: "usd",
      invoiceRef: "inv_52_1",
      verificationMode: "hmac_verified",
      processedAt: "2026-11-16T00:00:00.000Z",
    };

    await repo.recordBillingReceipt(receipt);
    expect(repo.getStorageMode()).toBe("prisma_postgres");
    expect(mock.billingRows).toHaveLength(1);
    expect(await repo.findBillingEventByEventId("evt_prisma_52_1")).toEqual(
      receipt,
    );

    const entry: UsageLedgerEntry = {
      id: "usage-52-1",
      workspaceId: "default-workspace",
      operation: "WORKFLOW_SAVE",
      costPoints: 15,
      detail: "Durable ledger check",
      remainingPoints: 4985,
      recordedAt: "2026-11-16T00:01:00.000Z",
    };
    await repo.appendUsageLedgerEntry(entry);
    expect(mock.usageRows).toHaveLength(1);
    expect(await repo.listUsageLedgerEntries("default-workspace")).toEqual([
      entry,
    ]);

    const hangingClient: PrismaBillingUsageClientLike = {
      stateFlowBillingEvent: {
        findUnique: () => new Promise(() => {}),
        findMany: () => new Promise(() => {}),
        upsert: () => new Promise(() => {}),
      },
      stateFlowUsageLedgerEntry: {
        create: () => new Promise(() => {}),
        findMany: () => new Promise(() => {}),
      },
    };

    const failOpenRepo = new ResilientStateFlowBillingUsageRepository({
      prismaClient: hangingClient,
      hasDatabaseConnection: () => true,
      strictMode: false,
      timeoutMs: 15,
    });
    const fallbackList =
      await failOpenRepo.listBillingReceipts("default-workspace");
    expect(fallbackList).toEqual([]);
    expect(failOpenRepo.getStorageMode()).toBe("memory_fallback");

    const strictRepo = new ResilientStateFlowBillingUsageRepository({
      prismaClient: hangingClient,
      hasDatabaseConnection: () => true,
      strictMode: true,
      timeoutMs: 15,
    });
    await expect(
      strictRepo.listBillingReceipts("default-workspace"),
    ).rejects.toBeInstanceOf(StrictDatabaseUnavailableError);
  });

  test("encryptWebhookSecret / decryptWebhookSecret protect secrets at rest in PrismaStateFlowWebhookRepository", async () => {
    const raw = "whsec_out_super_secret_token_value_123456";
    const encrypted = encryptWebhookSecret(raw);
    expect(encrypted.startsWith("v1:")).toBe(true);
    expect(encrypted).not.toContain(raw);
    expect(decryptWebhookSecret(encrypted)).toBe(raw);

    const mock = makeInMemoryPrismaWebhookClient();
    const webhookRepo = new ResilientStateFlowWebhookRepository({
      prismaClient: mock.client,
      hasDatabaseConnection: () => true,
      strictMode: false,
      timeoutMs: 200,
    });
    setStateFlowWebhookRepository(webhookRepo);

    const created = await createWorkspaceWebhookEndpoint({
      workspaceId: "default-workspace",
      label: "Prisma Encrypted Endpoint",
      url: "https://hooks.example.com/durable",
      subscribedEvents: ["workflow.saved"],
      secret: raw,
    });
    expect(created.ok).toBe(true);
    expect(mock.endpoints).toHaveLength(1);
    expect(mock.endpoints[0]?.encryptedSecret.startsWith("v1:")).toBe(true);
    expect(mock.endpoints[0]?.encryptedSecret).not.toContain(raw);

    let capturedSig = "";
    let capturedBody = "";
    setOutboundWebhookFetchForTest(async (_url, init) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      capturedSig = headers["X-StateFlow-Signature"] ?? "";
      capturedBody = String(init?.body ?? "");
      return new Response("ok", { status: 200 });
    });

    const delivered = await dispatchWorkspaceWebhookEvent({
      workspaceId: "default-workspace",
      eventType: "workflow.saved",
      data: { workflowId: "wf-durable-1" },
    });
    expect(delivered).toHaveLength(1);
    expect(delivered[0]?.status).toBe("delivered");
    expect(mock.deliveries).toHaveLength(1);

    const verified = verifyStripeSignatureHeader(
      capturedBody,
      capturedSig,
      raw,
    );
    expect(verified.ok).toBe(true);
  });

  test("bounded exponential backoff recovers transient 503, dead-letters exhausted 500s, and stops immediately on non-retryable 400", async () => {
    expect(computeRetryDelayMs(1, 500)).toBe(500);
    expect(computeRetryDelayMs(2, 500)).toBe(1000);
    expect(computeRetryDelayMs(10, 500)).toBe(30000);

    await createWorkspaceWebhookEndpoint({
      workspaceId: "default-workspace",
      label: "Transient Recovery Endpoint",
      url: "https://hooks.example.com/flaky",
      subscribedEvents: ["workflow.saved"],
    });

    let callNum = 0;
    setOutboundWebhookFetchForTest(async () => {
      callNum += 1;
      if (callNum === 1) {
        return new Response("unavailable", { status: 503 });
      }
      return new Response("accepted", { status: 202 });
    });

    const firstPass = await dispatchWorkspaceWebhookEvent({
      workspaceId: "default-workspace",
      eventType: "workflow.saved",
      data: { attemptCase: "flaky" },
    });
    expect(firstPass[0]?.status).toBe("pending_retry");
    expect(firstPass[0]?.attemptCount).toBe(1);
    expect(firstPass[0]?.nextRetryAt).not.toBeNull();

    // Wait briefly for 10ms scheduled retry to complete
    await new Promise((resolve) => setTimeout(resolve, 60));
    const afterRetry = await listWebhookDeliveries("default-workspace");
    expect(afterRetry[0]?.status).toBe("delivered");
    expect(afterRetry[0]?.attemptCount).toBe(2);
    expect(afterRetry[0]?.httpStatus).toBe(202);

    // Non-retryable 400 goes straight to dead_letter without wasting retries
    resetOutboundWebhooks();
    await createWorkspaceWebhookEndpoint({
      workspaceId: "default-workspace",
      label: "Client Error Endpoint",
      url: "https://hooks.example.com/bad-request",
      subscribedEvents: ["billing.fulfilled"],
    });
    let nonRetryCalls = 0;
    setOutboundWebhookFetchForTest(async () => {
      nonRetryCalls += 1;
      return new Response("bad schema", { status: 400 });
    });

    const badPass = await dispatchWorkspaceWebhookEvent({
      workspaceId: "default-workspace",
      eventType: "billing.fulfilled",
      data: { test: true },
    });
    expect(badPass[0]?.status).toBe("dead_letter");
    expect(badPass[0]?.attemptCount).toBe(1);
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(nonRetryCalls).toBe(1);
  });

  test("POST /api/stateflow/webhooks/outbound/replay enforces workspace:admin RBAC and replays dead-letter deliveries", async () => {
    process.env.STATEFLOW_WEBHOOK_MAX_ATTEMPTS = "2";
    await createWorkspaceWebhookEndpoint({
      workspaceId: "default-workspace",
      label: "DLQ Replay Target",
      url: "https://hooks.example.com/dlq",
      subscribedEvents: ["review.decided"],
    });

    let failMode = true;
    setOutboundWebhookFetchForTest(async () => {
      if (failMode) {
        return new Response("down", { status: 500 });
      }
      return new Response("recovered", { status: 200 });
    });

    const dispatched = await dispatchWorkspaceWebhookEvent({
      workspaceId: "default-workspace",
      eventType: "review.decided",
      data: { reviewToken: "rev_dlq_1" },
    });
    const deliveryId = dispatched[0]!.deliveryId;

    // Wait past attempt 1 (10ms) and attempt 2 -> enters dead_letter
    await new Promise((resolve) => setTimeout(resolve, 60));
    const dlqList = await listWebhookDeliveries("default-workspace");
    expect(dlqList[0]?.status).toBe("dead_letter");
    expect(dlqList[0]?.attemptCount).toBe(2);

    // Non-admin caller blocked with 403
    const forbidden = await replayWebhookPost(
      new NextRequest(
        "http://localhost:3000/api/stateflow/webhooks/outbound/replay",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-workspace-id": "default-workspace",
            "x-actor-role": "ARCHITECT",
          },
          body: JSON.stringify({
            action: "REPLAY_ONE",
            workspaceId: "default-workspace",
            deliveryId,
          }),
        },
      ),
    );
    expect(forbidden.status).toBe(403);

    // Downstream recovers -> ADMIN replay succeeds
    failMode = false;
    const replayRes = await replayWebhookPost(
      new NextRequest(
        "http://localhost:3000/api/stateflow/webhooks/outbound/replay",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-workspace-id": "default-workspace",
            "x-actor-role": "ADMIN",
          },
          body: JSON.stringify({
            action: "REPLAY_ONE",
            workspaceId: "default-workspace",
            deliveryId,
          }),
        },
      ),
    );
    expect(replayRes.status).toBe(200);
    const replayJson = (await replayRes.json()) as {
      ok: boolean;
      delivery: { status: string; attemptCount: number; httpStatus: number };
    };
    expect(replayJson.ok).toBe(true);
    expect(replayJson.delivery.status).toBe("delivered");
    expect(replayJson.delivery.attemptCount).toBe(3);
    expect(replayJson.delivery.httpStatus).toBe(200);
  });
});
