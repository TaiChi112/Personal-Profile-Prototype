import { NextResponse, type NextRequest } from "next/server";
import {
  CreateWorkflowSchema,
  WorkflowListQuerySchema,
  buildStateFlowProblem,
  buildStateFlowResponseHeaders,
  validateGraphReferences,
} from "@/app/lib/stateflow/contracts";
import { getStateFlowWorkflowRepository } from "@/app/lib/stateflow/workflowRepository";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const rawPresetId = searchParams.get("presetId");
  const rawLimit = searchParams.get("limit");
  const rawCursor = searchParams.get("cursor");

  const parsed = WorkflowListQuerySchema.safeParse({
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
      headers: buildStateFlowResponseHeaders(
        repo.getStorageMode?.() ?? "memory_fallback",
      ),
    },
  );
}

export async function POST(request: NextRequest) {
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

  const repo = getStateFlowWorkflowRepository();
  const { workflow, idempotentReplay } = await repo.create(
    parsed.data,
    idempotencyKey,
  );

  return NextResponse.json(
    {
      ok: true,
      idempotentReplay,
      workflow,
    },
    {
      status: idempotentReplay ? 200 : 201,
      headers: buildStateFlowResponseHeaders(
        repo.getStorageMode?.() ?? "memory_fallback",
      ),
    },
  );
}
