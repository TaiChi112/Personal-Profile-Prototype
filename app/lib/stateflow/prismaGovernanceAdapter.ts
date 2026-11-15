import { sha256Hex } from "@/app/lib/platform/cryptoAudit";
import {
  DEFAULT_PLATFORM_DB_TIMEOUT_MS,
  isStrictDbMode,
  type PlatformStorageMode,
  withDbFallback,
} from "@/app/lib/platform/resilientRepo";
import { prisma as defaultPrisma } from "@/app/lib/prisma";
import {
  type AddMemberInput,
  buildSeedMembers,
  buildSeedWorkspaces,
  type IssuedMcpTokenResult,
  type IssueMcpTokenInput,
  MemoryStateFlowGovernanceRepository,
  type StateFlowGovernanceRepository,
  type UpdateWorkspaceInput,
} from "@/app/lib/stateflow/governanceRepository";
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

export interface PrismaWorkspaceRow {
  id: string;
  slug: string;
  name: string;
  tier: string;
  quotaPoints: number;
  usedPoints: number;
  ssoProvider: string;
  ssoDomain: string | null;
  ssoIssuerUrl: string | null;
  ssoEnabled: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface PrismaWorkspaceMemberRow {
  id: string;
  workspaceId: string;
  email: string;
  displayName: string;
  role: string;
  addedAt: Date | string;
}

export interface PrismaMcpTokenRow {
  id: string;
  workspaceId: string;
  label: string;
  tokenPrefix: string;
  tokenHash: string;
  scopesJson: unknown;
  createdBy: string;
  createdAt: Date | string;
  lastUsedAt: Date | string | null;
  revoked: boolean;
}

export interface PrismaGovernanceClientLike {
  stateFlowWorkspace: {
    count(args?: unknown): Promise<number>;
    findMany(args?: unknown): Promise<PrismaWorkspaceRow[]>;
    findUnique(args: unknown): Promise<PrismaWorkspaceRow | null>;
    upsert(args: unknown): Promise<PrismaWorkspaceRow>;
    update(args: unknown): Promise<PrismaWorkspaceRow>;
  };
  stateFlowWorkspaceMember: {
    findMany(args?: unknown): Promise<PrismaWorkspaceMemberRow[]>;
    upsert(args: unknown): Promise<PrismaWorkspaceMemberRow>;
  };
  stateFlowMcpToken: {
    findMany(args?: unknown): Promise<PrismaMcpTokenRow[]>;
    create(args: unknown): Promise<PrismaMcpTokenRow>;
    findUnique(args: unknown): Promise<PrismaMcpTokenRow | null>;
    findFirst(args: unknown): Promise<PrismaMcpTokenRow | null>;
    update(args: unknown): Promise<PrismaMcpTokenRow>;
    updateMany(args: unknown): Promise<{ count: number }>;
  };
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function mapWorkspaceRow(row: PrismaWorkspaceRow): WorkspaceTenant {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    tier: row.tier as WorkspaceTier,
    quotaPoints: row.quotaPoints,
    usedPoints: row.usedPoints,
    ssoProvider: row.ssoProvider as SsoProvider,
    ssoDomain: row.ssoDomain ?? undefined,
    ssoIssuerUrl: row.ssoIssuerUrl ?? undefined,
    ssoEnabled: row.ssoEnabled,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

function mapMemberRow(row: PrismaWorkspaceMemberRow): WorkspaceMember {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    email: row.email,
    displayName: row.displayName,
    role: row.role as EnterpriseRole,
    addedAt: toIso(row.addedAt),
  };
}

function mapTokenRow(row: PrismaMcpTokenRow): PublicMcpGatewayToken {
  const scopes = Array.isArray(row.scopesJson)
    ? (row.scopesJson as StateFlowPermission[])
    : (["workflow:read"] as StateFlowPermission[]);
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    label: row.label,
    tokenPrefix: row.tokenPrefix,
    scopes,
    createdBy: row.createdBy,
    createdAt: toIso(row.createdAt),
    lastUsedAt: row.lastUsedAt ? toIso(row.lastUsedAt) : undefined,
    revoked: row.revoked,
  };
}

/** PostgreSQL Prisma adapter for multi-tenant workspaces, members, quotas, SSO, and MCP keys. */
export class PrismaStateFlowGovernanceRepository
  implements StateFlowGovernanceRepository
{
  private readonly prismaClient: PrismaGovernanceClientLike;
  private seededCheckCompleted = false;

  constructor(prismaClient?: PrismaGovernanceClientLike) {
    this.prismaClient =
      prismaClient ?? (defaultPrisma as unknown as PrismaGovernanceClientLike);
  }

  getStorageMode(): PlatformStorageMode {
    return "prisma_postgres";
  }

  resetToSeedSync(): void {
    this.seededCheckCompleted = false;
  }

  private async ensureSeeded(): Promise<void> {
    if (this.seededCheckCompleted) return;
    const count = await this.prismaClient.stateFlowWorkspace.count();
    if (count === 0) {
      for (const ws of buildSeedWorkspaces()) {
        await this.prismaClient.stateFlowWorkspace.upsert({
          where: { id: ws.id },
          update: {},
          create: {
            id: ws.id,
            slug: ws.slug,
            name: ws.name,
            tier: ws.tier,
            quotaPoints: ws.quotaPoints,
            usedPoints: ws.usedPoints,
            ssoProvider: ws.ssoProvider,
            ssoDomain: ws.ssoDomain ?? null,
            ssoIssuerUrl: ws.ssoIssuerUrl ?? null,
            ssoEnabled: ws.ssoEnabled,
          },
        });
      }
      for (const member of buildSeedMembers()) {
        await this.prismaClient.stateFlowWorkspaceMember.upsert({
          where: {
            workspaceId_email: {
              workspaceId: member.workspaceId,
              email: member.email.toLowerCase(),
            },
          },
          update: {},
          create: {
            id: member.id,
            workspaceId: member.workspaceId,
            email: member.email.toLowerCase(),
            displayName: member.displayName,
            role: member.role,
          },
        });
      }
    }
    this.seededCheckCompleted = true;
  }

  async listWorkspaces(): Promise<WorkspaceTenant[]> {
    await this.ensureSeeded();
    const rows = await this.prismaClient.stateFlowWorkspace.findMany({
      orderBy: { createdAt: "asc" },
    });
    return rows.map(mapWorkspaceRow);
  }

  async getWorkspace(workspaceId: string): Promise<WorkspaceTenant | null> {
    await this.ensureSeeded();
    const row = await this.prismaClient.stateFlowWorkspace.findUnique({
      where: { id: workspaceId },
    });
    return row ? mapWorkspaceRow(row) : null;
  }

  async updateWorkspace(
    input: UpdateWorkspaceInput,
  ): Promise<WorkspaceTenant | null> {
    const current = await this.getWorkspace(input.workspaceId);
    if (!current) return null;

    const nextUsed = Math.max(
      0,
      current.usedPoints + (input.usedPointsDelta ?? 0),
    );
    const updated = await this.prismaClient.stateFlowWorkspace.update({
      where: { id: input.workspaceId },
      data: {
        name: input.name ?? current.name,
        tier: input.tier ?? current.tier,
        quotaPoints: input.quotaPoints ?? current.quotaPoints,
        usedPoints: nextUsed,
        ssoProvider: input.ssoProvider ?? current.ssoProvider,
        ssoDomain: input.ssoDomain ?? current.ssoDomain ?? null,
        ssoIssuerUrl: input.ssoIssuerUrl ?? current.ssoIssuerUrl ?? null,
        ssoEnabled: input.ssoEnabled ?? current.ssoEnabled,
      },
    });
    return mapWorkspaceRow(updated);
  }

  async listMembers(workspaceId?: string): Promise<WorkspaceMember[]> {
    await this.ensureSeeded();
    const rows = await this.prismaClient.stateFlowWorkspaceMember.findMany({
      where: workspaceId ? { workspaceId } : undefined,
      orderBy: { addedAt: "asc" },
    });
    return rows.map(mapMemberRow);
  }

  async upsertMember(input: AddMemberInput): Promise<WorkspaceMember> {
    await this.ensureSeeded();
    const email = input.email.toLowerCase();
    const row = await this.prismaClient.stateFlowWorkspaceMember.upsert({
      where: {
        workspaceId_email: {
          workspaceId: input.workspaceId,
          email,
        },
      },
      update: {
        displayName: input.displayName,
        role: input.role,
      },
      create: {
        workspaceId: input.workspaceId,
        email,
        displayName: input.displayName,
        role: input.role,
      },
    });
    return mapMemberRow(row);
  }

  async listTokens(workspaceId?: string): Promise<PublicMcpGatewayToken[]> {
    const rows = await this.prismaClient.stateFlowMcpToken.findMany({
      where: workspaceId ? { workspaceId } : undefined,
      orderBy: { createdAt: "desc" },
    });
    return rows.map(mapTokenRow);
  }

  async issueMcpToken(
    input: IssueMcpTokenInput,
  ): Promise<IssuedMcpTokenResult> {
    await this.ensureSeeded();
    const secretEntropy = crypto.randomUUID().replaceAll("-", "");
    const tokenSecret = `sf_mcp_${secretEntropy.slice(0, 24)}`;
    const row = await this.prismaClient.stateFlowMcpToken.create({
      data: {
        workspaceId: input.workspaceId,
        label: input.label,
        tokenPrefix: `${tokenSecret.slice(0, 12)}...`,
        tokenHash: sha256Hex(tokenSecret),
        scopesJson: [...input.scopes],
        createdBy: input.createdBy,
        revoked: false,
      },
    });
    return {
      tokenSecret,
      metadata: mapTokenRow(row),
    };
  }

  async verifyMcpToken(
    rawToken: string,
  ): Promise<McpGatewayTokenMetadata | null> {
    const clean = rawToken.trim();
    if (!clean) return null;
    const incomingHash = sha256Hex(clean);
    const match = await this.prismaClient.stateFlowMcpToken.findUnique({
      where: { tokenHash: incomingHash },
    });
    if (!match || match.revoked) return null;
    const updated = await this.prismaClient.stateFlowMcpToken.update({
      where: { id: match.id },
      data: { lastUsedAt: new Date() },
    });
    return {
      ...mapTokenRow(updated),
      tokenHash: updated.tokenHash,
    };
  }

  async revokeMcpToken(workspaceId: string, tokenId: string): Promise<boolean> {
    const existing = await this.prismaClient.stateFlowMcpToken.findFirst({
      where: { id: tokenId, workspaceId },
    });
    if (!existing) return false;
    await this.prismaClient.stateFlowMcpToken.update({
      where: { id: existing.id },
      data: { revoked: true },
    });
    return true;
  }
}

export interface ResilientGovernanceOptions {
  primary?: StateFlowGovernanceRepository;
  fallback?: MemoryStateFlowGovernanceRepository;
  timeoutMs?: number;
  hasDatabaseConnection?: () => boolean;
  strictMode?: boolean | (() => boolean);
}

/** DDIA fail-open governance repository wrapping PostgreSQL Prisma with memory fallback. */
export class ResilientStateFlowGovernanceRepository
  implements StateFlowGovernanceRepository
{
  private readonly primary: StateFlowGovernanceRepository;
  private readonly fallback: MemoryStateFlowGovernanceRepository;
  private readonly timeoutMs: number;
  private readonly hasDatabaseConnection: () => boolean;
  private readonly strictMode: boolean | (() => boolean);
  private lastStorageMode: PlatformStorageMode;

  constructor(options: ResilientGovernanceOptions = {}) {
    this.primary = options.primary ?? new PrismaStateFlowGovernanceRepository();
    this.fallback =
      options.fallback ?? new MemoryStateFlowGovernanceRepository();
    this.timeoutMs = options.timeoutMs ?? DEFAULT_PLATFORM_DB_TIMEOUT_MS;
    this.hasDatabaseConnection =
      options.hasDatabaseConnection ??
      (() => Boolean(process.env.DATABASE_URL?.trim()));
    this.strictMode = options.strictMode ?? isStrictDbMode;
    this.lastStorageMode = this.hasDatabaseConnection()
      ? "prisma_postgres"
      : "memory_fallback";
  }

  getStorageMode(): PlatformStorageMode {
    return this.lastStorageMode;
  }

  resetToSeedSync(): void {
    this.primary.resetToSeedSync();
    this.fallback.resetToSeedSync();
  }

  private async run<T>(
    label: string,
    primaryCall: () => Promise<T>,
    fallbackCall: () => Promise<T>,
  ): Promise<T> {
    const result = await withDbFallback({
      label: `stateflow-gov:${label}`,
      primary: primaryCall,
      fallback: fallbackCall,
      timeoutMs: this.timeoutMs,
      hasDatabaseConnection: this.hasDatabaseConnection,
      strictMode: this.strictMode,
      onFallback: (mode) => {
        this.lastStorageMode = mode;
      },
    });
    return result.value;
  }

  listWorkspaces(): Promise<WorkspaceTenant[]> {
    return this.run(
      "listWorkspaces",
      () => this.primary.listWorkspaces(),
      () => this.fallback.listWorkspaces(),
    );
  }

  getWorkspace(workspaceId: string): Promise<WorkspaceTenant | null> {
    return this.run(
      "getWorkspace",
      () => this.primary.getWorkspace(workspaceId),
      () => this.fallback.getWorkspace(workspaceId),
    );
  }

  updateWorkspace(
    input: UpdateWorkspaceInput,
  ): Promise<WorkspaceTenant | null> {
    return this.run(
      "updateWorkspace",
      () => this.primary.updateWorkspace(input),
      () => this.fallback.updateWorkspace(input),
    );
  }

  listMembers(workspaceId?: string): Promise<WorkspaceMember[]> {
    return this.run(
      "listMembers",
      () => this.primary.listMembers(workspaceId),
      () => this.fallback.listMembers(workspaceId),
    );
  }

  upsertMember(input: AddMemberInput): Promise<WorkspaceMember> {
    return this.run(
      "upsertMember",
      () => this.primary.upsertMember(input),
      () => this.fallback.upsertMember(input),
    );
  }

  listTokens(workspaceId?: string): Promise<PublicMcpGatewayToken[]> {
    return this.run(
      "listTokens",
      () => this.primary.listTokens(workspaceId),
      () => this.fallback.listTokens(workspaceId),
    );
  }

  issueMcpToken(input: IssueMcpTokenInput): Promise<IssuedMcpTokenResult> {
    return this.run(
      "issueMcpToken",
      () => this.primary.issueMcpToken(input),
      () => this.fallback.issueMcpToken(input),
    );
  }

  verifyMcpToken(rawToken: string): Promise<McpGatewayTokenMetadata | null> {
    return this.run(
      "verifyMcpToken",
      () => this.primary.verifyMcpToken(rawToken),
      () => this.fallback.verifyMcpToken(rawToken),
    );
  }

  revokeMcpToken(workspaceId: string, tokenId: string): Promise<boolean> {
    return this.run(
      "revokeMcpToken",
      () => this.primary.revokeMcpToken(workspaceId, tokenId),
      () => this.fallback.revokeMcpToken(workspaceId, tokenId),
    );
  }
}
