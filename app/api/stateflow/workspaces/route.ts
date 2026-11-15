import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  buildProblemResponse,
  parseJsonWithSchema,
} from "@/app/lib/platform/problem";
import {
  getBillingCapabilityStatus,
  listBillingReceipts,
} from "@/app/lib/stateflow/billingWebhook";
import { getStateFlowGovernanceRepository } from "@/app/lib/stateflow/governanceRepository";
import {
  buildQuotaHeaders,
  listUsageLedgerEntries,
  resetUsageLedger,
} from "@/app/lib/stateflow/quotaMetering";
import {
  authorizeStateFlowRequest,
  buildVerifiedStateFlowHeaders,
  runWithStrictDbGuard,
} from "@/app/lib/stateflow/sessionAuth";
import {
  EnterpriseRoleSchema,
  evaluateQuotaHeadroom,
  SsoProviderSchema,
  WORKSPACE_TIER_CATALOG,
  WorkspaceTierSchema,
} from "@/app/projects/(micro-apps)/stateflow-ai/engine/rbacEngine";

const UpsertWorkspaceMemberSchema = z.object({
  workspaceId: z.string().min(1).optional(),
  email: z.string().email(),
  displayName: z.string().trim().min(1).max(80),
  role: EnterpriseRoleSchema,
});

const PatchWorkspaceSchema = z.object({
  workspaceId: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(120).optional(),
  tier: WorkspaceTierSchema.optional(),
  quotaPoints: z.number().int().min(100).max(1_000_000).optional(),
  usedPointsDelta: z.number().int().min(-100_000).max(100_000).optional(),
  resetUsage: z.boolean().optional(),
  ssoProvider: SsoProviderSchema.optional(),
  ssoDomain: z.string().trim().max(120).optional(),
  ssoIssuerUrl: z.string().trim().max(300).optional(),
  ssoEnabled: z.boolean().optional(),
});

export async function GET(request: NextRequest) {
  return runWithStrictDbGuard("/api/stateflow/workspaces", async () => {
    const requestedWs = request.nextUrl.searchParams.get("workspaceId");
    const authz = await authorizeStateFlowRequest(request, {
      instance: "/api/stateflow/workspaces",
      permission: "workflow:read",
      workspaceIdOverride: requestedWs,
    });
    if (!authz.ok) return authz.response;

    const { tenant, meta } = authz;
    const repo = getStateFlowGovernanceRepository();
    const storageMode = repo.getStorageMode();
    const resolvedWsId = requestedWs ?? tenant.workspaceId;

    const [workspaces, activeWorkspace] = await Promise.all([
      repo.listWorkspaces(),
      repo.getWorkspace(resolvedWsId),
    ]);

    if (!activeWorkspace) {
      return buildProblemResponse(
        {
          type: "https://stateflow.local/errors/workspace-not-found",
          title: "Workspace Not Found",
          status: 404,
          detail: `Workspace '${resolvedWsId}' does not exist.`,
          instance: "/api/stateflow/workspaces",
        },
        buildVerifiedStateFlowHeaders(storageMode, meta, resolvedWsId),
      );
    }

    const members = await repo.listMembers(activeWorkspace.id);
    const quota = evaluateQuotaHeadroom(activeWorkspace);

    return NextResponse.json(
      {
        activeWorkspace,
        quota,
        tierCatalog: Object.values(WORKSPACE_TIER_CATALOG),
        usageLedger: await listUsageLedgerEntries(activeWorkspace.id),
        billingStatus: getBillingCapabilityStatus(),
        billingReceipts: await listBillingReceipts(activeWorkspace.id),
        workspaces,
        members,
        actor: {
          actorId: meta.actorId,
          email: meta.email,
          displayName: meta.displayName,
          role: meta.enterpriseRole,
          permissions: meta.permissions,
          authSource: meta.authSource,
          authenticated: meta.authenticated,
          enforceAuth: meta.enforceAuth,
          sessionOverridesHeaders: meta.sessionOverridesHeaders,
        },
      },
      {
        status: 200,
        headers: {
          ...buildVerifiedStateFlowHeaders(
            storageMode,
            meta,
            activeWorkspace.id,
          ),
          ...buildQuotaHeaders(quota),
        },
      },
    );
  });
}

export async function POST(request: NextRequest) {
  return runWithStrictDbGuard("/api/stateflow/workspaces", async () => {
    const authz = await authorizeStateFlowRequest(request, {
      instance: "/api/stateflow/workspaces",
      permission: "workspace:admin",
    });
    if (!authz.ok) return authz.response;

    const { tenant, meta } = authz;
    const repo = getStateFlowGovernanceRepository();
    const storageMode = repo.getStorageMode();
    const headers = buildVerifiedStateFlowHeaders(
      storageMode,
      meta,
      tenant.workspaceId,
    );

    const parsed = await parseJsonWithSchema(
      request,
      UpsertWorkspaceMemberSchema,
      {
        instance: "/api/stateflow/workspaces",
        invalidJsonType: "https://stateflow.local/errors/invalid-json",
        invalidPayloadType: "https://stateflow.local/errors/validation-failed",
        invalidPayloadTitle: "Invalid Workspace Member Payload",
        headers,
      },
    );
    if (!parsed.ok) return parsed.response;

    const targetWorkspaceId = parsed.data.workspaceId ?? tenant.workspaceId;
    if (targetWorkspaceId !== tenant.workspaceId) {
      const targetAuthz = await authorizeStateFlowRequest(request, {
        instance: "/api/stateflow/workspaces",
        permission: "workspace:admin",
        workspaceIdOverride: targetWorkspaceId,
      });
      if (!targetAuthz.ok) return targetAuthz.response;
    }

    const workspace = await repo.getWorkspace(targetWorkspaceId);
    if (!workspace) {
      return buildProblemResponse(
        {
          type: "https://stateflow.local/errors/workspace-not-found",
          title: "Workspace Not Found",
          status: 404,
          detail: `Workspace '${targetWorkspaceId}' does not exist.`,
          instance: "/api/stateflow/workspaces",
        },
        headers,
      );
    }

    const member = await repo.upsertMember({
      workspaceId: targetWorkspaceId,
      email: parsed.data.email,
      displayName: parsed.data.displayName,
      role: parsed.data.role,
    });

    return NextResponse.json(
      { member, workspaceId: targetWorkspaceId },
      {
        status: 201,
        headers: buildVerifiedStateFlowHeaders(
          storageMode,
          meta,
          targetWorkspaceId,
        ),
      },
    );
  });
}

export async function PATCH(request: NextRequest) {
  return runWithStrictDbGuard("/api/stateflow/workspaces", async () => {
    const authz = await authorizeStateFlowRequest(request, {
      instance: "/api/stateflow/workspaces",
      permission: "workspace:admin",
    });
    if (!authz.ok) return authz.response;

    const { tenant, meta } = authz;
    const repo = getStateFlowGovernanceRepository();
    const storageMode = repo.getStorageMode();
    const headers = buildVerifiedStateFlowHeaders(
      storageMode,
      meta,
      tenant.workspaceId,
    );

    const parsed = await parseJsonWithSchema(request, PatchWorkspaceSchema, {
      instance: "/api/stateflow/workspaces",
      invalidJsonType: "https://stateflow.local/errors/invalid-json",
      invalidPayloadType: "https://stateflow.local/errors/validation-failed",
      invalidPayloadTitle: "Invalid Workspace Update Payload",
      headers,
    });
    if (!parsed.ok) return parsed.response;

    const targetWorkspaceId = parsed.data.workspaceId ?? tenant.workspaceId;
    if (targetWorkspaceId !== tenant.workspaceId) {
      const targetAuthz = await authorizeStateFlowRequest(request, {
        instance: "/api/stateflow/workspaces",
        permission: "workspace:admin",
        workspaceIdOverride: targetWorkspaceId,
      });
      if (!targetAuthz.ok) return targetAuthz.response;
    }

    let resolvedDelta = parsed.data.usedPointsDelta;
    if (parsed.data.resetUsage) {
      const existing = await repo.getWorkspace(targetWorkspaceId);
      if (existing) {
        resolvedDelta = -existing.usedPoints;
        resetUsageLedger(targetWorkspaceId);
      }
    }

    const resolvedQuotaPoints =
      parsed.data.quotaPoints ??
      (parsed.data.tier
        ? WORKSPACE_TIER_CATALOG[parsed.data.tier].defaultQuotaPoints
        : undefined);

    const updated = await repo.updateWorkspace({
      workspaceId: targetWorkspaceId,
      name: parsed.data.name,
      tier: parsed.data.tier,
      quotaPoints: resolvedQuotaPoints,
      usedPointsDelta: resolvedDelta,
      ssoProvider: parsed.data.ssoProvider,
      ssoDomain: parsed.data.ssoDomain,
      ssoIssuerUrl: parsed.data.ssoIssuerUrl,
      ssoEnabled: parsed.data.ssoEnabled,
    });

    if (!updated) {
      return buildProblemResponse(
        {
          type: "https://stateflow.local/errors/workspace-not-found",
          title: "Workspace Not Found",
          status: 404,
          detail: `Workspace '${targetWorkspaceId}' does not exist.`,
          instance: "/api/stateflow/workspaces",
        },
        headers,
      );
    }

    const updatedQuota = evaluateQuotaHeadroom(updated);

    return NextResponse.json(
      {
        workspace: updated,
        quota: updatedQuota,
        usageLedger: await listUsageLedgerEntries(updated.id),
      },
      {
        status: 200,
        headers: {
          ...buildVerifiedStateFlowHeaders(
            storageMode,
            meta,
            targetWorkspaceId,
          ),
          ...buildQuotaHeaders(updatedQuota),
        },
      },
    );
  });
}
