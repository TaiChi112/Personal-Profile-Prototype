import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { NextRequest } from "next/server";
import React from "react";
import { GET as getPresets } from "../../app/api/stateflow/presets/route";
import { POST as evaluateGraph } from "../../app/api/stateflow/evaluate/route";
import {
  GET as listWorkflows,
  POST as createWorkflow,
} from "../../app/api/stateflow/workflows/route";
import {
  DELETE as deleteWorkflow,
  GET as getWorkflow,
  PATCH as patchWorkflow,
} from "../../app/api/stateflow/workflows/[workflowId]/route";
import { POST as createReviewPackageRoute } from "../../app/api/stateflow/reviews/route";
import {
  GET as getReviewTokenRoute,
  POST as postReviewTokenRoute,
  PATCH as patchReviewTokenRoute,
} from "../../app/api/stateflow/reviews/[reviewToken]/route";
import {
  MemoryStateFlowReviewRepository,
  PrismaOpportunisticStateFlowReviewRepository,
  ResilientStateFlowReviewRepository,
  ReviewConflictError,
  ReviewInvalidPinError,
  ReviewNotFoundError,
  getStateFlowReviewRepository,
  setStateFlowReviewRepository,
} from "../../app/lib/stateflow/reviewRepository";
import {
  AddReviewCommentSchema,
  buildStateFlowResponseHeaders,
  CreateReviewPackageSchema,
  isPresetSlug,
  ReviewDecisionSchema,
  ReviewTokenActionSchema,
  validateGraphReferences,
  VerifyPinSchema,
} from "../../app/lib/stateflow/contracts";
import {
  MemoryStateFlowWorkflowRepository,
  PrismaStateFlowWorkflowRepository,
  ResilientStateFlowWorkflowRepository,
  type StateFlowWorkflowRepository,
  setStateFlowWorkflowRepository,
} from "../../app/lib/stateflow/workflowRepository";
import { StateDiagramRenderer } from "../../app/projects/(micro-apps)/stateflow-ai/components/StateDiagramRenderer";
import {
  calculateRequirementSliceMetrics,
  exportStateFlowBundle,
  filterGraphByRequirement,
  parseAndImportStateFlowBundle,
} from "../../app/projects/(micro-apps)/stateflow-ai/engine/bundleEngine";
import {
  generateChangeOrderQuotationMarkdown,
  generateQuotationReportMarkdown,
} from "../../app/projects/(micro-apps)/stateflow-ai/engine/codegenEngine";
import { calculateComplexityMetrics } from "../../app/projects/(micro-apps)/stateflow-ai/engine/complexityEngine";
import {
  ApprovalAuditEventSchema,
  buildChangeOrderDelta,
  canonicalizeJson,
  ChangeOrderDeltaSchema,
  ClientDecisionRequestSchema,
  ClientReviewPackageSchema,
  computeAuditEventHash,
  computeSowDiff,
  createSowBaselineSnapshot,
  ReviewCommentSchema,
  sha256Hex,
  SowBaselineSchema,
} from "../../app/projects/(micro-apps)/stateflow-ai/engine/sowDiffEngine";
import type {
  StateEdge,
  StateNode,
} from "../../app/projects/(micro-apps)/stateflow-ai/engine/types";
import {
  PRESET_BUSINESS_REQUIREMENTS,
  WORKFLOW_PRESETS,
} from "../../app/projects/(micro-apps)/stateflow-ai/store/presets";
import {
  composeGraph,
  migrateLocalStorageV2ToV3,
  useStateFlowStore,
} from "../../app/projects/(micro-apps)/stateflow-ai/store/useStateFlowStore";

if (typeof document === "undefined") {
  GlobalRegistrator.register();
}

describe("StateFlow AI Contract-First REST API & URL/UX Upgrade", () => {
  beforeEach(() => {
    setStateFlowWorkflowRepository(new MemoryStateFlowWorkflowRepository());
    const store = useStateFlowStore.getState();
    store.setPreset("ecommerce");
    store.setRole("client");
    store.setMobileTab("diagram");
  });

  it("validates clean URL preset slugs safely", () => {
    expect(isPresetSlug("ecommerce")).toBe(true);
    expect(isPresetSlug("pms")).toBe(true);
    expect(isPresetSlug("fintech")).toBe(true);
    expect(isPresetSlug("unknown-slug")).toBe(false);
    expect(isPresetSlug(null)).toBe(false);
  });

  it("returns versioned preset catalog from GET /api/stateflow/presets", async () => {
    const res = await getPresets();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.version).toBe("1.0");
    expect(json.presets).toHaveLength(3);
    expect(json.presets[0].sharePath).toBe("/projects/stateflow-ai/ecommerce");
  });

  it("evaluates graph complexity and codegen via POST /api/stateflow/evaluate", async () => {
    const ecom = WORKFLOW_PRESETS.ecommerce;
    const req = new NextRequest(
      "http://localhost:3000/api/stateflow/evaluate",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          presetId: "ecommerce",
          nodes: ecom.baseNodes,
          edges: ecom.baseEdges,
          includeCodegen: true,
        }),
      },
    );

    const res = await evaluateGraph(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.metrics.points).toBe(320);
    expect(json.metrics.cost).toBe(125000);
    expect(json.codegen.mermaid).toContain("stateDiagram-v2");
    expect(json.codegen.playwrightSpec).toContain("test.describe");
  });

  it("returns RFC 7807 problem+json when POST /api/stateflow/evaluate receives broken edge references", async () => {
    const ecom = WORKFLOW_PRESETS.ecommerce;
    const req = new NextRequest(
      "http://localhost:3000/api/stateflow/evaluate",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          presetId: "ecommerce",
          nodes: ecom.baseNodes,
          edges: [
            ...ecom.baseEdges,
            {
              id: "broken_edge",
              from: "missing_node",
              to: ecom.baseNodes[0].id,
              label: "broken",
              type: "forward",
              prob: "10%",
            },
          ],
        }),
      },
    );

    const res = await evaluateGraph(req);
    expect(res.status).toBe(400);
    expect(res.headers.get("content-type")).toContain(
      "application/problem+json",
    );
    const problem = await res.json();
    expect(problem.status).toBe(400);
    expect(problem.title).toBe("Broken State Edge Reference");
  });

  it("supports cursor pagination, preset filtering, Idempotency-Key replay, PATCH, and DELETE on /api/stateflow/workflows", async () => {
    const listPage1Res = await listWorkflows(
      new NextRequest("http://localhost:3000/api/stateflow/workflows?limit=2"),
    );
    expect(listPage1Res.status).toBe(200);
    const listPage1 = await listPage1Res.json();
    expect(listPage1.items).toHaveLength(2);
    expect(listPage1.total).toBe(3);
    expect(listPage1.nextCursor).toBeTruthy();

    const listPage2Res = await listWorkflows(
      new NextRequest(
        `http://localhost:3000/api/stateflow/workflows?limit=2&cursor=${encodeURIComponent(listPage1.nextCursor)}`,
      ),
    );
    const listPage2 = await listPage2Res.json();
    expect(listPage2.items).toHaveLength(1);
    expect(listPage2.nextCursor).toBeNull();

    const fintechOnlyRes = await listWorkflows(
      new NextRequest(
        "http://localhost:3000/api/stateflow/workflows?presetId=fintech",
      ),
    );
    const fintechOnly = await fintechOnlyRes.json();
    expect(fintechOnly.items).toHaveLength(1);
    expect(fintechOnly.items[0].id).toBe("wf-fintech-kyc-v1");

    const pms = WORKFLOW_PRESETS.pms;
    const createPayload = {
      title: "PMS Calibration Custom Snapshot",
      description: "Saved via test suite",
      presetId: "pms" as const,
      tags: ["pms", "snapshot"],
      activeAddons: [],
      nodes: pms.baseNodes,
      edges: pms.baseEdges,
    };

    const createReq1 = new NextRequest(
      "http://localhost:3000/api/stateflow/workflows",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": "idem-pms-snap-1",
        },
        body: JSON.stringify(createPayload),
      },
    );
    const createRes1 = await createWorkflow(createReq1);
    expect(createRes1.status).toBe(201);
    const created1 = await createRes1.json();
    expect(created1.idempotentReplay).toBe(false);

    const createReq2 = new NextRequest(
      "http://localhost:3000/api/stateflow/workflows",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": "idem-pms-snap-1",
        },
        body: JSON.stringify(createPayload),
      },
    );
    const createRes2 = await createWorkflow(createReq2);
    expect(createRes2.status).toBe(200);
    const created2 = await createRes2.json();
    expect(created2.idempotentReplay).toBe(true);
    expect(created2.workflow.id).toBe(created1.workflow.id);

    const getRes = await getWorkflow(
      new NextRequest(
        `http://localhost:3000/api/stateflow/workflows/${created1.workflow.id}`,
      ),
      { params: Promise.resolve({ workflowId: created1.workflow.id }) },
    );
    expect(getRes.status).toBe(200);

    const patchRes = await patchWorkflow(
      new NextRequest(
        `http://localhost:3000/api/stateflow/workflows/${created1.workflow.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: "PMS Calibration Updated" }),
        },
      ),
      { params: Promise.resolve({ workflowId: created1.workflow.id }) },
    );
    expect(patchRes.status).toBe(200);
    const patched = await patchRes.json();
    expect(patched.workflow.title).toBe("PMS Calibration Updated");

    const deleteRes = await deleteWorkflow(
      new NextRequest(
        `http://localhost:3000/api/stateflow/workflows/${created1.workflow.id}`,
        { method: "DELETE" },
      ),
      { params: Promise.resolve({ workflowId: created1.workflow.id }) },
    );
    expect(deleteRes.status).toBe(200);

    const notFoundRes = await getWorkflow(
      new NextRequest(
        `http://localhost:3000/api/stateflow/workflows/${created1.workflow.id}`,
      ),
      { params: Promise.resolve({ workflowId: created1.workflow.id }) },
    );
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.headers.get("content-type")).toContain(
      "application/problem+json",
    );
  });
});

describe("StateFlowWorkbench Responsive UX Component", () => {
  const originalFetch = globalThis.fetch;

  it("hydrates initialPresetId and switches mobile thumb-zone tabs cleanly with >= 44px touch targets", async () => {
    const repo = new MemoryStateFlowWorkflowRepository();
    const listData = await repo.list({ limit: 20 });

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/stateflow/workflows")) {
        return new Response(
          JSON.stringify({ ok: true, version: "1.0", ...listData }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch;

    const { createRoot } = await import("react-dom/client");
    const { StateFlowWorkbench } = await import(
      "../../app/projects/(micro-apps)/stateflow-ai/components/StateFlowWorkbench"
    );

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      root.render(
        React.createElement(StateFlowWorkbench, { initialPresetId: "fintech" }),
      );

      for (let i = 0; i < 20; i++) {
        if (useStateFlowStore.getState().presetId === "fintech") break;
        await new Promise((r) => setTimeout(r, 15));
      }
      expect(useStateFlowStore.getState().presetId).toBe("fintech");

      const inspectTab = container.querySelector(
        '[data-testid="mobile-tab-inspect"]',
      ) as HTMLButtonElement | null;
      expect(inspectTab).not.toBeNull();
      expect(inspectTab?.className).toContain("min-h-[44px]");
      expect(inspectTab?.getAttribute("aria-selected")).toBe("false");

      inspectTab?.click();
      await new Promise((r) => setTimeout(r, 60));

      expect(useStateFlowStore.getState().activeMobileTab).toBe("inspect");
      expect(inspectTab?.getAttribute("aria-selected")).toBe("true");
      const panelInspect = container.querySelector(
        '[data-testid="panel-inspect"]',
      );
      const panelDiagram = container.querySelector(
        '[data-testid="panel-diagram"]',
      );
      expect(panelInspect?.className).not.toContain("hidden lg:contents");
      expect(panelDiagram?.className).toContain("hidden lg:contents");
    } finally {
      root.unmount();
      container.remove();
      globalThis.fetch = originalFetch;
    }
  });
});

describe("EPIC-038: Requirement-Driven Studio, Portable JSON Bundle & Interactive CRUD", () => {
  beforeEach(() => {
    const store = useStateFlowStore.getState();
    store.setPreset("ecommerce");
    store.setSelectedRequirement("ALL");
    store.setRequirementFilterMode("dim");
  });

  it("provides Business Requirements for all presets and computes per-requirement cost & complexity attribution", () => {
    for (const presetId of ["ecommerce", "pms", "fintech"] as const) {
      const reqs = PRESET_BUSINESS_REQUIREMENTS[presetId];
      expect(reqs.length).toBeGreaterThanOrEqual(3);
      const preset = WORKFLOW_PRESETS[presetId];
      const slice = calculateRequirementSliceMetrics(
        reqs[0]!,
        preset.baseNodes,
        preset.baseEdges,
      );
      expect(slice.nodeCount).toBeGreaterThan(0);
      expect(slice.points).toBeGreaterThan(0);
      expect(slice.estimatedCostThb).toBeGreaterThan(0);
    }
  });

  it("filters and dims or isolates State Diagram nodes and edges when selecting a Business Requirement", () => {
    const preset = WORKFLOW_PRESETS.ecommerce;
    const reqs = PRESET_BUSINESS_REQUIREMENTS.ecommerce;

    const allResult = filterGraphByRequirement(
      preset.baseNodes,
      preset.baseEdges,
      reqs,
      "ALL",
      "dim",
    );
    expect(allResult.visibleNodes).toHaveLength(preset.baseNodes.length);
    expect(allResult.activeNodeIdSet.size).toBe(preset.baseNodes.length);

    const dimResult = filterGraphByRequirement(
      preset.baseNodes,
      preset.baseEdges,
      reqs,
      "BR-01",
      "dim",
    );
    expect(dimResult.visibleNodes).toHaveLength(preset.baseNodes.length);
    expect(dimResult.activeNodeIdSet.has("draft")).toBe(true);
    expect(dimResult.activeNodeIdSet.has("payment")).toBe(true);
    expect(dimResult.activeNodeIdSet.has("delivered")).toBe(false);

    const isolateResult = filterGraphByRequirement(
      preset.baseNodes,
      preset.baseEdges,
      reqs,
      "BR-01",
      "isolate",
    );
    expect(isolateResult.visibleNodes.map((n) => n.id)).toEqual([
      "draft",
      "payment",
      "processing",
    ]);
    expect(isolateResult.visibleEdges.map((e) => e.id)).toEqual([
      "e1",
      "e2",
      "e5",
      "e6",
      "e7",
      "e8",
    ]);
  });

  it("exports full or partial JSON bundles and imports them onto a New Blank Canvas (REPLACE) or merges them (MERGE)", () => {
    const store = useStateFlowStore.getState();
    store.setPreset("ecommerce");

    // 1. Export full project bundle
    const fullJson = store.exportJsonBundleString("FULL_PROJECT");
    const parsedFull = JSON.parse(fullJson);
    expect(parsedFull.schemaVersion).toBe("2.0");
    expect(parsedFull.bundleType).toBe("FULL_PROJECT");
    expect(parsedFull.graph.nodes).toHaveLength(5);
    expect(parsedFull.businessRequirements).toHaveLength(3);

    // 2. Switch to New Blank Canvas and verify minimal starter state
    store.startBlankCanvas("Imported E-Commerce Blank Test");
    expect(useStateFlowStore.getState().isBlankCanvasMode).toBe(true);
    expect(composeGraph(useStateFlowStore.getState()).nodes).toHaveLength(2);

    // 3. Import full JSON bundle onto Blank Canvas using REPLACE mode
    const importRes = store.importJsonBundle(fullJson, "REPLACE");
    expect(importRes.valid).toBe(true);
    expect(composeGraph(useStateFlowStore.getState()).nodes).toHaveLength(5);
    expect(composeGraph(useStateFlowStore.getState()).edges).toHaveLength(8);
    expect(useStateFlowStore.getState().requirements).toHaveLength(3);

    // 4. Export a single Business Requirement slice (BR-03) and MERGE onto a Blank Canvas
    const sliceBundle = exportStateFlowBundle({
      presetId: "ecommerce",
      projectTitle: "Fulfillment Slice",
      projectSubtitle: "Fulfillment & Packing",
      workflowSlug: "ecommerce_checkout_v2",
      quotaLimit: WORKFLOW_PRESETS.ecommerce.quotaLimit,
      baseCost: WORKFLOW_PRESETS.ecommerce.baseCost,
      basePoints: WORKFLOW_PRESETS.ecommerce.basePoints,
      nodes: WORKFLOW_PRESETS.ecommerce.baseNodes,
      edges: WORKFLOW_PRESETS.ecommerce.baseEdges,
      requirements: PRESET_BUSINESS_REQUIREMENTS.ecommerce,
      scope: "REQUIREMENT_SLICE",
      selectedRequirementId: "BR-03",
    });
    expect(sliceBundle.bundleType).toBe("REQUIREMENT_SLICE");
    expect(sliceBundle.businessRequirements.map((r) => r.id)).toEqual([
      "BR-03",
    ]);

    store.startBlankCanvas("Merge Target Canvas");
    const mergeRes = parseAndImportStateFlowBundle(
      JSON.stringify(sliceBundle),
      {
        nodes: composeGraph(useStateFlowStore.getState()).nodes,
        edges: composeGraph(useStateFlowStore.getState()).edges,
        requirements: useStateFlowStore.getState().requirements,
      },
      "MERGE",
    );
    expect(mergeRes.valid).toBe(true);
    expect(mergeRes.requirements?.some((r) => r.id === "BR-03")).toBe(true);
  });

  it("supports full interactive CRUD for Business Requirements, State Nodes, Edges, and Canvas Panel Toggles", () => {
    const store = useStateFlowStore.getState();

    store.upsertBusinessRequirement({
      id: "BR-99",
      code: "BR-99",
      title: "VIP Fraud Escalation",
      summary: "Escalate high-value orders to manual review.",
      acceptanceCriteria: ["Flag orders > 50,000 THB"],
      priority: "MUST",
      nodeIds: ["payment"],
      edgeIds: ["e2"],
    });
    expect(
      useStateFlowStore.getState().requirements.some((r) => r.id === "BR-99"),
    ).toBe(true);

    store.upsertNodeDirect(
      {
        id: "vip_review",
        label: "VIP Fraud Review",
        sub: "Manual Escalation",
        x: 490,
        y: 60,
        traffic: "4%",
        agentSpec: {
          httpMethod: "POST",
          apiPath: "/api/orders/vip-review",
          requestSchema: "OrderId & fraudScore",
          implementationNotes: "Requires fraudScore >= 80",
        },
      },
      ["BR-99"],
    );
    expect(
      composeGraph(useStateFlowStore.getState()).nodes.some(
        (n) => n.id === "vip_review",
      ),
    ).toBe(true);

    const edgeRes = store.upsertEdgeDirect(
      {
        id: "e_vip_1",
        from: "payment",
        to: "vip_review",
        label: "High Value",
        type: "forward",
        prob: "4%",
        guardCondition: "order.total > 50000",
      },
      ["BR-99"],
    );
    expect(edgeRes.ok).toBe(true);
    expect(
      composeGraph(useStateFlowStore.getState()).edges.some(
        (e) => e.id === "e_vip_1",
      ),
    ).toBe(true);

    store.deleteEdgeDirect("e_vip_1");
    expect(
      composeGraph(useStateFlowStore.getState()).edges.some(
        (e) => e.id === "e_vip_1",
      ),
    ).toBe(false);

    const delNodeRes = store.deleteNodeDirect("vip_review");
    expect(delNodeRes.ok).toBe(true);
    expect(
      composeGraph(useStateFlowStore.getState()).nodes.some(
        (n) => n.id === "vip_review",
      ),
    ).toBe(false);

    store.deleteBusinessRequirement("BR-99");
    expect(
      useStateFlowStore.getState().requirements.some((r) => r.id === "BR-99"),
    ).toBe(false);

    // Canvas panel toggles (EPIC-039 clean Studio default: drawers closed, req bar open)
    expect(useStateFlowStore.getState().panelVisibility.leftSidebar).toBe(
      false,
    );
    expect(useStateFlowStore.getState().panelVisibility.rightSidebar).toBe(
      false,
    );
    expect(useStateFlowStore.getState().panelVisibility.requirementBar).toBe(
      true,
    );
    store.toggleCanvasPanel("leftSidebar");
    expect(useStateFlowStore.getState().panelVisibility.leftSidebar).toBe(true);
    store.toggleCanvasPanel("focus_all");
    expect(useStateFlowStore.getState().panelVisibility.leftSidebar).toBe(
      false,
    );
    expect(useStateFlowStore.getState().panelVisibility.rightSidebar).toBe(
      false,
    );
    expect(useStateFlowStore.getState().panelVisibility.requirementBar).toBe(
      false,
    );
    store.toggleCanvasPanel("focus_all");
    expect(useStateFlowStore.getState().panelVisibility.requirementBar).toBe(
      true,
    );
  });
});

describe("EPIC-039: Resilient Repository Failover, Business Requirements API Persistence & Neutral Naming", () => {
  afterEach(() => {
    setStateFlowWorkflowRepository(new MemoryStateFlowWorkflowRepository());
  });

  it("uses neutral domain naming for all StateFlow presets without leaking internal rsxyz/EPIC-032 labels", () => {
    expect(WORKFLOW_PRESETS.pms.name).toBe("HR Goal & Calibration Workflow");
    for (const preset of Object.values(WORKFLOW_PRESETS)) {
      expect(preset.name.toLowerCase()).not.toContain("rsxyz");
      expect(preset.name).not.toContain("EPIC-032");
      expect(preset.workflowSlug.toLowerCase()).not.toContain("rsxyz");
    }
  });

  it("persists and restores businessRequirements across /api/stateflow/workflows POST -> GET round-trip", async () => {
    setStateFlowWorkflowRepository(new MemoryStateFlowWorkflowRepository());
    const ecom = WORKFLOW_PRESETS.ecommerce;
    const customReqs = [
      {
        id: "BR-API-01",
        code: "BR-API-01",
        title: "API Persistent Requirement",
        summary: "Saved via POST /api/stateflow/workflows",
        priority: "MUST" as const,
        acceptanceCriteria: ["Persist nodes and requirements together"],
        nodeIds: ["draft", "payment"],
        edgeIds: ["e1"],
      },
    ];

    const createRes = await createWorkflow(
      new NextRequest("http://localhost:3000/api/stateflow/workflows", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": "epic039-req-roundtrip-1",
        },
        body: JSON.stringify({
          title: "Roundtrip With Requirements",
          description: "EPIC-039 requirement persistence test",
          presetId: "ecommerce",
          tags: ["epic-039"],
          activeAddons: [],
          nodes: ecom.baseNodes,
          edges: ecom.baseEdges,
          businessRequirements: customReqs,
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    const createdJson = await createRes.json();
    expect(createdJson.workflow.businessRequirements).toHaveLength(1);
    expect(createdJson.workflow.businessRequirements[0].id).toBe("BR-API-01");

    const fetchedRes = await getWorkflow(
      new NextRequest(
        `http://localhost:3000/api/stateflow/workflows/${createdJson.workflow.id}`,
      ),
      { params: Promise.resolve({ workflowId: createdJson.workflow.id }) },
    );
    expect(fetchedRes.status).toBe(200);
    const fetchedJson = await fetchedRes.json();
    expect(fetchedJson.workflow.businessRequirements[0].title).toBe(
      "API Persistent Requirement",
    );
  });

  it("fails over cleanly from slow or throwing Prisma primary to MemoryStateFlowWorkflowRepository within timeout guard", async () => {
    const fallback = new MemoryStateFlowWorkflowRepository();
    const slowPrimary: StateFlowWorkflowRepository = {
      getStorageMode: () => "prisma_postgres",
      async list() {
        return new Promise((resolve) =>
          setTimeout(
            () => resolve({ items: [], nextCursor: null, total: 0 }),
            150,
          ),
        );
      },
      async getById() {
        throw new Error("Simulated Postgres connection refused");
      },
      async create() {
        throw new Error("Simulated write failure");
      },
      async update() {
        return null;
      },
      async delete() {
        return false;
      },
    };

    const resilient = new ResilientStateFlowWorkflowRepository({
      primary: slowPrimary,
      fallback,
      timeoutMs: 30,
      hasDatabaseConnection: () => true,
    });

    const listRes = await resilient.list({ limit: 10 });
    expect(listRes.items.length).toBe(3);
    expect(resilient.getStorageMode()).toBe("memory_fallback");

    const missing = await resilient.getById("wf-ecommerce-checkout-v1");
    expect(missing?.id).toBe("wf-ecommerce-checkout-v1");
    expect(resilient.getStorageMode()).toBe("memory_fallback");
  });

  it("maps Prisma rows accurately in PrismaStateFlowWorkflowRepository", async () => {
    const ecom = WORKFLOW_PRESETS.ecommerce;
    const createdDate = new Date("2026-11-14T12:00:00.000Z");
    const mockPrismaClient = {
      stateFlowWorkflow: {
        findMany: async () => [
          {
            id: "wf-pg-001",
            presetId: "ecommerce",
            title: "PG Snapshot",
            description: "Stored in Postgres",
            tagsJson: ["pg"],
            addonsJson: [],
            nodesJson: ecom.baseNodes,
            edgesJson: ecom.baseEdges,
            reqsJson: PRESET_BUSINESS_REQUIREMENTS.ecommerce,
            metricsJson: {
              nodeCount: 5,
              edgeCount: 8,
              cyclomatic: 5,
              possiblePaths: 22,
              points: 320,
              cost: 125000,
              overQuota: false,
              costDeltaFromBase: 0,
            },
            source: "USER_SNAPSHOT",
            version: 1,
            createdAt: createdDate,
            updatedAt: createdDate,
          },
        ],
        count: async () => 1,
        findUnique: async () => null,
        create: async () => {
          throw new Error("unused");
        },
        update: async () => {
          throw new Error("unused");
        },
        delete: async () => {
          throw new Error("unused");
        },
      },
      stateFlowWorkflowRevision: {
        create: async () => ({}),
      },
    };

    const prismaRepo = new PrismaStateFlowWorkflowRepository(mockPrismaClient);
    const res = await prismaRepo.list({ limit: 10 });
    expect(res.total).toBe(1);
    expect(res.items[0]?.id).toBe("wf-pg-001");
    expect(res.items[0]?.businessRequirements.length).toBeGreaterThanOrEqual(3);
  });
});

describe("EPIC-039 QA Audit: Edge-case Malformed .stateflow.json & Broken Reference Rejection", () => {
  const baseState = {
    nodes: WORKFLOW_PRESETS.ecommerce.baseNodes,
    edges: WORKFLOW_PRESETS.ecommerce.baseEdges,
    requirements: PRESET_BUSINESS_REQUIREMENTS.ecommerce,
  };

  it("rejects syntactically malformed JSON strings", () => {
    const result = parseAndImportStateFlowBundle(
      "{ invalid json format",
      baseState,
      "REPLACE",
    );
    expect(result.valid).toBe(false);
    expect(result.error).toBeDefined();
  });

  it("rejects non-object root JSON values (array, string, number, null)", () => {
    const cases = ["[]", '"just a string"', "12345", "null", "true"];
    for (const raw of cases) {
      const result = parseAndImportStateFlowBundle(raw, baseState, "REPLACE");
      expect(result.valid).toBe(false);
      expect(result.error).toContain("JSON root must be an object");
    }
  });

  it("rejects JSON bundles with missing or empty nodes array", () => {
    const missingNodes = parseAndImportStateFlowBundle(
      JSON.stringify({ edges: [] }),
      baseState,
      "REPLACE",
    );
    expect(missingNodes.valid).toBe(false);
    expect(missingNodes.error).toContain("non-empty 'nodes' array");

    const emptyNodes = parseAndImportStateFlowBundle(
      JSON.stringify({ nodes: [] }),
      baseState,
      "REPLACE",
    );
    expect(emptyNodes.valid).toBe(false);
    expect(emptyNodes.error).toContain("non-empty 'nodes' array");
  });

  it("rejects node definitions missing valid id string", () => {
    const missingId = parseAndImportStateFlowBundle(
      JSON.stringify({ nodes: [{ label: "No ID Node" }] }),
      baseState,
      "REPLACE",
    );
    expect(missingId.valid).toBe(false);
    expect(missingId.error).toContain("missing a valid 'id'");

    const emptyId = parseAndImportStateFlowBundle(
      JSON.stringify({ nodes: [{ id: "   ", label: "Empty ID" }] }),
      baseState,
      "REPLACE",
    );
    expect(emptyId.valid).toBe(false);
    expect(emptyId.error).toContain("missing a valid 'id'");
  });

  it("rejects edge definitions missing from or to node properties", () => {
    const missingTo = parseAndImportStateFlowBundle(
      JSON.stringify({
        nodes: [{ id: "n1", label: "Node 1" }],
        edges: [{ id: "e1", from: "n1" }],
      }),
      baseState,
      "REPLACE",
    );
    expect(missingTo.valid).toBe(false);
    expect(missingTo.error).toContain("must include 'from' and 'to' node IDs");
  });

  it("rejects edges referencing non-existent nodes", () => {
    const brokenRef = parseAndImportStateFlowBundle(
      JSON.stringify({
        nodes: [{ id: "n1", label: "Node 1" }],
        edges: [{ id: "e1", from: "n1", to: "non_existent_node" }],
      }),
      baseState,
      "REPLACE",
    );
    expect(brokenRef.valid).toBe(false);
    expect(brokenRef.error).toContain("references missing node");
    expect(brokenRef.error).toContain("non_existent_node");
  });

  it("rejects JSON bundles with duplicate node IDs", () => {
    const duplicateNodes = parseAndImportStateFlowBundle(
      JSON.stringify({
        nodes: [
          { id: "node_1", label: "Node 1" },
          { id: "node_1", label: "Duplicate Node 1" },
        ],
        edges: [],
      }),
      baseState,
      "REPLACE",
    );
    expect(duplicateNodes.valid).toBe(false);
    expect(duplicateNodes.error).toContain("Duplicate node id 'node_1'");
  });

  it("rejects edges with whitespace-only from or to IDs", () => {
    const blankFrom = parseAndImportStateFlowBundle(
      JSON.stringify({
        nodes: [{ id: "n1", label: "Node 1" }],
        edges: [{ id: "e1", from: "   ", to: "n1" }],
      }),
      baseState,
      "REPLACE",
    );
    expect(blankFrom.valid).toBe(false);
    expect(blankFrom.error).toContain("must include 'from' and 'to' node IDs");

    const blankTo = parseAndImportStateFlowBundle(
      JSON.stringify({
        nodes: [{ id: "n1", label: "Node 1" }],
        edges: [{ id: "e1", from: "n1", to: "   " }],
      }),
      baseState,
      "REPLACE",
    );
    expect(blankTo.valid).toBe(false);
    expect(blankTo.error).toContain("must include 'from' and 'to' node IDs");
  });

  it("auto-disambiguates duplicate edge IDs without failing valid graph structure", () => {
    const duplicateEdges = parseAndImportStateFlowBundle(
      JSON.stringify({
        nodes: [
          { id: "n1", label: "Node 1" },
          { id: "n2", label: "Node 2" },
        ],
        edges: [
          { id: "e_dup", from: "n1", to: "n2" },
          { id: "e_dup", from: "n2", to: "n1" },
        ],
      }),
      baseState,
      "REPLACE",
    );
    expect(duplicateEdges.valid).toBe(true);
    expect(duplicateEdges.edges).toBeDefined();
    expect(duplicateEdges.edges?.length).toBe(2);
    expect(duplicateEdges.edges?.[0].id).toBe("e_dup");
    expect(duplicateEdges.edges?.[1].id).toBe("e_dup_2");
  });

  it("auto-disambiguates duplicate requirement IDs and strips empty acceptance criteria", () => {
    const bundleWithDuplicateReqs = parseAndImportStateFlowBundle(
      JSON.stringify({
        nodes: [
          {
            id: "n1",
            label: "Node 1",
            acceptanceCriteria: ["AC 1", "", "   ", "AC 2"],
          },
          { id: "n2", label: "Node 2" },
        ],
        edges: [{ id: "e1", from: "n1", to: "n2" }],
        businessRequirements: [
          {
            id: "BR-01",
            title: "First Requirement",
            acceptanceCriteria: ["Valid criterion", "", "  "],
            nodeIds: ["n1"],
            edgeIds: ["e1"],
          },
          {
            id: "BR-01",
            title: "Duplicate Requirement",
            acceptanceCriteria: ["Second valid criterion"],
            nodeIds: ["n2"],
            edgeIds: ["e1"],
          },
        ],
      }),
      baseState,
      "REPLACE",
    );

    expect(bundleWithDuplicateReqs.valid).toBe(true);
    expect(bundleWithDuplicateReqs.requirements).toHaveLength(2);
    expect(bundleWithDuplicateReqs.requirements?.[0].id).toBe("BR-01");
    expect(bundleWithDuplicateReqs.requirements?.[1].id).toBe("BR-01_2");
    expect(
      bundleWithDuplicateReqs.requirements?.[0].acceptanceCriteria,
    ).toEqual(["Valid criterion"]);

    // Verify node acceptance criteria whitespace stripping
    const node1 = bundleWithDuplicateReqs.nodes?.find((n) => n.id === "n1");
    expect(node1?.acceptanceCriteria).toEqual(["AC 1", "AC 2"]);
  });

  it("validates graph references via validateGraphReferences helper", () => {
    const brokenTarget = validateGraphReferences(
      [{ id: "n1" }],
      [{ id: "e1", from: "n1", to: "missing_target" }],
    );
    expect(brokenTarget).toContain("missing target node 'missing_target'");

    const brokenSource = validateGraphReferences(
      [{ id: "n2" }],
      [{ id: "e1", from: "missing_source", to: "n2" }],
    );
    expect(brokenSource).toContain("missing source node 'missing_source'");

    const validGraph = validateGraphReferences(
      [{ id: "n1" }, { id: "n2" }],
      [{ id: "e1", from: "n1", to: "n2" }],
    );
    expect(validGraph).toBeNull();
  });
});

describe("EPIC-039 QA Audit: Seamless localStorage Schema Migration (v2 to v3)", () => {
  it("migrates legacy v2 store with missing requirements into v3 format and cleans up legacy key", () => {
    const storeMap = new Map<string, string>();
    const mockStorage = {
      getItem: (key: string) => storeMap.get(key) ?? null,
      setItem: (key: string, value: string) => storeMap.set(key, value),
      removeItem: (key: string) => storeMap.delete(key),
    };

    storeMap.set(
      "stateflow-ai-studio-store-v2",
      JSON.stringify({
        state: {
          presetId: "fintech",
          baseNodes: WORKFLOW_PRESETS.fintech.baseNodes,
          baseEdges: WORKFLOW_PRESETS.fintech.baseEdges,
          activeAddons: [],
        },
        version: 2,
      }),
    );

    const migrated = migrateLocalStorageV2ToV3(mockStorage);
    expect(migrated).toBe(true);

    const v3Raw = storeMap.get("stateflow-ai-studio-store-v3");
    expect(v3Raw).not.toBeNull();
    const v3Parsed = JSON.parse(v3Raw!);
    expect(v3Parsed.version).toBe(3);
    expect(v3Parsed.state.presetId).toBe("fintech");
    expect(Array.isArray(v3Parsed.state.requirements)).toBe(true);
    expect(v3Parsed.state.requirements.length).toBeGreaterThanOrEqual(3);
    expect(v3Parsed.state.selectedRequirementId).toBe("ALL");
    expect(v3Parsed.state.requirementFilterMode).toBe("dim");
    expect(v3Parsed.state.panelVisibility.leftSidebar).toBe(false);
    expect(v3Parsed.state.persistenceModeBadge).toBe("memory_fallback");

    // Legacy key should be removed upon successful migration
    expect(storeMap.has("stateflow-ai-studio-store-v2")).toBe(false);
  });

  it("preserves existing v3 state and does not overwrite user edits with stale v2 data", () => {
    const storeMap = new Map<string, string>();
    const mockStorage = {
      getItem: (key: string) => storeMap.get(key) ?? null,
      setItem: (key: string, value: string) => storeMap.set(key, value),
      removeItem: (key: string) => storeMap.delete(key),
    };

    // Stale v2 key left in storage
    storeMap.set(
      "stateflow-ai-studio-store-v2",
      JSON.stringify({
        state: { presetId: "ecommerce", customProjectTitle: "Old V2 Title" },
        version: 2,
      }),
    );

    // Active v3 key with current user work
    storeMap.set(
      "stateflow-ai-studio-store-v3",
      JSON.stringify({
        state: { presetId: "pms", customProjectTitle: "Current V3 Work" },
        version: 3,
      }),
    );

    // Calling migration without force should NOT overwrite v3
    const migrated = migrateLocalStorageV2ToV3(mockStorage);
    expect(migrated).toBe(false);

    const currentV3 = JSON.parse(storeMap.get("stateflow-ai-studio-store-v3")!);
    expect(currentV3.state.customProjectTitle).toBe("Current V3 Work");
    expect(currentV3.state.presetId).toBe("pms");

    // Calling migration with force: true should overwrite
    const forced = migrateLocalStorageV2ToV3(mockStorage, { force: true });
    expect(forced).toBe(true);
    const overwrittenV3 = JSON.parse(
      storeMap.get("stateflow-ai-studio-store-v3")!,
    );
    expect(overwrittenV3.state.customProjectTitle).toBe("Old V2 Title");
  });

  it("migrates legacy v1 ssot store key gracefully", () => {
    const storeMap = new Map<string, string>();
    const mockStorage = {
      getItem: (key: string) => storeMap.get(key) ?? null,
      setItem: (key: string, value: string) => storeMap.set(key, value),
      removeItem: (key: string) => storeMap.delete(key),
    };

    storeMap.set(
      "stateflow-ai-ssot-store-v1",
      JSON.stringify({
        state: {
          presetId: "ecommerce",
          baseNodes: WORKFLOW_PRESETS.ecommerce.baseNodes,
          baseEdges: WORKFLOW_PRESETS.ecommerce.baseEdges,
        },
      }),
    );

    const migrated = migrateLocalStorageV2ToV3(mockStorage);
    expect(migrated).toBe(true);

    const v3Raw = storeMap.get("stateflow-ai-studio-store-v3");
    expect(v3Raw).not.toBeNull();
    const v3Parsed = JSON.parse(v3Raw!);
    expect(v3Parsed.version).toBe(3);
    expect(v3Parsed.state.requirements.length).toBeGreaterThanOrEqual(3);
    expect(storeMap.has("stateflow-ai-ssot-store-v1")).toBe(false);
  });

  it("returns false when no legacy store exists", () => {
    const storeMap = new Map<string, string>();
    const mockStorage = {
      getItem: (key: string) => storeMap.get(key) ?? null,
      setItem: (key: string, value: string) => storeMap.set(key, value),
      removeItem: (key: string) => storeMap.delete(key),
    };

    const migrated = migrateLocalStorageV2ToV3(mockStorage);
    expect(migrated).toBe(false);
  });
});

describe("EPIC-039 QA Audit: Keyboard Escape Dismissal, ARIA Attributes & Mobile Ergonomics", () => {
  it("dismisses CustomStateModal on Escape keydown and provides ARIA dialog attributes", async () => {
    let closed = false;
    const { createRoot } = await import("react-dom/client");
    const { CustomStateModal } = await import(
      "../../app/projects/(micro-apps)/stateflow-ai/components/CustomStateModal"
    );

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      root.render(
        React.createElement(CustomStateModal, {
          open: true,
          onClose: () => {
            closed = true;
          },
        }),
      );
      await new Promise((r) => setTimeout(r, 60));

      const dialog = container.querySelector('[role="dialog"]');
      expect(dialog).not.toBeNull();
      expect(dialog?.getAttribute("aria-modal")).toBe("true");
      expect(dialog?.getAttribute("aria-labelledby")).toBe(
        "custom-state-modal-title",
      );

      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      await new Promise((r) => setTimeout(r, 50));
      expect(closed).toBe(true);
    } finally {
      root.unmount();
      container.remove();
    }
  });

  it("dismisses JsonBundleAndCrudModal on Escape keydown and provides ARIA dialog attributes", async () => {
    let closed = false;
    const { createRoot } = await import("react-dom/client");
    const { JsonBundleAndCrudModal } = await import(
      "../../app/projects/(micro-apps)/stateflow-ai/components/JsonBundleAndCrudModal"
    );

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      root.render(
        React.createElement(JsonBundleAndCrudModal, {
          open: true,
          initialTab: "io",
          onClose: () => {
            closed = true;
          },
        }),
      );
      await new Promise((r) => setTimeout(r, 60));

      const dialog = container.querySelector('[role="dialog"]');
      expect(dialog).not.toBeNull();
      expect(dialog?.getAttribute("aria-modal")).toBe("true");

      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      await new Promise((r) => setTimeout(r, 50));
      expect(closed).toBe(true);
    } finally {
      root.unmount();
      container.remove();
    }
  });

  it("dismisses Hub diagnostics popover on Escape keydown and enforces ARIA attributes", async () => {
    const { createRoot } = await import("react-dom/client");
    const { StateFlowProjectGridHub } = await import(
      "../../app/projects/(micro-apps)/stateflow-ai/components/ProjectGridHubAndRequirements"
    );

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      root.render(
        React.createElement(StateFlowProjectGridHub, {
          onSelectPreset: () => {},
          onStartBlank: () => {},
          onOpenImportModal: () => {},
        }),
      );
      await new Promise((r) => setTimeout(r, 60));

      const diagBtn = container.querySelector(
        '[data-testid="hub-diagnostics-btn"]',
      ) as HTMLButtonElement | null;
      expect(diagBtn).not.toBeNull();
      expect(diagBtn?.getAttribute("aria-expanded")).toBe("false");
      expect(diagBtn?.getAttribute("aria-haspopup")).toBe("dialog");

      diagBtn?.click();
      await new Promise((r) => setTimeout(r, 60));
      expect(diagBtn?.getAttribute("aria-expanded")).toBe("true");
      expect(
        container.querySelector('[data-testid="hub-diagnostics-popover"]'),
      ).not.toBeNull();

      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      await new Promise((r) => setTimeout(r, 60));
      expect(
        container.querySelector('[data-testid="hub-diagnostics-popover"]'),
      ).toBeNull();
      expect(diagBtn?.getAttribute("aria-expanded")).toBe("false");
    } finally {
      root.unmount();
      container.remove();
    }
  });

  it("dismisses slide-over drawers and Studio Engine Status popover via Escape key", async () => {
    const { createRoot } = await import("react-dom/client");
    const { StateFlowWorkbench } = await import(
      "../../app/projects/(micro-apps)/stateflow-ai/components/StateFlowWorkbench"
    );

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      root.render(
        React.createElement(StateFlowWorkbench, {
          initialPresetId: "ecommerce",
        }),
      );
      await new Promise((r) => setTimeout(r, 30));

      const store = useStateFlowStore.getState();

      store.toggleCanvasPanel("leftSidebar");
      await new Promise((r) => setTimeout(r, 60));
      expect(useStateFlowStore.getState().panelVisibility.leftSidebar).toBe(
        true,
      );

      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      await new Promise((r) => setTimeout(r, 60));
      expect(useStateFlowStore.getState().panelVisibility.leftSidebar).toBe(
        false,
      );

      store.toggleCanvasPanel("rightSidebar");
      await new Promise((r) => setTimeout(r, 60));
      expect(useStateFlowStore.getState().panelVisibility.rightSidebar).toBe(
        true,
      );

      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      await new Promise((r) => setTimeout(r, 60));
      expect(useStateFlowStore.getState().panelVisibility.rightSidebar).toBe(
        false,
      );

      const popoverBtn = container.querySelector(
        '[data-testid="engine-status-popover-btn"]',
      ) as HTMLButtonElement | null;
      if (popoverBtn) {
        expect(popoverBtn.getAttribute("aria-haspopup")).toBe("dialog");
        popoverBtn.click();
        await new Promise((r) => setTimeout(r, 60));
        expect(
          container.querySelector('[data-testid="engine-status-popover"]'),
        ).not.toBeNull();

        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
        await new Promise((r) => setTimeout(r, 60));
        expect(
          container.querySelector('[data-testid="engine-status-popover"]'),
        ).toBeNull();
      }
    } finally {
      root.unmount();
      container.remove();
    }
  });
});

describe("EPIC-039 QA Audit: Full Workflow CRUD & Requirements Resilience under Disconnected Primary", () => {
  it("performs full CRUD operations and persists businessRequirements through memory fallback when Prisma throws connection refused", async () => {
    const throwingClient = {
      stateFlowWorkflow: {
        findMany: async () => {
          throw new Error("Simulated Postgres ECONNREFUSED");
        },
        count: async () => {
          throw new Error("Simulated Postgres ECONNREFUSED");
        },
        findUnique: async () => {
          throw new Error("Simulated Postgres ECONNREFUSED");
        },
        create: async () => {
          throw new Error("Simulated Postgres ECONNREFUSED");
        },
        update: async () => {
          throw new Error("Simulated Postgres ECONNREFUSED");
        },
        delete: async () => {
          throw new Error("Simulated Postgres ECONNREFUSED");
        },
      },
      stateFlowWorkflowRevision: {
        create: async () => {
          throw new Error("Simulated Postgres ECONNREFUSED");
        },
      },
    };

    const primary = new PrismaStateFlowWorkflowRepository(throwingClient);
    const fallback = new MemoryStateFlowWorkflowRepository();
    const resilientRepo = new ResilientStateFlowWorkflowRepository({
      primary,
      fallback,
      timeoutMs: 50,
    });

    // 1. CREATE
    const ecom = WORKFLOW_PRESETS.ecommerce;
    const reqs = PRESET_BUSINESS_REQUIREMENTS.ecommerce;
    const createResult = await resilientRepo.create({
      presetId: "ecommerce",
      title: "Resilient Offline Snapshot",
      description: "Tested without active Postgres",
      tags: ["offline", "resilient"],
      activeAddons: [],
      nodes: ecom.baseNodes,
      edges: ecom.baseEdges,
      businessRequirements: reqs,
    });
    expect(createResult.idempotentReplay).toBe(false);
    expect(createResult.workflow.id).toContain("wf-ecommerce-");
    expect(createResult.workflow.businessRequirements.length).toBe(reqs.length);

    // 2. GET BY ID
    const fetched = await resilientRepo.getById(createResult.workflow.id);
    expect(fetched).not.toBeNull();
    expect(fetched?.title).toBe("Resilient Offline Snapshot");
    expect(fetched?.businessRequirements[0]?.code).toBe(reqs[0]?.code);

    // 3. LIST
    const listResult = await resilientRepo.list({
      limit: 10,
      presetId: "ecommerce",
    });
    expect(
      listResult.items.some((w) => w.id === createResult.workflow.id),
    ).toBe(true);

    // 4. UPDATE (PATCH)
    const updated = await resilientRepo.update(createResult.workflow.id, {
      title: "Updated Resilient Offline Snapshot",
    });
    expect(updated).not.toBeNull();
    expect(updated?.title).toBe("Updated Resilient Offline Snapshot");
    expect(updated?.businessRequirements.length).toBe(reqs.length);

    // 5. DELETE
    const deleted = await resilientRepo.delete(createResult.workflow.id);
    expect(deleted).toBe(true);

    const afterDelete = await resilientRepo.getById(createResult.workflow.id);
    expect(afterDelete).toBeNull();
  });

  it("verifies PrismaStateFlowWorkflowRepository records revisions with bundleJson matching schema.prisma on create and update", async () => {
    const createdRevisions: any[] = [];
    const workflowStore: any[] = [];

    const mockPrismaClient: any = {
      stateFlowWorkflow: {
        create: async ({ data }: any) => {
          const row = {
            id: `wf-test-${Date.now()}`,
            presetId: data.presetId,
            title: data.title,
            description: data.description,
            tagsJson: data.tagsJson,
            addonsJson: data.addonsJson,
            nodesJson: data.nodesJson,
            edgesJson: data.edgesJson,
            reqsJson: data.reqsJson,
            metricsJson: data.metricsJson,
            source: data.source,
            version: 1,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          workflowStore.push(row);
          return row;
        },
        findUnique: async ({ where }: any) => {
          return workflowStore.find((w) => w.id === where.id) ?? null;
        },
        update: async ({ where, data }: any) => {
          const idx = workflowStore.findIndex((w) => w.id === where.id);
          if (idx === -1) throw new Error("Not found");
          const existing = workflowStore[idx];
          const updated = {
            ...existing,
            ...data,
            version: existing.version + 1,
            updatedAt: new Date(),
          };
          workflowStore[idx] = updated;
          return updated;
        },
      },
      stateFlowWorkflowRevision: {
        create: async ({ data }: any) => {
          createdRevisions.push(data);
          return { id: `rev-${Date.now()}`, ...data };
        },
      },
    };

    const prismaRepo = new PrismaStateFlowWorkflowRepository(mockPrismaClient);
    const ecom = WORKFLOW_PRESETS.ecommerce;

    const { workflow } = await prismaRepo.create({
      title: "Prisma Revision Contract Test",
      description: "Verifies bundleJson field",
      presetId: "ecommerce",
      tags: ["test"],
      activeAddons: [],
      nodes: ecom.baseNodes,
      edges: ecom.baseEdges,
    });

    expect(createdRevisions.length).toBe(1);
    expect(createdRevisions[0].workflowId).toBe(workflow.id);
    expect(createdRevisions[0].version).toBe(1);
    expect(createdRevisions[0].bundleJson).toBeDefined();
    expect(createdRevisions[0].bundleJson.nodes).toBeDefined();
    expect(createdRevisions[0].snapshotJson).toBeUndefined();

    // Verify update also logs a revision with bundleJson
    await prismaRepo.update(workflow.id, {
      title: "Prisma Revision Contract Test Updated",
    });

    expect(createdRevisions.length).toBe(2);
    expect(createdRevisions[1].version).toBe(2);
    expect(createdRevisions[1].bundleJson).toBeDefined();
    expect(createdRevisions[1].bundleJson.metrics).toBeDefined();
  });
});

describe("EPIC-039 Automated axe-core WCAG Accessibility Audit", () => {
  it("verifies zero automated WCAG violations across modals, drawers, and workbench", async () => {
    const axe = (await import("axe-core")).default;
    const { createRoot } = await import("react-dom/client");
    const { CustomStateModal } = await import(
      "../../app/projects/(micro-apps)/stateflow-ai/components/CustomStateModal"
    );
    const { JsonBundleAndCrudModal } = await import(
      "../../app/projects/(micro-apps)/stateflow-ai/components/JsonBundleAndCrudModal"
    );
    const { StateFlowWorkbench } = await import(
      "../../app/projects/(micro-apps)/stateflow-ai/components/StateFlowWorkbench"
    );

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    const store = useStateFlowStore.getState();
    store.toggleCanvasPanel("leftSidebar");
    store.toggleCanvasPanel("rightSidebar");

    root.render(
      React.createElement(
        "div",
        null,
        React.createElement(CustomStateModal, {
          open: true,
          onClose: () => {},
        }),
        React.createElement(JsonBundleAndCrudModal, {
          open: true,
          initialTab: "crud",
          onClose: () => {},
        }),
        React.createElement(StateFlowWorkbench, {
          initialPresetId: "ecommerce",
        }),
      ),
    );

    await new Promise((r) => setTimeout(r, 80));

    const results = await axe.run(container, {
      rules: {
        "color-contrast": { enabled: false }, // happy-dom does not compute actual CSS styles/colors
      },
    });

    try {
      root.unmount();
      container.remove();
    } catch {}

    const violations = results.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.map((n) => n.html),
    }));

    expect(violations).toEqual([]);
  });
});

describe("EPIC-040: Change-Order Impact Summary & Quotation Alignment", () => {
  it("emits Change-Order Impact Summary and Baseline vs. Scope Impact in quotation markdown export", () => {
    const preset = WORKFLOW_PRESETS.ecommerce;
    const metrics = calculateComplexityMetrics(
      preset.baseNodes,
      preset.baseEdges,
      preset.quotaLimit,
      preset.baseCost,
    );
    const markdown = generateQuotationReportMarkdown(
      preset,
      preset.baseNodes,
      preset.baseEdges,
      metrics,
    );

    expect(markdown).toContain(
      "# StateFlow AI Executive Quotation & Complexity Report",
    );
    expect(markdown).toContain(
      "## Change-Order Impact Summary (Baseline vs. Scope Impact)",
    );
    expect(markdown).toContain("Baseline vs. Scope Impact");
    expect(markdown).toContain("Baseline Scope Status:");
    expect(markdown).toContain("Scope Delta Impact:");
    expect(markdown).toContain("Regression Blast Radius:");
    expect(markdown).toContain("Commercial Governance Status:");
    expect(markdown).toContain("WITHIN BASELINE SOW");
  });

  it("renders Change-Order Impact Summary card in RightInspectorSidebar client view", async () => {
    const { createRoot } = await import("react-dom/client");
    const { RightInspectorSidebar } = await import(
      "../../app/projects/(micro-apps)/stateflow-ai/components/RightInspectorSidebar"
    );

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await new Promise<void>((resolve) => {
      root.render(React.createElement(RightInspectorSidebar));
      setTimeout(resolve, 80);
    });

    const card = container.querySelector(
      '[data-testid="change-order-impact-summary"]',
    );
    expect(card).not.toBeNull();
    expect(card?.textContent).toContain("Change-Order Impact Summary");
    expect(card?.textContent).toContain("Baseline vs. Scope Impact");
    expect(card?.textContent).toContain("Scope Delta");
    expect(card?.textContent).toContain("Budget Delta");

    try {
      root.unmount();
      container.remove();
    } catch {}
  });

  describe("EPIC-041 Phase 1: SOW Baseline Diff & Change-Order Quotation Engine", () => {
    beforeEach(() => {
      useStateFlowStore.getState().resetWorkflow();
      useStateFlowStore.getState().unlockSowBaseline();
    });

    it("calculates graph set-diff and ignores pure coordinate x/y movements", () => {
      const preset = WORKFLOW_PRESETS.ecommerce;
      const baseNodes = preset.baseNodes.map((n) => ({ ...n }));
      const baseEdges = preset.baseEdges.map((e) => ({ ...e }));
      const metrics = calculateComplexityMetrics(
        baseNodes,
        baseEdges,
        preset.quotaLimit,
        preset.baseCost,
      );

      const baseline = createSowBaselineSnapshot({
        workflowId: preset.workflowSlug,
        name: "SOW Contract V1",
        baselineVersion: 1,
        nodes: baseNodes,
        edges: baseEdges,
        metrics,
      });

      expect(baseline.baseNodeCount).toBe(baseNodes.length);
      expect(baseline.baseEdgeCount).toBe(baseEdges.length);
      expect(baseline.basePoints).toBe(metrics.points);
      expect(baseline.baseCostThb).toBe(metrics.cost);

      // 1. Identical comparison
      const diffIdentical = computeSowDiff(
        baseline,
        baseNodes,
        baseEdges,
        metrics,
      );
      expect(diffIdentical.hasDrift).toBe(false);
      expect(diffIdentical.addedNodeIds).toEqual([]);
      expect(diffIdentical.modifiedNodeIds).toEqual([]);
      expect(diffIdentical.removedNodeIds).toEqual([]);
      expect(diffIdentical.deltaCostThb).toBe(0);

      // 2. Pure X/Y move invariant
      const movedNodes = baseNodes.map((n) =>
        n.id === "cart" ? { ...n, x: n.x + 350, y: n.y + 200 } : { ...n },
      );
      const diffMoved = computeSowDiff(
        baseline,
        movedNodes,
        baseEdges,
        metrics,
      );
      expect(diffMoved.hasDrift).toBe(false);
      expect(diffMoved.modifiedNodeIds).toEqual([]);
      expect(diffMoved.deltaPoints).toBe(0);
      expect(diffMoved.deltaCostThb).toBe(0);

      // 3. Node semantic modification
      const modNodes = baseNodes.map((n) =>
        n.id === "payment"
          ? {
              ...n,
              label: "Omni-Channel Payment Hub",
              acceptanceCriteria: ["Support PromptPay and Credit Cards"],
            }
          : { ...n },
      );
      const diffMod = computeSowDiff(baseline, modNodes, baseEdges, metrics);
      expect(diffMod.hasDrift).toBe(true);
      expect(diffMod.modifiedNodeIds).toEqual(["payment"]);
      expect(diffMod.addedNodeIds).toEqual([]);

      // 4. Node addition
      const addedNode: StateNode = {
        id: "fraud_check",
        label: "AI Fraud Screener",
        sub: "Risk Scoring",
        x: 300,
        y: 300,
        traffic: "100%",
      };
      const nodesWithAddition = [...baseNodes, addedNode];
      const metricsWithAddition = calculateComplexityMetrics(
        nodesWithAddition,
        baseEdges,
        preset.quotaLimit,
        preset.baseCost,
      );
      const diffAdd = computeSowDiff(
        baseline,
        nodesWithAddition,
        baseEdges,
        metricsWithAddition,
      );
      expect(diffAdd.hasDrift).toBe(true);
      expect(diffAdd.addedNodeIds).toEqual(["fraud_check"]);
      expect(diffAdd.deltaNodes).toBe(1);
      expect(diffAdd.deltaPoints).toBe(30);
      expect(diffAdd.deltaCostThb).toBe(9000);

      // 5. Node and incident edge removal
      const nodesWithRemoval = baseNodes.filter((n) => n.id !== "processing");
      const edgesWithRemoval = baseEdges.filter(
        (e) => e.from !== "processing" && e.to !== "processing",
      );
      const metricsWithRemoval = calculateComplexityMetrics(
        nodesWithRemoval,
        edgesWithRemoval,
        preset.quotaLimit,
        preset.baseCost,
      );
      const diffRemove = computeSowDiff(
        baseline,
        nodesWithRemoval,
        edgesWithRemoval,
        metricsWithRemoval,
      );
      expect(diffRemove.hasDrift).toBe(true);
      expect(diffRemove.removedNodeIds).toEqual(["processing"]);
      expect(diffRemove.removedNodes.map((n) => n.id)).toEqual(["processing"]);
      expect(diffRemove.removedEdges.length).toBeGreaterThan(0);

      // 6. Edge modification
      const modifiedEdges = baseEdges.map((e, idx) =>
        idx === 0
          ? { ...e, guardCondition: "amount > 1000", type: "leapfrog" as const }
          : { ...e },
      );
      const metricsEdgeMod = calculateComplexityMetrics(
        baseNodes,
        modifiedEdges,
        preset.quotaLimit,
        preset.baseCost,
      );
      const diffEdgeMod = computeSowDiff(
        baseline,
        baseNodes,
        modifiedEdges,
        metricsEdgeMod,
      );
      expect(diffEdgeMod.hasDrift).toBe(true);
      expect(diffEdgeMod.modifiedEdgeIds).toEqual([baseEdges[0].id]);
    });

    it("validates Zod runtime contracts for SowBaseline and ChangeOrderDelta", () => {
      const validBaseline = {
        id: "sow_ecommerce_v1_001",
        workflowId: "ecommerce",
        workspaceId: "default-workspace",
        baselineVersion: 1,
        name: "Agreed Ecommerce Scope V1",
        lockedAt: new Date().toISOString(),
        lockedByUserId: "usr_architect",
        lockedByUserName: "Lead Systems Architect",
        basePoints: 320,
        baseCostThb: 125000,
        baseNodeCount: 5,
        baseEdgeCount: 5,
        cyclomaticComplexity: 2,
        possiblePaths: 10,
        nodes: WORKFLOW_PRESETS.ecommerce.baseNodes,
        edges: WORKFLOW_PRESETS.ecommerce.baseEdges,
      };

      const parsedBaseline = SowBaselineSchema.parse(validBaseline);
      expect(parsedBaseline.baselineVersion).toBe(1);
      expect(parsedBaseline.name).toBe("Agreed Ecommerce Scope V1");

      // Invalid baseline rejection
      const invalidBaseline = { ...validBaseline, baseCostThb: -5000 };
      const failBaseline = SowBaselineSchema.safeParse(invalidBaseline);
      expect(failBaseline.success).toBe(false);

      // Valid ChangeOrderDelta
      const validCo = {
        id: "co_ecommerce_0001",
        baselineId: validBaseline.id,
        workflowId: "ecommerce",
        workspaceId: "default-workspace",
        changeOrderNumber: "CO-0001",
        status: "DRAFT" as const,
        requestedAt: new Date().toISOString(),
        requestedBy: "Presales Lead",
        addedNodeIds: ["fraud_check"],
        removedNodeIds: [],
        modifiedNodeIds: [],
        addedEdgeIds: ["e_fraud"],
        removedEdgeIds: [],
        modifiedEdgeIds: [],
        deltaNodes: 1,
        deltaEdges: 1,
        deltaPoints: 40,
        deltaCostThb: 12000,
        cyclomaticDelta: 1,
        testPathsDelta: 3,
        businessJustification:
          "Client requested AI fraud detection step before payment authorization.",
      };

      const parsedCo = ChangeOrderDeltaSchema.parse(validCo);
      expect(parsedCo.changeOrderNumber).toBe("CO-0001");
      expect(parsedCo.status).toBe("DRAFT");

      // Invalid ChangeOrder: bad format
      const invalidNumberCo = { ...validCo, changeOrderNumber: "CO-1" };
      expect(ChangeOrderDeltaSchema.safeParse(invalidNumberCo).success).toBe(
        false,
      );

      // Invalid ChangeOrder: short justification (< 5 chars)
      const shortJustificationCo = { ...validCo, businessJustification: "Why" };
      expect(
        ChangeOrderDeltaSchema.safeParse(shortJustificationCo).success,
      ).toBe(false);
    });

    it("handles Zustand store actions: lock baseline, drag invariance, and sequential CO drafting", () => {
      const store = useStateFlowStore.getState();
      expect(store.activeSowBaseline).toBeNull();
      expect(store.changeOrders).toEqual([]);

      // Lock baseline
      store.lockSowBaseline("Enterprise SOW V1");
      const lockedBaseline = useStateFlowStore.getState().activeSowBaseline;
      expect(lockedBaseline).not.toBeNull();
      expect(lockedBaseline?.baselineVersion).toBe(1);
      expect(lockedBaseline?.name).toBe("Enterprise SOW V1");
      expect(lockedBaseline?.basePoints).toBe(320);
      expect(lockedBaseline?.baseCostThb).toBe(125000);
      expect(useStateFlowStore.getState().isDiffHighlightEnabled).toBe(true);

      // Drag node invariance check
      store.moveNode("cart", 450, 400);
      const afterDragState = useStateFlowStore.getState();
      const { nodes: dNodes, edges: dEdges } = composeGraph(afterDragState);
      const dMetrics = calculateComplexityMetrics(
        dNodes,
        dEdges,
        WORKFLOW_PRESETS.ecommerce.quotaLimit,
        WORKFLOW_PRESETS.ecommerce.baseCost,
      );
      const dDiff = computeSowDiff(lockedBaseline!, dNodes, dEdges, dMetrics);
      expect(dDiff.hasDrift).toBe(false);
      expect(dDiff.modifiedNodeIds).toEqual([]);

      // Introduce scope drift by adding custom state
      store.addCustomState({
        name: "Fraud Risk Screener",
        fromId: "cart",
        toId: "checkout",
        hasLoop: false,
      });

      const driftedState = useStateFlowStore.getState();
      const { nodes: driftNodes, edges: driftEdges } =
        composeGraph(driftedState);
      const driftMetrics = calculateComplexityMetrics(
        driftNodes,
        driftEdges,
        WORKFLOW_PRESETS.ecommerce.quotaLimit,
        WORKFLOW_PRESETS.ecommerce.baseCost,
      );
      const driftDiff = computeSowDiff(
        lockedBaseline!,
        driftNodes,
        driftEdges,
        driftMetrics,
      );
      expect(driftDiff.hasDrift).toBe(true);
      expect(driftDiff.addedNodeIds.length).toBeGreaterThan(0);

      // Reject short justification
      const failDraft = store.createChangeOrderDraft("No");
      expect(failDraft.ok).toBe(false);
      expect(failDraft.error).toContain("at least 5 characters");

      // Draft CO-0001
      const draft1 = store.createChangeOrderDraft(
        "Add Fraud Risk Screener for Enterprise Compliance",
      );
      expect(draft1.ok).toBe(true);
      expect(draft1.changeOrder?.changeOrderNumber).toBe("CO-0001");
      expect(useStateFlowStore.getState().changeOrders.length).toBe(1);

      // Draft CO-0002
      const draft2 = store.createChangeOrderDraft(
        "Add Second Revision for Fast Track VIP Processing",
      );
      expect(draft2.ok).toBe(true);
      expect(draft2.changeOrder?.changeOrderNumber).toBe("CO-0002");
      expect(useStateFlowStore.getState().changeOrders.length).toBe(2);

      // Toggle diff highlight
      store.toggleDiffHighlight();
      expect(useStateFlowStore.getState().isDiffHighlightEnabled).toBe(false);
      store.toggleDiffHighlight();
      expect(useStateFlowStore.getState().isDiffHighlightEnabled).toBe(true);

      // Unlock baseline
      store.unlockSowBaseline();
      expect(useStateFlowStore.getState().activeSowBaseline).toBeNull();
      expect(useStateFlowStore.getState().changeOrders.length).toBe(2);
    });

    it("generates structured Change-Order Quotation Markdown with SOW variance and sign-off block", () => {
      const preset = WORKFLOW_PRESETS.ecommerce;
      const baseNodes = preset.baseNodes;
      const baseEdges = preset.baseEdges;
      const metrics = calculateComplexityMetrics(
        baseNodes,
        baseEdges,
        preset.quotaLimit,
        preset.baseCost,
      );

      const baseline = createSowBaselineSnapshot({
        workflowId: preset.workflowSlug,
        name: "SOW Contract V1",
        baselineVersion: 1,
        nodes: baseNodes,
        edges: baseEdges,
        metrics,
      });

      const coItem = buildChangeOrderDelta({
        baseline,
        currentNodes: baseNodes,
        currentEdges: baseEdges,
        currentMetrics: metrics,
        diff: {
          addedNodeIds: ["fraud_check"],
          removedNodeIds: [],
          modifiedNodeIds: ["payment"],
          addedEdgeIds: ["e_fraud"],
          removedEdgeIds: [],
          modifiedEdgeIds: [],
          deltaNodes: 1,
          deltaEdges: 1,
          deltaPoints: 40,
          deltaCostThb: 12000,
          cyclomaticDelta: 1,
          testPathsDelta: 4,
          hasDrift: true,
          removedNodes: [],
          removedEdges: [],
        },
        businessJustification:
          "Implement AI fraud detection checkpoint before payment gateway dispatch.",
      });

      const markdown = generateChangeOrderQuotationMarkdown(
        preset,
        coItem,
        baseline,
      );

      expect(markdown).toContain(
        "# StateFlow AI Statement of Work Change-Order: CO-0001",
      );
      expect(markdown).toContain("Baseline: SOW Contract V1 (v1)");
      expect(markdown).toContain("Locked At:");
      expect(markdown).toContain("Requested At:");
      expect(markdown).toContain("## Executive Scope & Budget Comparison");
      expect(markdown).toContain(
        "| Metric | Agreed Baseline (v1) | Proposed Revision | Delta Impact |",
      );
      expect(markdown).toContain("Complexity Points");
      expect(markdown).toContain("Estimated Budget (THB)");
      expect(markdown).toContain("## Business Justification");
      expect(markdown).toContain(
        "Implement AI fraud detection checkpoint before payment gateway dispatch.",
      );
      expect(markdown).toContain("## Scope Modifications");
      expect(markdown).toContain("### Added States (1)");
      expect(markdown).toContain("### Modified States (1)");
      expect(markdown).toContain("### Removed States (0)");
      expect(markdown).toContain("## Regression Blast Radius Assessment");
      expect(markdown).toContain("+4 combinatorial test paths");
      expect(markdown).toContain(
        "## Client Commercial Acceptance & Authorization Block",
      );
      expect(markdown).toContain("Authorized Client Representative");
      expect(markdown).toContain("Lead Systems Architect");

      // Preserves backward-compatible generateQuotationReportMarkdown
      const legacyReport = generateQuotationReportMarkdown(
        preset,
        baseNodes,
        baseEdges,
        metrics,
      );
      expect(legacyReport).toContain(
        "# StateFlow AI Executive Quotation & Complexity Report",
      );
      expect(legacyReport).toContain("WITHIN BASELINE SOW");
    });

    it("preserves sowGovernance in StateFlowBundleV2 export and import roundtrip", () => {
      const preset = WORKFLOW_PRESETS.ecommerce;
      const baseNodes = preset.baseNodes;
      const baseEdges = preset.baseEdges;
      const metrics = calculateComplexityMetrics(
        baseNodes,
        baseEdges,
        preset.quotaLimit,
        preset.baseCost,
      );

      const baseline = createSowBaselineSnapshot({
        workflowId: preset.workflowSlug,
        name: "Export Baseline V1",
        baselineVersion: 1,
        nodes: baseNodes,
        edges: baseEdges,
        metrics,
      });

      const coItem = buildChangeOrderDelta({
        baseline,
        currentNodes: baseNodes,
        currentEdges: baseEdges,
        currentMetrics: metrics,
        diff: {
          addedNodeIds: ["fraud_check"],
          removedNodeIds: [],
          modifiedNodeIds: [],
          addedEdgeIds: [],
          removedEdgeIds: [],
          modifiedEdgeIds: [],
          deltaNodes: 1,
          deltaEdges: 0,
          deltaPoints: 30,
          deltaCostThb: 9000,
          cyclomaticDelta: 0,
          testPathsDelta: 2,
          hasDrift: true,
          removedNodes: [],
          removedEdges: [],
        },
        businessJustification: "Add fraud check to export bundle test.",
      });

      // Export with sowGovernance
      const bundle = exportStateFlowBundle({
        presetId: "ecommerce",
        projectTitle: "E-Commerce Storefront",
        projectSubtitle: "Standard Checkout Flow",
        workflowSlug: "ecommerce",
        quotaLimit: 500,
        baseCost: 125000,
        basePoints: 320,
        nodes: baseNodes,
        edges: baseEdges,
        requirements: PRESET_BUSINESS_REQUIREMENTS.ecommerce,
        scope: "FULL_PROJECT",
        sowGovernance: {
          baseline,
          changeOrders: [coItem],
        },
      });

      expect(bundle.schemaVersion).toBe("2.0");
      expect(bundle.sowGovernance).toBeDefined();
      expect(bundle.sowGovernance?.baseline?.name).toBe("Export Baseline V1");
      expect(bundle.sowGovernance?.changeOrders.length).toBe(1);

      // Import bundle with sowGovernance
      const rawJson = JSON.stringify(bundle);
      const imported = parseAndImportStateFlowBundle(
        rawJson,
        {
          nodes: baseNodes,
          edges: baseEdges,
          requirements: PRESET_BUSINESS_REQUIREMENTS.ecommerce,
        },
        "REPLACE",
      );
      expect(imported.valid).toBe(true);
      expect(imported.sowGovernance).toBeDefined();
      expect(imported.sowGovernance?.baseline?.name).toBe("Export Baseline V1");
      expect(imported.sowGovernance?.changeOrders[0].changeOrderNumber).toBe(
        "CO-0001",
      );

      // Import legacy bundle without sowGovernance
      const legacyBundle = { ...bundle };
      delete (legacyBundle as Record<string, unknown>).sowGovernance;
      const importedLegacy = parseAndImportStateFlowBundle(
        JSON.stringify(legacyBundle),
        {
          nodes: baseNodes,
          edges: baseEdges,
          requirements: PRESET_BUSINESS_REQUIREMENTS.ecommerce,
        },
        "REPLACE",
      );
      expect(importedLegacy.valid).toBe(true);
      expect(importedLegacy.sowGovernance).toBeUndefined();
    });

    it("renders baseline lock controls, scope drift numbers, and drafting panel in RightInspectorSidebar", async () => {
      const { createRoot } = await import("react-dom/client");
      const { RightInspectorSidebar } = await import(
        "../../app/projects/(micro-apps)/stateflow-ai/components/RightInspectorSidebar"
      );

      useStateFlowStore.getState().resetWorkflow();
      useStateFlowStore.getState().unlockSowBaseline();

      const container = document.createElement("div");
      document.body.appendChild(container);
      const root = createRoot(container);

      // 1. Unlocked state
      await new Promise<void>((resolve) => {
        root.render(React.createElement(RightInspectorSidebar));
        setTimeout(resolve, 80);
      });

      const lockBtn = container.querySelector(
        '[data-testid="lock-sow-baseline-btn"]',
      );
      expect(lockBtn).not.toBeNull();
      expect(lockBtn?.textContent).toContain("Lock Baseline v1 (SOW)");

      // 2. Lock baseline
      useStateFlowStore.getState().lockSowBaseline("Test Studio Scope V1");

      await new Promise<void>((resolve) => {
        root.render(React.createElement(RightInspectorSidebar));
        setTimeout(resolve, 80);
      });

      expect(container.textContent).toContain("Baseline v1 Locked");
      expect(container.textContent).toContain("Unlock / Reset Baseline");

      // 3. Introduce scope drift
      useStateFlowStore.getState().addCustomState({
        name: "AI VIP Fast-Track",
        fromId: "cart",
        toId: "payment",
        hasLoop: false,
      });

      await new Promise<void>((resolve) => {
        root.render(React.createElement(RightInspectorSidebar));
        setTimeout(resolve, 80);
      });

      const impactSummary = container.querySelector(
        '[data-testid="change-order-impact-summary"]',
      );
      expect(impactSummary).not.toBeNull();
      expect(impactSummary?.textContent).toContain("+1 Added");
      expect(impactSummary?.textContent).toContain("Regression Blast Radius:");

      const justificationInput = container.querySelector(
        '[data-testid="co-justification-input"]',
      );
      expect(justificationInput).not.toBeNull();

      const createCoBtn = container.querySelector(
        '[data-testid="create-change-order-btn"]',
      );
      expect(createCoBtn).not.toBeNull();

      // 4. Draft CO
      useStateFlowStore
        .getState()
        .createChangeOrderDraft(
          "Add AI VIP Fast-Track for high-tier shoppers.",
        );

      await new Promise<void>((resolve) => {
        root.render(React.createElement(RightInspectorSidebar));
        setTimeout(resolve, 80);
      });

      expect(container.textContent).toContain("CO-0001");
      const exportCoBtn = container.querySelector(
        '[data-testid="export-change-order-md-btn"]',
      );
      expect(exportCoBtn).not.toBeNull();

      try {
        root.unmount();
        container.remove();
      } catch {}
    });
  });

  describe("EPIC-042 Phase 2 Milestone 1: Contracts, Schemas, Hash Chaining & Codegen", () => {
    describe("Pure TypeScript Isomorphic SHA-256 Engine", () => {
      it("computes exact standard NIST SHA-256 test vectors synchronously without node:crypto", () => {
        expect(sha256Hex("")).toBe(
          "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
        );
        expect(sha256Hex("abc")).toBe(
          "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
        );
        expect(sha256Hex("hello world")).toBe(
          "b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9",
        );
      });

      it("enforces deterministic canonical JSON key serialization", () => {
        const obj1 = { z: "last", a: "first", nested: { y: 2, x: 1 } };
        const obj2 = { a: "first", nested: { x: 1, y: 2 }, z: "last" };
        const canonical1 = JSON.stringify(canonicalizeJson(obj1));
        const canonical2 = JSON.stringify(canonicalizeJson(obj2));
        expect(canonical1).toBe(canonical2);
        expect(sha256Hex(canonical1)).toBe(sha256Hex(canonical2));
      });
    });

    describe("Cryptographic Audit Event Hash Chaining (computeAuditEventHash)", () => {
      it("computes deterministic 64-character hex hash with genesis default", () => {
        const genesisEvent = {
          id: "evt_genesis_001",
          workflowId: "ecommerce",
          workspaceId: "default-workspace",
          eventType: "BASELINE_LOCKED" as const,
          actorUserId: "usr_architect",
          actorRole: "ARCHITECT" as const,
          metadataJson: { baselineVersion: 1, basePoints: 120 },
          createdAt: "2026-11-14T17:00:00.000Z",
        };

        const hash1 = computeAuditEventHash(genesisEvent);
        expect(hash1).toMatch(/^[0-9a-f]{64}$/);

        // Determinism
        const hash1Repeat = computeAuditEventHash(genesisEvent);
        expect(hash1Repeat).toBe(hash1);
      });

      it("chains consecutive events cryptographically and detects tampering", () => {
        const event1 = {
          id: "evt_001",
          workflowId: "ecommerce",
          workspaceId: "default-workspace",
          eventType: "CHANGE_ORDER_CREATED" as const,
          actorUserId: "usr_architect",
          actorRole: "ARCHITECT" as const,
          metadataJson: { changeOrderNumber: "CO-0001", deltaPoints: 40 },
          createdAt: "2026-11-14T17:10:00.000Z",
        };
        const hash1 = computeAuditEventHash(event1);

        const event2 = {
          id: "evt_002",
          workflowId: "ecommerce",
          workspaceId: "default-workspace",
          eventType: "CHANGE_ORDER_SUBMITTED" as const,
          actorUserId: "usr_architect",
          actorRole: "ARCHITECT" as const,
          previousHash: hash1,
          metadataJson: { reviewToken: "tok_12345" },
          createdAt: "2026-11-14T17:15:00.000Z",
        };
        const hash2 = computeAuditEventHash(event2, hash1);
        expect(hash2).toMatch(/^[0-9a-f]{64}$/);
        expect(hash2).not.toBe(hash1);

        // Tamper verification: alter event1 metadata
        const tamperedEvent1 = {
          ...event1,
          metadataJson: { changeOrderNumber: "CO-0001", deltaPoints: 999 },
        };
        const tamperedHash1 = computeAuditEventHash(tamperedEvent1);
        expect(tamperedHash1).not.toBe(hash1);

        // Recomputing event2 with tampered previousHash yields a completely different chain digest
        const brokenChainHash2 = computeAuditEventHash(event2, tamperedHash1);
        expect(brokenChainHash2).not.toBe(hash2);
      });
    });

    describe("Runtime Zod Validation Contracts", () => {
      it("validates ApprovalAuditEventSchema", () => {
        const validEvent = {
          id: "evt_001",
          workflowId: "ecommerce",
          workspaceId: "default-workspace",
          eventType: "CHANGE_ORDER_APPROVED",
          actorUserId: "client_user_1",
          actorRole: "CLIENT",
          metadataJson: { approvalNote: "Looks good" },
          previousHash: "0".repeat(64),
          eventHash: "a".repeat(64),
          createdAt: "2026-11-14T17:30:00.000Z",
        };
        const parsed = ApprovalAuditEventSchema.safeParse(validEvent);
        expect(parsed.success).toBe(true);

        const invalidEvent = {
          ...validEvent,
          eventType: "INVALID_EVENT_TYPE",
        };
        const invalidParsed = ApprovalAuditEventSchema.safeParse(invalidEvent);
        expect(invalidParsed.success).toBe(false);
      });

      it("validates ReviewCommentSchema with author and message bounds", () => {
        const validComment = {
          id: "comment_001",
          reviewToken: "tok_abc_123",
          targetType: "NODE",
          targetId: "payment",
          targetLabel: "Payment Gateway",
          authorName: "Jane Doe",
          authorRole: "CLIENT",
          message: "Please ensure this supports PromptPay QR.",
          createdAt: "2026-11-14T17:35:00.000Z",
        };
        const parsed = ReviewCommentSchema.safeParse(validComment);
        expect(parsed.success).toBe(true);

        // Test whitespace trimming and min length
        const invalidName = {
          ...validComment,
          authorName: " ",
        };
        expect(ReviewCommentSchema.safeParse(invalidName).success).toBe(false);

        // Test message max bounds
        const invalidMessage = {
          ...validComment,
          message: "x".repeat(1001),
        };
        expect(ReviewCommentSchema.safeParse(invalidMessage).success).toBe(
          false,
        );
      });

      it("validates ClientDecisionRequestSchema", () => {
        const validApproval = {
          decision: "APPROVED",
          signerName: "Alex Morgan",
          note: "Authorized for Q4 release.",
          pin: "1234",
        };
        expect(
          ClientDecisionRequestSchema.safeParse(validApproval).success,
        ).toBe(true);

        const validRejection = {
          decision: "REJECTED",
          signerName: "Alex Morgan",
          decisionNote: "Budget exceeds threshold.",
        };
        expect(
          ClientDecisionRequestSchema.safeParse(validRejection).success,
        ).toBe(true);

        const invalidDecision = {
          decision: "MAYBE",
          signerName: "Alex Morgan",
        };
        expect(
          ClientDecisionRequestSchema.safeParse(invalidDecision).success,
        ).toBe(false);
      });

      it("validates ClientReviewPackageSchema structure", () => {
        const preset = WORKFLOW_PRESETS.ecommerce;
        const baseline = createSowBaselineSnapshot({
          workflowId: preset.workflowSlug,
          name: "SOW Contract V1",
          baselineVersion: 1,
          nodes: preset.baseNodes,
          edges: preset.baseEdges,
          metrics: calculateComplexityMetrics(
            preset.baseNodes,
            preset.baseEdges,
            preset.quotaLimit,
            preset.baseCost,
          ),
        });
        const changeOrder = buildChangeOrderDelta({
          baseline,
          currentNodes: preset.baseNodes,
          currentEdges: preset.baseEdges,
          currentMetrics: calculateComplexityMetrics(
            preset.baseNodes,
            preset.baseEdges,
            preset.quotaLimit,
            preset.baseCost,
          ),
          diff: {
            addedNodeIds: ["fraud_check"],
            removedNodeIds: [],
            modifiedNodeIds: [],
            addedEdgeIds: ["e_fraud"],
            removedEdgeIds: [],
            modifiedEdgeIds: [],
            deltaNodes: 1,
            deltaEdges: 1,
            deltaPoints: 40,
            deltaCostThb: 12000,
            cyclomaticDelta: 1,
            testPathsDelta: 4,
            hasDrift: true,
            removedNodes: [],
            removedEdges: [],
          },
          businessJustification: "Fraud screening layer.",
        });

        const reviewPackageCandidate = {
          reviewToken: "550e8400-e29b-41d4-a716-446655440000",
          workflowId: "ecommerce",
          presetId: "ecommerce",
          workspaceId: "default-workspace",
          baseline,
          changeOrder,
          proposedNodes: preset.baseNodes,
          proposedEdges: preset.baseEdges,
          status: "PENDING_CLIENT_APPROVAL",
          comments: [],
          auditEvents: [],
          hasPin: false,
          requiresPin: false,
          createdAt: "2026-11-14T17:20:00.000Z",
          updatedAt: "2026-11-14T17:20:00.000Z",
        };

        const parsed = ClientReviewPackageSchema.safeParse(
          reviewPackageCandidate,
        );
        expect(parsed.success).toBe(true);
      });

      it("validates CreateReviewPackageSchema and ReviewTokenActionSchema discriminated union", () => {
        const preset = WORKFLOW_PRESETS.ecommerce;
        const baseline = createSowBaselineSnapshot({
          workflowId: preset.workflowSlug,
          nodes: preset.baseNodes,
          edges: preset.baseEdges,
          metrics: calculateComplexityMetrics(
            preset.baseNodes,
            preset.baseEdges,
            preset.quotaLimit,
            preset.baseCost,
          ),
        });
        const changeOrder = buildChangeOrderDelta({
          baseline,
          currentNodes: preset.baseNodes,
          currentEdges: preset.baseEdges,
          currentMetrics: calculateComplexityMetrics(
            preset.baseNodes,
            preset.baseEdges,
            preset.quotaLimit,
            preset.baseCost,
          ),
          diff: {
            addedNodeIds: [],
            removedNodeIds: [],
            modifiedNodeIds: [],
            addedEdgeIds: [],
            removedEdgeIds: [],
            modifiedEdgeIds: [],
            deltaNodes: 0,
            deltaEdges: 0,
            deltaPoints: 0,
            deltaCostThb: 0,
            cyclomaticDelta: 0,
            testPathsDelta: 0,
            hasDrift: false,
            removedNodes: [],
            removedEdges: [],
          },
          businessJustification: "No drift test.",
        });

        const createInput = {
          workflowId: "ecommerce",
          presetId: "ecommerce",
          baseline,
          changeOrder,
          proposedNodes: preset.baseNodes,
          proposedEdges: preset.baseEdges,
          accessPin: "1234",
        };
        expect(CreateReviewPackageSchema.safeParse(createInput).success).toBe(
          true,
        );

        // Discriminated action union tests
        const decisionAction = {
          action: "SUBMIT_DECISION",
          decision: "APPROVED",
          signerName: "Alex Morgan",
        };
        const commentAction = {
          action: "ADD_COMMENT",
          targetType: "WORKFLOW",
          authorName: "Jane Doe",
          message: "Clarification needed on timeout.",
        };
        const verifyPinAction = {
          action: "VERIFY_PIN",
          pin: "1234",
        };

        expect(ReviewTokenActionSchema.safeParse(decisionAction).success).toBe(
          true,
        );
        expect(ReviewTokenActionSchema.safeParse(commentAction).success).toBe(
          true,
        );
        expect(ReviewTokenActionSchema.safeParse(verifyPinAction).success).toBe(
          true,
        );

        const invalidAction = {
          action: "UNKNOWN_ACTION",
          data: 123,
        };
        expect(ReviewTokenActionSchema.safeParse(invalidAction).success).toBe(
          false,
        );
      });

      it("verifies buildStateFlowResponseHeaders returns correct header values", () => {
        expect(
          buildStateFlowResponseHeaders("memory")["X-StateFlow-Storage"],
        ).toBe("memory");
        expect(
          buildStateFlowResponseHeaders("prisma-opportunistic")[
            "X-StateFlow-Storage"
          ],
        ).toBe("prisma-opportunistic");
        expect(
          buildStateFlowResponseHeaders("memory_fallback")[
            "X-StateFlow-Storage"
          ],
        ).toBe("memory_fallback");
        expect(
          buildStateFlowResponseHeaders("prisma_postgres")[
            "X-StateFlow-Storage"
          ],
        ).toBe("prisma_postgres");
        // Default argument test
        expect(buildStateFlowResponseHeaders()["X-StateFlow-Storage"]).toBe(
          "memory_fallback",
        );
      });
    });

    describe("Enhanced Change-Order Quotation Codegen Engine", () => {
      it("renders formal digital authorization record when Change-Order is APPROVED", () => {
        const preset = WORKFLOW_PRESETS.ecommerce;
        const baseline = createSowBaselineSnapshot({
          workflowId: preset.workflowSlug,
          nodes: preset.baseNodes,
          edges: preset.baseEdges,
          metrics: calculateComplexityMetrics(
            preset.baseNodes,
            preset.baseEdges,
            preset.quotaLimit,
            preset.baseCost,
          ),
        });
        const coItem = buildChangeOrderDelta({
          baseline,
          currentNodes: preset.baseNodes,
          currentEdges: preset.baseEdges,
          currentMetrics: calculateComplexityMetrics(
            preset.baseNodes,
            preset.baseEdges,
            preset.quotaLimit,
            preset.baseCost,
          ),
          diff: {
            addedNodeIds: ["fraud_check"],
            removedNodeIds: [],
            modifiedNodeIds: [],
            addedEdgeIds: ["e_fraud"],
            removedEdgeIds: [],
            modifiedEdgeIds: [],
            deltaNodes: 1,
            deltaEdges: 1,
            deltaPoints: 40,
            deltaCostThb: 12000,
            cyclomaticDelta: 1,
            testPathsDelta: 4,
            hasDrift: true,
            removedNodes: [],
            removedEdges: [],
          },
          businessJustification: "Fraud screening layer.",
        });

        const approvedMd = generateChangeOrderQuotationMarkdown(
          preset,
          coItem,
          baseline,
          {
            status: "APPROVED",
            signerName: "Alex Morgan",
            signerTitle: "VP of Digital Engineering",
            signedAt: "2026-11-14T17:45:00.000Z",
            auditDigestSnippet: "7f83b1657ff1fc53",
            commentCount: 4,
            decisionNote: "Approved for Q4 release cycle.",
          },
        );

        expect(approvedMd).toContain(
          "## Client Commercial Acceptance & Authorization Block",
        );
        expect(approvedMd).toContain(
          "### Authorized Client Representative: [APPROVED]",
        );
        expect(approvedMd).toContain("- **Status:** [APPROVED]");
        expect(approvedMd).toContain("- **Client Signer Name:** Alex Morgan");
        expect(approvedMd).toContain("- **Title:** VP of Digital Engineering");
        expect(approvedMd).toContain(
          "- **Signed Timestamp:** 2026-11-14T17:45:00.000Z",
        );
        expect(approvedMd).toContain(
          "- **Cryptographic Audit Digest:** `7f83b1657ff1fc53`",
        );
        expect(approvedMd).toContain(
          "- **Stakeholder Review Comments Count:** 4 recorded comment(s)",
        );
        expect(approvedMd).toContain(
          "- **Decision Note:** Approved for Q4 release cycle.",
        );
        expect(approvedMd).toContain(
          "### Legal Disclaimer & Defensibility Statement",
        );
        expect(approvedMd).toContain(
          "constitutes a verified, legally defensible digital authorization record",
        );
        expect(approvedMd).not.toContain(
          "- **Signature:** ___________________________",
        );
      });

      it("renders formal rejection record when Change-Order is REJECTED", () => {
        const preset = WORKFLOW_PRESETS.ecommerce;
        const baseline = createSowBaselineSnapshot({
          workflowId: preset.workflowSlug,
          nodes: preset.baseNodes,
          edges: preset.baseEdges,
          metrics: calculateComplexityMetrics(
            preset.baseNodes,
            preset.baseEdges,
            preset.quotaLimit,
            preset.baseCost,
          ),
        });
        const coItem = buildChangeOrderDelta({
          baseline,
          currentNodes: preset.baseNodes,
          currentEdges: preset.baseEdges,
          currentMetrics: calculateComplexityMetrics(
            preset.baseNodes,
            preset.baseEdges,
            preset.quotaLimit,
            preset.baseCost,
          ),
          diff: {
            addedNodeIds: ["fraud_check"],
            removedNodeIds: [],
            modifiedNodeIds: [],
            addedEdgeIds: ["e_fraud"],
            removedEdgeIds: [],
            modifiedEdgeIds: [],
            deltaNodes: 1,
            deltaEdges: 1,
            deltaPoints: 40,
            deltaCostThb: 12000,
            cyclomaticDelta: 1,
            testPathsDelta: 4,
            hasDrift: true,
            removedNodes: [],
            removedEdges: [],
          },
          businessJustification: "Fraud screening layer.",
        });

        const rejectedMd = generateChangeOrderQuotationMarkdown(
          preset,
          coItem,
          baseline,
          {
            status: "REJECTED",
            signerName: "Alex Morgan",
            signerTitle: "VP of Digital Engineering",
            signedAt: "2026-11-14T17:50:00.000Z",
            auditDigestSnippet: "e3b0c44298fc1c14",
            commentCount: 2,
            decisionNote: "Budget exceeds target.",
          },
        );

        expect(rejectedMd).toContain(
          "### Authorized Client Representative: [REJECTED]",
        );
        expect(rejectedMd).toContain("- **Status:** [REJECTED]");
        expect(rejectedMd).toContain("- **Client Signer Name:** Alex Morgan");
        expect(rejectedMd).toContain(
          "- **Cryptographic Audit Digest:** `e3b0c44298fc1c14`",
        );
        expect(rejectedMd).toContain(
          "constitutes an official record of rejection",
        );
        expect(rejectedMd).not.toContain(
          "- **Signature:** ___________________________",
        );
      });

      it("preserves blank signature lines when Change-Order is DRAFT or PENDING_CLIENT_APPROVAL", () => {
        const preset = WORKFLOW_PRESETS.ecommerce;
        const baseline = createSowBaselineSnapshot({
          workflowId: preset.workflowSlug,
          nodes: preset.baseNodes,
          edges: preset.baseEdges,
          metrics: calculateComplexityMetrics(
            preset.baseNodes,
            preset.baseEdges,
            preset.quotaLimit,
            preset.baseCost,
          ),
        });
        const coItem = buildChangeOrderDelta({
          baseline,
          currentNodes: preset.baseNodes,
          currentEdges: preset.baseEdges,
          currentMetrics: calculateComplexityMetrics(
            preset.baseNodes,
            preset.baseEdges,
            preset.quotaLimit,
            preset.baseCost,
          ),
          diff: {
            addedNodeIds: ["fraud_check"],
            removedNodeIds: [],
            modifiedNodeIds: [],
            addedEdgeIds: ["e_fraud"],
            removedEdgeIds: [],
            modifiedEdgeIds: [],
            deltaNodes: 1,
            deltaEdges: 1,
            deltaPoints: 40,
            deltaCostThb: 12000,
            cyclomaticDelta: 1,
            testPathsDelta: 4,
            hasDrift: true,
            removedNodes: [],
            removedEdges: [],
          },
          businessJustification: "Fraud screening layer.",
        });

        const draftMd = generateChangeOrderQuotationMarkdown(
          preset,
          coItem,
          baseline,
        );
        expect(draftMd).toContain(
          "**Notice:** This Change-Order is currently in [DRAFT] status",
        );
        expect(draftMd).toContain("Authorized Client Representative");
        expect(draftMd).toContain(
          "- **Signature:** ___________________________",
        );
        expect(draftMd).toContain("Lead Systems Architect");
        expect(draftMd).toContain("Legal Disclaimer & Defensibility Statement");
      });
    });

    describe("EPIC-042 Phase 2 Milestone 2: Review Repository & Stateless API Routes", () => {
      beforeEach(() => {
        const repo = new MemoryStateFlowReviewRepository();
        setStateFlowReviewRepository(repo);
      });

      afterEach(() => {
        setStateFlowReviewRepository(null);
      });

      function createMockReviewInput(options?: {
        pin?: string;
        brokenEdges?: boolean;
      }) {
        const preset = WORKFLOW_PRESETS.ecommerce;
        const baseline = createSowBaselineSnapshot({
          workflowId: "wf_rev_test_1",
          preset: WORKFLOW_PRESETS.ecommerce,
          lockedByUserId: "usr_lead_arch",
          lockedByUserName: "Lead Architect",
          nodes: preset.baseNodes,
          edges: preset.baseEdges,
          metrics: calculateComplexityMetrics(
            preset.baseNodes,
            preset.baseEdges,
            preset.quotaLimit,
            preset.baseCost,
          ),
        });

        const proposedNodes = [
          ...preset.baseNodes,
          {
            id: "vip_rewards",
            label: "VIP Rewards",
            sub: "Loyalty redemption engine",
            x: 600,
            y: 350,
            traffic: "15%",
            isAddon: true,
          },
        ];

        const proposedEdges = options?.brokenEdges
          ? [
              ...preset.baseEdges,
              {
                id: "e_broken",
                from: "non_existent_node_99",
                to: "vip_rewards",
                label: "Broken Edge",
                type: "forward" as const,
                prob: "10%",
              },
            ]
          : [
              ...preset.baseEdges,
              {
                id: "e_vip",
                from: "payment",
                to: "vip_rewards",
                label: "Apply Points",
                type: "forward" as const,
                prob: "20%",
              },
            ];

        const metrics = calculateComplexityMetrics(
          proposedNodes,
          options?.brokenEdges ? preset.baseEdges : proposedEdges,
          preset.quotaLimit,
          preset.baseCost,
        );

        const changeOrder = buildChangeOrderDelta({
          baseline,
          currentNodes: proposedNodes,
          currentEdges: options?.brokenEdges ? preset.baseEdges : proposedEdges,
          currentMetrics: metrics,
          diff: {
            addedNodeIds: ["vip_rewards"],
            removedNodeIds: [],
            modifiedNodeIds: [],
            addedEdgeIds: options?.brokenEdges ? [] : ["e_vip"],
            removedEdgeIds: [],
            modifiedEdgeIds: [],
            deltaNodes: 1,
            deltaEdges: 1,
            deltaPoints: 35,
            deltaCostThb: 15000,
            cyclomaticDelta: 1,
            testPathsDelta: 3,
            hasDrift: true,
            removedNodes: [],
            removedEdges: [],
          },
          businessJustification: "VIP customer loyalty integration.",
        });

        return {
          workflowId: "wf_rev_test_1",
          presetId: "ecommerce" as const,
          workspaceId: "default-workspace",
          baseline,
          changeOrder,
          proposedNodes,
          proposedEdges,
          proposedMetrics: metrics,
          accessPin: options?.pin,
          creatorName: "Presales Systems Architect",
          authorUserId: "usr_architect_1",
          authorRole: "ARCHITECT" as const,
        };
      }

      describe("StateFlowReviewRepository (Memory & Opportunistic Prisma)", () => {
        it("creates review package with SHA-256 genesis audit event and returns unguessable reviewUrl", async () => {
          const repo = new MemoryStateFlowReviewRepository();
          const input = createMockReviewInput();
          const { package: pkg, reviewUrl } =
            await repo.createReviewPackage(input);

          expect(pkg.reviewToken).toBeTruthy();
          expect(pkg.reviewToken.length).toBeGreaterThan(16);
          expect(reviewUrl).toBe(
            `/projects/stateflow-ai/review/${pkg.reviewToken}`,
          );
          expect(pkg.status).toBe("PENDING_CLIENT_APPROVAL");
          expect(pkg.requiresPin).toBe(false);
          expect(pkg.hasPin).toBe(false);
          expect(pkg.auditEvents).toHaveLength(1);

          const genesisEvent = pkg.auditEvents[0];
          expect(genesisEvent.eventType).toBe("CHANGE_ORDER_SUBMITTED");
          expect(genesisEvent.previousHash).toBe("0".repeat(64));
          expect(genesisEvent.eventHash).toHaveLength(64);
          expect(genesisEvent.currentHash).toBe(genesisEvent.eventHash);

          const expectedHash = computeAuditEventHash(
            genesisEvent,
            "0".repeat(64),
          );
          expect(genesisEvent.eventHash).toBe(expectedHash);
        });

        it("creates PIN-protected package and validates access gating without leaking PIN or hash", async () => {
          const repo = new MemoryStateFlowReviewRepository();
          const input = createMockReviewInput({ pin: "4321" });
          const { package: pkg } = await repo.createReviewPackage(input);

          expect(pkg.requiresPin).toBe(true);
          expect(pkg.hasPin).toBe(true);
          expect((pkg as Record<string, unknown>).hashedPin).toBeUndefined();
          expect((pkg as Record<string, unknown>).pinHash).toBeUndefined();

          const verifyCorrect = await repo.verifyPin(pkg.reviewToken, "4321");
          expect(verifyCorrect).toBe(true);

          const verifyIncorrect = await repo.verifyPin(pkg.reviewToken, "9999");
          expect(verifyIncorrect).toBe(false);

          const gated = await repo.getByToken(pkg.reviewToken);
          expect(gated).not.toBeNull();
          expect(gated!.requiresPin).toBe(true);
          expect(gated!.proposedNodes).toHaveLength(0);
          expect(gated!.comments).toHaveLength(0);

          const unlocked = await repo.getByToken(pkg.reviewToken, "4321");
          expect(unlocked).not.toBeNull();
          expect(unlocked!.requiresPin).toBe(true);
          expect(unlocked!.proposedNodes.length).toBeGreaterThan(0);
          expect(
            unlocked!.proposedNodes.some((n) => n.id === "vip_rewards"),
          ).toBe(true);
        });

        it("adds inline review comment and chains SHA-256 audit event", async () => {
          const repo = new MemoryStateFlowReviewRepository();
          const input = createMockReviewInput();
          const { package: pkg } = await repo.createReviewPackage(input);

          const comment = await repo.addComment(pkg.reviewToken, {
            targetType: "NODE",
            targetId: "vip_rewards",
            targetLabel: "VIP Rewards",
            authorName: "Alice Client",
            authorRole: "CLIENT",
            message: "Please ensure this supports Tier-3 cashback rules.",
          });

          expect(comment.id).toBeTruthy();
          expect(comment.reviewToken).toBe(pkg.reviewToken);
          expect(comment.authorName).toBe("Alice Client");
          expect(comment.message).toContain("Tier-3 cashback rules");

          const updated = await repo.getByToken(pkg.reviewToken);
          expect(updated!.comments).toHaveLength(1);
          expect(updated!.auditEvents).toHaveLength(2);

          const commentEvent = updated!.auditEvents[1];
          expect(commentEvent.eventType).toBe("REVIEW_COMMENT_ADDED");
          expect(commentEvent.previousHash).toBe(
            updated!.auditEvents[0].currentHash,
          );
          expect(commentEvent.eventHash).toHaveLength(64);

          const expectedHash = computeAuditEventHash(
            commentEvent,
            updated!.auditEvents[0].currentHash!,
          );
          expect(commentEvent.eventHash).toBe(expectedHash);
        });

        it("submits client decision and chains decision audit event", async () => {
          const repo = new MemoryStateFlowReviewRepository();
          const input = createMockReviewInput();
          const { package: pkg } = await repo.createReviewPackage(input);

          const approved = await repo.submitDecision(pkg.reviewToken, {
            decision: "APPROVED",
            signerName: "Director Jane",
            decisionNote: "Authorized for Q4 implementation budget.",
          });

          expect(approved.status).toBe("APPROVED");
          expect(approved.clientSignatureName).toBe("Director Jane");
          expect(approved.clientDecisionNote).toContain("Q4 implementation");
          expect(approved.clientSignedAt).toBeTruthy();
          expect(approved.changeOrder.status).toBe("APPROVED");
          expect(approved.auditEvents).toHaveLength(2);

          const decisionEvent = approved.auditEvents[1];
          expect(decisionEvent.eventType).toBe("CHANGE_ORDER_APPROVED");
          expect(decisionEvent.previousHash).toBe(
            approved.auditEvents[0].currentHash,
          );

          const expectedHash = computeAuditEventHash(
            decisionEvent,
            approved.auditEvents[0].currentHash!,
          );
          expect(decisionEvent.eventHash).toBe(expectedHash);
        });

        it("enforces 409 immutability guard when attempting to submit decision on finalized review package", async () => {
          const repo = new MemoryStateFlowReviewRepository();
          const input = createMockReviewInput();
          const { package: pkg } = await repo.createReviewPackage(input);

          await repo.submitDecision(pkg.reviewToken, {
            decision: "APPROVED",
            signerName: "Director Jane",
          });

          let conflictCaught = false;
          try {
            await repo.submitDecision(pkg.reviewToken, {
              decision: "REJECTED",
              signerName: "Director Jane",
            });
          } catch (error) {
            if (error instanceof ReviewConflictError) {
              conflictCaught = true;
              expect(error.message).toContain(
                "already been finalized as 'APPROVED'",
              );
            }
          }
          expect(conflictCaught).toBe(true);
        });

        it("enforces PIN check on addComment and submitDecision for protected package", async () => {
          const repo = new MemoryStateFlowReviewRepository();
          const input = createMockReviewInput({ pin: "7777" });
          const { package: pkg } = await repo.createReviewPackage(input);

          let commentPinError = false;
          try {
            await repo.addComment(
              pkg.reviewToken,
              {
                targetType: "WORKFLOW",
                authorName: "Attacker",
                authorRole: "CLIENT" as const,
                message: "No PIN comment",
              },
              "wrong_pin",
            );
          } catch (error) {
            if (error instanceof ReviewInvalidPinError) {
              commentPinError = true;
            }
          }
          expect(commentPinError).toBe(true);

          let decisionPinError = false;
          try {
            await repo.submitDecision(pkg.reviewToken, {
              decision: "APPROVED",
              signerName: "Attacker",
              pin: "wrong_pin",
            });
          } catch (error) {
            if (error instanceof ReviewInvalidPinError) {
              decisionPinError = true;
            }
          }
          expect(decisionPinError).toBe(true);
        });

        it("demonstrates fail-open resilience in PrismaOpportunisticStateFlowReviewRepository", async () => {
          const opportunisticRepo =
            new PrismaOpportunisticStateFlowReviewRepository({
              timeoutMs: 100,
              hasDatabaseConnection: () => false,
            });

          expect(opportunisticRepo.getStorageMode()).toBe("memory");

          const input = createMockReviewInput();
          const { package: pkg } =
            await opportunisticRepo.createReviewPackage(input);
          expect(pkg.reviewToken).toBeTruthy();

          const fetched = await opportunisticRepo.getByToken(pkg.reviewToken);
          expect(fetched).not.toBeNull();
          expect(fetched!.reviewToken).toBe(pkg.reviewToken);
        });
      });

      describe("Stateless API Route: POST /api/stateflow/reviews", () => {
        it("returns 201 Created with reviewToken, reviewUrl, package, and X-StateFlow-Storage header", async () => {
          const input = createMockReviewInput();
          const req = new NextRequest(
            "http://localhost:3000/api/stateflow/reviews",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(input),
            },
          );

          const res = await createReviewPackageRoute(req);
          expect(res.status).toBe(201);
          expect(res.headers.get("X-StateFlow-Storage")).toBe("memory");

          const json = await res.json();
          expect(json.ok).toBe(true);
          expect(json.reviewToken).toBeTruthy();
          expect(json.reviewUrl).toBe(
            `/projects/stateflow-ai/review/${json.reviewToken}`,
          );
          expect(json.package.status).toBe("PENDING_CLIENT_APPROVAL");
        });

        it("returns RFC 7807 400 Bad Request on malformed JSON payload", async () => {
          const req = new NextRequest(
            "http://localhost:3000/api/stateflow/reviews",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: "{ broken json...",
            },
          );

          const res = await createReviewPackageRoute(req);
          expect(res.status).toBe(400);
          expect(res.headers.get("content-type")).toContain(
            "application/problem+json",
          );

          const problem = await res.json();
          expect(problem.status).toBe(400);
          expect(problem.title).toBe("Malformed JSON Payload");
        });

        it("returns RFC 7807 400 Bad Request on broken graph edge references", async () => {
          const input = createMockReviewInput({ brokenEdges: true });
          const req = new NextRequest(
            "http://localhost:3000/api/stateflow/reviews",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(input),
            },
          );

          const res = await createReviewPackageRoute(req);
          expect(res.status).toBe(400);
          expect(res.headers.get("content-type")).toContain(
            "application/problem+json",
          );

          const problem = await res.json();
          expect(problem.status).toBe(400);
          expect(problem.title).toBe("Broken State Edge Reference");
          expect(problem.detail).toContain("non_existent_node_99");
        });
      });

      describe("Stateless API Route: /api/stateflow/reviews/[reviewToken]", () => {
        it("returns RFC 7807 404 Not Found for non-existent reviewToken", async () => {
          const req = new NextRequest(
            "http://localhost:3000/api/stateflow/reviews/non-existent-token",
          );
          const res = await getReviewTokenRoute(req, {
            params: Promise.resolve({ reviewToken: "non-existent-token" }),
          });

          expect(res.status).toBe(404);
          expect(res.headers.get("content-type")).toContain(
            "application/problem+json",
          );

          const problem = await res.json();
          expect(problem.status).toBe(404);
          expect(problem.title).toBe("Review Package Not Found");
        });

        it("GET: returns challenge package when review requires PIN and no/invalid PIN provided", async () => {
          const repo = getStateFlowReviewRepository();
          const input = createMockReviewInput({ pin: "9876" });
          const { package: created } = await repo.createReviewPackage(input);

          const req = new NextRequest(
            `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
          );
          const res = await getReviewTokenRoute(req, {
            params: Promise.resolve({ reviewToken: created.reviewToken }),
          });

          expect(res.status).toBe(200);
          const json = await res.json();
          expect(json.ok).toBe(true);
          expect(json.requiresPin).toBe(true);
          expect(json.package.requiresPin).toBe(true);
          expect(json.package.proposedNodes).toBeUndefined();
        });

        it("GET: returns full unlocked package when valid PIN is provided via header or query param", async () => {
          const repo = getStateFlowReviewRepository();
          const input = createMockReviewInput({ pin: "9876" });
          const { package: created } = await repo.createReviewPackage(input);

          const reqWithHeader = new NextRequest(
            `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
            {
              headers: { "x-stateflow-review-pin": "9876" },
            },
          );
          const resWithHeader = await getReviewTokenRoute(reqWithHeader, {
            params: Promise.resolve({ reviewToken: created.reviewToken }),
          });
          expect(resWithHeader.status).toBe(200);
          const jsonHeader = await resWithHeader.json();
          expect(jsonHeader.ok).toBe(true);
          expect(jsonHeader.package.proposedNodes.length).toBeGreaterThan(0);

          const reqWithQuery = new NextRequest(
            `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}?pin=9876`,
          );
          const resWithQuery = await getReviewTokenRoute(reqWithQuery, {
            params: Promise.resolve({ reviewToken: created.reviewToken }),
          });
          expect(resWithQuery.status).toBe(200);
          const jsonQuery = await resWithQuery.json();
          expect(jsonQuery.ok).toBe(true);
          expect(jsonQuery.package.proposedNodes.length).toBeGreaterThan(0);
        });

        it("POST VERIFY_PIN: returns { ok: true, valid: true } on correct PIN and 401 on incorrect PIN", async () => {
          const repo = getStateFlowReviewRepository();
          const input = createMockReviewInput({ pin: "5555" });
          const { package: created } = await repo.createReviewPackage(input);

          const validReq = new NextRequest(
            `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "VERIFY_PIN", pin: "5555" }),
            },
          );
          const validRes = await postReviewTokenRoute(validReq, {
            params: Promise.resolve({ reviewToken: created.reviewToken }),
          });
          expect(validRes.status).toBe(200);
          const validJson = await validRes.json();
          expect(validJson.ok).toBe(true);
          expect(validJson.valid).toBe(true);

          const invalidReq = new NextRequest(
            `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "VERIFY_PIN", pin: "0000" }),
            },
          );
          const invalidRes = await postReviewTokenRoute(invalidReq, {
            params: Promise.resolve({ reviewToken: created.reviewToken }),
          });
          expect(invalidRes.status).toBe(401);
          const problem = await invalidRes.json();
          expect(problem.status).toBe(401);
          expect(problem.title).toBe("Invalid Review PIN Passcode");
        });

        it("POST ADD_COMMENT: creates comment and returns 201 Created", async () => {
          const repo = getStateFlowReviewRepository();
          const input = createMockReviewInput();
          const { package: created } = await repo.createReviewPackage(input);

          const req = new NextRequest(
            `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "ADD_COMMENT",
                targetType: "WORKFLOW",
                authorName: "Sarah Reviewer",
                message: "Approved from architectural audit standpoint.",
              }),
            },
          );

          const res = await postReviewTokenRoute(req, {
            params: Promise.resolve({ reviewToken: created.reviewToken }),
          });
          expect(res.status).toBe(201);
          const json = await res.json();
          expect(json.ok).toBe(true);
          expect(json.comment.authorName).toBe("Sarah Reviewer");
          expect(json.comment.message).toContain("architectural audit");
        });

        it("POST SUBMIT_DECISION: updates status to APPROVED and rejects subsequent submission with 409", async () => {
          const repo = getStateFlowReviewRepository();
          const input = createMockReviewInput();
          const { package: created } = await repo.createReviewPackage(input);

          const decisionReq = new NextRequest(
            `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "SUBMIT_DECISION",
                decision: "APPROVED",
                signerName: "Chief Architect Sam",
                decisionNote: "Formal digital sign-off completed.",
              }),
            },
          );

          const decisionRes = await postReviewTokenRoute(decisionReq, {
            params: Promise.resolve({ reviewToken: created.reviewToken }),
          });
          expect(decisionRes.status).toBe(200);
          const decisionJson = await decisionRes.json();
          expect(decisionJson.ok).toBe(true);
          expect(decisionJson.package.status).toBe("APPROVED");
          expect(decisionJson.package.clientSignatureName).toBe(
            "Chief Architect Sam",
          );

          const secondReq = new NextRequest(
            `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "SUBMIT_DECISION",
                decision: "REJECTED",
                signerName: "Chief Architect Sam",
              }),
            },
          );

          const conflictRes = await postReviewTokenRoute(secondReq, {
            params: Promise.resolve({ reviewToken: created.reviewToken }),
          });
          expect(conflictRes.status).toBe(409);
          expect(conflictRes.headers.get("content-type")).toContain(
            "application/problem+json",
          );
          const problem = await conflictRes.json();
          expect(problem.status).toBe(409);
          expect(problem.title).toBe("Review Already Finalized");
        });

        it("PATCH: adds inline comment via PATCH route handler", async () => {
          const repo = getStateFlowReviewRepository();
          const input = createMockReviewInput();
          const { package: created } = await repo.createReviewPackage(input);

          const req = new NextRequest(
            `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
            {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                targetType: "NODE",
                targetId: "vip_rewards",
                authorName: "Security Auditor",
                message: "Verify rate limiting on redemption endpoint.",
              }),
            },
          );

          const res = await patchReviewTokenRoute(req, {
            params: Promise.resolve({ reviewToken: created.reviewToken }),
          });
          expect(res.status).toBe(201);
          const json = await res.json();
          expect(json.ok).toBe(true);
          expect(json.comment.authorName).toBe("Security Auditor");
        });
      });
    });
  });

  describe("EPIC-042 Phase 2 Milestone 3: Reusable SVG Diagram Renderer & Studio Integration", () => {
    describe("Stateless StateDiagramRenderer Component", () => {
      it("renders nodes, edges, labels, and defs markers with default testIdPrefix", async () => {
        const { createRoot } = await import("react-dom/client");
        const container = document.createElement("div");
        document.body.appendChild(container);
        const root = createRoot(container);

        const sampleNodes: StateNode[] = [
          {
            id: "cart",
            label: "Cart View",
            sub: "Order item validation",
            traffic: "100%",
            x: 200,
            y: 300,
          },
          {
            id: "checkout",
            label: "Checkout Form",
            sub: "Address and shipping",
            traffic: "85%",
            x: 450,
            y: 300,
          },
        ];

        const sampleEdges: StateEdge[] = [
          {
            id: "e_cart_checkout",
            from: "cart",
            to: "checkout",
            type: "forward",
            label: "Proceed",
            prob: "85%",
          },
        ];

        let clickedNodeId = "";
        let clickedEdgeId = "";

        await new Promise<void>((resolve) => {
          root.render(
            React.createElement(StateDiagramRenderer, {
              nodes: sampleNodes,
              edges: sampleEdges,
              onNodeClick: (n) => {
                clickedNodeId = n.id;
              },
              onEdgeClick: (e) => {
                clickedEdgeId = e.id;
              },
            }),
          );
          setTimeout(resolve, 80);
        });

        // 1. Check default testid on nodes
        const cartNode = container.querySelector(
          '[data-testid="canvas-node-cart"]',
        );
        const checkoutNode = container.querySelector(
          '[data-testid="canvas-node-checkout"]',
        );
        expect(cartNode).not.toBeNull();
        expect(checkoutNode).not.toBeNull();
        expect(cartNode?.textContent).toContain("Cart View");
        expect(checkoutNode?.textContent).toContain("Checkout Form");

        // 2. Check edge and label
        const edgeEl = container.querySelector(
          '[data-testid="canvas-edge-e_cart_checkout"]',
        );
        expect(edgeEl).not.toBeNull();
        expect(container.textContent).toContain("Proceed");

        // 3. Check marker defs
        expect(container.querySelector("#arrow-forward")).not.toBeNull();
        expect(container.querySelector("#arrow-loop")).not.toBeNull();
        expect(container.querySelector("#arrow-fallback")).not.toBeNull();
        expect(container.querySelector("#arrow-leapfrog")).not.toBeNull();
        expect(container.querySelector("#arrow-active")).not.toBeNull();
        expect(container.querySelector("#arrow-emerald")).not.toBeNull();
        expect(container.querySelector("#arrow-amber")).not.toBeNull();
        expect(container.querySelector("#arrow-ghost")).not.toBeNull();

        // 4. Test click callbacks
        cartNode?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        expect(clickedNodeId).toBe("cart");

        edgeEl?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        expect(clickedEdgeId).toBe("e_cart_checkout");

        try {
          root.unmount();
          container.remove();
        } catch {}
      });

      it("supports custom testIdPrefix for client approval portal side-by-side mode", async () => {
        const { createRoot } = await import("react-dom/client");
        const container = document.createElement("div");
        document.body.appendChild(container);
        const root = createRoot(container);

        const sampleNodes: StateNode[] = [
          {
            id: "auth",
            label: "User Auth",
            sub: "OAuth 2.0 PKCE",
            traffic: "100%",
            x: 200,
            y: 250,
          },
        ];

        await new Promise<void>((resolve) => {
          root.render(
            React.createElement(StateDiagramRenderer, {
              nodes: sampleNodes,
              edges: [],
              testIdPrefix: "portal-baseline-",
            }),
          );
          setTimeout(resolve, 80);
        });

        const prefixedNode = container.querySelector(
          '[data-testid="portal-baseline-canvas-node-auth"]',
        );
        expect(prefixedNode).not.toBeNull();
        expect(prefixedNode?.textContent).toContain("User Auth");

        try {
          root.unmount();
          container.remove();
        } catch {}
      });

      it("renders diff badges (+NEW, MOD) and ghost removed elements with correct attributes", async () => {
        const { createRoot } = await import("react-dom/client");
        const container = document.createElement("div");
        document.body.appendChild(container);
        const root = createRoot(container);

        const nodes: StateNode[] = [
          {
            id: "existing_state",
            label: "Existing State",
            sub: "Baseline node",
            traffic: "100%",
            x: 150,
            y: 200,
          },
          {
            id: "modified_state",
            label: "Modified State",
            sub: "Changed specs",
            traffic: "90%",
            x: 350,
            y: 200,
          },
          {
            id: "new_state",
            label: "New Added State",
            sub: "Scope expansion",
            traffic: "50%",
            x: 550,
            y: 200,
          },
        ];

        const edges: StateEdge[] = [
          {
            id: "e_new",
            from: "modified_state",
            to: "new_state",
            type: "forward",
            label: "To New",
            prob: "50%",
          },
        ];

        const mockDiff = {
          addedNodeIds: ["new_state"],
          modifiedNodeIds: ["modified_state"],
          removedNodeIds: ["removed_state"],
          addedEdgeIds: ["e_new"],
          modifiedEdgeIds: [],
          removedEdgeIds: ["e_ghost"],
          deltaNodes: 1,
          deltaEdges: 0,
          deltaPoints: 12,
          deltaCostThb: 14400,
          cyclomaticDelta: 1,
          testPathsDelta: 2,
          hasDrift: true,
          removedNodes: [
            {
              id: "removed_state",
              label: "Legacy Deprecated",
              sub: "Removed from scope",
              traffic: "0%",
              x: 750,
              y: 200,
            },
          ],
          removedEdges: [
            {
              id: "e_ghost",
              from: "existing_state",
              to: "removed_state",
              type: "fallback" as const,
              label: "Old Fallback",
              prob: "5%",
            },
          ],
        };

        await new Promise<void>((resolve) => {
          root.render(
            React.createElement(StateDiagramRenderer, {
              nodes,
              edges,
              sowDiff: mockDiff,
              showDiffOverlay: true,
            }),
          );
          setTimeout(resolve, 80);
        });

        // 1. Added node: data-diff-status="added" and +NEW badge
        const addedNode = container.querySelector(
          '[data-testid="canvas-node-new_state"]',
        );
        expect(addedNode).not.toBeNull();
        expect(addedNode?.getAttribute("data-diff-status")).toBe("added");
        expect(addedNode?.textContent).toContain("+NEW");

        // 2. Modified node: data-diff-status="modified" and MOD badge
        const modNode = container.querySelector(
          '[data-testid="canvas-node-modified_state"]',
        );
        expect(modNode).not.toBeNull();
        expect(modNode?.getAttribute("data-diff-status")).toBe("modified");
        expect(modNode?.textContent).toContain("MOD");

        // 3. Ghost removed node: data-diff-status="removed" and REMOVED badge
        const ghostNode = container.querySelector(
          '[data-testid="canvas-ghost-node-removed_state"]',
        );
        expect(ghostNode).not.toBeNull();
        expect(ghostNode?.getAttribute("data-diff-status")).toBe("removed");
        expect(ghostNode?.textContent).toContain("REMOVED");

        // 4. Ghost removed edge
        const ghostEdge = container.querySelector(
          '[data-testid="canvas-ghost-edge-e_ghost"]',
        );
        expect(ghostEdge).not.toBeNull();
        expect(ghostEdge?.getAttribute("data-diff-status")).toBe("removed");

        try {
          root.unmount();
          container.remove();
        } catch {}
      });

      it("renders inline comment selection ring and comment count badges", async () => {
        const { createRoot } = await import("react-dom/client");
        const container = document.createElement("div");
        document.body.appendChild(container);
        const root = createRoot(container);

        const nodes: StateNode[] = [
          {
            id: "payment",
            label: "Payment Gateway",
            sub: "2C2P / Stripe",
            traffic: "95%",
            x: 300,
            y: 300,
          },
        ];

        const edges: StateEdge[] = [
          {
            id: "e_retry",
            from: "payment",
            to: "payment",
            type: "loop",
            label: "Retry",
            prob: "5%",
          },
        ];

        await new Promise<void>((resolve) => {
          root.render(
            React.createElement(StateDiagramRenderer, {
              nodes,
              edges,
              commentTargetId: "payment",
              commentCounts: {
                payment: 3,
                e_retry: 1,
              },
            }),
          );
          setTimeout(resolve, 80);
        });

        // Node contains comment count
        const paymentNode = container.querySelector(
          '[data-testid="canvas-node-payment"]',
        );
        expect(paymentNode).not.toBeNull();
        expect(paymentNode?.textContent).toContain("3");

        // Edge label contains comment count
        expect(container.textContent).toContain("1");

        try {
          root.unmount();
          container.remove();
        } catch {}
      });
    });

    describe("Zustand Store Review Actions (useStateFlowStore)", () => {
      beforeEach(() => {
        useStateFlowStore.getState().resetWorkflow();
        useStateFlowStore.getState().unlockSowBaseline();
      });

      it("publishChangeOrderForReview: validates prerequisites and updates change order with review token", async () => {
        const originalFetch = globalThis.fetch;
        globalThis.fetch = (async (
          input: RequestInfo | URL,
          init?: RequestInit,
        ) => {
          const urlStr = String(input);
          if (urlStr === "/api/stateflow/reviews" && init?.method === "POST") {
            const req = new NextRequest(
              "http://localhost:3000/api/stateflow/reviews",
              {
                method: "POST",
                headers: init?.headers as HeadersInit,
                body: init?.body as BodyInit,
              },
            );
            return createReviewPackageRoute(req);
          }
          return originalFetch(input, init);
        }) as typeof fetch;

        try {
          // 1. Without active baseline, should fail
          const failRes = await useStateFlowStore
            .getState()
            .publishChangeOrderForReview("co_invalid");
          expect(failRes.ok).toBe(false);
          expect(failRes.error).toContain("not found");

          // 2. Lock baseline and draft a CO
          useStateFlowStore.getState().lockSowBaseline("Ecommerce Baseline v1");
          useStateFlowStore.getState().addCustomState({
            name: "Fraud Guard AI",
            fromId: "draft",
            toId: "payment",
            hasLoop: false,
          });

          const draftRes = useStateFlowStore
            .getState()
            .createChangeOrderDraft("Deploy AI fraud verification service");
          expect(draftRes.ok).toBe(true);
          const coId = draftRes.changeOrder!.id;

          // 3. Publish for review (hits route handler via mock fetch)
          const publishRes = await useStateFlowStore
            .getState()
            .publishChangeOrderForReview(coId, "1234");
          expect(publishRes.ok).toBe(true);
          expect(publishRes.reviewToken).toBeDefined();
          expect(publishRes.reviewUrl).toContain(publishRes.reviewToken!);

          const updatedCo = useStateFlowStore
            .getState()
            .changeOrders.find((c) => c.id === coId);
          expect(updatedCo?.status).toBe("PENDING_CLIENT_APPROVAL");
          expect(updatedCo?.clientReviewToken).toBe(publishRes.reviewToken);
          expect(updatedCo?.clientReviewUrl).toBe(publishRes.reviewUrl);
        } finally {
          globalThis.fetch = originalFetch;
        }
      });

      it("syncChangeOrderStatus: fetches review state and synchronizes approval details", async () => {
        const originalFetch = globalThis.fetch;
        globalThis.fetch = (async (
          input: RequestInfo | URL,
          init?: RequestInit,
        ) => {
          const urlStr = String(input);
          if (urlStr.startsWith("/api/stateflow/reviews")) {
            const fullUrl = `http://localhost:3000${urlStr}`;
            const req = new NextRequest(fullUrl, {
              method: init?.method ?? "GET",
              headers: init?.headers as HeadersInit,
              body: init?.body as BodyInit,
            });
            if (
              urlStr === "/api/stateflow/reviews" &&
              init?.method === "POST"
            ) {
              return createReviewPackageRoute(req);
            }
            const match = urlStr.match(/^\/api\/stateflow\/reviews\/([^?]+)/);
            if (match) {
              const reviewToken = decodeURIComponent(match[1]);
              return getReviewTokenRoute(req, {
                params: Promise.resolve({ reviewToken }),
              });
            }
          }
          return originalFetch(input, init);
        }) as typeof fetch;

        try {
          useStateFlowStore.getState().lockSowBaseline("Ecommerce Baseline v1");
          useStateFlowStore.getState().addCustomState({
            name: "KYC Onboarding",
            fromId: "draft",
            toId: "payment",
            hasLoop: false,
          });

          const draftRes = useStateFlowStore
            .getState()
            .createChangeOrderDraft("Require identity verification");
          const coId = draftRes.changeOrder!.id;

          // Publish to get reviewToken
          const pubRes = await useStateFlowStore
            .getState()
            .publishChangeOrderForReview(coId);
          expect(pubRes.ok).toBe(true);
          const token = pubRes.reviewToken!;

          // Simulate client approving via API repository
          const repo = getStateFlowReviewRepository();
          const pkg = await repo.getByToken(token);
          expect(pkg).not.toBeNull();
          if (pkg) {
            await repo.submitDecision(token, {
              decision: "APPROVED",
              signerName: "Elena Rostova",
              decisionNote: "Approved after compliance review.",
            });
          }

          // Now call syncChangeOrderStatus from store
          const syncRes = await useStateFlowStore
            .getState()
            .syncChangeOrderStatus(coId);
          expect(syncRes.ok).toBe(true);
          expect(syncRes.status).toBe("APPROVED");

          const syncedCo = useStateFlowStore
            .getState()
            .changeOrders.find((c) => c.id === coId);
          expect(syncedCo?.status).toBe("APPROVED");
          expect(syncedCo?.clientSignatureName).toBe("Elena Rostova");
        } finally {
          globalThis.fetch = originalFetch;
        }
      });

      it("promoteApprovedChangeOrderToBaseline: guards strictly and increments baseline version upon approval", () => {
        useStateFlowStore.getState().lockSowBaseline("Baseline Contract V1");
        expect(
          useStateFlowStore.getState().activeSowBaseline?.baselineVersion,
        ).toBe(1);

        useStateFlowStore.getState().addCustomState({
          name: "Subscription Engine",
          fromId: "cart",
          toId: "payment",
          hasLoop: false,
        });

        const draftRes = useStateFlowStore
          .getState()
          .createChangeOrderDraft("Add recurring subscription tiers");
        const coId = draftRes.changeOrder!.id;

        // 1. Attempting to promote a DRAFT change order must fail
        const rejectedPromote = useStateFlowStore
          .getState()
          .promoteApprovedChangeOrderToBaseline(coId);
        expect(rejectedPromote.ok).toBe(false);
        expect(rejectedPromote.error).toContain("must be APPROVED");
        expect(
          useStateFlowStore.getState().activeSowBaseline?.baselineVersion,
        ).toBe(1);

        // 2. Mark change order as APPROVED
        useStateFlowStore.setState((s) => ({
          changeOrders: s.changeOrders.map((c) =>
            c.id === coId
              ? {
                  ...c,
                  status: "APPROVED",
                  clientSignatureName: "Dr. Evelyn Vance",
                  clientSignedAt: new Date().toISOString(),
                }
              : c,
          ),
        }));

        // 3. Promote approved change order
        const promoteRes = useStateFlowStore
          .getState()
          .promoteApprovedChangeOrderToBaseline(coId);
        expect(promoteRes.ok).toBe(true);
        expect(promoteRes.newBaselineVersion).toBe(2);

        const currentBaseline = useStateFlowStore.getState().activeSowBaseline;
        expect(currentBaseline).not.toBeNull();
        expect(currentBaseline?.baselineVersion).toBe(2);
        expect(currentBaseline?.clientSignatureName).toBe("Dr. Evelyn Vance");
        expect(
          currentBaseline?.nodes.some((n) => n.label === "Subscription Engine"),
        ).toBe(true);

        // Diff should be reset (no drift against the newly promoted baseline)
        const { nodes, edges } = composeGraph(useStateFlowStore.getState());
        const metrics = calculateComplexityMetrics(nodes, edges);
        const diff = computeSowDiff(currentBaseline!, nodes, edges, metrics);
        expect(diff.hasDrift).toBe(false);
        expect(diff.deltaNodes).toBe(0);
      });
    });

    describe("RightInspectorSidebar Review & Promotion Controls", () => {
      beforeEach(() => {
        useStateFlowStore.getState().resetWorkflow();
        useStateFlowStore.getState().unlockSowBaseline();
      });

      it("renders Send to Client, Sync Status, and displays 1-click Promote button only when APPROVED", async () => {
        const { createRoot } = await import("react-dom/client");
        const { RightInspectorSidebar } = await import(
          "../../app/projects/(micro-apps)/stateflow-ai/components/RightInspectorSidebar"
        );

        useStateFlowStore.getState().lockSowBaseline("Studio Baseline v1");
        useStateFlowStore.getState().addCustomState({
          name: "One-Click Checkout",
          fromId: "cart",
          toId: "payment",
          hasLoop: false,
        });

        const draftRes = useStateFlowStore
          .getState()
          .createChangeOrderDraft("Add accelerated 1-click checkout option.");
        const coId = draftRes.changeOrder!.id;

        const container = document.createElement("div");
        document.body.appendChild(container);
        const root = createRoot(container);

        // 1. Initial DRAFT state: send-co-review-btn and sync-co-status-btn exist
        await new Promise<void>((resolve) => {
          root.render(React.createElement(RightInspectorSidebar));
          setTimeout(resolve, 80);
        });

        const sendBtn = container.querySelector(
          '[data-testid="send-co-review-btn"]',
        );
        expect(sendBtn).not.toBeNull();

        const syncBtn = container.querySelector(
          '[data-testid="sync-co-status-btn"]',
        );
        expect(syncBtn).not.toBeNull();

        // Promote button should NOT appear when status is DRAFT
        const promoteBtnDraft = container.querySelector(
          '[data-testid="promote-co-baseline-btn"]',
        );
        expect(promoteBtnDraft).toBeNull();

        // 2. Publish CO: review token set
        await useStateFlowStore.getState().publishChangeOrderForReview(coId);

        await new Promise<void>((resolve) => {
          root.render(React.createElement(RightInspectorSidebar));
          setTimeout(resolve, 80);
        });

        // Open Portal button/link should now appear
        const openPortalBtn = container.querySelector(
          '[data-testid="open-co-portal-btn"]',
        );
        expect(openPortalBtn).not.toBeNull();
        expect(
          container.querySelector('[data-testid="open-co-portal-link"]'),
        ).not.toBeNull();

        // 3. Mark status as APPROVED
        useStateFlowStore.setState((s) => ({
          changeOrders: s.changeOrders.map((c) =>
            c.id === coId
              ? {
                  ...c,
                  status: "APPROVED",
                  clientSignatureName: "VP Engineering Dave",
                  clientSignedAt: new Date().toISOString(),
                }
              : c,
          ),
        }));

        await new Promise<void>((resolve) => {
          root.render(React.createElement(RightInspectorSidebar));
          setTimeout(resolve, 80);
        });

        // 4. Promote button MUST appear and display Baseline v2
        const promoteBtnApproved = container.querySelector(
          '[data-testid="promote-co-baseline-btn"]',
        );
        expect(promoteBtnApproved).not.toBeNull();
        expect(promoteBtnApproved?.textContent).toContain(
          "Promote Approved CO to Baseline v2",
        );
        expect(container.textContent).toContain(
          "Signed by: VP Engineering Dave",
        );

        // 5. Click promote button and confirm baseline version increases
        promoteBtnApproved?.dispatchEvent(
          new MouseEvent("click", { bubbles: true }),
        );

        expect(
          useStateFlowStore.getState().activeSowBaseline?.baselineVersion,
        ).toBe(2);

        try {
          root.unmount();
          container.remove();
        } catch {}
      });
    });
  });
});
