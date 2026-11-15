import { type NextRequest, NextResponse } from "next/server";
import {
  buildProblemResponse,
  parseJsonWithSchema,
} from "@/app/lib/platform/problem";
import {
  BillingCheckoutRequestSchema,
  createBillingCheckoutSession,
} from "@/app/lib/stateflow/billingCheckout";
import {
  getBillingCapabilityStatus,
  listBillingReceipts,
} from "@/app/lib/stateflow/billingWebhook";
import { getStateFlowGovernanceRepository } from "@/app/lib/stateflow/governanceRepository";
import { buildQuotaHeaders } from "@/app/lib/stateflow/quotaMetering";
import {
  authorizeStateFlowRequest,
  buildVerifiedStateFlowHeaders,
  runWithStrictDbGuard,
} from "@/app/lib/stateflow/sessionAuth";
import {
  evaluateQuotaHeadroom,
  WORKSPACE_TIER_CATALOG,
} from "@/app/projects/(micro-apps)/stateflow-ai/engine/rbacEngine";

const INSTANCE = "/api/stateflow/billing/checkout";

export async function GET(request: NextRequest) {
  return runWithStrictDbGuard(INSTANCE, async () => {
    const requestedWs = request.nextUrl.searchParams.get("workspaceId");
    const authz = await authorizeStateFlowRequest(request, {
      instance: INSTANCE,
      permission: "workflow:read",
      workspaceIdOverride: requestedWs,
    });
    if (!authz.ok) return authz.response;

    const { tenant, meta } = authz;
    const repo = getStateFlowGovernanceRepository();
    const storageMode = repo.getStorageMode();
    const resolvedWsId = requestedWs ?? tenant.workspaceId;
    const workspace = await repo.getWorkspace(resolvedWsId);

    if (!workspace) {
      return buildProblemResponse(
        {
          type: "https://stateflow.local/errors/workspace-not-found",
          title: "Workspace Not Found",
          status: 404,
          detail: `Workspace '${resolvedWsId}' does not exist.`,
          instance: INSTANCE,
        },
        buildVerifiedStateFlowHeaders(storageMode, meta, resolvedWsId),
      );
    }

    const quota = evaluateQuotaHeadroom(workspace);
    return NextResponse.json(
      {
        workspaceId: workspace.id,
        activeTier: workspace.tier,
        billingStatus: getBillingCapabilityStatus(),
        tierCatalog: Object.values(WORKSPACE_TIER_CATALOG),
        billingReceipts: await listBillingReceipts(workspace.id),
      },
      {
        status: 200,
        headers: {
          ...buildVerifiedStateFlowHeaders(storageMode, meta, workspace.id),
          ...buildQuotaHeaders(quota),
        },
      },
    );
  });
}

export async function POST(request: NextRequest) {
  return runWithStrictDbGuard(INSTANCE, async () => {
    const authz = await authorizeStateFlowRequest(request, {
      instance: INSTANCE,
      permission: "workspace:admin",
    });
    if (!authz.ok) return authz.response;

    const { tenant, meta } = authz;
    const repo = getStateFlowGovernanceRepository();
    const storageMode = repo.getStorageMode();
    const headers = buildVerifiedStateFlowHeaders(
      storageMode,
      meta,
      tenant.workspaceId,
    );

    const parsed = await parseJsonWithSchema(
      request,
      BillingCheckoutRequestSchema,
      {
        instance: INSTANCE,
        invalidJsonType: "https://stateflow.local/errors/invalid-json",
        invalidPayloadType: "https://stateflow.local/errors/validation-failed",
        invalidPayloadTitle: "Invalid Billing Checkout Payload",
        headers,
      },
    );
    if (!parsed.ok) return parsed.response;

    const targetWorkspaceId = parsed.data.workspaceId ?? tenant.workspaceId;
    if (targetWorkspaceId !== tenant.workspaceId) {
      const targetAuthz = await authorizeStateFlowRequest(request, {
        instance: INSTANCE,
        permission: "workspace:admin",
        workspaceIdOverride: targetWorkspaceId,
      });
      if (!targetAuthz.ok) return targetAuthz.response;
    }

    const workspace = await repo.getWorkspace(targetWorkspaceId);
    if (!workspace) {
      return buildProblemResponse(
        {
          type: "https://stateflow.local/errors/workspace-not-found",
          title: "Workspace Not Found",
          status: 404,
          detail: `Workspace '${targetWorkspaceId}' does not exist.`,
          instance: INSTANCE,
        },
        headers,
      );
    }

    const checkout = await createBillingCheckoutSession(
      {
        ...parsed.data,
        workspaceId: targetWorkspaceId,
      },
      repo,
    );

    return NextResponse.json(
      {
        ...checkout,
        billingReceipts: await listBillingReceipts(targetWorkspaceId),
      },
      {
        status: 200,
        headers: {
          ...buildVerifiedStateFlowHeaders(
            storageMode,
            meta,
            targetWorkspaceId,
          ),
          ...(checkout.quota ? buildQuotaHeaders(checkout.quota) : {}),
        },
      },
    );
  });
}
