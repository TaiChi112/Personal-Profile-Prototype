import { sha256Hex } from "@/app/lib/platform/cryptoAudit";
import type { PlatformStorageMode } from "@/app/lib/platform/resilientRepo";
import { ResilientStateFlowGovernanceRepository } from "@/app/lib/stateflow/prismaGovernanceAdapter";
import type {
  EnterpriseRole,
  McpGatewayTokenMetadata,
  PublicMcpGatewayToken,
  SsoProvider,
  StateFlowPermission,
  WorkspaceMember,
  WorkspaceTenant,
  WorkspaceTier,
} from "@/app/projects/(micro-apps)/stateflow-ai/engine/rbacEngine";

export interface IssueMcpTokenInput {
  workspaceId: string;
  label: string;
  scopes: StateFlowPermission[];
  createdBy: string;
}

export interface IssuedMcpTokenResult {
  tokenSecret: string;
  metadata: PublicMcpGatewayToken;
}

export interface UpdateWorkspaceInput {
  workspaceId: string;
  name?: string;
  tier?: WorkspaceTier;
  quotaPoints?: number;
  usedPointsDelta?: number;
  ssoProvider?: SsoProvider;
  ssoDomain?: string;
  ssoIssuerUrl?: string;
  ssoEnabled?: boolean;
}

export interface AddMemberInput {
  workspaceId: string;
  email: string;
  displayName: string;
  role: EnterpriseRole;
}

export function buildSeedWorkspaces(): WorkspaceTenant[] {
  const ts = "2026-11-15T00:00:00.000Z";
  return [
    {
      id: "default-workspace",
      slug: "acme-engineering",
      name: "Acme Engineering Studio",
      tier: "PRO",
      quotaPoints: 5000,
      usedPoints: 840,
      ssoProvider: "GOOGLE_WORKSPACE",
      ssoDomain: "acme-studio.io",
      ssoIssuerUrl: "https://accounts.google.com/o/oauth2/v2/auth",
      ssoEnabled: true,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: "ws-fintech-prod",
      slug: "bangkok-fintech-clearing",
      name: "Bangkok FinTech Clearing",
      tier: "ENTERPRISE",
      quotaPoints: 25000,
      usedPoints: 4120,
      ssoProvider: "OKTA_OIDC",
      ssoDomain: "fintech-clearing.co.th",
      ssoIssuerUrl: "https://fintech-clearing.okta.com/oauth2/default",
      ssoEnabled: true,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: "ws-hr-enterprise",
      slug: "global-people-ops",
      name: "Global People Ops",
      tier: "ENTERPRISE",
      quotaPoints: 15000,
      usedPoints: 1960,
      ssoProvider: "AZURE_AD_SAML",
      ssoDomain: "peopleops-corp.com",
      ssoIssuerUrl: "https://login.microsoftonline.com/tenant-global-ops/saml2",
      ssoEnabled: true,
      createdAt: ts,
      updatedAt: ts,
    },
  ];
}

export function buildSeedMembers(): WorkspaceMember[] {
  const ts = "2026-11-15T00:00:00.000Z";
  return [
    {
      id: "mem-1",
      workspaceId: "default-workspace",
      email: "admin@acme-studio.io",
      displayName: "Anothai (Workspace Admin)",
      role: "ADMIN",
      addedAt: ts,
    },
    {
      id: "mem-2",
      workspaceId: "default-workspace",
      email: "architect@acme-studio.io",
      displayName: "Niran (Lead Architect)",
      role: "ARCHITECT",
      addedAt: ts,
    },
    {
      id: "mem-3",
      workspaceId: "ws-fintech-prod",
      email: "compliance@fintech-clearing.co.th",
      displayName: "Suda (Compliance Auditor)",
      role: "AUDITOR",
      addedAt: ts,
    },
    {
      id: "mem-4",
      workspaceId: "ws-fintech-prod",
      email: "pm@fintech-clearing.co.th",
      displayName: "Kittisak (Presales PM)",
      role: "PRESALES",
      addedAt: ts,
    },
    {
      id: "mem-5",
      workspaceId: "ws-hr-enterprise",
      email: "sponsor@peopleops-corp.com",
      displayName: "Elena (Client Reviewer)",
      role: "CLIENT",
      addedAt: ts,
    },
  ];
}

function sanitizeToken(token: McpGatewayTokenMetadata): PublicMcpGatewayToken {
  return {
    id: token.id,
    workspaceId: token.workspaceId,
    label: token.label,
    tokenPrefix: token.tokenPrefix,
    scopes: [...token.scopes],
    createdBy: token.createdBy,
    createdAt: token.createdAt,
    lastUsedAt: token.lastUsedAt,
    revoked: token.revoked,
  };
}

export interface StateFlowGovernanceRepository {
  getStorageMode(): PlatformStorageMode;
  resetToSeedSync(): void;
  listWorkspaces(): Promise<WorkspaceTenant[]>;
  getWorkspace(workspaceId: string): Promise<WorkspaceTenant | null>;
  updateWorkspace(input: UpdateWorkspaceInput): Promise<WorkspaceTenant | null>;
  listMembers(workspaceId?: string): Promise<WorkspaceMember[]>;
  upsertMember(input: AddMemberInput): Promise<WorkspaceMember>;
  listTokens(workspaceId?: string): Promise<PublicMcpGatewayToken[]>;
  issueMcpToken(input: IssueMcpTokenInput): Promise<IssuedMcpTokenResult>;
  verifyMcpToken(rawToken: string): Promise<McpGatewayTokenMetadata | null>;
  revokeMcpToken(workspaceId: string, tokenId: string): Promise<boolean>;
}

/** Fail-open multi-tenant governance repository keeping raw MCP secrets hashed with SHA-256. */
export class MemoryStateFlowGovernanceRepository
  implements StateFlowGovernanceRepository
{
  private workspaces: WorkspaceTenant[] = buildSeedWorkspaces();
  private members: WorkspaceMember[] = buildSeedMembers();
  private tokens: McpGatewayTokenMetadata[] = [];

  getStorageMode(): PlatformStorageMode {
    return "memory_fallback";
  }

  resetToSeedSync(): void {
    this.workspaces = buildSeedWorkspaces();
    this.members = buildSeedMembers();
    this.tokens = [];
  }

  async listWorkspaces(): Promise<WorkspaceTenant[]> {
    return this.workspaces.map((w) => ({ ...w }));
  }

  async getWorkspace(workspaceId: string): Promise<WorkspaceTenant | null> {
    const found = this.workspaces.find((w) => w.id === workspaceId);
    return found ? { ...found } : null;
  }

  async updateWorkspace(
    input: UpdateWorkspaceInput,
  ): Promise<WorkspaceTenant | null> {
    const idx = this.workspaces.findIndex((w) => w.id === input.workspaceId);
    if (idx < 0) return null;
    const current = this.workspaces[idx];
    if (!current) return null;

    const updated: WorkspaceTenant = {
      ...current,
      name: input.name ?? current.name,
      tier: input.tier ?? current.tier,
      quotaPoints: input.quotaPoints ?? current.quotaPoints,
      usedPoints: Math.max(
        0,
        current.usedPoints + (input.usedPointsDelta ?? 0),
      ),
      ssoProvider: input.ssoProvider ?? current.ssoProvider,
      ssoDomain: input.ssoDomain ?? current.ssoDomain,
      ssoIssuerUrl: input.ssoIssuerUrl ?? current.ssoIssuerUrl,
      ssoEnabled: input.ssoEnabled ?? current.ssoEnabled,
      updatedAt: new Date().toISOString(),
    };
    this.workspaces[idx] = updated;
    return { ...updated };
  }

  async listMembers(workspaceId?: string): Promise<WorkspaceMember[]> {
    const items = workspaceId
      ? this.members.filter((m) => m.workspaceId === workspaceId)
      : this.members;
    return items.map((m) => ({ ...m }));
  }

  async upsertMember(input: AddMemberInput): Promise<WorkspaceMember> {
    const existingIdx = this.members.findIndex(
      (m) =>
        m.workspaceId === input.workspaceId &&
        m.email.toLowerCase() === input.email.toLowerCase(),
    );
    if (existingIdx >= 0) {
      const prev = this.members[existingIdx];
      if (prev) {
        const next: WorkspaceMember = {
          ...prev,
          displayName: input.displayName,
          role: input.role,
        };
        this.members[existingIdx] = next;
        return { ...next };
      }
    }

    const created: WorkspaceMember = {
      id: `mem-${crypto.randomUUID().slice(0, 8)}`,
      workspaceId: input.workspaceId,
      email: input.email.toLowerCase(),
      displayName: input.displayName,
      role: input.role,
      addedAt: new Date().toISOString(),
    };
    this.members.push(created);
    return { ...created };
  }

  async listTokens(workspaceId?: string): Promise<PublicMcpGatewayToken[]> {
    const filtered = workspaceId
      ? this.tokens.filter((t) => t.workspaceId === workspaceId)
      : this.tokens;
    return filtered.map(sanitizeToken);
  }

  async issueMcpToken(
    input: IssueMcpTokenInput,
  ): Promise<IssuedMcpTokenResult> {
    const id = `tok-${crypto.randomUUID().slice(0, 8)}`;
    const secretEntropy = crypto.randomUUID().replaceAll("-", "");
    const tokenSecret = `sf_mcp_${secretEntropy.slice(0, 24)}`;
    const metadata: McpGatewayTokenMetadata = {
      id,
      workspaceId: input.workspaceId,
      label: input.label,
      tokenPrefix: `${tokenSecret.slice(0, 12)}...`,
      tokenHash: sha256Hex(tokenSecret),
      scopes: [...input.scopes],
      createdBy: input.createdBy,
      createdAt: new Date().toISOString(),
      revoked: false,
    };
    this.tokens.unshift(metadata);
    return {
      tokenSecret,
      metadata: sanitizeToken(metadata),
    };
  }

  async verifyMcpToken(
    rawToken: string,
  ): Promise<McpGatewayTokenMetadata | null> {
    const clean = rawToken.trim();
    if (!clean) return null;
    const incomingHash = sha256Hex(clean);
    const match = this.tokens.find(
      (t) => t.tokenHash === incomingHash && !t.revoked,
    );
    if (!match) return null;
    match.lastUsedAt = new Date().toISOString();
    return { ...match, scopes: [...match.scopes] };
  }

  async revokeMcpToken(workspaceId: string, tokenId: string): Promise<boolean> {
    const match = this.tokens.find(
      (t) => t.id === tokenId && t.workspaceId === workspaceId,
    );
    if (!match) return false;
    match.revoked = true;
    return true;
  }
}

declare global {
  var __stateflowActiveGovRepo: StateFlowGovernanceRepository | undefined;
}

export function getStateFlowGovernanceRepository(): StateFlowGovernanceRepository {
  if (!globalThis.__stateflowActiveGovRepo) {
    globalThis.__stateflowActiveGovRepo =
      new ResilientStateFlowGovernanceRepository();
  }
  return globalThis.__stateflowActiveGovRepo;
}

export function setStateFlowGovernanceRepository(
  repo: StateFlowGovernanceRepository | null,
): void {
  globalThis.__stateflowActiveGovRepo = repo ?? undefined;
}
