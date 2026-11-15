import { beforeEach, describe, expect, test } from "bun:test";
import { NextRequest } from "next/server";
import {
  POST as checkoutPost,
  GET as checkoutGet,
} from "@/app/api/stateflow/billing/checkout/route";
import { POST as webhookPost } from "@/app/api/stateflow/webhooks/billing/route";
import {
  computeStripeCompatibleSignature,
  resetBillingLedger,
  verifyStripeSignatureHeader,
} from "@/app/lib/stateflow/billingWebhook";
import { getStateFlowGovernanceRepository } from "@/app/lib/stateflow/governanceRepository";
import {
  listUsageLedgerEntries,
  resetUsageLedger,
} from "@/app/lib/stateflow/quotaMetering";
import { setStateFlowSessionResolverForTest } from "@/app/lib/stateflow/sessionAuth";

function buildWebhookRequest(
  rawBody: string,
  headers: Record<string, string> = {},
): NextRequest {
  return new NextRequest(
    "http://localhost:3000/api/stateflow/webhooks/billing",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...headers,
      },
      body: rawBody,
    },
  );
}

describe("EPIC-050 Production Billing Webhooks & Checkout Flow", () => {
  const prevSecret = process.env.STATEFLOW_BILLING_WEBHOOK_SECRET;
  const prevStrict = process.env.STATEFLOW_BILLING_STRICT_WEBHOOK;
  const prevStripeKey = process.env.STRIPE_SECRET_KEY;
  const prevEnforceAuth = process.env.STATEFLOW_ENFORCE_AUTH;

  beforeEach(() => {
    setStateFlowSessionResolverForTest(null);
    process.env.STATEFLOW_ENFORCE_AUTH = "false";
    delete process.env.STATEFLOW_BILLING_WEBHOOK_SECRET;
    delete process.env.STATEFLOW_BILLING_STRICT_WEBHOOK;
    delete process.env.STRIPE_SECRET_KEY;
    resetBillingLedger();
    resetUsageLedger();
    getStateFlowGovernanceRepository().resetToSeedSync();
  });

  test("verifies constant-time Stripe-compatible HMAC-SHA256 signatures and enforces 300s replay tolerance", () => {
    const secret = "whsec_test_stateflow_secret_123";
    const body = JSON.stringify({
      eventId: "evt_1",
      eventType: "invoice.paid",
    });
    const nowSec = 1_700_000_000;

    const validHeader = computeStripeCompatibleSignature(body, secret, nowSec);
    expect(
      verifyStripeSignatureHeader(body, validHeader, secret, 300, nowSec + 10),
    ).toEqual({ ok: true });

    // Expired timestamp > 300s must fail
    const staleRes = verifyStripeSignatureHeader(
      body,
      validHeader,
      secret,
      300,
      nowSec + 601,
    );
    expect(staleRes.ok).toBe(false);

    // Tampered body must fail digest check
    const tamperedRes = verifyStripeSignatureHeader(
      `${body} `,
      validHeader,
      secret,
      300,
      nowSec + 5,
    );
    expect(tamperedRes.ok).toBe(false);

    // Wrong secret must fail
    const wrongSecretRes = verifyStripeSignatureHeader(
      body,
      validHeader,
      "whsec_wrong",
      300,
      nowSec + 5,
    );
    expect(wrongSecretRes.ok).toBe(false);
  });

  test("enforces HMAC signature on POST /api/stateflow/webhooks/billing when STATEFLOW_BILLING_WEBHOOK_SECRET is configured", async () => {
    process.env.STATEFLOW_BILLING_WEBHOOK_SECRET = "whsec_prod_key_999";

    const stripeEnvelope = {
      id: "evt_stripe_checkout_1",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_live_100",
          amount_total: 29900,
          currency: "usd",
          client_reference_id: "default-workspace",
          metadata: {
            workspaceId: "default-workspace",
            targetTier: "ENTERPRISE",
            bonusPoints: "5000",
          },
        },
      },
    };
    const rawBody = JSON.stringify(stripeEnvelope);

    // 1. Unsigned request rejected with 401 RFC 7807
    const unsignedRes = await webhookPost(buildWebhookRequest(rawBody));
    expect(unsignedRes.status).toBe(401);

    // 2. Bad signature rejected with 401
    const badSigRes = await webhookPost(
      buildWebhookRequest(rawBody, {
        "Stripe-Signature": "t=1700000000,v1=deadbeef",
      }),
    );
    expect(badSigRes.status).toBe(401);

    // 3. Valid signature succeeds, upgrades tier, sets 25000 + 5000 = 30000 pts, and resets usedPoints
    const validSig = computeStripeCompatibleSignature(
      rawBody,
      "whsec_prod_key_999",
    );
    const okRes = await webhookPost(
      buildWebhookRequest(rawBody, { "Stripe-Signature": validSig }),
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("X-StateFlow-Billing-Mode")).toBe("hmac_verified");
    expect(okRes.headers.get("X-StateFlow-Billing-Replay")).toBe("false");
    expect(okRes.headers.get("X-StateFlow-Quota-Limit")).toBe("30000");
    expect(okRes.headers.get("X-StateFlow-Quota-Used")).toBe("0");

    const okJson = await okRes.json();
    expect(okJson.workspace.tier).toBe("ENTERPRISE");
    expect(okJson.workspace.quotaPoints).toBe(30000);
    expect(okJson.workspace.usedPoints).toBe(0);

    // 4. Duplicate eventId replay returns 200 idempotentReplay=true without double mutation
    const govRepo = getStateFlowGovernanceRepository();
    await govRepo.updateWorkspace({
      workspaceId: "default-workspace",
      usedPointsDelta: 120,
    });

    const replayRes = await webhookPost(
      buildWebhookRequest(rawBody, { "Stripe-Signature": validSig }),
    );
    expect(replayRes.status).toBe(200);
    expect(replayRes.headers.get("X-StateFlow-Billing-Replay")).toBe("true");
    const replayJson = await replayRes.json();
    expect(replayJson.idempotentReplay).toBe(true);
    expect(replayJson.workspace.usedPoints).toBe(120);
  });

  test("gates unsigned simulation cleanly and respects STATEFLOW_BILLING_STRICT_WEBHOOK=true", async () => {
    const payload = {
      eventId: "evt_sim_renewal_1",
      eventType: "invoice.paid",
      workspaceId: "default-workspace",
      simulated: true,
    };
    const rawBody = JSON.stringify(payload);

    // Without X-StateFlow-Billing-Mode: simulation header -> 401
    const unheadered = await webhookPost(buildWebhookRequest(rawBody));
    expect(unheadered.status).toBe(401);

    // Strict mode without secret -> 503
    process.env.STATEFLOW_BILLING_STRICT_WEBHOOK = "true";
    const strictBlocked = await webhookPost(
      buildWebhookRequest(rawBody, {
        "X-StateFlow-Billing-Mode": "simulation",
      }),
    );
    expect(strictBlocked.status).toBe(503);

    // Fail-open mode with both simulation header + flag -> 200 and resets usedPoints
    process.env.STATEFLOW_BILLING_STRICT_WEBHOOK = "false";
    const simOk = await webhookPost(
      buildWebhookRequest(rawBody, {
        "X-StateFlow-Billing-Mode": "simulation",
      }),
    );
    expect(simOk.status).toBe(200);
    expect(simOk.headers.get("X-StateFlow-Billing-Mode")).toBe(
      "sandbox_simulation",
    );
    const simJson = await simOk.json();
    expect(simJson.workspace.usedPoints).toBe(0);
    expect(simJson.receipt.resetApplied).toBe(true);
    expect(await listUsageLedgerEntries("default-workspace")).toEqual([]);
  });

  test("handles customer.subscription.deleted downgrade to COMMUNITY gracefully", async () => {
    const rawBody = JSON.stringify({
      eventId: "evt_cancel_sub_1",
      eventType: "customer.subscription.deleted",
      workspaceId: "ws-fintech-prod",
      simulated: true,
    });

    const cancelRes = await webhookPost(
      buildWebhookRequest(rawBody, {
        "X-StateFlow-Billing-Mode": "simulation",
      }),
    );
    expect(cancelRes.status).toBe(200);
    const json = await cancelRes.json();
    expect(json.workspace.tier).toBe("COMMUNITY");
    expect(json.workspace.quotaPoints).toBe(1000);
  });

  test("POST /api/stateflow/billing/checkout enforces workspace:admin RBAC and fulfills sandbox checkout", async () => {
    // Non-admin role (ARCHITECT) must be rejected with 403
    const forbiddenReq = new NextRequest(
      "http://localhost:3000/api/stateflow/billing/checkout",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": "default-workspace",
          "x-actor-role": "ARCHITECT",
        },
        body: JSON.stringify({
          workspaceId: "default-workspace",
          targetTier: "ENTERPRISE",
        }),
      },
    );
    const forbiddenRes = await checkoutPost(forbiddenReq);
    expect(forbiddenRes.status).toBe(403);

    // Admin executes sandbox checkout -> upgrades workspace and appends billing receipt
    const adminReq = new NextRequest(
      "http://localhost:3000/api/stateflow/billing/checkout",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": "default-workspace",
          "x-actor-role": "ADMIN",
        },
        body: JSON.stringify({
          workspaceId: "default-workspace",
          targetTier: "ENTERPRISE",
          bonusPoints: 1000,
          autoFulfillSandbox: true,
        }),
      },
    );
    const adminRes = await checkoutPost(adminReq);
    expect(adminRes.status).toBe(200);
    const adminJson = await adminRes.json();
    expect(adminJson.mode).toBe("sandbox_simulation");
    expect(adminJson.fulfilled).toBe(true);
    expect(adminJson.workspace.tier).toBe("ENTERPRISE");
    expect(adminJson.workspace.quotaPoints).toBe(26000);
    expect(adminJson.billingReceipts.length).toBe(1);

    // GET /api/stateflow/billing/checkout returns persisted session receipts & status
    const getReq = new NextRequest(
      "http://localhost:3000/api/stateflow/billing/checkout?workspaceId=default-workspace",
      {
        headers: {
          "x-workspace-id": "default-workspace",
          "x-actor-role": "AUDITOR",
        },
      },
    );
    const getRes = await checkoutGet(getReq);
    expect(getRes.status).toBe(200);
    const getJson = await getRes.json();
    expect(getJson.activeTier).toBe("ENTERPRISE");
    expect(getJson.billingReceipts.length).toBe(1);
    expect(getJson.billingStatus.strictWebhookMode).toBe(false);
  });

  // Restore env baseline cleanly at end of module evaluation
  test("restores process env configuration", () => {
    if (prevSecret === undefined)
      delete process.env.STATEFLOW_BILLING_WEBHOOK_SECRET;
    else process.env.STATEFLOW_BILLING_WEBHOOK_SECRET = prevSecret;
    if (prevStrict === undefined)
      delete process.env.STATEFLOW_BILLING_STRICT_WEBHOOK;
    else process.env.STATEFLOW_BILLING_STRICT_WEBHOOK = prevStrict;
    if (prevStripeKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prevStripeKey;
    if (prevEnforceAuth === undefined)
      delete process.env.STATEFLOW_ENFORCE_AUTH;
    else process.env.STATEFLOW_ENFORCE_AUTH = prevEnforceAuth;
    expect(true).toBe(true);
  });
});
