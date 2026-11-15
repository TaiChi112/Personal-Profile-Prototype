import { afterEach, describe, expect, it } from "bun:test";
import { NextRequest } from "next/server";
import { POST as compliancePost } from "@/app/api/stateflow/compliance/route";
import { POST as mcpGatewayPost } from "@/app/api/stateflow/mcp-gateway/route";
import { POST as reviewsPost } from "@/app/api/stateflow/reviews/route";
import {
  GET as workflowByIdGet,
  PATCH as workflowByIdPatch,
} from "@/app/api/stateflow/workflows/[workflowId]/route";
import {
  GET as workflowsGet,
  POST as workflowsPost,
} from "@/app/api/stateflow/workflows/route";
import {
  GET as workspacesGet,
  POST as workspacesPost,
} from "@/app/api/stateflow/workspaces/route";
import { getStateFlowGovernanceRepository } from "@/app/lib/stateflow/governanceRepository";
import { setStateFlowSessionResolverForTest } from "@/app/lib/stateflow/sessionAuth";
import { calculateComplexityMetrics } from "@/app/projects/(micro-apps)/stateflow-ai/engine/complexityEngine";
import {
  buildChangeOrderDelta,
  computeSowDiff,
  createSowBaselineSnapshot,
} from "@/app/projects/(micro-apps)/stateflow-ai/engine/sowDiffEngine";
import { WORKFLOW_PRESETS } from "@/app/projects/(micro-apps)/stateflow-ai/store/presets";

const ORIGINAL_ENFORCE = process.env.STATEFLOW_ENFORCE_AUTH;
const ORIGINAL_GUEST = process.env.STATEFLOW_ALLOW_GUEST_DEMO;

afterEach(() => {
  setStateFlowSessionResolverForTest(null);
  if (ORIGINAL_ENFORCE === undefined) {
    delete process.env.STATEFLOW_ENFORCE_AUTH;
  } else {
    process.env.STATEFLOW_ENFORCE_AUTH = ORIGINAL_ENFORCE;
  }
  if (ORIGINAL_GUEST === undefined) {
    delete process.env.STATEFLOW_ALLOW_GUEST_DEMO;
  } else {
    process.env.STATEFLOW_ALLOW_GUEST_DEMO = ORIGINAL_GUEST;
  }
  getStateFlowGovernanceRepository().resetToSeedSync();
});

describe("EPIC-047 Auth.js v5 Session & Zero-Trust RBAC Binding", () => {
  it("ignores spoofed x-actor-role header when authenticated member has AUDITOR role", async () => {
    setStateFlowSessionResolverForTest(async () => ({
      user: {
        id: "usr-suda",
        email: "compliance@fintech-clearing.co.th",
        name: "Suda",
        role: "viewer",
      },
    }));

    const getRes = await workspacesGet(
      new NextRequest(
        "http://localhost:3000/api/stateflow/workspaces?workspaceId=ws-fintech-prod",
        {
          headers: {
            "x-workspace-id": "ws-fintech-prod",
            "x-actor-role": "ADMIN",
            "x-actor-id": "spoofed-admin",
          },
        },
      ),
    );

    expect(getRes.status).toBe(200);
    expect(getRes.headers.get("X-StateFlow-Auth-Source")).toBe("auth_session");
    expect(getRes.headers.get("X-StateFlow-Role")).toBe("AUDITOR");
    const getBody = (await getRes.json()) as {
      actor: {
        role: string;
        email: string;
        authenticated: boolean;
        sessionOverridesHeaders: boolean;
      };
    };
    expect(getBody.actor.role).toBe("AUDITOR");
    expect(getBody.actor.email).toBe("compliance@fintech-clearing.co.th");
    expect(getBody.actor.authenticated).toBe(true);
    expect(getBody.actor.sessionOverridesHeaders).toBe(true);

    // Even with x-actor-role: ADMIN, writing workflow or administering tenant must return 403
    const deniedWrite = await workflowsPost(
      new NextRequest("http://localhost:3000/api/stateflow/workflows", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": "ws-fintech-prod",
          "x-actor-role": "ADMIN",
        },
        body: JSON.stringify({
          workspaceId: "ws-fintech-prod",
          title: "Spoofed Escalation Attempt",
          description: "Should fail RBAC",
          presetId: "fintech",
          tags: [],
          activeAddons: [],
          nodes: WORKFLOW_PRESETS.fintech.baseNodes,
          edges: WORKFLOW_PRESETS.fintech.baseEdges,
        }),
      }),
    );
    expect(deniedWrite.status).toBe(403);
  });

  it("blocks authenticated non-members with 403 workspace-membership-required across endpoints", async () => {
    setStateFlowSessionResolverForTest(async () => ({
      user: {
        id: "usr-stranger",
        email: "outsider@untrusted.io",
        name: "Outsider",
        role: "viewer",
      },
    }));

    const wsRes = await workspacesGet(
      new NextRequest(
        "http://localhost:3000/api/stateflow/workspaces?workspaceId=ws-fintech-prod",
        {
          headers: { "x-actor-role": "ADMIN" },
        },
      ),
    );
    expect(wsRes.status).toBe(403);
    const problem = (await wsRes.json()) as { type: string };
    expect(problem.type).toContain("workspace-membership-required");

    const compRes = await compliancePost(
      new NextRequest("http://localhost:3000/api/stateflow/compliance", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-actor-role": "ADMIN",
        },
        body: JSON.stringify({
          workflowId: "wf-comp-deny",
          presetId: "ecommerce",
          nodes: WORKFLOW_PRESETS.ecommerce.baseNodes,
          edges: WORKFLOW_PRESETS.ecommerce.baseEdges,
          format: "json",
        }),
      }),
    );
    expect(compRes.status).toBe(403);
  });

  it("grants global platform admin ADMIN access and rejects cross-tenant body spoofing", async () => {
    setStateFlowSessionResolverForTest(async () => ({
      user: {
        id: "usr-owner",
        email: "admin@example.com",
        name: "Platform Owner",
        role: "admin",
      },
    }));

    const postMember = await workspacesPost(
      new NextRequest("http://localhost:3000/api/stateflow/workspaces", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": "ws-hr-enterprise",
          "x-actor-role": "CLIENT",
        },
        body: JSON.stringify({
          workspaceId: "ws-hr-enterprise",
          email: "new.architect@peopleops-corp.com",
          displayName: "New Architect",
          role: "ARCHITECT",
        }),
      }),
    );
    expect(postMember.status).toBe(201);

    const preset = WORKFLOW_PRESETS.ecommerce;
    const createdWf = await workflowsPost(
      new NextRequest("http://localhost:3000/api/stateflow/workflows", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": "ws-hr-enterprise",
        },
        body: JSON.stringify({
          workspaceId: "ws-hr-enterprise",
          title: "HR Auth Flow",
          description: "Verified owner write",
          presetId: "pms",
          tags: [],
          activeAddons: [],
          nodes: preset.baseNodes,
          edges: preset.baseEdges,
        }),
      }),
    );
    expect(createdWf.status).toBe(201);
    const { workflow } = (await createdWf.json()) as {
      workflow: { id: string };
    };

    const crossGet = await workflowByIdGet(
      new NextRequest(
        `http://localhost:3000/api/stateflow/workflows/${workflow.id}`,
        { headers: { "x-workspace-id": "ws-fintech-prod" } },
      ),
      { params: Promise.resolve({ workflowId: workflow.id }) },
    );
    expect(crossGet.status).toBe(403);

    const samePatch = await workflowByIdPatch(
      new NextRequest(
        `http://localhost:3000/api/stateflow/workflows/${workflow.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "x-workspace-id": "ws-hr-enterprise",
          },
          body: JSON.stringify({ title: "HR Auth Flow Updated" }),
        },
      ),
      { params: Promise.resolve({ workflowId: workflow.id }) },
    );
    expect(samePatch.status).toBe(200);
  });

  it("enforces 401 in strict auth mode while keeping Bearer MCP Gateway operational", async () => {
    process.env.STATEFLOW_ENFORCE_AUTH = "true";
    setStateFlowSessionResolverForTest(async () => null);

    const wfRes = await workflowsGet(
      new NextRequest("http://localhost:3000/api/stateflow/workflows", {
        headers: { "x-actor-role": "ADMIN" },
      }),
    );
    expect(wfRes.status).toBe(401);

    const wsRes = await workspacesGet(
      new NextRequest("http://localhost:3000/api/stateflow/workspaces", {
        headers: { "x-actor-role": "ADMIN" },
      }),
    );
    expect(wsRes.status).toBe(401);

    // Pre-issue token via repo directly to verify headless MCP tool call stays enabled under strict session mode
    const issued = await getStateFlowGovernanceRepository().issueMcpToken({
      workspaceId: "ws-fintech-prod",
      label: "CI Headless Agent",
      scopes: ["workflow:read", "mcp:execute"],
      createdBy: "ci-runner",
    });

    const invokeRes = await mcpGatewayPost(
      new NextRequest("http://localhost:3000/api/stateflow/mcp-gateway", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${issued.tokenSecret}`,
        },
        body: JSON.stringify({
          action: "INVOKE_TOOL",
          workspaceId: "ws-fintech-prod",
          toolName: "validate_invariant_contracts",
          costPoints: 10,
        }),
      }),
    );
    expect(invokeRes.status).toBe(200);
    const invokeBody = (await invokeRes.json()) as { ok: boolean };
    expect(invokeBody.ok).toBe(true);
  });

  it("preserves hybrid guest persona preview and verified review creation in dev mode", async () => {
    process.env.STATEFLOW_ENFORCE_AUTH = "false";
    setStateFlowSessionResolverForTest(async () => null);

    const guestRes = await workspacesGet(
      new NextRequest("http://localhost:3000/api/stateflow/workspaces", {
        headers: {
          "x-workspace-id": "default-workspace",
          "x-actor-role": "PRESALES",
        },
      }),
    );
    expect(guestRes.status).toBe(200);
    expect(guestRes.headers.get("X-StateFlow-Auth-Source")).toBe(
      "guest_header",
    );
    expect(guestRes.headers.get("X-StateFlow-Role")).toBe("PRESALES");

    const preset = WORKFLOW_PRESETS.ecommerce;
    const baseMetrics = calculateComplexityMetrics(
      preset.baseNodes,
      preset.baseEdges,
      preset.quotaLimit,
      preset.baseCost,
    );
    const baseline = createSowBaselineSnapshot({
      workflowId: "wf-auth-review",
      workspaceId: "default-workspace",
      nodes: preset.baseNodes,
      edges: preset.baseEdges,
      metrics: baseMetrics,
      preset,
    });
    const diff = computeSowDiff(
      baseline,
      preset.baseNodes,
      preset.baseEdges,
      baseMetrics,
    );
    const co = buildChangeOrderDelta({
      baseline,
      currentNodes: preset.baseNodes,
      currentEdges: preset.baseEdges,
      currentMetrics: baseMetrics,
      diff,
      businessJustification: "Verify review creation auth guard.",
      requestedBy: "Presales PM",
    });

    const revRes = await reviewsPost(
      new NextRequest("http://localhost:3000/api/stateflow/reviews", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": "default-workspace",
          "x-actor-role": "PRESALES",
        },
        body: JSON.stringify({
          workflowId: "wf-auth-review",
          presetId: "ecommerce",
          changeOrderId: co.id,
          baseline,
          changeOrder: co,
          proposedNodes: preset.baseNodes,
          proposedEdges: preset.baseEdges,
          creatorName: "Presales PM",
        }),
      }),
    );
    expect(revRes.status).toBe(201);
  });
});
