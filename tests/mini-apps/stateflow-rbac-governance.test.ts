import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { NextRequest } from "next/server";
import { POST as compliancePost } from "@/app/api/stateflow/compliance/route";
import {
  DELETE as mcpGatewayDelete,
  GET as mcpGatewayGet,
  POST as mcpGatewayPost,
} from "@/app/api/stateflow/mcp-gateway/route";
import { POST as reviewsPost } from "@/app/api/stateflow/reviews/route";
import {
  DELETE as workflowByIdDelete,
  GET as workflowByIdGet,
  PATCH as workflowByIdPatch,
} from "@/app/api/stateflow/workflows/[workflowId]/route";
import {
  GET as workflowsGet,
  POST as workflowsPost,
} from "@/app/api/stateflow/workflows/route";
import {
  GET as workspacesGet,
  PATCH as workspacesPatch,
  POST as workspacesPost,
} from "@/app/api/stateflow/workspaces/route";
import {
  MemoryStateFlowGovernanceRepository,
  setStateFlowGovernanceRepository,
} from "@/app/lib/stateflow/governanceRepository";
import {
  MemoryStateFlowReviewRepository,
  setStateFlowReviewRepository,
} from "@/app/lib/stateflow/reviewRepository";
import {
  MemoryStateFlowWorkflowRepository,
  setStateFlowWorkflowRepository,
} from "@/app/lib/stateflow/workflowRepository";
import {
  ALL_STATEFLOW_PERMISSIONS,
  canPerformAction,
  evaluateQuotaHeadroom,
  mapPlatformRoleToEnterpriseRole,
} from "@/app/projects/(micro-apps)/stateflow-ai/engine/rbacEngine";
import { WORKFLOW_PRESETS } from "@/app/projects/(micro-apps)/stateflow-ai/store/presets";

function makeNextRequest(
  url: string,
  init: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  } = {},
): NextRequest {
  return new NextRequest(url, init);
}

describe("StateFlow AI Phase 4 Multi-Tenant RBAC & Control Plane (EPIC-045)", () => {
  beforeEach(() => {
    setStateFlowGovernanceRepository(new MemoryStateFlowGovernanceRepository());
    setStateFlowWorkflowRepository(new MemoryStateFlowWorkflowRepository());
    setStateFlowReviewRepository(new MemoryStateFlowReviewRepository());
  });

  afterEach(() => {
    setStateFlowGovernanceRepository(null);
    setStateFlowWorkflowRepository(null);
    setStateFlowReviewRepository(null);
  });

  it("enforces deterministic 5-role x 8-permission RBAC matrix", () => {
    expect(ALL_STATEFLOW_PERMISSIONS.length).toBe(8);
    expect(canPerformAction("ADMIN", "workspace:admin")).toBe(true);
    expect(canPerformAction("ADMIN", "co:approve")).toBe(true);
    expect(canPerformAction("ARCHITECT", "workflow:write")).toBe(true);
    expect(canPerformAction("ARCHITECT", "workspace:admin")).toBe(false);
    expect(canPerformAction("PRESALES", "co:draft")).toBe(true);
    expect(canPerformAction("PRESALES", "workflow:write")).toBe(false);
    expect(canPerformAction("AUDITOR", "compliance:export")).toBe(true);
    expect(canPerformAction("AUDITOR", "workflow:write")).toBe(false);
    expect(canPerformAction("CLIENT", "co:approve")).toBe(true);
    expect(canPerformAction("CLIENT", "compliance:export")).toBe(false);
    expect(mapPlatformRoleToEnterpriseRole("GUEST")).toBe("CLIENT");
  });

  it("computes workspace quota headroom accurately", () => {
    const ok = evaluateQuotaHeadroom(
      { quotaPoints: 1000, usedPoints: 250 },
      100,
    );
    expect(ok.projectedPoints).toBe(350);
    expect(ok.remainingPoints).toBe(650);
    expect(ok.utilizationPercent).toBe(35);
    expect(ok.exceedsQuota).toBe(false);

    const over = evaluateQuotaHeadroom(
      { quotaPoints: 1000, usedPoints: 950 },
      100,
    );
    expect(over.exceedsQuota).toBe(true);
  });

  it("returns workspaces and enforces ADMIN-only mutations on /api/stateflow/workspaces", async () => {
    const getRes = await workspacesGet(
      makeNextRequest("http://localhost/api/stateflow/workspaces", {
        headers: {
          "x-workspace-id": "ws-fintech-prod",
          "x-actor-role": "AUDITOR",
        },
      }),
    );
    expect(getRes.status).toBe(200);
    const getBody = (await getRes.json()) as {
      activeWorkspace: { id: string };
      workspaces: unknown[];
    };
    expect(getBody.activeWorkspace.id).toBe("ws-fintech-prod");
    expect(getBody.workspaces.length).toBe(3);

    // AUDITOR denied workspace quota update
    const deniedPatch = await workspacesPatch(
      makeNextRequest("http://localhost/api/stateflow/workspaces", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": "ws-fintech-prod",
          "x-actor-role": "AUDITOR",
        },
        body: JSON.stringify({ quotaPoints: 9999 }),
      }),
    );
    expect(deniedPatch.status).toBe(403);
    expect(deniedPatch.headers.get("content-type")).toContain(
      "application/problem+json",
    );

    // ADMIN allowed member upsert & SSO/quota update
    const okPost = await workspacesPost(
      makeNextRequest("http://localhost/api/stateflow/workspaces", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": "ws-fintech-prod",
          "x-actor-role": "ADMIN",
        },
        body: JSON.stringify({
          email: "sec@fintech-clearing.co.th",
          displayName: "SecOps Reviewer",
          role: "AUDITOR",
        }),
      }),
    );
    expect(okPost.status).toBe(201);

    const okPatch = await workspacesPatch(
      makeNextRequest("http://localhost/api/stateflow/workspaces", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": "ws-fintech-prod",
          "x-actor-role": "ADMIN",
        },
        body: JSON.stringify({ quotaPoints: 30000, ssoEnabled: true }),
      }),
    );
    expect(okPatch.status).toBe(200);
    const patchBody = (await okPatch.json()) as {
      workspace: { quotaPoints: number };
    };
    expect(patchBody.workspace.quotaPoints).toBe(30000);
  });

  it("isolates workflows across tenants and blocks unauthorized RBAC mutations", async () => {
    const preset = WORKFLOW_PRESETS.ecommerce;

    // AUDITOR cannot create a workflow
    const forbiddenCreate = await workflowsPost(
      makeNextRequest("http://localhost/api/stateflow/workflows", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": "ws-fintech-prod",
          "x-actor-role": "AUDITOR",
        },
        body: JSON.stringify({
          title: "Unauthorized Flow",
          presetId: "ecommerce",
          nodes: preset.baseNodes,
          edges: preset.baseEdges,
        }),
      }),
    );
    expect(forbiddenCreate.status).toBe(403);

    // ARCHITECT creates workflow in ws-fintech-prod
    const createRes = await workflowsPost(
      makeNextRequest("http://localhost/api/stateflow/workflows", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": "ws-fintech-prod",
          "x-actor-role": "ARCHITECT",
        },
        body: JSON.stringify({
          title: "FinTech Isolated Snapshot",
          presetId: "ecommerce",
          nodes: preset.baseNodes,
          edges: preset.baseEdges,
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      workflow: { id: string; workspaceId: string };
    };
    expect(created.workflow.workspaceId).toBe("ws-fintech-prod");

    // Listing default-workspace must NOT leak ws-fintech-prod workflow
    const defaultListRes = await workflowsGet(
      makeNextRequest("http://localhost/api/stateflow/workflows", {
        headers: {
          "x-workspace-id": "default-workspace",
          "x-actor-role": "ARCHITECT",
        },
      }),
    );
    expect(defaultListRes.status).toBe(200);
    const defaultList = (await defaultListRes.json()) as {
      items: Array<{ id: string }>;
    };
    expect(defaultList.items.some((w) => w.id === created.workflow.id)).toBe(
      false,
    );

    // Cross-tenant GET, PATCH, DELETE must all return 403
    const crossGet = await workflowByIdGet(
      makeNextRequest(
        `http://localhost/api/stateflow/workflows/${created.workflow.id}`,
        {
          headers: {
            "x-workspace-id": "default-workspace",
            "x-actor-role": "ADMIN",
          },
        },
      ),
      { params: Promise.resolve({ workflowId: created.workflow.id }) },
    );
    expect(crossGet.status).toBe(403);

    const crossPatch = await workflowByIdPatch(
      makeNextRequest(
        `http://localhost/api/stateflow/workflows/${created.workflow.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "x-workspace-id": "default-workspace",
            "x-actor-role": "ADMIN",
          },
          body: JSON.stringify({ title: "Hijack" }),
        },
      ),
      { params: Promise.resolve({ workflowId: created.workflow.id }) },
    );
    expect(crossPatch.status).toBe(403);

    const crossDelete = await workflowByIdDelete(
      makeNextRequest(
        `http://localhost/api/stateflow/workflows/${created.workflow.id}`,
        {
          method: "DELETE",
          headers: {
            "x-workspace-id": "default-workspace",
            "x-actor-role": "ADMIN",
          },
        },
      ),
      { params: Promise.resolve({ workflowId: created.workflow.id }) },
    );
    expect(crossDelete.status).toBe(403);

    // Reviews POST (co:draft) & Compliance POST (compliance:export) RBAC checks
    const clientReviewDraft = await reviewsPost(
      new Request("http://localhost/api/stateflow/reviews", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-actor-role": "CLIENT",
        },
        body: "{}",
      }),
    );
    expect(clientReviewDraft.status).toBe(403);

    const clientCompliance = await compliancePost(
      new Request("http://localhost/api/stateflow/compliance", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-actor-role": "CLIENT",
        },
        body: "{}",
      }),
    );
    expect(clientCompliance.status).toBe(403);
  });

  it("issues SHA-256 hashed MCP Gateway tokens, authenticates calls, enforces quotas, and revokes keys", async () => {
    // 1. Issue token as ADMIN
    const issueRes = await mcpGatewayPost(
      makeNextRequest("http://localhost/api/stateflow/mcp-gateway", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": "default-workspace",
          "x-actor-role": "ADMIN",
        },
        body: JSON.stringify({
          action: "ISSUE_TOKEN",
          label: "CI Runner Token",
          scopes: ["workflow:read", "mcp:execute"],
        }),
      }),
    );
    expect(issueRes.status).toBe(201);
    const issued = (await issueRes.json()) as {
      tokenSecret: string;
      metadata: { id: string; tokenPrefix: string };
    };
    expect(issued.tokenSecret.startsWith("sf_mcp_")).toBe(true);

    // 2. GET sanitized tokens must NEVER expose tokenSecret or tokenHash
    const listRes = await mcpGatewayGet(
      makeNextRequest("http://localhost/api/stateflow/mcp-gateway", {
        headers: { "x-workspace-id": "default-workspace" },
      }),
    );
    expect(listRes.status).toBe(200);
    const listText = await listRes.text();
    expect(listText).not.toContain(issued.tokenSecret);
    expect(listText).not.toContain("tokenHash");

    // 3. Invoke without token -> 401
    const unauthRes = await mcpGatewayPost(
      makeNextRequest("http://localhost/api/stateflow/mcp-gateway", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "INVOKE_TOOL",
          toolName: "sync_stateflow_graph",
        }),
      }),
    );
    expect(unauthRes.status).toBe(401);

    // 4. Invoke across mismatched workspace -> 403
    const crossWsRes = await mcpGatewayPost(
      makeNextRequest("http://localhost/api/stateflow/mcp-gateway", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${issued.tokenSecret}`,
          "x-workspace-id": "ws-fintech-prod",
        },
        body: JSON.stringify({
          action: "INVOKE_TOOL",
          toolName: "sync_stateflow_graph",
        }),
      }),
    );
    expect(crossWsRes.status).toBe(403);

    // 5. Valid invoke consumes quota
    const validInvoke = await mcpGatewayPost(
      makeNextRequest("http://localhost/api/stateflow/mcp-gateway", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${issued.tokenSecret}`,
        },
        body: JSON.stringify({
          action: "INVOKE_TOOL",
          toolName: "sync_stateflow_graph",
          costPoints: 50,
        }),
      }),
    );
    expect(validInvoke.status).toBe(200);
    const invokeData = (await validInvoke.json()) as {
      ok: boolean;
      quota: { usedPoints: number };
    };
    expect(invokeData.ok).toBe(true);
    expect(invokeData.quota.usedPoints).toBe(890);

    // 6. Quota overflow returns 429
    const quotaFail = await mcpGatewayPost(
      makeNextRequest("http://localhost/api/stateflow/mcp-gateway", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${issued.tokenSecret}`,
        },
        body: JSON.stringify({
          action: "INVOKE_TOOL",
          toolName: "sync_stateflow_graph",
          costPoints: 4999,
        }),
      }),
    );
    expect(quotaFail.status).toBe(429);

    // 7. Revoke token and confirm 401 afterwards
    const revokeRes = await mcpGatewayDelete(
      makeNextRequest(
        `http://localhost/api/stateflow/mcp-gateway?tokenId=${encodeURIComponent(issued.metadata.id)}&workspaceId=default-workspace`,
        {
          method: "DELETE",
          headers: {
            "x-workspace-id": "default-workspace",
            "x-actor-role": "ADMIN",
          },
        },
      ),
    );
    expect(revokeRes.status).toBe(200);

    const postRevoke = await mcpGatewayPost(
      makeNextRequest("http://localhost/api/stateflow/mcp-gateway", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${issued.tokenSecret}`,
        },
        body: JSON.stringify({
          action: "INVOKE_TOOL",
          toolName: "sync_stateflow_graph",
        }),
      }),
    );
    expect(postRevoke.status).toBe(401);
  });
});
