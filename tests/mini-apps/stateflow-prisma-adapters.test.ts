import { describe, expect, it } from "bun:test";
import { StrictDatabaseUnavailableError } from "@/app/lib/platform/resilientRepo";
import {
  MemoryStateFlowGovernanceRepository,
  type StateFlowGovernanceRepository,
} from "@/app/lib/stateflow/governanceRepository";
import {
  type PrismaGovernanceClientLike,
  type PrismaMcpTokenRow,
  PrismaStateFlowGovernanceRepository,
  type PrismaWorkspaceMemberRow,
  type PrismaWorkspaceRow,
  ResilientStateFlowGovernanceRepository,
} from "@/app/lib/stateflow/prismaGovernanceAdapter";
import { PrismaDurableReviewRepository } from "@/app/lib/stateflow/prismaReviewAdapter";
import { seedDefaultStateFlowWorkspaces } from "@/app/lib/stateflow/seedStateFlow";
import { handleStrictDbProblem } from "@/app/lib/stateflow/sessionAuth";
import {
  PrismaStateFlowWorkflowRepository,
  ResilientStateFlowWorkflowRepository,
} from "@/app/lib/stateflow/workflowRepository";
import { WORKFLOW_PRESETS } from "@/app/projects/(micro-apps)/stateflow-ai/store/presets";

function createFakeGovernancePrisma() {
  const workspaces = new Map<string, PrismaWorkspaceRow>();
  const members = new Map<string, PrismaWorkspaceMemberRow>();
  const tokens = new Map<string, PrismaMcpTokenRow>();

  const client: PrismaGovernanceClientLike = {
    stateFlowWorkspace: {
      async count() {
        return workspaces.size;
      },
      async findMany() {
        return [...workspaces.values()];
      },
      async findUnique(args: unknown) {
        const { where } = args as { where: { id: string } };
        return workspaces.get(where.id) ?? null;
      },
      async upsert(args: unknown) {
        const { where, update, create } = args as {
          where: { id: string };
          update: Partial<PrismaWorkspaceRow>;
          create: PrismaWorkspaceRow;
        };
        const prev = workspaces.get(where.id);
        const now = new Date();
        if (prev) {
          const next = { ...prev, ...update, updatedAt: now };
          workspaces.set(where.id, next);
          return next;
        }
        const inserted: PrismaWorkspaceRow = {
          ...create,
          createdAt: now,
          updatedAt: now,
        };
        workspaces.set(where.id, inserted);
        return inserted;
      },
      async update(args: unknown) {
        const { where, data } = args as {
          where: { id: string };
          data: Partial<PrismaWorkspaceRow>;
        };
        const prev = workspaces.get(where.id);
        if (!prev) throw new Error("Not found");
        const next: PrismaWorkspaceRow = {
          ...prev,
          ...data,
          updatedAt: new Date(),
        };
        workspaces.set(where.id, next);
        return next;
      },
    },
    stateFlowWorkspaceMember: {
      async findMany(args?: unknown) {
        const { where } = (args ?? {}) as { where?: { workspaceId?: string } };
        const list = [...members.values()];
        return where?.workspaceId
          ? list.filter((m) => m.workspaceId === where.workspaceId)
          : list;
      },
      async upsert(args: unknown) {
        const { where, update, create } = args as {
          where: { workspaceId_email: { workspaceId: string; email: string } };
          update: Partial<PrismaWorkspaceMemberRow>;
          create: Omit<PrismaWorkspaceMemberRow, "id" | "addedAt"> & {
            id?: string;
          };
        };
        const key = `${where.workspaceId_email.workspaceId}::${where.workspaceId_email.email}`;
        const prev = members.get(key);
        if (prev) {
          const next = { ...prev, ...update };
          members.set(key, next);
          return next;
        }
        const created: PrismaWorkspaceMemberRow = {
          id: create.id ?? `mem-${crypto.randomUUID().slice(0, 8)}`,
          workspaceId: create.workspaceId,
          email: create.email,
          displayName: create.displayName,
          role: create.role,
          addedAt: new Date(),
        };
        members.set(key, created);
        return created;
      },
    },
    stateFlowMcpToken: {
      async findMany(args?: unknown) {
        const { where } = (args ?? {}) as { where?: { workspaceId?: string } };
        const list = [...tokens.values()];
        return where?.workspaceId
          ? list.filter((t) => t.workspaceId === where.workspaceId)
          : list;
      },
      async create(args: unknown) {
        const { data } = args as { data: PrismaMcpTokenRow };
        const row: PrismaMcpTokenRow = {
          ...data,
          id: data.id ?? `tok-${crypto.randomUUID().slice(0, 8)}`,
          createdAt: new Date(),
          lastUsedAt: null,
        };
        tokens.set(row.id, row);
        return row;
      },
      async findUnique(args: unknown) {
        const { where } = args as { where: { tokenHash: string } };
        return (
          [...tokens.values()].find((t) => t.tokenHash === where.tokenHash) ??
          null
        );
      },
      async findFirst(args: unknown) {
        const { where } = args as {
          where: { id: string; workspaceId: string };
        };
        const found = tokens.get(where.id);
        return found && found.workspaceId === where.workspaceId ? found : null;
      },
      async update(args: unknown) {
        const { where, data } = args as {
          where: { id: string };
          data: Partial<PrismaMcpTokenRow>;
        };
        const prev = tokens.get(where.id);
        if (!prev) throw new Error("Token not found");
        const next = { ...prev, ...data };
        tokens.set(where.id, next);
        return next;
      },
      async updateMany() {
        return { count: 0 };
      },
    },
  };

  return { client, workspaces, members, tokens };
}

describe("EPIC-046 Production PostgreSQL & Fail-Open Prisma Adapters", () => {
  it("persists workspaces, members, SSO, and hashed MCP tokens across cold Prisma adapter instances", async () => {
    const fakeDb = createFakeGovernancePrisma();
    const repoA = new PrismaStateFlowGovernanceRepository(fakeDb.client);

    const list = await repoA.listWorkspaces();
    expect(list.length).toBe(3);

    await repoA.updateWorkspace({
      workspaceId: "ws-fintech-prod",
      quotaPoints: 40000,
      ssoEnabled: true,
      ssoDomain: "clearing.th",
    });

    await repoA.upsertMember({
      workspaceId: "ws-fintech-prod",
      email: "Lead@Clearing.th",
      displayName: "Ops Lead",
      role: "ADMIN",
    });

    const issued = await repoA.issueMcpToken({
      workspaceId: "ws-fintech-prod",
      label: "Prod Agent Key",
      scopes: ["workflow:read", "mcp:execute"],
      createdBy: "usr_admin",
    });

    // Cold instance reading strictly from DB rows
    const repoB = new PrismaStateFlowGovernanceRepository(fakeDb.client);
    const reloadedWs = await repoB.getWorkspace("ws-fintech-prod");
    expect(reloadedWs?.quotaPoints).toBe(40000);
    expect(reloadedWs?.ssoDomain).toBe("clearing.th");

    const members = await repoB.listMembers("ws-fintech-prod");
    expect(members.some((m) => m.email === "lead@clearing.th")).toBe(true);

    const verified = await repoB.verifyMcpToken(issued.tokenSecret);
    expect(verified?.workspaceId).toBe("ws-fintech-prod");
    expect(verified?.lastUsedAt).toBeDefined();

    expect(
      await repoB.revokeMcpToken("ws-fintech-prod", issued.metadata.id),
    ).toBe(true);
    expect(await repoB.verifyMcpToken(issued.tokenSecret)).toBeNull();

    // Idempotent seed re-run preserves count without duplicating records
    const seedResult = await seedDefaultStateFlowWorkspaces(fakeDb.client);
    expect(seedResult.workspaceCount).toBe(3);
    expect(fakeDb.workspaces.size).toBe(3);
  });

  it("fails open cleanly from slow or errored Prisma governance primary to memory fallback", async () => {
    const slowPrimary = {
      ...new MemoryStateFlowGovernanceRepository(),
      getStorageMode: () => "prisma_postgres" as const,
      async listWorkspaces() {
        await new Promise((r) => setTimeout(r, 120));
        return [];
      },
    } as unknown as StateFlowGovernanceRepository;

    const resilient = new ResilientStateFlowGovernanceRepository({
      primary: slowPrimary,
      timeoutMs: 25,
      hasDatabaseConnection: () => true,
    });

    const list = await resilient.listWorkspaces();
    expect(list.length).toBe(3);
    expect(resilient.getStorageMode()).toBe("memory_fallback");
  });

  it("enforces workspaceId partitioning inside PrismaStateFlowWorkflowRepository", async () => {
    const rows: Array<Record<string, unknown>> = [];
    const repo = new PrismaStateFlowWorkflowRepository({
      stateFlowWorkflow: {
        async findMany(args: unknown) {
          const { where } = (args ?? {}) as {
            where?: { workspaceId?: string; presetId?: string };
          };
          return rows.filter(
            (r) =>
              (!where?.workspaceId || r.workspaceId === where.workspaceId) &&
              (!where?.presetId || r.presetId === where.presetId),
          ) as never[];
        },
        async count(args?: unknown) {
          const { where } = (args ?? {}) as {
            where?: { workspaceId?: string; presetId?: string };
          };
          return rows.filter(
            (r) =>
              (!where?.workspaceId || r.workspaceId === where.workspaceId) &&
              (!where?.presetId || r.presetId === where.presetId),
          ).length;
        },
        async findUnique() {
          return null;
        },
        async create(args: unknown) {
          const { data } = args as { data: Record<string, unknown> };
          const created = {
            ...data,
            id: `wf-pg-${rows.length + 1}`,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          rows.push(created);
          return created as never;
        },
        async update() {
          throw new Error("unused");
        },
        async delete() {
          throw new Error("unused");
        },
      },
      stateFlowWorkflowRevision: {
        async create() {
          return {};
        },
      },
    });

    const preset = WORKFLOW_PRESETS.ecommerce;
    await repo.create({
      workspaceId: "ws-fintech-prod",
      title: "FinTech PG Workflow",
      description: "PG",
      presetId: "ecommerce",
      tags: [],
      activeAddons: [],
      nodes: preset.baseNodes,
      edges: preset.baseEdges,
    });
    await repo.create({
      workspaceId: "default-workspace",
      title: "Default PG Workflow",
      description: "PG",
      presetId: "ecommerce",
      tags: [],
      activeAddons: [],
      nodes: preset.baseNodes,
      edges: preset.baseEdges,
    });

    const fintechList = await repo.list({
      workspaceId: "ws-fintech-prod",
      limit: 10,
    });
    expect(fintechList.total).toBe(1);
    expect(fintechList.items[0]?.workspaceId).toBe("ws-fintech-prod");
  });

  it("enforces strictMode fail-closed StrictDatabaseUnavailableError and maps to RFC 7807 503", async () => {
    const strictGov = new ResilientStateFlowGovernanceRepository({
      hasDatabaseConnection: () => false,
      strictMode: true,
    });
    await expect(strictGov.listWorkspaces()).rejects.toBeInstanceOf(
      StrictDatabaseUnavailableError,
    );

    const strictWf = new ResilientStateFlowWorkflowRepository({
      primary: {
        getStorageMode: () => "prisma_postgres",
        list: async () => {
          throw new Error(
            "postgresql://user:secretPass@localhost:5433/db down",
          );
        },
        getById: async () => null,
        create: async () => {
          throw new Error("unused");
        },
        update: async () => null,
        delete: async () => false,
      },
      hasDatabaseConnection: () => true,
      strictMode: true,
    });
    let caught: unknown;
    try {
      await strictWf.list({ limit: 5 });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(StrictDatabaseUnavailableError);
    expect((caught as Error).message).not.toContain("secretPass");

    const problemRes = handleStrictDbProblem(
      caught,
      "/api/stateflow/workflows",
    );
    expect(problemRes).not.toBeNull();
    expect(problemRes?.status).toBe(503);
    expect(problemRes?.headers.get("X-StateFlow-Strict-DB")).toBe("true");

    const strictReview = new PrismaDurableReviewRepository({
      hasDatabaseConnection: () => false,
      strictMode: true,
    });
    await expect(strictReview.getByToken("missing-tok")).rejects.toBeInstanceOf(
      StrictDatabaseUnavailableError,
    );
  });
});
