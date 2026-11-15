"use client";

import type React from "react";
import { useState } from "react";
import { Badge, Button, Card } from "@/app/components/primitives";
import type {
  BillingCapabilityStatus,
  BillingReceipt,
} from "@/app/lib/stateflow/billingWebhook";
import type { EnterpriseRole, WorkspaceTier } from "../engine/rbacEngine";
import type { StateFlowToastItem } from "../engine/types";

interface GovernanceBillingPanelProps {
  workspaceId: string;
  activeTier: WorkspaceTier;
  activeRole: EnterpriseRole;
  isAdmin: boolean;
  billingStatus?: BillingCapabilityStatus;
  billingReceipts: BillingReceipt[];
  onCompleted: () => Promise<void>;
  onError: (message: string | null) => void;
  pushToast: (toast: Omit<StateFlowToastItem, "id" | "createdAt">) => void;
}

/** Billing checkout initiation, sandbox webhook fulfillment, and receipt audit log panel. */
export const GovernanceBillingPanel: React.FC<GovernanceBillingPanelProps> = ({
  workspaceId,
  activeTier,
  activeRole,
  isAdmin,
  billingStatus,
  billingReceipts,
  onCompleted,
  onError,
  pushToast,
}) => {
  const [submittingTier, setSubmittingTier] = useState<WorkspaceTier | null>(
    null,
  );
  const [externalCheckoutUrl, setExternalCheckoutUrl] = useState<string | null>(
    null,
  );

  const handleCheckout = async (targetTier: WorkspaceTier) => {
    setSubmittingTier(targetTier);
    setExternalCheckoutUrl(null);
    onError(null);
    try {
      const res = await fetch("/api/stateflow/billing/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": workspaceId,
          "x-actor-role": activeRole,
        },
        body: JSON.stringify({
          workspaceId,
          targetTier,
          autoFulfillSandbox: true,
        }),
      });
      if (!res.ok) {
        const problem = (await res.json().catch(() => ({}))) as {
          detail?: string;
        };
        throw new Error(
          problem.detail ?? `Billing checkout HTTP ${res.status}`,
        );
      }
      const data = (await res.json()) as {
        mode: "stripe_live" | "sandbox_simulation";
        checkoutUrl?: string | null;
        fulfilled?: boolean;
        receipt?: BillingReceipt;
      };
      if (data.checkoutUrl) {
        setExternalCheckoutUrl(data.checkoutUrl);
        pushToast({
          tone: "info",
          title: "Stripe Checkout Session Created",
          detail: `Complete payment via Stripe for ${targetTier} tier.`,
        });
      } else {
        pushToast({
          tone: "success",
          title: "Billing Webhook Fulfilled",
          detail: `Simulated checkout.session.completed upgraded ${workspaceId} to ${targetTier}.`,
        });
      }
      await onCompleted();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Billing checkout failed");
    } finally {
      setSubmittingTier(null);
    }
  };

  const modeLabel = billingStatus?.stripeCheckoutConfigured
    ? "Stripe Live + HMAC Webhook"
    : billingStatus?.webhookSecretConfigured
      ? "HMAC-SHA256 Verified Webhook"
      : billingStatus?.strictWebhookMode
        ? "Strict Webhook (Secret Unset)"
        : "Sandbox Webhook Simulator";

  return (
    <Card
      tone="elevated"
      className="space-y-3"
      data-testid="governance-billing-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-bold text-white">
            Billing Webhooks & Tier Checkout
          </h4>
          <p className="text-[11px] text-slate-400">
            Idempotent subscription fulfillment via
            /api/stateflow/webhooks/billing
          </p>
        </div>
        <Badge
          variant={
            billingStatus?.webhookSecretConfigured ||
            billingStatus?.stripeCheckoutConfigured
              ? "success"
              : "info"
          }
          data-testid="billing-mode-badge"
        >
          {modeLabel}
        </Badge>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="xs"
          variant={activeTier === "PRO" ? "secondary" : "primary"}
          disabled={!isAdmin || submittingTier !== null}
          data-testid="billing-checkout-pro-btn"
          onClick={() => void handleCheckout("PRO")}
        >
          {submittingTier === "PRO"
            ? "Processing PRO..."
            : "Checkout / Renew PRO ($79/mo)"}
        </Button>
        <Button
          size="xs"
          variant={activeTier === "ENTERPRISE" ? "secondary" : "outline"}
          disabled={!isAdmin || submittingTier !== null}
          data-testid="billing-checkout-enterprise-btn"
          onClick={() => void handleCheckout("ENTERPRISE")}
        >
          {submittingTier === "ENTERPRISE"
            ? "Processing ENTERPRISE..."
            : "Checkout ENTERPRISE (25k pts)"}
        </Button>
        {externalCheckoutUrl ? (
          <a
            href={externalCheckoutUrl}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-cyan-500/40 bg-cyan-950/50 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-900/50"
          >
            Open Stripe Checkout
          </a>
        ) : null}
      </div>

      <div className="pt-2 border-t border-slate-800 space-y-1.5">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          Recent Billing & Invoice Webhook Receipts
        </div>
        {billingReceipts.length === 0 ? (
          <p
            className="text-[11px] text-slate-500"
            data-testid="billing-receipts-empty"
          >
            No billing webhook events recorded in the current session yet.
          </p>
        ) : (
          <div
            className="max-h-28 overflow-y-auto space-y-1 text-[11px] font-mono text-slate-300"
            data-testid="billing-receipts-list"
          >
            {billingReceipts.slice(0, 6).map((receipt) => (
              <div
                key={receipt.eventId}
                className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/60 px-2 py-1 rounded border border-slate-800/80"
              >
                <span className="truncate">
                  {receipt.eventType} {"->"} {receipt.appliedTier} (
                  {receipt.appliedQuotaPoints.toLocaleString()} pts)
                </span>
                <span className="text-emerald-300 shrink-0">
                  {receipt.verificationMode} | {receipt.eventId}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
};
