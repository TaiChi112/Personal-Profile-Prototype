import { z } from "zod";
import {
  type BillingReceipt,
  type NormalizedBillingEvent,
  processBillingWebhookEvent,
} from "@/app/lib/stateflow/billingWebhook";
import {
  getStateFlowGovernanceRepository,
  type StateFlowGovernanceRepository,
} from "@/app/lib/stateflow/governanceRepository";
import {
  type QuotaEvaluation,
  WORKSPACE_TIER_CATALOG,
  type WorkspaceTenant,
  type WorkspaceTier,
  WorkspaceTierSchema,
} from "@/app/projects/(micro-apps)/stateflow-ai/engine/rbacEngine";

export const BillingCheckoutRequestSchema = z.object({
  workspaceId: z.string().trim().min(1).max(120).optional(),
  targetTier: WorkspaceTierSchema,
  successUrl: z.string().url().optional(),
  cancelUrl: z.string().url().optional(),
  bonusPoints: z.number().int().min(0).max(500_000).default(0),
  autoFulfillSandbox: z.boolean().default(true),
  forceSimulation: z.boolean().default(false),
});
export type BillingCheckoutRequest = z.infer<
  typeof BillingCheckoutRequestSchema
>;

export interface BillingCheckoutResult {
  mode: "stripe_live" | "sandbox_simulation";
  sessionId: string;
  checkoutUrl: string | null;
  targetTier: WorkspaceTier;
  quotaPointsPreview: number;
  simulatedPayload?: NormalizedBillingEvent;
  fulfilled?: boolean;
  receipt?: BillingReceipt;
  workspace?: WorkspaceTenant;
  quota?: QuotaEvaluation;
  fallbackReason?: string;
}

function resolveStripePriceId(tier: WorkspaceTier): string | null {
  if (tier === "PRO") {
    return process.env.STRIPE_PRICE_PRO?.trim() || null;
  }
  if (tier === "ENTERPRISE") {
    return process.env.STRIPE_PRICE_ENTERPRISE?.trim() || null;
  }
  return null;
}

/**
 * Initiates a self-serve Stripe Checkout session when `STRIPE_SECRET_KEY` and tier price IDs
 * are configured, or safely builds + optionally fulfills a sandbox simulation checkout.
 */
export async function createBillingCheckoutSession(
  input: BillingCheckoutRequest & { workspaceId: string },
  repo: StateFlowGovernanceRepository = getStateFlowGovernanceRepository(),
): Promise<BillingCheckoutResult> {
  const tierSpec = WORKSPACE_TIER_CATALOG[input.targetTier];
  const quotaPointsPreview = tierSpec.defaultQuotaPoints + input.bonusPoints;
  const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
  const priceId = resolveStripePriceId(input.targetTier);

  let fallbackReason: string | undefined;

  if (!input.forceSimulation && stripeKey && priceId) {
    try {
      const form = new URLSearchParams({
        mode: "subscription",
        "line_items[0][price]": priceId,
        "line_items[0][quantity]": "1",
        client_reference_id: input.workspaceId,
        "metadata[workspaceId]": input.workspaceId,
        "metadata[targetTier]": input.targetTier,
        "metadata[bonusPoints]": String(input.bonusPoints),
        success_url:
          input.successUrl ??
          "http://localhost:3000/projects/stateflow-ai/ecommerce?billing=success",
        cancel_url:
          input.cancelUrl ??
          "http://localhost:3000/projects/stateflow-ai/ecommerce?billing=cancelled",
      });

      const response = await fetch(
        "https://api.stripe.com/v1/checkout/sessions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${stripeKey}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: form.toString(),
          signal: AbortSignal.timeout(4000),
        },
      );

      if (response.ok) {
        const stripeJson = (await response.json()) as {
          id?: string;
          url?: string;
        };
        if (stripeJson.id && stripeJson.url) {
          return {
            mode: "stripe_live",
            sessionId: stripeJson.id,
            checkoutUrl: stripeJson.url,
            targetTier: input.targetTier,
            quotaPointsPreview,
            fulfilled: false,
          };
        }
      }
      fallbackReason = `Stripe API returned HTTP ${response.status}`;
    } catch (err) {
      fallbackReason =
        err instanceof Error ? err.message : "Stripe checkout network error";
    }
  }

  const sessionId = `cs_sandbox_${crypto.randomUUID().slice(0, 12)}`;
  const eventId = `evt_sandbox_${crypto.randomUUID().slice(0, 12)}`;
  const amountUsdCents =
    input.targetTier === "ENTERPRISE"
      ? 29900
      : input.targetTier === "PRO"
        ? 7900
        : 0;

  const simulatedPayload: NormalizedBillingEvent = {
    eventId,
    eventType: "checkout.session.completed",
    workspaceId: input.workspaceId,
    targetTier: input.targetTier,
    bonusPoints: input.bonusPoints,
    resetUsage: true,
    amountUsdCents,
    currency: "usd",
    invoiceRef: sessionId,
    simulated: true,
  };

  if (input.autoFulfillSandbox) {
    const processed = await processBillingWebhookEvent(
      simulatedPayload,
      "sandbox_simulation",
      repo,
    );
    if (processed.ok) {
      return {
        mode: "sandbox_simulation",
        sessionId,
        checkoutUrl: null,
        targetTier: input.targetTier,
        quotaPointsPreview,
        simulatedPayload,
        fulfilled: true,
        receipt: processed.receipt,
        workspace: processed.workspace,
        quota: processed.quota,
        fallbackReason,
      };
    }
  }

  return {
    mode: "sandbox_simulation",
    sessionId,
    checkoutUrl: null,
    targetTier: input.targetTier,
    quotaPointsPreview,
    simulatedPayload,
    fulfilled: false,
    fallbackReason,
  };
}
