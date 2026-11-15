import { describe, expect, it } from "bun:test";
import {
  type PrismaDurableReviewClientLike,
  PrismaDurableReviewRepository,
} from "@/app/lib/stateflow/prismaReviewAdapter";
import type {
  PrismaApprovalAuditRow,
  PrismaReviewCommentRow,
  PrismaReviewPackageRow,
} from "@/app/lib/stateflow/prismaReviewMappers";
import {
  MemoryStateFlowReviewRepository,
  ResilientStateFlowReviewRepository,
  ReviewConflictError,
  ReviewInvalidPinError,
} from "@/app/lib/stateflow/reviewRepository";
import { calculateComplexityMetrics } from "@/app/projects/(micro-apps)/stateflow-ai/engine/complexityEngine";
import { verifyApprovalAuditChain } from "@/app/projects/(micro-apps)/stateflow-ai/engine/complianceEngine";
import {
  buildChangeOrderDelta,
  computeSowDiff,
  createSowBaselineSnapshot,
} from "@/app/projects/(micro-apps)/stateflow-ai/engine/sowDiffEngine";
import { WORKFLOW_PRESETS } from "@/app/projects/(micro-apps)/stateflow-ai/store/presets";

function createFakeReviewPrisma(): {
  client: PrismaDurableReviewClientLike;
  packages: Map<string, PrismaReviewPackageRow>;
} {
  const packages = new Map<string, PrismaReviewPackageRow>();
  const comments: PrismaReviewCommentRow[] = [];
  const audits: PrismaApprovalAuditRow[] = [];

  const hydrate = (row: PrismaReviewPackageRow): PrismaReviewPackageRow => ({
    ...row,
    comments: comments.filter((c) => c.reviewToken === row.reviewToken),
    auditTrail: audits.filter((a) => a.reviewToken === row.reviewToken),
  });

  const client: PrismaDurableReviewClientLike = {
    stateFlowReviewPackage: {
      async create(args: unknown) {
        const { data } = args as {
          data: Omit<
            PrismaReviewPackageRow,
            "id" | "comments" | "auditTrail"
          > & {
            auditTrail?: { create: PrismaApprovalAuditRow };
          };
        };
        const { auditTrail, ...rest } = data;
        const row: PrismaReviewPackageRow = {
          ...rest,
          id: `revpkg-${crypto.randomUUID().slice(0, 8)}`,
        };
        packages.set(row.reviewToken, row);
        if (auditTrail?.create) {
          audits.push({
            ...auditTrail.create,
            reviewToken: row.reviewToken,
          });
        }
        return hydrate(row);
      },
      async findUnique(args: unknown) {
        const { where } = args as { where: { reviewToken: string } };
        const row = packages.get(where.reviewToken);
        return row ? hydrate(row) : null;
      },
      async update(args: unknown) {
        const { where, data } = args as {
          where: { reviewToken: string };
          data: Partial<PrismaReviewPackageRow> & {
            auditTrail?: { create: PrismaApprovalAuditRow };
          };
        };
        const prev = packages.get(where.reviewToken);
        if (!prev) throw new Error("Review package not found");
        const { auditTrail, ...fields } = data;
        const next: PrismaReviewPackageRow = { ...prev, ...fields };
        packages.set(where.reviewToken, next);
        if (auditTrail?.create) {
          audits.push({
            ...auditTrail.create,
            reviewToken: next.reviewToken,
          });
        }
        return hydrate(next);
      },
    },
    stateFlowReviewComment: {
      async create(args: unknown) {
        const { data } = args as { data: PrismaReviewCommentRow };
        comments.push(data);
        return data;
      },
    },
    stateFlowApprovalAuditEvent: {
      async create(args: unknown) {
        const { data } = args as { data: PrismaApprovalAuditRow };
        audits.push(data);
        return data;
      },
    },
  };

  return { client, packages };
}

describe("EPIC-046 Durable Review Package Prisma Adapter", () => {
  it("persists review packages, PIN challenges, comments, and SHA-256 audit chains across cold DB reads", async () => {
    const fakeReviewDb = createFakeReviewPrisma();
    const memoryCache = new MemoryStateFlowReviewRepository();
    const durable = new PrismaDurableReviewRepository({
      prismaClient: fakeReviewDb.client,
      fallback: memoryCache,
      hasDatabaseConnection: () => true,
    });
    const resilient = new ResilientStateFlowReviewRepository(durable);

    const preset = WORKFLOW_PRESETS.ecommerce;
    const baseMetrics = calculateComplexityMetrics(
      preset.baseNodes,
      preset.baseEdges,
      preset.quotaLimit,
      preset.baseCost,
    );
    const baseline = createSowBaselineSnapshot({
      workflowId: "wf-durable-1",
      workspaceId: "ws-fintech-prod",
      nodes: preset.baseNodes,
      edges: preset.baseEdges,
      metrics: baseMetrics,
      preset,
    });
    const nextNodes = [
      ...preset.baseNodes,
      {
        id: "fraud_gate",
        label: "Fraud Check",
        sub: "ML screening",
        x: 320,
        y: 120,
        traffic: "15%",
      },
    ];
    const nextMetrics = calculateComplexityMetrics(
      nextNodes,
      preset.baseEdges,
      preset.quotaLimit,
      preset.baseCost,
    );
    const diff = computeSowDiff(
      baseline,
      nextNodes,
      preset.baseEdges,
      nextMetrics,
    );
    const co = buildChangeOrderDelta({
      baseline,
      currentNodes: nextNodes,
      currentEdges: preset.baseEdges,
      currentMetrics: nextMetrics,
      diff,
      businessJustification: "Add mandatory fraud screening node.",
      requestedBy: "Architect",
    });

    const created = await resilient.createReviewPackage({
      workflowId: "wf-durable-1",
      workspaceId: "ws-fintech-prod",
      presetId: "ecommerce",
      changeOrderId: co.id,
      baseline,
      changeOrder: co,
      proposedNodes: nextNodes,
      proposedEdges: preset.baseEdges,
      pin: "4829",
      creatorName: "Architect",
      authorUserId: "usr_arch",
      authorRole: "ARCHITECT",
    });
    const token = created.package.reviewToken;

    memoryCache.resetSync();

    const locked = await resilient.getByToken(token);
    expect(locked?.requiresPin).toBe(true);
    expect(locked?.proposedNodes.length).toBe(0);

    expect(await resilient.verifyPin(token, "0000")).toBe(false);
    expect(await resilient.verifyPin(token, "4829")).toBe(true);

    await expect(
      resilient.addComment(token, {
        targetType: "NODE",
        targetId: "fraud_gate",
        authorName: "Client",
        authorRole: "CLIENT",
        message: "Looks solid",
      }),
    ).rejects.toThrow(ReviewInvalidPinError);

    await resilient.addComment(
      token,
      {
        targetType: "NODE",
        targetId: "fraud_gate",
        targetLabel: "Fraud Check",
        authorName: "Client Reviewer",
        authorRole: "CLIENT",
        message: "Approved threshold",
      },
      "4829",
    );

    await resilient.submitDecision(token, {
      decision: "APPROVED",
      signerName: "Executive Sponsor",
      decisionNote: "Signed on behalf of FinTech Clearing",
      pin: "4829",
    });

    await expect(
      resilient.submitDecision(token, {
        decision: "REJECTED",
        signerName: "Late Actor",
        pin: "4829",
      }),
    ).rejects.toThrow(ReviewConflictError);

    memoryCache.resetSync();
    const unlocked = await resilient.getByToken(token, "4829");
    expect(unlocked?.status).toBe("APPROVED");
    expect(unlocked?.comments.length).toBe(1);
    expect(unlocked?.auditEvents.length).toBe(3);
    const chainCheck = verifyApprovalAuditChain(unlocked?.auditEvents ?? []);
    expect(chainCheck.valid).toBe(true);
  });
});
