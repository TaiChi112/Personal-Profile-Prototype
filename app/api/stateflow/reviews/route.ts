import {
  buildStateFlowProblem,
  CreateReviewPackageSchema,
  validateGraphReferences,
} from "@/app/lib/stateflow/contracts";
import { checkAndMeterWorkspaceQuota } from "@/app/lib/stateflow/quotaMetering";
import { getStateFlowReviewRepository } from "@/app/lib/stateflow/reviewRepository";
import {
  authorizeStateFlowRequest,
  buildVerifiedStateFlowHeaders,
  handleStrictDbProblem,
} from "@/app/lib/stateflow/sessionAuth";
import { METERED_OPERATION_COSTS } from "@/app/projects/(micro-apps)/stateflow-ai/engine/rbacEngine";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  const authz = await authorizeStateFlowRequest(request, {
    instance: "/api/stateflow/reviews",
    permission: "co:draft",
  });
  if (!authz.ok) return authz.response;

  const { tenant, meta } = authz;
  let bodyText = "";
  try {
    bodyText = await request.text();
  } catch {
    return buildStateFlowProblem({
      type: "https://stateflow.local/errors/invalid-json",
      title: "Malformed JSON Payload",
      status: 400,
      detail: "Unable to read request payload.",
      instance: "/api/stateflow/reviews",
    });
  }

  let json: unknown;
  try {
    json = JSON.parse(bodyText);
  } catch {
    return buildStateFlowProblem({
      type: "https://stateflow.local/errors/invalid-json",
      title: "Malformed JSON Payload",
      status: 400,
      detail: "Request body is not valid JSON.",
      instance: "/api/stateflow/reviews",
    });
  }

  const parsed = CreateReviewPackageSchema.safeParse(json);
  if (!parsed.success) {
    return buildStateFlowProblem({
      type: "https://stateflow.local/errors/invalid-review-payload",
      title: "Invalid Review Package Payload",
      status: 400,
      detail: "The provided review package payload failed schema validation.",
      instance: "/api/stateflow/reviews",
      issues: parsed.error.issues,
    });
  }

  const graphError = validateGraphReferences(
    parsed.data.proposedNodes,
    parsed.data.proposedEdges,
  );
  if (graphError) {
    return buildStateFlowProblem({
      type: "https://stateflow.local/errors/invalid-edge-reference",
      title: "Broken State Edge Reference",
      status: 400,
      detail: graphError,
      instance: "/api/stateflow/reviews",
    });
  }

  const hasExplicitBodyWs =
    Boolean(json && typeof json === "object" && "workspaceId" in json) &&
    typeof (json as { workspaceId?: unknown }).workspaceId === "string";
  const targetWorkspaceId = hasExplicitBodyWs
    ? parsed.data.workspaceId
    : tenant.workspaceId;

  if (
    hasExplicitBodyWs &&
    request.headers.get("x-workspace-id") &&
    targetWorkspaceId !== tenant.workspaceId
  ) {
    return buildStateFlowProblem({
      type: "https://stateflow.local/errors/cross-tenant-denied",
      title: "Cross-Tenant Review Creation Denied",
      status: 403,
      detail: `Header workspace '${tenant.workspaceId}' cannot create reviews inside '${targetWorkspaceId}'.`,
      instance: "/api/stateflow/reviews",
    });
  }

  let effectiveMeta = meta;
  if (targetWorkspaceId !== tenant.workspaceId) {
    const targetAuthz = await authorizeStateFlowRequest(request, {
      instance: "/api/stateflow/reviews",
      permission: "co:draft",
      workspaceIdOverride: targetWorkspaceId,
    });
    if (!targetAuthz.ok) return targetAuthz.response;
    effectiveMeta = targetAuthz.meta;
  }

  try {
    const quotaMeter = await checkAndMeterWorkspaceQuota({
      workspaceId: targetWorkspaceId,
      costPoints: METERED_OPERATION_COSTS.REVIEW_CREATE,
      operation: "REVIEW_CREATE",
      detail: `Review Package (${parsed.data.changeOrder.changeOrderNumber})`,
      instance: "/api/stateflow/reviews",
      commit: true,
    });
    if (!quotaMeter.ok) return quotaMeter.response;

    const repo = getStateFlowReviewRepository();
    const result = await repo.createReviewPackage({
      ...parsed.data,
      workspaceId: targetWorkspaceId,
    });
    const headers = {
      ...buildVerifiedStateFlowHeaders(
        repo.getStorageMode(),
        effectiveMeta,
        targetWorkspaceId,
      ),
      ...quotaMeter.headers,
    };

    return Response.json(
      {
        ok: true,
        reviewToken: result.package.reviewToken,
        reviewUrl: result.reviewUrl,
        package: result.package,
      },
      {
        status: 201,
        headers,
      },
    );
  } catch (error) {
    const strictProblem = handleStrictDbProblem(
      error,
      "/api/stateflow/reviews",
    );
    if (strictProblem) return strictProblem;
    const message =
      error instanceof Error ? error.message : "Internal server error";
    return buildStateFlowProblem({
      type: "https://stateflow.local/errors/internal-error",
      title: "Internal Server Error",
      status: 500,
      detail: message,
      instance: "/api/stateflow/reviews",
    });
  }
}
