import { NextResponse, type NextRequest } from "next/server";
import {
  EvaluateGraphRequestSchema,
  STATEFLOW_NO_STORE_HEADERS,
  buildStateFlowProblem,
  validateGraphReferences,
} from "@/app/lib/stateflow/contracts";
import {
  extractHappyPath,
  generateMermaidStateDiagram,
  generatePlaywrightMbtSpec,
} from "@/app/projects/(micro-apps)/stateflow-ai/engine/codegenEngine";
import {
  applyWebhookCostOptimization,
  calculateComplexityMetrics,
} from "@/app/projects/(micro-apps)/stateflow-ai/engine/complexityEngine";
import { WORKFLOW_PRESETS } from "@/app/projects/(micro-apps)/stateflow-ai/store/presets";

export const dynamic = "force-dynamic";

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
      instance: "/api/stateflow/evaluate",
    });
  }

  const parsed = EvaluateGraphRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return buildStateFlowProblem({
      type: "https://stateflow.local/errors/invalid-graph-payload",
      title: "Invalid StateFlow Graph Specification",
      status: 400,
      detail: parsed.error.issues.map((issue) => issue.message).join("; "),
      instance: "/api/stateflow/evaluate",
      issues: parsed.error.issues,
    });
  }

  const { presetId, nodes, edges, quotaLimit, baseCost, includeCodegen } =
    parsed.data;
  const refError = validateGraphReferences(nodes, edges);
  if (refError) {
    return buildStateFlowProblem({
      type: "https://stateflow.local/errors/invalid-edge-reference",
      title: "Broken State Edge Reference",
      status: 400,
      detail: refError,
      instance: "/api/stateflow/evaluate",
    });
  }

  const preset = WORKFLOW_PRESETS[presetId];
  const effectiveQuota = quotaLimit ?? preset.quotaLimit;
  const effectiveBaseCost = baseCost ?? preset.baseCost;

  const metrics = calculateComplexityMetrics(
    nodes,
    edges,
    effectiveQuota,
    effectiveBaseCost,
  );
  const happyPath = extractHappyPath(nodes, edges);
  const optimizationPreview = applyWebhookCostOptimization(
    nodes,
    edges,
    effectiveQuota,
    effectiveBaseCost,
  );

  return NextResponse.json(
    {
      ok: true,
      version: "1.0",
      presetId,
      matrixSize: `${metrics.nodeCount}x${metrics.nodeCount}`,
      metrics,
      happyPath: {
        nodeIds: happyPath.nodeSequence.map((n) => n.id),
        edgeIds: happyPath.edgeSequence.map((e) => e.id),
      },
      optimizationPreview: {
        applied: optimizationPreview.applied,
        beforePoints: optimizationPreview.beforePoints,
        afterPoints: optimizationPreview.afterPoints,
        savingsThb: optimizationPreview.savingsThb,
        removedFallbackCount: optimizationPreview.removedFallbackIds.length,
        summary: optimizationPreview.summary,
      },
      ...(includeCodegen
        ? {
            codegen: {
              mermaid: generateMermaidStateDiagram(
                preset.workflowSlug,
                nodes,
                edges,
              ),
              playwrightSpec: generatePlaywrightMbtSpec(
                preset,
                nodes,
                edges,
                metrics,
              ),
            },
          }
        : {}),
    },
    {
      status: 200,
      headers: STATEFLOW_NO_STORE_HEADERS,
    },
  );
}
