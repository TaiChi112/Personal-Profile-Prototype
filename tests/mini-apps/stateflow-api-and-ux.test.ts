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
import {
  isPresetSlug,
  validateGraphReferences,
} from "../../app/lib/stateflow/contracts";
import {
  MemoryStateFlowWorkflowRepository,
  PrismaStateFlowWorkflowRepository,
  ResilientStateFlowWorkflowRepository,
  type StateFlowWorkflowRepository,
  setStateFlowWorkflowRepository,
} from "../../app/lib/stateflow/workflowRepository";
import {
  calculateRequirementSliceMetrics,
  exportStateFlowBundle,
  filterGraphByRequirement,
  parseAndImportStateFlowBundle,
} from "../../app/projects/(micro-apps)/stateflow-ai/engine/bundleEngine";
import { generateQuotationReportMarkdown } from "../../app/projects/(micro-apps)/stateflow-ai/engine/codegenEngine";
import { calculateComplexityMetrics } from "../../app/projects/(micro-apps)/stateflow-ai/engine/complexityEngine";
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
      await new Promise((r) => setTimeout(r, 20));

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
      await new Promise((r) => setTimeout(r, 20));

      const dialog = container.querySelector('[role="dialog"]');
      expect(dialog).not.toBeNull();
      expect(dialog?.getAttribute("aria-modal")).toBe("true");
      expect(dialog?.getAttribute("aria-labelledby")).toBe(
        "custom-state-modal-title",
      );

      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      await new Promise((r) => setTimeout(r, 10));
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
      await new Promise((r) => setTimeout(r, 20));

      const dialog = container.querySelector('[role="dialog"]');
      expect(dialog).not.toBeNull();
      expect(dialog?.getAttribute("aria-modal")).toBe("true");

      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      await new Promise((r) => setTimeout(r, 10));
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
      await new Promise((r) => setTimeout(r, 20));

      const diagBtn = container.querySelector(
        '[data-testid="hub-diagnostics-btn"]',
      ) as HTMLButtonElement | null;
      expect(diagBtn).not.toBeNull();
      expect(diagBtn?.getAttribute("aria-expanded")).toBe("false");
      expect(diagBtn?.getAttribute("aria-haspopup")).toBe("dialog");

      diagBtn?.click();
      await new Promise((r) => setTimeout(r, 20));
      expect(diagBtn?.getAttribute("aria-expanded")).toBe("true");
      expect(
        container.querySelector('[data-testid="hub-diagnostics-popover"]'),
      ).not.toBeNull();

      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      await new Promise((r) => setTimeout(r, 20));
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
      await new Promise((r) => setTimeout(r, 20));
      expect(useStateFlowStore.getState().panelVisibility.leftSidebar).toBe(
        true,
      );

      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      await new Promise((r) => setTimeout(r, 20));
      expect(useStateFlowStore.getState().panelVisibility.leftSidebar).toBe(
        false,
      );

      store.toggleCanvasPanel("rightSidebar");
      await new Promise((r) => setTimeout(r, 20));
      expect(useStateFlowStore.getState().panelVisibility.rightSidebar).toBe(
        true,
      );

      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      await new Promise((r) => setTimeout(r, 20));
      expect(useStateFlowStore.getState().panelVisibility.rightSidebar).toBe(
        false,
      );

      const popoverBtn = container.querySelector(
        '[data-testid="engine-status-popover-btn"]',
      ) as HTMLButtonElement | null;
      if (popoverBtn) {
        expect(popoverBtn.getAttribute("aria-haspopup")).toBe("dialog");
        popoverBtn.click();
        await new Promise((r) => setTimeout(r, 20));
        expect(
          container.querySelector('[data-testid="engine-status-popover"]'),
        ).not.toBeNull();

        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
        await new Promise((r) => setTimeout(r, 20));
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
});
