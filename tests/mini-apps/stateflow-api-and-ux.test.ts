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
import { isPresetSlug } from "../../app/lib/stateflow/contracts";
import {
  MemoryStateFlowWorkflowRepository,
  setStateFlowWorkflowRepository,
} from "../../app/lib/stateflow/workflowRepository";
import { WORKFLOW_PRESETS } from "../../app/projects/(micro-apps)/stateflow-ai/store/presets";
import { useStateFlowStore } from "../../app/projects/(micro-apps)/stateflow-ai/store/useStateFlowStore";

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

  afterEach(async () => {
    globalThis.fetch = originalFetch;
    const { cleanup } = await import("@testing-library/react");
    cleanup();
  });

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

    const { render, screen, fireEvent, waitFor } = await import(
      "@testing-library/react"
    );
    const { StateFlowWorkbench } = await import(
      "../../app/projects/(micro-apps)/stateflow-ai/components/StateFlowWorkbench"
    );

    render(
      React.createElement(StateFlowWorkbench, { initialPresetId: "fintech" }),
    );

    await waitFor(() => {
      expect(useStateFlowStore.getState().presetId).toBe("fintech");
    });

    const inspectTab = screen.getByTestId("mobile-tab-inspect");
    expect(inspectTab.className).toContain("min-h-[44px]");
    expect(inspectTab.getAttribute("aria-selected")).toBe("false");

    fireEvent.click(inspectTab);

    expect(useStateFlowStore.getState().activeMobileTab).toBe("inspect");
    expect(inspectTab.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByTestId("panel-inspect").className).not.toContain(
      "hidden lg:contents",
    );
    expect(screen.getByTestId("panel-diagram").className).toContain(
      "hidden lg:contents",
    );
  });
});
