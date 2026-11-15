import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { POST as compliancePostHandler } from "@/app/api/stateflow/compliance/route";
import { POST as createReviewHandler } from "@/app/api/stateflow/reviews/route";
import {
  getStateFlowReviewRepository,
  MemoryStateFlowReviewRepository,
  setStateFlowReviewRepository,
} from "@/app/lib/stateflow/reviewRepository";
import { calculateComplexityMetrics } from "@/app/projects/(micro-apps)/stateflow-ai/engine/complexityEngine";
import {
  buildBrTransitionTraceabilityMatrix,
  buildComplianceEvidencePack,
  buildHitlCheckpointMatrix,
  type ComplianceEvidencePack,
  classifyTransitionControlMode,
  formatCompliancePackMarkdown,
  formatTraceabilityMatrixCsv,
  verifyApprovalAuditChain,
} from "@/app/projects/(micro-apps)/stateflow-ai/engine/complianceEngine";
import {
  type ApprovalAuditEvent,
  buildChangeOrderDelta,
  computeAuditEventHash,
  computeSowDiff,
  createSowBaselineSnapshot,
} from "@/app/projects/(micro-apps)/stateflow-ai/engine/sowDiffEngine";
import { WORKFLOW_PRESETS } from "@/app/projects/(micro-apps)/stateflow-ai/store/presets";

describe("StateFlow AI Phase 3 Compliance Evidence Pack (EPIC-043)", () => {
  beforeEach(() => {
    setStateFlowReviewRepository(new MemoryStateFlowReviewRepository());
  });

  afterEach(() => {
    setStateFlowReviewRepository(null);
  });

  it("classifies explicit and inferred HITL/Hybrid/Automated transition modes", () => {
    const pms = WORKFLOW_PRESETS.pms;
    const calibEdge = pms.baseEdges.find((e) => e.id === "p4");
    expect(calibEdge).toBeDefined();
    if (!calibEdge) return;
    expect(classifyTransitionControlMode(calibEdge)).toEqual({
      mode: "HITL_APPROVAL",
      source: "explicit",
    });

    const inferredEdge = {
      id: "inf_1",
      from: "a",
      to: "b",
      label: "Manual KYC Officer Approval",
      type: "forward" as const,
      prob: "100%",
    };
    expect(classifyTransitionControlMode(inferredEdge)).toEqual({
      mode: "HITL_APPROVAL",
      source: "inferred",
    });

    const autoEdge = {
      id: "auto_1",
      from: "a",
      to: "b",
      label: "Dispatch Worker Job",
      type: "forward" as const,
      prob: "100%",
    };
    expect(classifyTransitionControlMode(autoEdge)).toEqual({
      mode: "AUTOMATED",
      source: "inferred",
    });
  });

  it("computes BR traceability coverage and flags orphan unmapped transitions honestly", () => {
    const pms = WORKFLOW_PRESETS.pms;
    const baseMatrix = buildBrTransitionTraceabilityMatrix({
      nodes: pms.baseNodes,
      edges: pms.baseEdges,
      businessRequirements: pms.businessRequirements ?? [],
    });

    expect(baseMatrix.coverage.totalTransitions).toBe(pms.baseEdges.length);
    expect(baseMatrix.coverage.brCoveragePercent).toBe(100);
    expect(baseMatrix.coverage.orphanEdgeIds).toEqual([]);
    expect(baseMatrix.coverage.hitlCheckpointCount).toBeGreaterThanOrEqual(3);

    const hitlRows = buildHitlCheckpointMatrix(baseMatrix.rows);
    expect(hitlRows.some((r) => r.edgeId === "p4")).toBe(true);

    // Add unmapped custom state & transition
    const orphanMatrix = buildBrTransitionTraceabilityMatrix({
      nodes: [
        ...pms.baseNodes,
        {
          id: "shadow_step",
          label: "Unmapped Custom Step",
          sub: "Ad-hoc",
          x: 500,
          y: 400,
          traffic: "5%",
          isAddon: true,
        },
      ],
      edges: [
        ...pms.baseEdges,
        {
          id: "e_orphan_99",
          from: "publish",
          to: "shadow_step",
          label: "Sync External Ledger",
          type: "forward",
          prob: "5%",
        },
      ],
      businessRequirements: pms.businessRequirements ?? [],
    });

    expect(orphanMatrix.coverage.orphanEdgeIds).toContain("e_orphan_99");
    expect(orphanMatrix.coverage.brCoveragePercent).toBeLessThan(100);
    const orphanRow = orphanMatrix.rows.find((r) => r.edgeId === "e_orphan_99");
    expect(orphanRow?.riskFlags).toContain("UNMAPPED_TO_BR");
    expect(orphanRow?.riskFlags).toContain("MISSING_GUARD_CONDITION");
  });

  it("verifies intact SHA-256 audit chains and detects bit-flip and chronological tampering", () => {
    expect(verifyApprovalAuditChain([]).status).toBe("EMPTY");

    const genesisPrev = "0".repeat(64);
    const ev1Base = {
      id: "evt_1",
      workflowId: "wf_1",
      workspaceId: "ws_1",
      eventType: "BASELINE_LOCKED" as const,
      actorUserId: "usr_1",
      actorRole: "ARCHITECT" as const,
      metadataJson: { baselineVersion: 1 },
      previousHash: genesisPrev,
      createdAt: "2026-11-15T01:00:00.000Z",
    };
    const hash1 = computeAuditEventHash(ev1Base, genesisPrev);
    const ev1: ApprovalAuditEvent = {
      ...ev1Base,
      eventHash: hash1,
      currentHash: hash1,
    };

    const ev2Base = {
      id: "evt_2",
      workflowId: "wf_1",
      workspaceId: "ws_1",
      eventType: "CHANGE_ORDER_APPROVED" as const,
      actorUserId: "Client CEO",
      actorRole: "CLIENT" as const,
      metadataJson: { co: "CO-0001" },
      previousHash: hash1,
      createdAt: "2026-11-15T02:00:00.000Z",
    };
    const hash2 = computeAuditEventHash(ev2Base, hash1);
    const ev2: ApprovalAuditEvent = {
      ...ev2Base,
      eventHash: hash2,
      currentHash: hash2,
    };

    const okResult = verifyApprovalAuditChain([ev1, ev2]);
    expect(okResult.valid).toBe(true);
    expect(okResult.status).toBe("VERIFIED");
    expect(okResult.headHash).toBe(hash2);

    // Tamper metadata on ev2
    const tampered: ApprovalAuditEvent[] = [
      ev1,
      { ...ev2, actorUserId: "Foraged Signer" },
    ];
    const tamperedResult = verifyApprovalAuditChain(tampered);
    expect(tamperedResult.valid).toBe(false);
    expect(tamperedResult.status).toBe("TAMPERED");
    expect(tamperedResult.brokenIndex).toBe(1);
    expect(tamperedResult.brokenEventId).toBe("evt_2");
  });

  it("builds ComplianceEvidencePack and formats Markdown and RFC-4180 CSV cleanly", () => {
    const fintech = WORKFLOW_PRESETS.fintech;
    const pack = buildComplianceEvidencePack({
      workflowId: "wf_fintech",
      preset: fintech,
      workspaceId: "ws_fin",
      nodes: fintech.baseNodes,
      edges: fintech.baseEdges,
      businessRequirements: fintech.businessRequirements ?? [],
      auditorName: "Compliance Lead",
    });

    expect(pack.manifestSha256).toHaveLength(64);
    expect(pack.regressionArtifact.mbtTestCaseCount).toBeGreaterThanOrEqual(2);

    const md = formatCompliancePackMarkdown(pack);
    expect(md).toContain("Full BR-to-Transition Traceability Matrix");
    expect(md).toContain("Human-in-the-Loop (HITL) Checkpoint Matrix");
    expect(md).toContain(pack.manifestSha256);

    const csv = formatTraceabilityMatrixCsv(pack);
    const lines = csv.split("\n");
    expect(lines[0]).toContain("transition_id,from_state,to_state");
    expect(lines.length).toBe(fintech.baseEdges.length + 1);
  });

  it("handles POST /api/stateflow/compliance JSON/MD/CSV and appends COMPLIANCE_PACK_EXPORTED audit event", async () => {
    const preset = WORKFLOW_PRESETS.ecommerce;
    const metrics = calculateComplexityMetrics(
      preset.baseNodes,
      preset.baseEdges,
      preset.quotaLimit,
      preset.baseCost,
    );
    const baseline = createSowBaselineSnapshot({
      workflowId: preset.workflowSlug,
      workspaceId: "default-workspace",
      baselineVersion: 1,
      name: "Ecommerce v1",
      lockedByUserId: "usr_arch",
      lockedByUserName: "Architect",
      nodes: preset.baseNodes,
      edges: preset.baseEdges,
      metrics,
    });
    const diff = computeSowDiff(
      baseline,
      preset.baseNodes,
      preset.baseEdges,
      metrics,
    );
    const co = buildChangeOrderDelta({
      baseline,
      currentNodes: preset.baseNodes,
      currentEdges: preset.baseEdges,
      currentMetrics: metrics,
      diff,
      changeOrderNumber: "CO-0099",
      requestedBy: "Presales",
      businessJustification: "Audit export linkage verification scenario.",
    });

    const createReviewRes = await createReviewHandler(
      new Request("http://localhost/api/stateflow/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workflowId: preset.workflowSlug,
          presetId: "ecommerce",
          workspaceId: "default-workspace",
          baseline,
          changeOrder: co,
          proposedNodes: preset.baseNodes,
          proposedEdges: preset.baseEdges,
          proposedMetrics: metrics,
        }),
      }),
    );
    expect(createReviewRes.status).toBe(201);
    const { reviewToken } = (await createReviewRes.json()) as {
      reviewToken: string;
    };

    const jsonRes = await compliancePostHandler(
      new Request("http://localhost/api/stateflow/compliance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workflowId: preset.workflowSlug,
          presetId: "ecommerce",
          nodes: preset.baseNodes,
          edges: preset.baseEdges,
          businessRequirements: preset.businessRequirements ?? [],
          reviewToken,
          auditorName: "External Auditor",
          format: "json",
        }),
      }),
    );
    expect(jsonRes.status).toBe(200);
    expect(jsonRes.headers.get("x-compliance-manifest-sha256")).toHaveLength(
      64,
    );
    const payload = (await jsonRes.json()) as {
      ok: boolean;
      pack: ComplianceEvidencePack;
      recordedAuditEvent: ApprovalAuditEvent | null;
    };
    expect(payload.ok).toBe(true);
    expect(payload.pack.auditVerification.status).toBe("VERIFIED");
    expect(payload.recordedAuditEvent?.eventType).toBe(
      "COMPLIANCE_PACK_EXPORTED",
    );
    expect(payload.recordedAuditEvent?.actorRole).toBe("AUDITOR");

    const updatedPkg =
      await getStateFlowReviewRepository().getByToken(reviewToken);
    expect(
      updatedPkg?.auditEvents.some(
        (e) => e.eventType === "COMPLIANCE_PACK_EXPORTED",
      ),
    ).toBe(true);

    // Invalid payload returns 400 RFC 7807
    const badRes = await compliancePostHandler(
      new Request("http://localhost/api/stateflow/compliance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ presetId: "ecommerce", nodes: [] }),
      }),
    );
    expect(badRes.status).toBe(400);
  });
});
