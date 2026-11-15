import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  buildPlatformHeaders,
  buildProblemResponse,
  parseJsonWithSchema,
} from "@/app/lib/platform/problem";
import { resolveTenantContext } from "@/app/lib/platform/tenantContext";
import { getStateFlowGovernanceRepository } from "@/app/lib/stateflow/governanceRepository";
import { checkAndMeterWorkspaceQuota } from "@/app/lib/stateflow/quotaMetering";
import {
  authorizeStateFlowRequest,
  buildVerifiedStateFlowHeaders,
  runWithStrictDbGuard,
} from "@/app/lib/stateflow/sessionAuth";
import {
  evaluateQuotaHeadroom,
  mapPlatformRoleToEnterpriseRole,
  StateFlowPermissionSchema,
} from "@/app/projects/(micro-apps)/stateflow-ai/engine/rbacEngine";

const IssueTokenPayloadSchema = z.object({
  action: z.literal("ISSUE_TOKEN"),
  workspaceId: z.string().min(1).optional(),
  label: z.string().trim().min(1).max(80),
  scopes: z.array(StateFlowPermissionSchema).min(1).max(8),
});

const InvokeMcpToolPayloadSchema = z.object({
  action: z.literal("INVOKE_TOOL"),
  workspaceId: z.string().min(1).optional(),
  toolName: z
    .enum([
      "sync_stateflow_graph",
      "validate_invariant_contracts",
      "export_compliance_pack",
      "inspect_sow_baseline",
    ])
    .default("sync_stateflow_graph"),
  costPoints: z.number().int().min(1).max(5000).default(15),
});

const McpGatewayPostSchema = z.discriminatedUnion("action", [
  IssueTokenPayloadSchema,
  InvokeMcpToolPayloadSchema,
]);

function buildGatewayHeaders(
  storageMode: "memory_fallback" | "prisma_postgres",
  workspaceId: string,
  role: string,
) {
  return buildPlatformHeaders({
    apiVersion: "1.0",
    versionHeaderName: "X-StateFlow-API-Version",
    storageHeaderName: "X-StateFlow-Storage",
    storageMode,
    extra: {
      "X-StateFlow-Workspace": workspaceId,
      "X-StateFlow-Role": role,
    },
  });
}

function extractBearerToken(request: NextRequest): string | null {
  const auth =
    request.headers.get("authorization") ??
    request.headers.get("Authorization");
  if (!auth) return null;
  const match = auth.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

export async function GET(request: NextRequest) {
  return runWithStrictDbGuard("/api/stateflow/mcp-gateway", async () => {
    const requestedWs = request.nextUrl.searchParams.get("workspaceId");
    const authz = await authorizeStateFlowRequest(request, {
      instance: "/api/stateflow/mcp-gateway",
      permission: "workflow:read",
      workspaceIdOverride: requestedWs,
    });
    if (!authz.ok) return authz.response;

    const { tenant, meta } = authz;
    const repo = getStateFlowGovernanceRepository();
    const workspaceId = requestedWs ?? tenant.workspaceId;
    const storageMode = repo.getStorageMode();
    const headers = buildVerifiedStateFlowHeaders(
      storageMode,
      meta,
      workspaceId,
    );

    const [tokens, workspace] = await Promise.all([
      repo.listTokens(workspaceId),
      repo.getWorkspace(workspaceId),
    ]);

    if (!workspace) {
      return buildProblemResponse(
        {
          type: "https://stateflow.local/errors/workspace-not-found",
          title: "Workspace Not Found",
          status: 404,
          detail: `Workspace '${workspaceId}' does not exist.`,
          instance: "/api/stateflow/mcp-gateway",
        },
        headers,
      );
    }

    return NextResponse.json(
      {
        workspaceId,
        tokens,
        quota: evaluateQuotaHeadroom(workspace),
      },
      { status: 200, headers },
    );
  });
}

export async function POST(request: NextRequest) {
  return runWithStrictDbGuard("/api/stateflow/mcp-gateway", async () => {
    const headerTenant = resolveTenantContext(request.headers);
    const repo = getStateFlowGovernanceRepository();
    const headerRole = mapPlatformRoleToEnterpriseRole(headerTenant.actorRole);
    const storageMode = repo.getStorageMode();
    const parseHeaders = buildGatewayHeaders(
      storageMode,
      headerTenant.workspaceId,
      headerRole,
    );

    const parsed = await parseJsonWithSchema(request, McpGatewayPostSchema, {
      instance: "/api/stateflow/mcp-gateway",
      invalidJsonType: "https://stateflow.local/errors/invalid-json",
      invalidPayloadType: "https://stateflow.local/errors/validation-failed",
      invalidPayloadTitle: "Invalid MCP Gateway Payload",
      headers: parseHeaders,
    });
    if (!parsed.ok) return parsed.response;

    if (parsed.data.action === "ISSUE_TOKEN") {
      const authz = await authorizeStateFlowRequest(request, {
        instance: "/api/stateflow/mcp-gateway",
        permission: "workspace:admin",
        workspaceIdOverride: parsed.data.workspaceId,
      });
      if (!authz.ok) return authz.response;

      const targetWorkspaceId =
        parsed.data.workspaceId ?? authz.tenant.workspaceId;
      const issueHeaders = buildVerifiedStateFlowHeaders(
        storageMode,
        authz.meta,
        targetWorkspaceId,
      );
      const workspace = await repo.getWorkspace(targetWorkspaceId);
      if (!workspace) {
        return buildProblemResponse(
          {
            type: "https://stateflow.local/errors/workspace-not-found",
            title: "Workspace Not Found",
            status: 404,
            detail: `Workspace '${targetWorkspaceId}' does not exist.`,
            instance: "/api/stateflow/mcp-gateway",
          },
          issueHeaders,
        );
      }

      const issued = await repo.issueMcpToken({
        workspaceId: targetWorkspaceId,
        label: parsed.data.label,
        scopes: parsed.data.scopes,
        createdBy: authz.meta.actorId,
      });

      return NextResponse.json(issued, { status: 201, headers: issueHeaders });
    }

    // action === "INVOKE_TOOL" authenticates strictly via scoped Bearer MCP token
    const headers = parseHeaders;
    const rawToken = extractBearerToken(request);
    if (!rawToken) {
      return buildProblemResponse(
        {
          type: "https://stateflow.local/errors/unauthorized-mcp-token",
          title: "Missing MCP Bearer Token",
          status: 401,
          detail:
            "Authorization: Bearer <sf_mcp_...> header is required for MCP Gateway invocation.",
          instance: "/api/stateflow/mcp-gateway",
        },
        headers,
      );
    }

    const verifiedToken = await repo.verifyMcpToken(rawToken);
    if (!verifiedToken) {
      return buildProblemResponse(
        {
          type: "https://stateflow.local/errors/unauthorized-mcp-token",
          title: "Invalid or Revoked MCP Token",
          status: 401,
          detail: "The presented MCP token does not exist or has been revoked.",
          instance: "/api/stateflow/mcp-gateway",
        },
        headers,
      );
    }

    const requestedWorkspaceId =
      parsed.data.workspaceId ??
      request.headers.get("x-workspace-id") ??
      verifiedToken.workspaceId;
    if (requestedWorkspaceId !== verifiedToken.workspaceId) {
      return buildProblemResponse(
        {
          type: "https://stateflow.local/errors/cross-tenant-mcp-denied",
          title: "Cross-Tenant MCP Token Denied",
          status: 403,
          detail: `Token '${verifiedToken.tokenPrefix}' is scoped to '${verifiedToken.workspaceId}', not '${requestedWorkspaceId}'.`,
          instance: "/api/stateflow/mcp-gateway",
        },
        headers,
      );
    }

    if (!verifiedToken.scopes.includes("mcp:execute")) {
      return buildProblemResponse(
        {
          type: "https://stateflow.local/errors/forbidden-mcp-scope",
          title: "Insufficient MCP Token Scope",
          status: 403,
          detail: "MCP token lacks required scope 'mcp:execute'.",
          instance: "/api/stateflow/mcp-gateway",
        },
        headers,
      );
    }

    const quotaMeter = await checkAndMeterWorkspaceQuota({
      workspaceId: verifiedToken.workspaceId,
      costPoints: parsed.data.costPoints,
      operation: "MCP_TOOL",
      detail: `MCP ${parsed.data.toolName}`,
      instance: "/api/stateflow/mcp-gateway",
      repo,
      commit: true,
      requireWorkspace: true,
      baseHeaders: headers,
    });
    if (!quotaMeter.ok) return quotaMeter.response;

    const workspace = quotaMeter.workspace!;
    const quota = quotaMeter.quota ?? evaluateQuotaHeadroom(workspace);

    return NextResponse.json(
      {
        ok: true,
        workspaceId: workspace.id,
        tokenId: verifiedToken.id,
        toolName: parsed.data.toolName,
        costPoints: parsed.data.costPoints,
        quota,
        executedAt: new Date().toISOString(),
      },
      {
        status: 200,
        headers: {
          ...headers,
          ...quotaMeter.headers,
        },
      },
    );
  });
}

export async function DELETE(request: NextRequest) {
  return runWithStrictDbGuard("/api/stateflow/mcp-gateway", async () => {
    const requestedWs = request.nextUrl.searchParams.get("workspaceId");
    const authz = await authorizeStateFlowRequest(request, {
      instance: "/api/stateflow/mcp-gateway",
      permission: "workspace:admin",
      workspaceIdOverride: requestedWs,
    });
    if (!authz.ok) return authz.response;

    const { tenant, meta } = authz;
    const repo = getStateFlowGovernanceRepository();
    const storageMode = repo.getStorageMode();
    const tokenId = request.nextUrl.searchParams.get("tokenId") ?? "";
    const workspaceId = requestedWs ?? tenant.workspaceId;
    const headers = buildVerifiedStateFlowHeaders(
      storageMode,
      meta,
      workspaceId,
    );

    if (!tokenId) {
      return buildProblemResponse(
        {
          type: "https://stateflow.local/errors/validation-failed",
          title: "Missing tokenId Query Parameter",
          status: 400,
          detail: "Provide ?tokenId=<id> to revoke an MCP Gateway token.",
          instance: "/api/stateflow/mcp-gateway",
        },
        headers,
      );
    }

    const revoked = await repo.revokeMcpToken(workspaceId, tokenId);
    if (!revoked) {
      return buildProblemResponse(
        {
          type: "https://stateflow.local/errors/token-not-found",
          title: "MCP Token Not Found",
          status: 404,
          detail: `Token '${tokenId}' was not found in workspace '${workspaceId}'.`,
          instance: "/api/stateflow/mcp-gateway",
        },
        headers,
      );
    }

    return NextResponse.json(
      { revoked: true, tokenId, workspaceId },
      { status: 200, headers },
    );
  });
}
