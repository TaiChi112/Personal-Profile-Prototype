import { z } from "zod";
import { buildProblemResponse } from "@/app/lib/platform/problem";
import type {
  PlatformActorRole,
  TenantContext,
} from "@/app/lib/platform/tenantContext";

export const EnterpriseRoleSchema = z.enum([
  "ADMIN",
  "ARCHITECT",
  "PRESALES",
  "AUDITOR",
  "CLIENT",
]);
export type EnterpriseRole = z.infer<typeof EnterpriseRoleSchema>;

export const StateFlowPermissionSchema = z.enum([
  "workflow:read",
  "workflow:write",
  "baseline:lock",
  "co:draft",
  "co:approve",
  "compliance:export",
  "mcp:execute",
  "workspace:admin",
]);
export type StateFlowPermission = z.infer<typeof StateFlowPermissionSchema>;

export const WorkspaceTierSchema = z.enum(["COMMUNITY", "PRO", "ENTERPRISE"]);
export type WorkspaceTier = z.infer<typeof WorkspaceTierSchema>;

export interface WorkspaceTierSpec {
  tier: WorkspaceTier;
  label: string;
  defaultQuotaPoints: number;
  monthlyPriceLabel: string;
  summary: string;
}

export const WORKSPACE_TIER_CATALOG: Record<WorkspaceTier, WorkspaceTierSpec> =
  {
    COMMUNITY: {
      tier: "COMMUNITY",
      label: "Community",
      defaultQuotaPoints: 1000,
      monthlyPriceLabel: "Free",
      summary: "Starter sandbox with fail-open storage and core exports",
    },
    PRO: {
      tier: "PRO",
      label: "Pro Studio",
      defaultQuotaPoints: 5000,
      monthlyPriceLabel: "$79 / mo",
      summary: "Team RBAC workspaces, client portal, and AI bridge headroom",
    },
    ENTERPRISE: {
      tier: "ENTERPRISE",
      label: "Enterprise",
      defaultQuotaPoints: 25000,
      monthlyPriceLabel: "Custom",
      summary: "SSO/SAML, compliance packs, high-volume MCP & audit ledger",
    },
  };

export const METERED_OPERATION_COSTS = {
  WORKFLOW_SAVE: 15,
  AI_INTENT: 25,
  COMPLIANCE_EXPORT: 20,
  REVIEW_CREATE: 10,
} as const;

export const SsoProviderSchema = z.enum([
  "NONE",
  "OKTA_OIDC",
  "AZURE_AD_SAML",
  "GOOGLE_WORKSPACE",
]);
export type SsoProvider = z.infer<typeof SsoProviderSchema>;

export const WorkspaceMemberSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  email: z.string().email(),
  displayName: z.string().min(1).max(80),
  role: EnterpriseRoleSchema,
  addedAt: z.string().datetime(),
});
export type WorkspaceMember = z.infer<typeof WorkspaceMemberSchema>;

export const WorkspaceTenantSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string().min(1).max(120),
  tier: WorkspaceTierSchema.default("PRO"),
  quotaPoints: z.number().int().positive(),
  usedPoints: z.number().int().nonnegative().default(0),
  ssoProvider: SsoProviderSchema.default("NONE"),
  ssoDomain: z.string().optional(),
  ssoIssuerUrl: z.string().optional(),
  ssoEnabled: z.boolean().default(false),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type WorkspaceTenant = z.infer<typeof WorkspaceTenantSchema>;

export const McpGatewayTokenMetadataSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  label: z.string().min(1).max(80),
  tokenPrefix: z.string().min(6),
  tokenHash: z.string().length(64),
  scopes: z.array(StateFlowPermissionSchema).min(1),
  createdBy: z.string().min(1),
  createdAt: z.string().datetime(),
  lastUsedAt: z.string().datetime().optional(),
  revoked: z.boolean().default(false),
});
export type McpGatewayTokenMetadata = z.infer<
  typeof McpGatewayTokenMetadataSchema
>;

export type PublicMcpGatewayToken = Omit<McpGatewayTokenMetadata, "tokenHash">;

export const ENTERPRISE_ROLE_LABELS: Record<EnterpriseRole, string> = {
  ADMIN: "Workspace Admin",
  ARCHITECT: "Lead Architect",
  PRESALES: "Presales / PM",
  AUDITOR: "Compliance Auditor",
  CLIENT: "Client Reviewer",
};

const ROLE_PERMISSION_MATRIX: Record<
  EnterpriseRole,
  ReadonlyArray<StateFlowPermission>
> = {
  ADMIN: [
    "workflow:read",
    "workflow:write",
    "baseline:lock",
    "co:draft",
    "co:approve",
    "compliance:export",
    "mcp:execute",
    "workspace:admin",
  ],
  ARCHITECT: [
    "workflow:read",
    "workflow:write",
    "baseline:lock",
    "co:draft",
    "compliance:export",
    "mcp:execute",
  ],
  PRESALES: ["workflow:read", "baseline:lock", "co:draft", "compliance:export"],
  AUDITOR: ["workflow:read", "compliance:export"],
  CLIENT: ["workflow:read", "co:approve"],
};

export const ALL_STATEFLOW_PERMISSIONS: ReadonlyArray<{
  permission: StateFlowPermission;
  label: string;
}> = [
  { permission: "workflow:read", label: "Read Workflows & Diff" },
  { permission: "workflow:write", label: "Edit Topology & Save Snapshots" },
  { permission: "baseline:lock", label: "Lock SOW Baseline" },
  { permission: "co:draft", label: "Draft Change-Orders" },
  { permission: "co:approve", label: "Client Digital Sign-Off" },
  { permission: "compliance:export", label: "Export Compliance Packs" },
  { permission: "mcp:execute", label: "Execute MCP Tools & Gateway" },
  { permission: "workspace:admin", label: "Manage Tenants, Quotas & Keys" },
];

/** Normalizes any platform actor role safely into an enterprise RBAC role. */
export function mapPlatformRoleToEnterpriseRole(
  role: PlatformActorRole | string,
): EnterpriseRole {
  const upper = role.toUpperCase();
  if (
    upper === "ADMIN" ||
    upper === "ARCHITECT" ||
    upper === "PRESALES" ||
    upper === "AUDITOR" ||
    upper === "CLIENT"
  ) {
    return upper;
  }
  return "CLIENT";
}

export function getRolePermissions(
  role: EnterpriseRole,
): ReadonlyArray<StateFlowPermission> {
  return ROLE_PERMISSION_MATRIX[role];
}

export function canPerformAction(
  role: EnterpriseRole | PlatformActorRole | string,
  permission: StateFlowPermission,
): boolean {
  const normalized = mapPlatformRoleToEnterpriseRole(role);
  return ROLE_PERMISSION_MATRIX[normalized].includes(permission);
}

/** Validates TenantContext permission for a REST endpoint, returning RFC 7807 403 when denied. */
export function enforceTenantPermission(
  tenant: TenantContext,
  permission: StateFlowPermission,
  instance: string,
): Response | null {
  const role = mapPlatformRoleToEnterpriseRole(tenant.actorRole);
  if (canPerformAction(role, permission)) {
    return null;
  }
  return buildProblemResponse(
    {
      type: "https://stateflow.local/errors/forbidden-rbac",
      title: "Insufficient Workspace Role Permission",
      status: 403,
      detail: `Role '${ENTERPRISE_ROLE_LABELS[role]}' (${role}) lacks required permission '${permission}' in workspace '${tenant.workspaceId}'.`,
      instance,
    },
    {
      "X-StateFlow-Workspace": tenant.workspaceId,
      "X-StateFlow-Role": role,
    },
  );
}

export type QuotaStatus = "ok" | "soft_warning" | "exceeded";

export interface QuotaEvaluation {
  quotaPoints: number;
  usedPoints: number;
  projectedPoints: number;
  remainingPoints: number;
  utilizationPercent: number;
  exceedsQuota: boolean;
  softWarning: boolean;
  status: QuotaStatus;
}

export function evaluateQuotaHeadroom(
  workspace: Pick<WorkspaceTenant, "quotaPoints" | "usedPoints">,
  additionalPoints = 0,
): QuotaEvaluation {
  const projectedPoints = Math.max(0, workspace.usedPoints + additionalPoints);
  const remainingPoints = Math.max(0, workspace.quotaPoints - projectedPoints);
  const utilizationPercent = Math.min(
    100,
    Math.round((projectedPoints / Math.max(1, workspace.quotaPoints)) * 100),
  );
  const exceedsQuota = projectedPoints > workspace.quotaPoints;
  const softWarning = !exceedsQuota && utilizationPercent >= 80;
  const status: QuotaStatus = exceedsQuota
    ? "exceeded"
    : softWarning
      ? "soft_warning"
      : "ok";
  return {
    quotaPoints: workspace.quotaPoints,
    usedPoints: workspace.usedPoints,
    projectedPoints,
    remainingPoints,
    utilizationPercent,
    exceedsQuota,
    softWarning,
    status,
  };
}
