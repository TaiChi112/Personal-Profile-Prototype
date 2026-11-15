import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
  type BillingEventType,
  type BillingReceipt,
  type BillingVerificationMode,
  getStateFlowBillingUsageRepository,
  type StateFlowBillingUsageRepository,
} from "@/app/lib/stateflow/billingUsageRepository";
import {
  getStateFlowGovernanceRepository,
  type StateFlowGovernanceRepository,
  type UpdateWorkspaceInput,
} from "@/app/lib/stateflow/governanceRepository";
import { dispatchWorkspaceWebhookEvent } from "@/app/lib/stateflow/outboundWebhooks";
import { resetUsageLedger } from "@/app/lib/stateflow/quotaMetering";
import {
  evaluateQuotaHeadroom,
  type QuotaEvaluation,
  WORKSPACE_TIER_CATALOG,
  type WorkspaceTenant,
  type WorkspaceTier,
  WorkspaceTierSchema,
} from "@/app/projects/(micro-apps)/stateflow-ai/engine/rbacEngine";

export const DEFAULT_WEBHOOK_TOLERANCE_SECONDS = 300;

export const BillingEventTypeSchema = z.enum([
  "checkout.session.completed",
  "invoice.paid",
  "customer.subscription.updated",
  "customer.subscription.deleted",
]);
export type { BillingEventType, BillingReceipt, BillingVerificationMode };

export const NormalizedBillingEventSchema = z.object({
  eventId: z.string().trim().min(3).max(160),
  eventType: BillingEventTypeSchema,
  workspaceId: z.string().trim().min(1).max(120),
  targetTier: WorkspaceTierSchema.optional(),
  quotaPoints: z.number().int().min(100).max(1_000_000).optional(),
  bonusPoints: z.number().int().min(0).max(1_000_000).default(0),
  resetUsage: z.boolean().optional(),
  amountUsdCents: z.number().int().nonnegative().optional(),
  currency: z.string().trim().min(3).max(8).default("usd"),
  invoiceRef: z.string().trim().max(160).optional(),
  simulated: z.boolean().default(false),
});
export type NormalizedBillingEvent = z.infer<
  typeof NormalizedBillingEventSchema
>;

export interface BillingCapabilityStatus {
  webhookSecretConfigured: boolean;
  strictWebhookMode: boolean;
  stripeCheckoutConfigured: boolean;
}

/** Returns trimmed webhook HMAC secret if configured. */
export function getBillingWebhookSecret(): string | null {
  const secret = process.env.STATEFLOW_BILLING_WEBHOOK_SECRET?.trim();
  return secret ? secret : null;
}

/** Returns true when unsigned webhook simulations must fail closed. */
export function isStrictBillingWebhookMode(): boolean {
  return process.env.STATEFLOW_BILLING_STRICT_WEBHOOK === "true";
}

/** Returns non-secret billing configuration capability flags for UI & diagnostics. */
export function getBillingCapabilityStatus(): BillingCapabilityStatus {
  return {
    webhookSecretConfigured: Boolean(getBillingWebhookSecret()),
    strictWebhookMode: isStrictBillingWebhookMode(),
    stripeCheckoutConfigured: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
  };
}

/** Computes Stripe-compatible `t=<unix>,v1=<hmac_sha256_hex>` header string. */
export function computeStripeCompatibleSignature(
  rawBody: string,
  secret: string,
  timestampSec = Math.floor(Date.now() / 1000),
): string {
  const signedPayload = `${timestampSec}.${rawBody}`;
  const digest = createHmac("sha256", secret)
    .update(signedPayload, "utf8")
    .digest("hex");
  return `t=${timestampSec},v1=${digest}`;
}

export interface SignatureVerifyResult {
  ok: boolean;
  reason?: string;
}

/**
 * Verifies Stripe-compatible `t=<unix>,v1=<hex>` signature header in constant time
 * with bounded timestamp tolerance against replay attacks.
 */
export function verifyStripeSignatureHeader(
  rawBody: string,
  signatureHeader: string,
  secret: string,
  toleranceSec = DEFAULT_WEBHOOK_TOLERANCE_SECONDS,
  nowSec = Math.floor(Date.now() / 1000),
): SignatureVerifyResult {
  const parts = signatureHeader
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

  let timestamp: number | null = null;
  const v1Signatures: string[] = [];

  for (const part of parts) {
    const eqIdx = part.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key === "t") {
      const parsedTs = Number(val);
      if (Number.isFinite(parsedTs) && parsedTs > 0) {
        timestamp = parsedTs;
      }
    } else if (key === "v1" && val) {
      v1Signatures.push(val.toLowerCase());
    }
  }

  if (timestamp === null || v1Signatures.length === 0) {
    return {
      ok: false,
      reason: "Malformed Stripe-Signature header (missing t or v1).",
    };
  }

  if (Math.abs(nowSec - timestamp) > toleranceSec) {
    return {
      ok: false,
      reason: `Webhook timestamp outside ${toleranceSec}s tolerance window.`,
    };
  }

  const expectedHex = createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`, "utf8")
    .digest("hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");

  for (const candidate of v1Signatures) {
    if (!/^[0-9a-f]+$/i.test(candidate)) continue;
    const candidateBuf = Buffer.from(candidate, "hex");
    if (
      candidateBuf.length === expectedBuf.length &&
      timingSafeEqual(candidateBuf, expectedBuf)
    ) {
      return { ok: true };
    }
  }

  return {
    ok: false,
    reason: "Webhook HMAC-SHA256 signature digest mismatch.",
  };
}

export type WebhookAuthResult =
  | { ok: true; mode: BillingVerificationMode }
  | {
      ok: false;
      status: 401 | 503;
      type: string;
      title: string;
      detail: string;
    };

/**
 * Authorizes an incoming billing webhook request using Stripe-compatible HMAC-SHA256
 * when `STATEFLOW_BILLING_WEBHOOK_SECRET` is configured, or controlled sandbox simulation otherwise.
 */
export function verifyBillingWebhookRequest(options: {
  rawBody: string;
  headers: Pick<Headers, "get">;
  parsedBody: unknown;
  nowSec?: number;
}): WebhookAuthResult {
  const secret = getBillingWebhookSecret();
  const signatureHeader =
    options.headers.get("stripe-signature")?.trim() ||
    options.headers.get("x-stateflow-billing-signature")?.trim() ||
    "";

  if (secret) {
    if (!signatureHeader) {
      return {
        ok: false,
        status: 401,
        type: "https://stateflow.local/errors/billing-signature-invalid",
        title: "Missing Billing Webhook Signature",
        detail:
          "Stripe-Signature or X-StateFlow-Billing-Signature header is required.",
      };
    }
    const verified = verifyStripeSignatureHeader(
      options.rawBody,
      signatureHeader,
      secret,
      DEFAULT_WEBHOOK_TOLERANCE_SECONDS,
      options.nowSec,
    );
    if (!verified.ok) {
      return {
        ok: false,
        status: 401,
        type: "https://stateflow.local/errors/billing-signature-invalid",
        title: "Invalid Billing Webhook Signature",
        detail: verified.reason ?? "Signature verification failed.",
      };
    }
    return { ok: true, mode: "hmac_verified" };
  }

  if (isStrictBillingWebhookMode()) {
    return {
      ok: false,
      status: 503,
      type: "https://stateflow.local/errors/billing-webhook-unconfigured",
      title: "Billing Webhook Secret Unconfigured",
      detail:
        "STATEFLOW_BILLING_STRICT_WEBHOOK=true requires STATEFLOW_BILLING_WEBHOOK_SECRET to be set.",
    };
  }

  const modeHeader = options.headers
    .get("x-stateflow-billing-mode")
    ?.trim()
    .toLowerCase();
  const bodyObj =
    options.parsedBody && typeof options.parsedBody === "object"
      ? (options.parsedBody as Record<string, unknown>)
      : null;

  if (modeHeader === "simulation" && bodyObj?.simulated === true) {
    return { ok: true, mode: "sandbox_simulation" };
  }

  return {
    ok: false,
    status: 401,
    type: "https://stateflow.local/errors/billing-signature-invalid",
    title: "Unauthorized Unsigned Billing Webhook",
    detail:
      "Configure STATEFLOW_BILLING_WEBHOOK_SECRET or tag sandbox events with X-StateFlow-Billing-Mode: simulation and simulated: true.",
  };
}

function toOptionalInt(val: unknown): number | undefined {
  if (typeof val === "number" && Number.isFinite(val)) {
    return Math.trunc(val);
  }
  if (typeof val === "string" && val.trim() !== "") {
    const num = Number(val);
    if (Number.isFinite(num)) return Math.trunc(num);
  }
  return undefined;
}

function toOptionalBool(val: unknown): boolean | undefined {
  if (typeof val === "boolean") return val;
  if (val === "true") return true;
  if (val === "false") return false;
  return undefined;
}

/**
 * Normalizes both raw Stripe webhook JSON envelopes (`id`, `type`, `data.object`)
 * and canonical StateFlow billing event payloads into `NormalizedBillingEvent`.
 */
export function normalizeBillingPayload(
  raw: unknown,
):
  | { ok: true; data: NormalizedBillingEvent }
  | { ok: false; issueSummary: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, issueSummary: "Payload must be a JSON object." };
  }

  const record = raw as Record<string, unknown>;
  const dataObj =
    record.data &&
    typeof record.data === "object" &&
    (record.data as Record<string, unknown>).object &&
    typeof (record.data as Record<string, unknown>).object === "object"
      ? ((record.data as Record<string, unknown>).object as Record<
          string,
          unknown
        >)
      : null;

  const metadata =
    dataObj?.metadata && typeof dataObj.metadata === "object"
      ? (dataObj.metadata as Record<string, unknown>)
      : null;

  const candidate = {
    eventId: record.eventId ?? record.id,
    eventType: record.eventType ?? record.type,
    workspaceId:
      record.workspaceId ??
      metadata?.workspaceId ??
      dataObj?.client_reference_id,
    targetTier: record.targetTier ?? metadata?.targetTier ?? metadata?.tier,
    quotaPoints:
      toOptionalInt(record.quotaPoints) ?? toOptionalInt(metadata?.quotaPoints),
    bonusPoints:
      toOptionalInt(record.bonusPoints) ??
      toOptionalInt(metadata?.bonusPoints) ??
      0,
    resetUsage:
      toOptionalBool(record.resetUsage) ?? toOptionalBool(metadata?.resetUsage),
    amountUsdCents:
      toOptionalInt(record.amountUsdCents) ??
      toOptionalInt(dataObj?.amount_total) ??
      toOptionalInt(dataObj?.amount_paid),
    currency:
      typeof record.currency === "string"
        ? record.currency
        : typeof dataObj?.currency === "string"
          ? dataObj.currency
          : "usd",
    invoiceRef:
      typeof record.invoiceRef === "string"
        ? record.invoiceRef
        : typeof dataObj?.id === "string"
          ? dataObj.id
          : undefined,
    simulated: Boolean(record.simulated),
  };

  const parsed = NormalizedBillingEventSchema.safeParse(candidate);
  if (!parsed.success) {
    const summary = parsed.error.issues
      .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
      .join("; ");
    return { ok: false, issueSummary: summary };
  }

  return { ok: true, data: parsed.data };
}

/** Lists bounded billing receipts for a workspace, newest first. */
export async function listBillingReceipts(
  workspaceId: string,
  billingRepo: StateFlowBillingUsageRepository = getStateFlowBillingUsageRepository(),
): Promise<BillingReceipt[]> {
  return billingRepo.listBillingReceipts(workspaceId);
}

/** Clears billing deduplication & receipt fallback ledger (primarily for test isolation). */
export function resetBillingLedger(workspaceId?: string): void {
  getStateFlowBillingUsageRepository().resetBillingSync(workspaceId);
}

export type BillingProcessResult =
  | {
      ok: true;
      idempotentReplay: boolean;
      receipt: BillingReceipt;
      workspace: WorkspaceTenant;
      quota: QuotaEvaluation;
    }
  | {
      ok: false;
      notFound: true;
      detail: string;
    };

/**
 * Applies a verified billing webhook event idempotently against governance and billing repositories.
 */
export async function processBillingWebhookEvent(
  event: NormalizedBillingEvent,
  verificationMode: BillingVerificationMode,
  repo: StateFlowGovernanceRepository = getStateFlowGovernanceRepository(),
  billingRepo: StateFlowBillingUsageRepository = getStateFlowBillingUsageRepository(),
): Promise<BillingProcessResult> {
  const existingReceipt = await billingRepo.findBillingEventByEventId(
    event.eventId,
  );
  if (existingReceipt) {
    const existingWs = await repo.getWorkspace(existingReceipt.workspaceId);
    if (!existingWs) {
      return {
        ok: false,
        notFound: true,
        detail: `Workspace '${existingReceipt.workspaceId}' does not exist.`,
      };
    }
    return {
      ok: true,
      idempotentReplay: true,
      receipt: existingReceipt,
      workspace: existingWs,
      quota: evaluateQuotaHeadroom(existingWs),
    };
  }

  const workspace = await repo.getWorkspace(event.workspaceId);
  if (!workspace) {
    return {
      ok: false,
      notFound: true,
      detail: `Workspace '${event.workspaceId}' does not exist.`,
    };
  }

  let nextTier: WorkspaceTier = workspace.tier;
  let nextQuotaPoints = workspace.quotaPoints;
  let shouldResetUsage = false;

  switch (event.eventType) {
    case "checkout.session.completed": {
      nextTier = event.targetTier ?? workspace.tier;
      nextQuotaPoints =
        (event.quotaPoints ??
          WORKSPACE_TIER_CATALOG[nextTier].defaultQuotaPoints) +
        event.bonusPoints;
      shouldResetUsage = event.resetUsage !== false;
      break;
    }
    case "invoice.paid": {
      if (event.targetTier) {
        nextTier = event.targetTier;
      }
      if (event.quotaPoints !== undefined) {
        nextQuotaPoints = event.quotaPoints + event.bonusPoints;
      } else if (event.bonusPoints > 0) {
        nextQuotaPoints = workspace.quotaPoints + event.bonusPoints;
      }
      shouldResetUsage = event.resetUsage !== false;
      break;
    }
    case "customer.subscription.updated": {
      nextTier = event.targetTier ?? workspace.tier;
      nextQuotaPoints =
        (event.quotaPoints ??
          WORKSPACE_TIER_CATALOG[nextTier].defaultQuotaPoints) +
        event.bonusPoints;
      shouldResetUsage = event.resetUsage === true;
      break;
    }
    case "customer.subscription.deleted": {
      nextTier = "COMMUNITY";
      nextQuotaPoints = WORKSPACE_TIER_CATALOG.COMMUNITY.defaultQuotaPoints;
      shouldResetUsage = event.resetUsage === true;
      break;
    }
  }

  const updateInput: UpdateWorkspaceInput = {
    workspaceId: workspace.id,
    tier: nextTier,
    quotaPoints: nextQuotaPoints,
    usedPointsDelta: shouldResetUsage ? -workspace.usedPoints : undefined,
  };

  const updated = (await repo.updateWorkspace(updateInput)) ?? workspace;
  if (shouldResetUsage) {
    resetUsageLedger(workspace.id);
  }

  const receipt: BillingReceipt = {
    eventId: event.eventId,
    eventType: event.eventType,
    workspaceId: workspace.id,
    previousTier: workspace.tier,
    appliedTier: updated.tier,
    appliedQuotaPoints: updated.quotaPoints,
    resetApplied: shouldResetUsage,
    amountUsdCents: event.amountUsdCents,
    currency: event.currency,
    invoiceRef: event.invoiceRef,
    verificationMode,
    processedAt: new Date().toISOString(),
  };

  await billingRepo.recordBillingReceipt(receipt);

  await dispatchWorkspaceWebhookEvent({
    workspaceId: workspace.id,
    eventType: "billing.fulfilled",
    data: {
      eventId: event.eventId,
      billingEventType: event.eventType,
      previousTier: workspace.tier,
      appliedTier: updated.tier,
      appliedQuotaPoints: updated.quotaPoints,
      resetApplied: shouldResetUsage,
      verificationMode,
    },
  });

  return {
    ok: true,
    idempotentReplay: false,
    receipt,
    workspace: updated,
    quota: evaluateQuotaHeadroom(updated),
  };
}
