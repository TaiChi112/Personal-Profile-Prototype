import { beforeEach, describe, expect, test } from "bun:test";
import { NextRequest } from "next/server";
import { POST as exportCompliance } from "@/app/api/stateflow/compliance/route";
import { POST as createReview } from "@/app/api/stateflow/reviews/route";
import { POST as createWorkflow } from "@/app/api/stateflow/workflows/route";
import {
  GET as getWorkspaces,
  PATCH as patchWorkspace,
} from "@/app/api/stateflow/workspaces/route";
import { getStateFlowGovernanceRepository } from "@/app/lib/stateflow/governanceRepository";
import {
  checkAndMeterWorkspaceQuota,
  listUsageLedgerEntries,
  resetUsageLedger,
} from "@/app/lib/stateflow/quotaMetering";
import { getStateFlowReviewRepository } from "@/app/lib/stateflow/reviewRepository";
import { getStateFlowWorkflowRepository } from "@/app/lib/stateflow/workflowRepository";
import {
  evaluateQuotaHeadroom,
  METERED_OPERATION_COSTS,
  WORKSPACE_TIER_CATALOG,
} from "@/app/projects/(micro-apps)/stateflow-ai/engine/rbacEngine";
import { WORKFLOW_PRESETS } from "@/app/projects/(micro-apps)/stateflow-ai/store/presets";

function resetAllStateFlowRepos() {
  getStateFlowGovernanceRepository().resetToSeedSync();
  getStateFlowWorkflowRepository().resetToSeedSync?.();
  getStateFlowReviewRepository().resetSync?.();
  resetUsageLedger();
}

describe("EPIC-049 Enterprise Quota Metering & Tier Controls", () => {
  beforeEach(() => {
    delete process.env.STATEFLOW_QUOTA_HARD_LIMIT;
    delete process.env.STATEFLOW_ENFORCE_AUTH;
    resetAllStateFlowRepos();
  });

  test("evaluateQuotaHeadroom classifies ok, 80% soft_warning, and exceeded thresholds", () => {
    const okEval = evaluateQuotaHeadroom(
      { quotaPoints: 1000, usedPoints: 500 },
      100,
    );
    expect(okEval.status).toBe("ok");
    expect(okEval.softWarning).toBe(false);
    expect(okEval.exceedsQuota).toBe(false);

    const warnEval = evaluateQuotaHeadroom(
      { quotaPoints: 1000, usedPoints: 790 },
      15,
    );
    expect(warnEval.status).toBe("soft_warning");
    expect(warnEval.softWarning).toBe(true);
    expect(warnEval.exceedsQuota).toBe(false);
    expect(warnEval.utilizationPercent).toBe(81);

    const overEval = evaluateQuotaHeadroom(
      { quotaPoints: 1000, usedPoints: 995 },
      15,
    );
    expect(overEval.status).toBe("exceeded");
    expect(overEval.softWarning).toBe(false);
    expect(overEval.exceedsQuota).toBe(true);
  });

  test("POST /api/stateflow/workflows charges 15 pts once per unique snapshot and skips Idempotency-Key replays", async () => {
    const preset = WORKFLOW_PRESETS.ecommerce;
    const bodyPayload = {
      workspaceId: "default-workspace",
      title: "Metered Checkout Draft",
      presetId: "ecommerce",
      nodes: preset.baseNodes,
      edges: preset.baseEdges,
    };

    const govRepo = getStateFlowGovernanceRepository();
    const before = await govRepo.getWorkspace("default-workspace");
    const initialUsed = before!.usedPoints;

    const req1 = new NextRequest("http://localhost/api/stateflow/workflows", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": "meter-idem-1",
        "x-workspace-id": "default-workspace",
        "x-actor-role": "ADMIN",
      },
      body: JSON.stringify(bodyPayload),
    });
    const res1 = await createWorkflow(req1);
    expect(res1.status).toBe(201);
    expect(res1.headers.get("X-StateFlow-Quota-Used")).toBe(
      String(initialUsed + METERED_OPERATION_COSTS.WORKFLOW_SAVE),
    );
    expect(res1.headers.get("X-StateFlow-Quota-Status")).toBe("ok");

    const req2 = new NextRequest("http://localhost/api/stateflow/workflows", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": "meter-idem-1",
        "x-workspace-id": "default-workspace",
        "x-actor-role": "ADMIN",
      },
      body: JSON.stringify(bodyPayload),
    });
    const res2 = await createWorkflow(req2);
    expect(res2.status).toBe(200);
    expect(res2.headers.get("X-StateFlow-Quota-Used")).toBe(
      String(initialUsed + METERED_OPERATION_COSTS.WORKFLOW_SAVE),
    );

    const ledger = await listUsageLedgerEntries("default-workspace");
    expect(ledger).toHaveLength(1);
    expect(ledger[0]?.operation).toBe("WORKFLOW_SAVE");
    expect(ledger[0]?.costPoints).toBe(15);
  });

  test("compliance exports and review package creations deduct quota and emit 80% soft warnings", async () => {
    const govRepo = getStateFlowGovernanceRepository();
    await govRepo.updateWorkspace({
      workspaceId: "default-workspace",
      quotaPoints: 1050,
    });
    const preset = WORKFLOW_PRESETS.ecommerce;

    const complianceReq = new Request(
      "http://localhost/api/stateflow/compliance",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": "default-workspace",
          "x-actor-role": "ADMIN",
        },
        body: JSON.stringify({
          workspaceId: "default-workspace",
          workflowId: "wf-meter-1",
          presetId: "ecommerce",
          format: "json",
          auditorName: "Compliance Bot",
          nodes: preset.baseNodes,
          edges: preset.baseEdges,
          businessRequirements: preset.businessRequirements ?? [],
        }),
      },
    );
    const compRes = await exportCompliance(complianceReq);
    expect(compRes.status).toBe(200);
    expect(compRes.headers.get("X-StateFlow-Quota-Status")).toBe(
      "soft_warning",
    );
    expect(compRes.headers.get("X-StateFlow-Quota-Used")).toBe("860");

    const reviewReq = new Request("http://localhost/api/stateflow/reviews", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-workspace-id": "default-workspace",
        "x-actor-role": "ADMIN",
      },
      body: JSON.stringify({
        workflowId: "wf-meter-1",
        workspaceId: "default-workspace",
        presetId: "ecommerce",
        baseline: {
          baselineId: "base-1",
          workflowId: "wf-meter-1",
          presetId: "ecommerce",
          capturedAt: new Date().toISOString(),
          capturedBy: "Lead",
          versionLabel: "v1.0",
          nodes: preset.baseNodes,
          edges: preset.baseEdges,
          metrics: {
            stateCount: preset.baseNodes.length,
            transitionCount: preset.baseEdges.length,
            cyclomaticComplexity: 2,
            estimatedTestPaths: 2,
            points: 10,
            costThb: 5000,
          },
        },
        changeOrder: {
          id: "co-1",
          changeOrderNumber: "CO-0001",
          title: "Add Review Gate",
          businessJustification: "Enterprise compliance verification step",
          requestedBy: "Lead",
          requestedAt: new Date().toISOString(),
          status: "PENDING_CLIENT_APPROVAL",
          addedNodeIds: [],
          removedNodeIds: [],
          addedEdgeIds: [],
          removedEdgeIds: [],
          deltaPoints: 5,
          deltaCostThb: 2500,
          estimatedTestPathsDelta: 1,
        },
        proposedNodes: preset.baseNodes,
        proposedEdges: preset.baseEdges,
      }),
    });
    const revRes = await createReview(reviewReq);
    expect(revRes.status).toBe(201);
    expect(revRes.headers.get("X-StateFlow-Quota-Used")).toBe("870");
  });

  test("enforces HTTP 429 hard ceiling when quota exceeded and downgrades to advisory when STATEFLOW_QUOTA_HARD_LIMIT=false", async () => {
    const govRepo = getStateFlowGovernanceRepository();
    await govRepo.updateWorkspace({
      workspaceId: "default-workspace",
      quotaPoints: 850,
    });

    const blocked = await checkAndMeterWorkspaceQuota({
      workspaceId: "default-workspace",
      costPoints: 25,
      operation: "AI_INTENT",
      detail: "Strict 429 test",
      instance: "/api/stateflow/intent",
      repo: govRepo,
    });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.response.status).toBe(429);
      expect(blocked.response.headers.get("X-StateFlow-Quota-Status")).toBe(
        "exceeded",
      );
    }

    process.env.STATEFLOW_QUOTA_HARD_LIMIT = "false";
    const advisory = await checkAndMeterWorkspaceQuota({
      workspaceId: "default-workspace",
      costPoints: 25,
      operation: "AI_INTENT",
      detail: "Advisory test",
      instance: "/api/stateflow/intent",
      repo: govRepo,
    });
    expect(advisory.ok).toBe(true);
    if (advisory.ok) {
      expect(advisory.headers["X-StateFlow-Quota-Status"]).toBe("exceeded");
    }
  });

  test("PATCH /api/stateflow/workspaces supports tier plan upgrades and usage cycle resets", async () => {
    const upgradeReq = new NextRequest(
      "http://localhost/api/stateflow/workspaces",
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": "default-workspace",
          "x-actor-role": "ADMIN",
        },
        body: JSON.stringify({
          workspaceId: "default-workspace",
          tier: "ENTERPRISE",
        }),
      },
    );
    const upRes = await patchWorkspace(upgradeReq);
    expect(upRes.status).toBe(200);
    const upJson = (await upRes.json()) as {
      workspace: { tier: string; quotaPoints: number; usedPoints: number };
    };
    expect(upJson.workspace.tier).toBe("ENTERPRISE");
    expect(upJson.workspace.quotaPoints).toBe(
      WORKSPACE_TIER_CATALOG.ENTERPRISE.defaultQuotaPoints,
    );

    const resetReq = new NextRequest(
      "http://localhost/api/stateflow/workspaces",
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": "default-workspace",
          "x-actor-role": "ADMIN",
        },
        body: JSON.stringify({
          workspaceId: "default-workspace",
          resetUsage: true,
        }),
      },
    );
    const resetRes = await patchWorkspace(resetReq);
    expect(resetRes.status).toBe(200);
    const resetJson = (await resetRes.json()) as {
      workspace: { usedPoints: number };
    };
    expect(resetJson.workspace.usedPoints).toBe(0);

    const listReq = new NextRequest(
      "http://localhost/api/stateflow/workspaces?workspaceId=default-workspace",
      {
        headers: {
          "x-workspace-id": "default-workspace",
          "x-actor-role": "ADMIN",
        },
      },
    );
    const listRes = await getWorkspaces(listReq);
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      tierCatalog: unknown[];
      usageLedger: unknown[];
    };
    expect(listJson.tierCatalog).toHaveLength(3);
    expect(listJson.usageLedger).toHaveLength(0);
  });
});
