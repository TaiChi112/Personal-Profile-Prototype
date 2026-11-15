import { type NextRequest, NextResponse } from "next/server";
import { buildProblemResponse } from "@/app/lib/platform/problem";
import {
  getBillingCapabilityStatus,
  normalizeBillingPayload,
  processBillingWebhookEvent,
  verifyBillingWebhookRequest,
} from "@/app/lib/stateflow/billingWebhook";
import { buildStateFlowResponseHeaders } from "@/app/lib/stateflow/contracts";
import { getStateFlowGovernanceRepository } from "@/app/lib/stateflow/governanceRepository";
import { buildQuotaHeaders } from "@/app/lib/stateflow/quotaMetering";
import { runWithStrictDbGuard } from "@/app/lib/stateflow/sessionAuth";

const INSTANCE = "/api/stateflow/webhooks/billing";

export async function POST(request: NextRequest) {
  return runWithStrictDbGuard(INSTANCE, async () => {
    const repo = getStateFlowGovernanceRepository();
    const storageMode = repo.getStorageMode();
    const baseHeaders = buildStateFlowResponseHeaders(storageMode);

    let rawBody = "";
    try {
      rawBody = await request.text();
    } catch {
      return buildProblemResponse(
        {
          type: "https://stateflow.local/errors/invalid-json",
          title: "Unreadable Billing Webhook Request",
          status: 400,
          detail: "Failed to read raw webhook request payload.",
          instance: INSTANCE,
        },
        baseHeaders,
      );
    }

    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(rawBody);
    } catch {
      return buildProblemResponse(
        {
          type: "https://stateflow.local/errors/invalid-json",
          title: "Malformed Billing Webhook JSON",
          status: 400,
          detail: "Billing webhook request body is not valid JSON.",
          instance: INSTANCE,
        },
        baseHeaders,
      );
    }

    const authRes = verifyBillingWebhookRequest({
      rawBody,
      headers: request.headers,
      parsedBody,
    });
    if (!authRes.ok) {
      return buildProblemResponse(
        {
          type: authRes.type,
          title: authRes.title,
          status: authRes.status,
          detail: authRes.detail,
          instance: INSTANCE,
        },
        baseHeaders,
      );
    }

    const normalized = normalizeBillingPayload(parsedBody);
    if (!normalized.ok) {
      return buildProblemResponse(
        {
          type: "https://stateflow.local/errors/billing-event-invalid",
          title: "Invalid Billing Webhook Event",
          status: 422,
          detail: normalized.issueSummary,
          instance: INSTANCE,
        },
        {
          ...baseHeaders,
          "X-StateFlow-Billing-Mode": authRes.mode,
        },
      );
    }

    const result = await processBillingWebhookEvent(
      normalized.data,
      authRes.mode,
      repo,
    );

    if (!result.ok) {
      return buildProblemResponse(
        {
          type: "https://stateflow.local/errors/workspace-not-found",
          title: "Workspace Not Found",
          status: 404,
          detail: result.detail,
          instance: INSTANCE,
        },
        {
          ...baseHeaders,
          "X-StateFlow-Billing-Mode": authRes.mode,
        },
      );
    }

    return NextResponse.json(
      {
        ok: true,
        idempotentReplay: result.idempotentReplay,
        receipt: result.receipt,
        workspace: result.workspace,
        quota: result.quota,
        billingStatus: getBillingCapabilityStatus(),
      },
      {
        status: 200,
        headers: {
          ...baseHeaders,
          "X-StateFlow-Workspace": result.workspace.id,
          "X-StateFlow-Billing-Mode": authRes.mode,
          "X-StateFlow-Billing-Replay": result.idempotentReplay
            ? "true"
            : "false",
          ...buildQuotaHeaders(result.quota),
        },
      },
    );
  });
}
