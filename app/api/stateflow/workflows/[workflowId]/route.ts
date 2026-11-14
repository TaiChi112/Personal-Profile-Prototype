import { NextResponse, type NextRequest } from "next/server";
import {
  UpdateWorkflowSchema,
  buildStateFlowProblem,
  buildStateFlowResponseHeaders,
  validateGraphReferences,
} from "@/app/lib/stateflow/contracts";
import { getStateFlowWorkflowRepository } from "@/app/lib/stateflow/workflowRepository";

export const dynamic = "force-dynamic";

type WorkflowRouteContext = {
  params: Promise<{ workflowId: string }>;
};

export async function GET(
  _request: NextRequest,
  context: WorkflowRouteContext,
) {
  const { workflowId } = await context.params;
  const repo = getStateFlowWorkflowRepository();
  const workflow = await repo.getById(workflowId);

  if (!workflow) {
    return buildStateFlowProblem({
      type: "https://stateflow.local/errors/workflow-not-found",
      title: "Workflow Snapshot Not Found",
      status: 404,
      detail: `Workflow '${workflowId}' does not exist.`,
      instance: `/api/stateflow/workflows/${encodeURIComponent(workflowId)}`,
    });
  }

  return NextResponse.json(
    {
      ok: true,
      workflow,
    },
    {
      status: 200,
      headers: buildStateFlowResponseHeaders(
        repo.getStorageMode?.() ?? "memory_fallback",
      ),
    },
  );
}

export async function PATCH(
  request: NextRequest,
  context: WorkflowRouteContext,
) {
  const { workflowId } = await context.params;
  const repo = getStateFlowWorkflowRepository();
  const existing = await repo.getById(workflowId);

  if (!existing) {
    return buildStateFlowProblem({
      type: "https://stateflow.local/errors/workflow-not-found",
      title: "Workflow Snapshot Not Found",
      status: 404,
      detail: `Workflow '${workflowId}' does not exist.`,
      instance: `/api/stateflow/workflows/${encodeURIComponent(workflowId)}`,
    });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return buildStateFlowProblem({
      type: "https://stateflow.local/errors/invalid-json",
      title: "Malformed JSON Payload",
      status: 400,
      detail: "Request body must be valid JSON.",
      instance: `/api/stateflow/workflows/${encodeURIComponent(workflowId)}`,
    });
  }

  const parsed = UpdateWorkflowSchema.safeParse(rawBody);
  if (!parsed.success) {
    return buildStateFlowProblem({
      type: "https://stateflow.local/errors/invalid-workflow-payload",
      title: "Invalid Workflow Update Payload",
      status: 400,
      detail: parsed.error.issues.map((issue) => issue.message).join("; "),
      instance: `/api/stateflow/workflows/${encodeURIComponent(workflowId)}`,
      issues: parsed.error.issues,
    });
  }

  const nextNodes = parsed.data.nodes ?? existing.nodes;
  const nextEdges = parsed.data.edges ?? existing.edges;
  const refError = validateGraphReferences(nextNodes, nextEdges);
  if (refError) {
    return buildStateFlowProblem({
      type: "https://stateflow.local/errors/invalid-edge-reference",
      title: "Broken State Edge Reference",
      status: 400,
      detail: refError,
      instance: `/api/stateflow/workflows/${encodeURIComponent(workflowId)}`,
    });
  }

  const updated = await repo.update(workflowId, parsed.data);
  return NextResponse.json(
    {
      ok: true,
      workflow: updated,
    },
    {
      status: 200,
      headers: buildStateFlowResponseHeaders(
        repo.getStorageMode?.() ?? "memory_fallback",
      ),
    },
  );
}

export async function DELETE(
  _request: NextRequest,
  context: WorkflowRouteContext,
) {
  const { workflowId } = await context.params;
  const repo = getStateFlowWorkflowRepository();
  const deleted = await repo.delete(workflowId);

  if (!deleted) {
    return buildStateFlowProblem({
      type: "https://stateflow.local/errors/workflow-not-found",
      title: "Workflow Snapshot Not Found",
      status: 404,
      detail: `Workflow '${workflowId}' does not exist.`,
      instance: `/api/stateflow/workflows/${encodeURIComponent(workflowId)}`,
    });
  }

  return NextResponse.json(
    {
      ok: true,
      deletedId: workflowId,
    },
    {
      status: 200,
      headers: buildStateFlowResponseHeaders(
        repo.getStorageMode?.() ?? "memory_fallback",
      ),
    },
  );
}
