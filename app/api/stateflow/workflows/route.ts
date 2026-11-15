import { type NextRequest, NextResponse } from "next/server";
import {
  buildStateFlowProblem,
  CreateWorkflowSchema,
  validateGraphReferences,
  WorkflowListQuerySchema,
} from "@/app/lib/stateflow/contracts";
import { checkAndMeterWorkspaceQuota } from "@/app/lib/stateflow/quotaMetering";
import { dispatchWorkspaceWebhookEvent } from "@/app/lib/stateflow/outboundWebhooks";
import {
  authorizeStateFlowRequest,
  buildVerifiedStateFlowHeaders,
  runWithStrictDbGuard,
} from "@/app/lib/stateflow/sessionAuth";
import { getStateFlowWorkflowRepository } from "@/app/lib/stateflow/workflowRepository";
import { METERED_OPERATION_COSTS } from "@/app/projects/(micro-apps)/stateflow-ai/engine/rbacEngine";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return runWithStrictDbGuard("/api/stateflow/workflows", async () => {
    const { searchParams } = new URL(request.url);
    const rawPresetId = searchParams.get("presetId");
    const rawLimit = searchParams.get("limit");
    const rawCursor = searchParams.get("cursor");
    const rawWorkspaceId = request.nextUrl.searchParams.get("workspaceId");
    const headerWs = request.headers.get("x-workspace-id")?.trim();

    const authz = await authorizeStateFlowRequest(request, {
      instance: "/api/stateflow/workflows",
      permission: "workflow:read",
      workspaceIdOverride: !headerWs && rawWorkspaceId ? rawWorkspaceId : null,
    });
    if (!authz.ok) return authz.response;

    const { tenant, meta } = authz;
    if (rawWorkspaceId && headerWs && rawWorkspaceId !== tenant.workspaceId) {
      return buildStateFlowProblem({
        type: "https://stateflow.local/errors/cross-tenant-denied",
        title: "Cross-Tenant Workflow Read Denied",
        status: 403,
        detail: `Header workspace '${tenant.workspaceId}' cannot list workflows inside '${rawWorkspaceId}'.`,
        instance: "/api/stateflow/workflows",
      });
    }

    const parsed = WorkflowListQuerySchema.safeParse({
      workspaceId:
        rawWorkspaceId === null ? tenant.workspaceId : rawWorkspaceId,
      presetId: rawPresetId === null ? undefined : rawPresetId,
      limit: rawLimit === null ? undefined : rawLimit,
      cursor: rawCursor === null ? undefined : rawCursor,
    });

    if (!parsed.success) {
      return buildStateFlowProblem({
        type: "https://stateflow.local/errors/invalid-workflow-query",
        title: "Invalid Workflow List Query",
        status: 400,
        detail: parsed.error.issues.map((issue) => issue.message).join("; "),
        instance: "/api/stateflow/workflows",
        issues: parsed.error.issues,
      });
    }

    const repo = getStateFlowWorkflowRepository();
    const result = await repo.list(parsed.data);

    return NextResponse.json(
      {
        ok: true,
        version: "1.0",
        ...result,
      },
      {
        status: 200,
        headers: buildVerifiedStateFlowHeaders(
          repo.getStorageMode?.() ?? "memory_fallback",
          meta,
          parsed.data.workspaceId ?? tenant.workspaceId,
        ),
      },
    );
  });
}

export async function POST(request: NextRequest) {
  return runWithStrictDbGuard("/api/stateflow/workflows", async () => {
    const authz = await authorizeStateFlowRequest(request, {
      instance: "/api/stateflow/workflows",
      permission: "workflow:write",
    });
    if (!authz.ok) return authz.response;

    const { tenant, meta } = authz;
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return buildStateFlowProblem({
        type: "https://stateflow.local/errors/invalid-json",
        title: "Malformed JSON Payload",
        status: 400,
        detail: "Request body must be valid JSON.",
        instance: "/api/stateflow/workflows",
      });
    }

    const parsed = CreateWorkflowSchema.safeParse(rawBody);
    if (!parsed.success) {
      return buildStateFlowProblem({
        type: "https://stateflow.local/errors/invalid-workflow-payload",
        title: "Invalid Workflow Snapshot Payload",
        status: 400,
        detail: parsed.error.issues.map((issue) => issue.message).join("; "),
        instance: "/api/stateflow/workflows",
        issues: parsed.error.issues,
      });
    }

    const refError = validateGraphReferences(
      parsed.data.nodes,
      parsed.data.edges,
    );
    if (refError) {
      return buildStateFlowProblem({
        type: "https://stateflow.local/errors/invalid-edge-reference",
        title: "Broken State Edge Reference",
        status: 400,
        detail: refError,
        instance: "/api/stateflow/workflows",
      });
    }

    const idempotencyKey =
      request.headers.get("Idempotency-Key") ??
      request.headers.get("x-idempotency-key") ??
      undefined;

    if (
      parsed.data.workspaceId &&
      request.headers.get("x-workspace-id") &&
      parsed.data.workspaceId !== tenant.workspaceId
    ) {
      return buildStateFlowProblem({
        type: "https://stateflow.local/errors/cross-tenant-denied",
        title: "Cross-Tenant Workflow Write Denied",
        status: 403,
        detail: `Header workspace '${tenant.workspaceId}' cannot create workflows inside '${parsed.data.workspaceId}'.`,
        instance: "/api/stateflow/workflows",
      });
    }

    const targetWorkspaceId = parsed.data.workspaceId ?? tenant.workspaceId;
    let effectiveMeta = meta;
    if (targetWorkspaceId !== tenant.workspaceId) {
      const targetAuthz = await authorizeStateFlowRequest(request, {
        instance: "/api/stateflow/workflows",
        permission: "workflow:write",
        workspaceIdOverride: targetWorkspaceId,
      });
      if (!targetAuthz.ok) return targetAuthz.response;
      effectiveMeta = targetAuthz.meta;
    }

    const preflightQuota = await checkAndMeterWorkspaceQuota({
      workspaceId: targetWorkspaceId,
      costPoints: METERED_OPERATION_COSTS.WORKFLOW_SAVE,
      operation: "WORKFLOW_SAVE",
      detail: parsed.data.title,
      instance: "/api/stateflow/workflows",
      commit: false,
    });
    if (!preflightQuota.ok) return preflightQuota.response;

    const repo = getStateFlowWorkflowRepository();
    const { workflow, idempotentReplay } = await repo.create(
      {
        ...parsed.data,
        workspaceId: targetWorkspaceId,
      },
      idempotencyKey,
    );

    const quotaHeaders = idempotentReplay
      ? preflightQuota.headers
      : await (async () => {
          const committed = await checkAndMeterWorkspaceQuota({
            workspaceId: targetWorkspaceId,
            costPoints: METERED_OPERATION_COSTS.WORKFLOW_SAVE,
            operation: "WORKFLOW_SAVE",
            detail: workflow.title,
            instance: "/api/stateflow/workflows",
            commit: true,
          });
          return committed.ok ? committed.headers : preflightQuota.headers;
        })();

    if (!idempotentReplay) {
      await dispatchWorkspaceWebhookEvent({
        workspaceId: targetWorkspaceId,
        eventType: "workflow.saved",
        data: {
          workflowId: workflow.id,
          presetId: workflow.presetId,
          title: workflow.title,
          points: workflow.metrics.points,
          costThb: workflow.metrics.cost,
          actorId: effectiveMeta.actorId,
        },
      });
    }

    return NextResponse.json(
      {
        ok: true,
        idempotentReplay,
        workflow,
      },
      {
        status: idempotentReplay ? 200 : 201,
        headers: {
          ...buildVerifiedStateFlowHeaders(
            repo.getStorageMode?.() ?? "memory_fallback",
            effectiveMeta,
            targetWorkspaceId,
          ),
          ...quotaHeaders,
        },
      },
    );
  });
}
