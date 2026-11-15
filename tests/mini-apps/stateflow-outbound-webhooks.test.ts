import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { NextRequest } from "next/server";
import { POST as submitReviewDecision } from "@/app/api/stateflow/reviews/[reviewToken]/route";
import { POST as createReviewPackage } from "@/app/api/stateflow/reviews/route";
import { POST as billingWebhookPost } from "@/app/api/stateflow/webhooks/billing/route";
import {
  DELETE as outboundDelete,
  GET as outboundGet,
  POST as outboundPost,
} from "@/app/api/stateflow/webhooks/outbound/route";
import { POST as workflowsPost } from "@/app/api/stateflow/workflows/route";
import {
  resetBillingLedger,
  verifyStripeSignatureHeader,
} from "@/app/lib/stateflow/billingWebhook";
import { getStateFlowGovernanceRepository } from "@/app/lib/stateflow/governanceRepository";
import {
  createWorkspaceWebhookEndpoint,
  listWebhookDeliveries,
  resetOutboundWebhooks,
  setOutboundWebhookFetchForTest,
  validateWebhookTargetUrl,
} from "@/app/lib/stateflow/outboundWebhooks";
import { resetUsageLedger } from "@/app/lib/stateflow/quotaMetering";
import { setStateFlowSessionResolverForTest } from "@/app/lib/stateflow/sessionAuth";

interface CapturedWebhookCall {
  url: string;
  headers: Record<string, string>;
  body: string;
}

describe("EPIC-051 Outbound Signed Workspace Event Webhooks", () => {
  const prevEnforceAuth = process.env.STATEFLOW_ENFORCE_AUTH;
  const prevAllowPrivate = process.env.STATEFLOW_WEBHOOK_ALLOW_PRIVATE_NET;
  const prevQuotaHard = process.env.STATEFLOW_QUOTA_HARD_LIMIT;

  beforeEach(() => {
    setStateFlowSessionResolverForTest(null);
    process.env.STATEFLOW_ENFORCE_AUTH = "false";
    delete process.env.STATEFLOW_WEBHOOK_ALLOW_PRIVATE_NET;
    delete process.env.STATEFLOW_QUOTA_HARD_LIMIT;
    setOutboundWebhookFetchForTest(null);
    resetOutboundWebhooks();
    resetBillingLedger();
    resetUsageLedger();
    getStateFlowGovernanceRepository().resetToSeedSync();
  });

  afterAll(() => {
    setOutboundWebhookFetchForTest(null);
    setStateFlowSessionResolverForTest(null);
    resetOutboundWebhooks();
    resetBillingLedger();
    resetUsageLedger();
    getStateFlowGovernanceRepository().resetToSeedSync();
    if (prevEnforceAuth === undefined) {
      delete process.env.STATEFLOW_ENFORCE_AUTH;
    } else {
      process.env.STATEFLOW_ENFORCE_AUTH = prevEnforceAuth;
    }
    if (prevAllowPrivate === undefined)
      delete process.env.STATEFLOW_WEBHOOK_ALLOW_PRIVATE_NET;
    else process.env.STATEFLOW_WEBHOOK_ALLOW_PRIVATE_NET = prevAllowPrivate;
    if (prevQuotaHard === undefined)
      delete process.env.STATEFLOW_QUOTA_HARD_LIMIT;
    else process.env.STATEFLOW_QUOTA_HARD_LIMIT = prevQuotaHard;
  });

  test("SSRF guard blocks cloud metadata, embedded credentials, and private nets in production while allowing loopback in dev/test", () => {
    // Cloud metadata and URL credentials blocked unconditionally
    expect(
      validateWebhookTargetUrl("http://169.254.169.254/latest/meta-data", {
        allowPrivateNet: true,
      }).ok,
    ).toBe(false);
    expect(
      validateWebhookTargetUrl("https://user:pass@hooks.example.com/hook", {
        allowPrivateNet: true,
      }).ok,
    ).toBe(false);
    expect(validateWebhookTargetUrl("ftp://hooks.example.com/hook").ok).toBe(
      false,
    );

    // Production strict checks reject private IPs and plain HTTP
    expect(
      validateWebhookTargetUrl("http://hooks.example.com/hook", {
        allowPrivateNet: false,
      }).ok,
    ).toBe(false);
    expect(
      validateWebhookTargetUrl("https://10.0.0.15/internal", {
        allowPrivateNet: false,
      }).ok,
    ).toBe(false);
    expect(
      validateWebhookTargetUrl("https://192.168.1.5/internal", {
        allowPrivateNet: false,
      }).ok,
    ).toBe(false);
    expect(
      validateWebhookTargetUrl("https://localhost:3000/hook", {
        allowPrivateNet: false,
      }).ok,
    ).toBe(false);

    // Public HTTPS succeeds in production; loopback succeeds in dev/test
    expect(
      validateWebhookTargetUrl("https://hooks.slack.com/services/abc", {
        allowPrivateNet: false,
      }).ok,
    ).toBe(true);
    expect(
      validateWebhookTargetUrl("http://localhost:3000/api/stateflow/health", {
        nodeEnv: "test",
      }).ok,
    ).toBe(true);
  });

  test("enforces workspace:admin RBAC on CRUD/ping, masks secrets on GET, and signs TEST_PING with valid HMAC-SHA256", async () => {
    const captured: CapturedWebhookCall[] = [];
    setOutboundWebhookFetchForTest(async (url, init) => {
      captured.push({
        url,
        headers: (init?.headers ?? {}) as Record<string, string>,
        body: String(init?.body ?? ""),
      });
      return new Response(JSON.stringify({ received: true }), { status: 202 });
    });

    // Non-admin (ARCHITECT) blocked with 403 on CREATE
    const deniedRes = await outboundPost(
      new NextRequest("http://localhost:3000/api/stateflow/webhooks/outbound", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": "default-workspace",
          "x-actor-role": "ARCHITECT",
        },
        body: JSON.stringify({
          label: "Blocked Hook",
          url: "https://hooks.example.com/test",
          subscribedEvents: ["workflow.saved"],
        }),
      }),
    );
    expect(deniedRes.status).toBe(403);

    // Admin registers endpoint -> receives one-time signingSecret
    const createRes = await outboundPost(
      new NextRequest("http://localhost:3000/api/stateflow/webhooks/outbound", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": "default-workspace",
          "x-actor-role": "ADMIN",
        },
        body: JSON.stringify({
          label: "FinOps Slack Sink",
          url: "https://hooks.example.com/finops",
          subscribedEvents: ["workflow.saved", "billing.fulfilled"],
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    const createdJson = await createRes.json();
    const webhookId = createdJson.webhook.id as string;
    const oneTimeSecret = createdJson.signingSecret as string;
    expect(oneTimeSecret.startsWith("whsec_out_")).toBe(true);

    // GET masks signing secret
    const getRes = await outboundGet(
      new NextRequest(
        "http://localhost:3000/api/stateflow/webhooks/outbound?workspaceId=default-workspace",
        {
          headers: {
            "x-workspace-id": "default-workspace",
            "x-actor-role": "AUDITOR",
          },
        },
      ),
    );
    expect(getRes.status).toBe(200);
    const getJson = await getRes.json();
    expect(getJson.webhooks[0].signingSecret).toBeUndefined();
    expect(getJson.webhooks[0].secretPreview).toContain("...");

    // Admin sends TEST_PING -> captures HMAC signed request
    const pingRes = await outboundPost(
      new NextRequest("http://localhost:3000/api/stateflow/webhooks/outbound", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": "default-workspace",
          "x-actor-role": "ADMIN",
        },
        body: JSON.stringify({
          action: "TEST_PING",
          webhookId,
          eventType: "workflow.saved",
        }),
      }),
    );
    expect(pingRes.status).toBe(200);
    const pingJson = await pingRes.json();
    expect(pingJson.deliveries[0].status).toBe("delivered");
    expect(pingJson.deliveries[0].httpStatus).toBe(202);
    expect(captured.length).toBe(1);

    const sigHeader = captured[0]!.headers["X-StateFlow-Signature"]!;
    expect(
      verifyStripeSignatureHeader(captured[0]!.body, sigHeader, oneTimeSecret)
        .ok,
    ).toBe(true);

    // DELETE removes endpoint
    const delRes = await outboundDelete(
      new NextRequest(
        `http://localhost:3000/api/stateflow/webhooks/outbound?workspaceId=default-workspace&webhookId=${webhookId}`,
        {
          method: "DELETE",
          headers: {
            "x-workspace-id": "default-workspace",
            "x-actor-role": "ADMIN",
          },
        },
      ),
    );
    expect(delRes.status).toBe(200);
  });

  test("dispatches workflow.saved, review.decided, and billing.fulfilled lifecycle events and fails open on downstream 500", async () => {
    const deliveredEvents: string[] = [];
    let forceDownstreamFail = false;

    setOutboundWebhookFetchForTest(async (_url, init) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      deliveredEvents.push(headers["X-StateFlow-Event-Type"] ?? "");
      if (forceDownstreamFail) {
        return new Response("down", { status: 500 });
      }
      return new Response("ok", { status: 200 });
    });

    await createWorkspaceWebhookEndpoint({
      workspaceId: "default-workspace",
      label: "All Lifecycle Sink",
      url: "https://hooks.example.com/lifecycle",
      subscribedEvents: [
        "workflow.saved",
        "review.decided",
        "billing.fulfilled",
      ],
    });

    // 1. Trigger workflow.saved via POST /api/stateflow/workflows (simulate downstream 500 -> must fail-open!)
    forceDownstreamFail = true;
    const wfRes = await workflowsPost(
      new NextRequest("http://localhost:3000/api/stateflow/workflows", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": "default-workspace",
          "x-actor-role": "ARCHITECT",
          "Idempotency-Key": "idem-wh-1",
        },
        body: JSON.stringify({
          workspaceId: "default-workspace",
          presetId: "ecommerce",
          title: "Webhook Trigger Flow",
          nodes: [
            {
              id: "start",
              label: "Start",
              sub: "Init",
              x: 100,
              y: 100,
              traffic: "100%",
            },
            {
              id: "done",
              label: "Done",
              sub: "Complete",
              x: 300,
              y: 100,
              traffic: "100%",
            },
          ],
          edges: [
            {
              id: "e1",
              from: "start",
              to: "done",
              label: "finish",
              type: "forward",
              prob: "100%",
            },
          ],
        }),
      }),
    );
    expect(wfRes.status).toBe(201);
    const wfJson = await wfRes.json();

    // Downstream failure is queued for bounded retry and did not fail workflow creation
    const afterWfDeliveries = await listWebhookDeliveries("default-workspace");
    expect(afterWfDeliveries[0]?.status).toBe("pending_retry");
    expect(afterWfDeliveries[0]?.httpStatus).toBe(500);

    // 2. Trigger review.decided via review creation + SUBMIT_DECISION
    forceDownstreamFail = false;
    const revCreateRes = await createReviewPackage(
      new NextRequest("http://localhost:3000/api/stateflow/reviews", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": "default-workspace",
          "x-actor-role": "PRESALES",
        },
        body: JSON.stringify({
          workspaceId: "default-workspace",
          workflowId: wfJson.workflow.id,
          presetId: "ecommerce",
          creatorName: "Presales PM",
          baseline: {
            baselineId: "base-1",
            workflowId: wfJson.workflow.id,
            presetId: "ecommerce",
            capturedAt: "2026-11-15T00:00:00.000Z",
            capturedBy: "Presales PM",
            versionLabel: "v1.0",
            nodes: wfJson.workflow.nodes,
            edges: wfJson.workflow.edges,
            metrics: {
              stateCount: wfJson.workflow.nodes.length,
              transitionCount: wfJson.workflow.edges.length,
              cyclomaticComplexity: 1,
              estimatedTestPaths: 1,
              points: 70,
              costThb: 50000,
            },
          },
          changeOrder: {
            id: "co-5001",
            changeOrderNumber: "CO-5001",
            title: "Webhook Verification Gate",
            businessJustification: "Webhook verification",
            requestedBy: "Presales PM",
            requestedAt: "2026-11-15T00:05:00.000Z",
            status: "PENDING_CLIENT_APPROVAL",
            addedNodeIds: [],
            removedNodeIds: [],
            addedEdgeIds: [],
            removedEdgeIds: [],
            deltaPoints: 0,
            deltaCostThb: 0,
            estimatedTestPathsDelta: 0,
          },
          proposedNodes: wfJson.workflow.nodes,
          proposedEdges: wfJson.workflow.edges,
        }),
      }),
    );
    expect(revCreateRes.status).toBe(201);
    const revJson = await revCreateRes.json();
    const reviewToken = revJson.package.reviewToken as string;

    const decisionRes = await submitReviewDecision(
      new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${reviewToken}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "SUBMIT_DECISION",
            decision: "APPROVED",
            signerName: "Client Sponsor",
            comment: "Approved",
          }),
        },
      ),
      { params: Promise.resolve({ reviewToken }) },
    );
    expect(decisionRes.status).toBe(200);

    // 3. Trigger billing.fulfilled via billing webhook
    const billRes = await billingWebhookPost(
      new NextRequest("http://localhost:3000/api/stateflow/webhooks/billing", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-StateFlow-Billing-Mode": "simulation",
        },
        body: JSON.stringify({
          eventId: "evt_out_wh_1",
          eventType: "checkout.session.completed",
          workspaceId: "default-workspace",
          targetTier: "ENTERPRISE",
          simulated: true,
        }),
      }),
    );
    expect(billRes.status).toBe(200);

    expect(deliveredEvents).toEqual([
      "workflow.saved",
      "review.decided",
      "billing.fulfilled",
    ]);
  });

  test("dispatches quota.soft_warning once inside 60s cooldown and quota.exceeded when quota hits 100%", async () => {
    const quotaEvents: string[] = [];
    setOutboundWebhookFetchForTest(async (_url, init) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      quotaEvents.push(headers["X-StateFlow-Event-Type"] ?? "");
      return new Response("ok", { status: 200 });
    });

    await createWorkspaceWebhookEndpoint({
      workspaceId: "default-workspace",
      label: "Quota Monitor",
      url: "https://hooks.example.com/quota",
      subscribedEvents: ["quota.soft_warning", "quota.exceeded"],
    });

    const govRepo = getStateFlowGovernanceRepository();
    // default-workspace starts at 840 usedPoints; ceiling 1050 puts +15 save at 855/1050 (81.4% = soft_warning)
    await govRepo.updateWorkspace({
      workspaceId: "default-workspace",
      quotaPoints: 1050,
    });

    const buildSaveReq = (idemKey: string) =>
      new NextRequest("http://localhost:3000/api/stateflow/workflows", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": "default-workspace",
          "x-actor-role": "ARCHITECT",
          "Idempotency-Key": idemKey,
        },
        body: JSON.stringify({
          workspaceId: "default-workspace",
          presetId: "ecommerce",
          title: `Save ${idemKey}`,
          nodes: [
            {
              id: "start",
              label: "Start",
              sub: "Init",
              x: 100,
              y: 100,
              traffic: "100%",
            },
          ],
          edges: [],
        }),
      });

    // First save above 80% triggers quota.soft_warning; second inside 60s cooldown deduplicated
    expect((await workflowsPost(buildSaveReq("k1"))).status).toBe(201);
    expect((await workflowsPost(buildSaveReq("k2"))).status).toBe(201);
    expect(quotaEvents).toEqual(["quota.soft_warning"]);

    // Lower ceiling below current usage to trigger quota.exceeded 429
    await govRepo.updateWorkspace({
      workspaceId: "default-workspace",
      quotaPoints: 875,
    });
    expect((await workflowsPost(buildSaveReq("k3"))).status).toBe(429);
    expect(quotaEvents).toEqual(["quota.soft_warning", "quota.exceeded"]);
  });
});
