import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  GET as getReviewHandler,
  POST as postReviewActionHandler,
} from "@/app/api/stateflow/reviews/[reviewToken]/route";
import { POST as createReviewHandler } from "@/app/api/stateflow/reviews/route";
import {
  MemoryStateFlowReviewRepository,
  setStateFlowReviewRepository,
} from "@/app/lib/stateflow/reviewRepository";
import {
  formatSignedInt,
  formatSignedThb,
  getStatusBadgeStyle,
} from "@/app/projects/(micro-apps)/stateflow-ai/components/ClientPortalSections";
import { generateChangeOrderQuotationMarkdown } from "@/app/projects/(micro-apps)/stateflow-ai/engine/codegenEngine";
import { calculateComplexityMetrics } from "@/app/projects/(micro-apps)/stateflow-ai/engine/complexityEngine";
import {
  buildChangeOrderDelta,
  type ClientReviewPackage,
  computeSowDiff,
  createSowBaselineSnapshot,
} from "@/app/projects/(micro-apps)/stateflow-ai/engine/sowDiffEngine";
import { WORKFLOW_PRESETS } from "@/app/projects/(micro-apps)/stateflow-ai/store/presets";

describe("StateFlow AI Client Approval Portal (M4)", () => {
  beforeEach(() => {
    setStateFlowReviewRepository(new MemoryStateFlowReviewRepository());
  });

  afterEach(() => {
    setStateFlowReviewRepository(null);
  });

  it("formats signed cost deltas, integers, and status badges deterministically", () => {
    expect(formatSignedThb(0)).toBe("0 THB");
    expect(formatSignedThb(12000)).toBe("+12,000 THB");
    expect(formatSignedThb(-4000)).toBe("-4,000 THB");
    expect(formatSignedInt(0)).toBe("+0");
    expect(formatSignedInt(3)).toBe("+3");
    expect(formatSignedInt(-2)).toBe("-2");

    expect(getStatusBadgeStyle("APPROVED").label).toBe("APPROVED");
    expect(getStatusBadgeStyle("REJECTED").label).toBe("REJECTED");
    expect(getStatusBadgeStyle("PENDING_CLIENT_APPROVAL").label).toBe(
      "PENDING CLIENT APPROVAL",
    );
    expect(getStatusBadgeStyle("DRAFT").label).toBe("DRAFT");
  });

  it("supports end-to-end PIN gate, inline node comment, immutable sign-off, and signed quotation export", async () => {
    const preset = WORKFLOW_PRESETS.ecommerce;
    const baseMetrics = calculateComplexityMetrics(
      preset.baseNodes,
      preset.baseEdges,
      preset.quotaLimit,
      preset.baseCost,
    );
    const baseline = createSowBaselineSnapshot({
      workflowId: "wf-portal-test",
      workspaceId: "ws-portal-test",
      baselineVersion: 1,
      name: "Ecommerce SOW Baseline v1",
      lockedByUserId: "usr-arch",
      lockedByUserName: "Architect Lead",
      nodes: preset.baseNodes,
      edges: preset.baseEdges,
      metrics: baseMetrics,
    });

    const addedNode = {
      id: "fraud_ml_gate",
      label: "Fraud ML Check",
      sub: "Risk Scoring",
      x: 520,
      y: 260,
      traffic: "12%",
      isAddon: true,
    };
    const addedEdge = {
      id: "e-fraud-ml",
      from: preset.baseNodes[0].id,
      to: addedNode.id,
      label: "Evaluate Risk",
      type: "forward" as const,
      prob: "100%",
    };
    const proposedNodes = [...preset.baseNodes, addedNode];
    const proposedEdges = [...preset.baseEdges, addedEdge];
    const proposedMetrics = calculateComplexityMetrics(
      proposedNodes,
      proposedEdges,
      preset.quotaLimit,
      preset.baseCost,
    );
    const diff = computeSowDiff(
      baseline,
      proposedNodes,
      proposedEdges,
      proposedMetrics,
    );
    const changeOrder = buildChangeOrderDelta({
      baseline,
      currentNodes: proposedNodes,
      currentEdges: proposedEdges,
      currentMetrics: proposedMetrics,
      diff,
      changeOrderNumber: "CO-0042",
      requestedBy: "Presales Architect",
      businessJustification:
        "Add real-time fraud scoring gate before payment settlement.",
    });

    // 1. Publish PIN-protected review package
    const createReq = new Request("http://localhost/api/stateflow/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workflowId: baseline.workflowId,
        presetId: "ecommerce",
        workspaceId: baseline.workspaceId,
        baseline,
        changeOrder,
        proposedNodes,
        proposedEdges,
        proposedMetrics,
        accessPin: "4829",
      }),
    });
    const createRes = await createReviewHandler(createReq);
    expect(createRes.status).toBe(201);
    const createdJson = (await createRes.json()) as {
      ok: boolean;
      reviewToken: string;
      reviewUrl: string;
    };
    expect(createdJson.ok).toBe(true);
    expect(createdJson.reviewUrl).toContain(createdJson.reviewToken);
    const token = createdJson.reviewToken;

    // 2. Unauthenticated GET hides baseline & snapshot details when PIN required
    const lockedRes = await getReviewHandler(
      new Request(`http://localhost/api/stateflow/reviews/${token}`),
      { params: Promise.resolve({ reviewToken: token }) },
    );
    expect(lockedRes.status).toBe(200);
    const lockedJson = (await lockedRes.json()) as {
      requiresPin?: boolean;
      package: Partial<ClientReviewPackage>;
    };
    expect(lockedJson.requiresPin).toBe(true);
    expect(lockedJson.package.baseline).toBeUndefined();

    // 3. Verify wrong PIN returns 401 RFC 7807, valid PIN returns 200
    const badPinRes = await postReviewActionHandler(
      new Request(`http://localhost/api/stateflow/reviews/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "VERIFY_PIN", pin: "0000" }),
      }),
      { params: Promise.resolve({ reviewToken: token }) },
    );
    expect(badPinRes.status).toBe(401);

    const goodPinRes = await postReviewActionHandler(
      new Request(`http://localhost/api/stateflow/reviews/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "VERIFY_PIN", pin: "4829" }),
      }),
      { params: Promise.resolve({ reviewToken: token }) },
    );
    expect(goodPinRes.status).toBe(200);

    // 4. Unlocked GET hydrates full diff payload without leaking PIN
    const unlockedRes = await getReviewHandler(
      new Request(`http://localhost/api/stateflow/reviews/${token}`, {
        headers: { "x-stateflow-review-pin": "4829" },
      }),
      { params: Promise.resolve({ reviewToken: token }) },
    );
    expect(unlockedRes.status).toBe(200);
    const unlockedJson = (await unlockedRes.json()) as {
      package: ClientReviewPackage;
    };
    expect(unlockedJson.package.baseline.nodes.length).toBe(
      preset.baseNodes.length,
    );
    expect(unlockedJson.package.hashedPin).toBeUndefined();

    // 5. Post inline NODE comment
    const commentRes = await postReviewActionHandler(
      new Request(`http://localhost/api/stateflow/reviews/${token}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-stateflow-review-pin": "4829",
        },
        body: JSON.stringify({
          action: "ADD_COMMENT",
          targetType: "NODE",
          targetId: addedNode.id,
          targetLabel: addedNode.label,
          authorName: "Somchai VP",
          authorRole: "CLIENT",
          message: "Confirm p99 latency SLA under 150ms for Fraud ML Check.",
          pin: "4829",
        }),
      }),
      { params: Promise.resolve({ reviewToken: token }) },
    );
    expect(commentRes.status).toBe(201);

    // 6. Submit immutable APPROVED decision
    const decisionRes = await postReviewActionHandler(
      new Request(`http://localhost/api/stateflow/reviews/${token}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-stateflow-review-pin": "4829",
        },
        body: JSON.stringify({
          action: "SUBMIT_DECISION",
          decision: "APPROVED",
          signerName: "Arthit Sponsor",
          note: "Approved for Sprint 4 delivery.",
          pin: "4829",
        }),
      }),
      { params: Promise.resolve({ reviewToken: token }) },
    );
    expect(decisionRes.status).toBe(200);
    const decisionJson = (await decisionRes.json()) as {
      package: ClientReviewPackage;
    };
    expect(decisionJson.package.status).toBe("APPROVED");
    expect(decisionJson.package.clientSignatureName).toBe("Arthit Sponsor");
    expect(decisionJson.package.comments.length).toBe(1);
    expect(decisionJson.package.auditEvents.length).toBeGreaterThanOrEqual(3);

    // 7. Duplicate decision must fail with 409 Conflict
    const conflictRes = await postReviewActionHandler(
      new Request(`http://localhost/api/stateflow/reviews/${token}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-stateflow-review-pin": "4829",
        },
        body: JSON.stringify({
          action: "SUBMIT_DECISION",
          decision: "REJECTED",
          signerName: "Late Override",
          pin: "4829",
        }),
      }),
      { params: Promise.resolve({ reviewToken: token }) },
    );
    expect(conflictRes.status).toBe(409);

    // 8. Export signed quotation Markdown includes signature & comment count
    const markdown = generateChangeOrderQuotationMarkdown(
      preset,
      decisionJson.package.changeOrder,
      decisionJson.package.baseline,
      {
        currentNodes: proposedNodes,
        currentEdges: proposedEdges,
        currentMetrics: proposedMetrics,
        diff,
        reviewPackage: decisionJson.package,
      },
    );
    expect(markdown).toContain("APPROVED");
    expect(markdown).toContain("Arthit Sponsor");
    expect(markdown).toContain("1");
  });
});
