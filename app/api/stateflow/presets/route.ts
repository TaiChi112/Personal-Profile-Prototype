import { NextResponse } from "next/server";
import { STATEFLOW_NO_STORE_HEADERS } from "@/app/lib/stateflow/contracts";
import { calculateComplexityMetrics } from "@/app/projects/(micro-apps)/stateflow-ai/engine/complexityEngine";
import { WORKFLOW_PRESETS } from "@/app/projects/(micro-apps)/stateflow-ai/store/presets";

export const dynamic = "force-dynamic";

export async function GET() {
  const presets = Object.values(WORKFLOW_PRESETS).map((preset) => {
    const metrics = calculateComplexityMetrics(
      preset.baseNodes,
      preset.baseEdges,
      preset.quotaLimit,
      preset.baseCost,
    );
    return {
      id: preset.id,
      name: preset.name,
      subtitle: preset.subtitle,
      workflowSlug: preset.workflowSlug,
      sharePath: `/projects/stateflow-ai/${preset.id}`,
      quotaLimit: preset.quotaLimit,
      baseCost: preset.baseCost,
      basePoints: preset.basePoints,
      baselineMetrics: metrics,
      addons: preset.addons.map((addon) => ({
        id: addon.id,
        title: addon.title,
        description: addon.description,
        summaryTag: addon.summaryTag,
        impactLabel: addon.impactLabel,
      })),
      samplePrompts: preset.samplePrompts,
    };
  });

  return NextResponse.json(
    {
      ok: true,
      version: "1.0",
      presets,
    },
    {
      status: 200,
      headers: {
        ...STATEFLOW_NO_STORE_HEADERS,
      },
    },
  );
}
