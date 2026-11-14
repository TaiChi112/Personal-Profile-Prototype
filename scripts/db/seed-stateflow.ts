import { PrismaClient } from "@prisma/client";
import type { PrismaStateFlowClientLike } from "../../app/lib/stateflow/workflowRepository";
import { calculateComplexityMetrics } from "../../app/projects/(micro-apps)/stateflow-ai/engine/complexityEngine";
import type { WorkflowPresetId } from "../../app/projects/(micro-apps)/stateflow-ai/engine/types";
import {
  PRESET_BUSINESS_REQUIREMENTS,
  WORKFLOW_PRESETS,
} from "../../app/projects/(micro-apps)/stateflow-ai/store/presets";

const rawPrisma = new PrismaClient();
const prisma = rawPrisma as unknown as PrismaClient & PrismaStateFlowClientLike;

const PRESET_IDS: WorkflowPresetId[] = ["ecommerce", "pms", "fintech"];

async function main(): Promise<void> {
  console.log("[seed-stateflow] Starting StateFlow default workflow seeder...");

  if (!process.env.DATABASE_URL) {
    console.log(
      "[seed-stateflow] DATABASE_URL is not set. Skipping database seed gracefully.",
    );
    return;
  }

  try {
    await prisma.$connect();
  } catch (error) {
    console.warn(
      "[seed-stateflow] Database connection failed. Operating in offline/memory mode:",
      error instanceof Error ? error.message : String(error),
    );
    return;
  }

  try {
    for (const presetId of PRESET_IDS) {
      const preset = WORKFLOW_PRESETS[presetId];
      if (!preset) continue;

      const existingList = await prisma.stateFlowWorkflow.findMany({
        where: { presetId },
        take: 1,
      });
      const existing = existingList[0];

      if (existing) {
        console.log(
          `[seed-stateflow] Preset '${presetId}' already seeded (id: ${existing.id}). Skipping.`,
        );
        continue;
      }

      const reqs =
        preset.businessRequirements ??
        PRESET_BUSINESS_REQUIREMENTS[presetId] ??
        [];
      const metrics = calculateComplexityMetrics(
        preset.baseNodes,
        preset.baseEdges,
        preset.quotaLimit,
        preset.baseCost,
      );

      const workflow = await prisma.stateFlowWorkflow.create({
        data: {
          presetId,
          title: preset.name,
          description: preset.subtitle,
          tagsJson: ["canonical", "seed", presetId],
          addonsJson: [],
          nodesJson: preset.baseNodes,
          edgesJson: preset.baseEdges,
          reqsJson: reqs,
          metricsJson: metrics,
          source: "CANONICAL_SEED",
          version: 1,
        },
      });

      await prisma.stateFlowWorkflowRevision.create({
        data: {
          workflowId: workflow.id,
          version: 1,
          bundleJson: {
            schemaVersion: "2.0",
            presetId,
            title: preset.name,
            nodes: preset.baseNodes,
            edges: preset.baseEdges,
            businessRequirements: reqs,
            metrics,
          },
          changeNote: "Initial canonical preset seed",
        },
      });

      console.log(
        `[seed-stateflow] Seeded preset '${presetId}' -> workflow ${workflow.id}`,
      );
    }

    console.log("[seed-stateflow] Seeding process completed successfully.");
  } catch (error) {
    console.warn(
      "[seed-stateflow] Non-fatal seeding warning (tables might not be migrated yet):",
      error instanceof Error ? error.message : String(error),
    );
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
}

main().catch((err) => {
  console.error("[seed-stateflow] Unexpected fatal error:", err);
  process.exit(0);
});
