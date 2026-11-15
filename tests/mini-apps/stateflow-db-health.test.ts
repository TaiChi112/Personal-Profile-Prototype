import { describe, expect, test } from "bun:test";
import { GET as getHealthRoute } from "@/app/api/stateflow/health/route";
import { redactDatabaseCredentials } from "@/app/lib/platform/resilientRepo";
import {
  probeStateFlowDatabaseHealth,
  REQUIRED_STATEFLOW_TABLES,
  type StateFlowHealthPrismaLike,
} from "@/app/lib/stateflow/dbHealth";
import { seedStateFlowPresetsAndWorkspaces } from "@/scripts/db/seed-stateflow";

function makeHealthyPrismaMock(
  overrides: Partial<{
    tables: string[];
    pingError: Error;
    counts: Partial<{
      workflows: number;
      workspaces: number;
      members: number;
      reviews: number;
      auditEvents: number;
    }>;
  }> = {},
): StateFlowHealthPrismaLike {
  const tables = overrides.tables ?? [...REQUIRED_STATEFLOW_TABLES];
  return {
    async $queryRawUnsafe<T = unknown>(query: string): Promise<T> {
      if (overrides.pingError) {
        throw overrides.pingError;
      }
      if (query.includes("information_schema.tables")) {
        return tables.map((table_name) => ({ table_name })) as T;
      }
      return [{ "?column?": 1 }] as T;
    },
    stateFlowWorkflow: {
      async count() {
        return overrides.counts?.workflows ?? 3;
      },
    },
    stateFlowWorkspace: {
      async count() {
        return overrides.counts?.workspaces ?? 2;
      },
    },
    stateFlowWorkspaceMember: {
      async count() {
        return overrides.counts?.members ?? 4;
      },
    },
    stateFlowReviewPackage: {
      async count() {
        return overrides.counts?.reviews ?? 1;
      },
    },
    stateFlowApprovalAuditEvent: {
      async count() {
        return overrides.counts?.auditEvents ?? 2;
      },
    },
  };
}

describe("EPIC-048 StateFlow DB Health Probe & Seeder", () => {
  test("returns degraded HTTP 200 when DATABASE_URL is missing in fail-open mode", async () => {
    const snap = await probeStateFlowDatabaseHealth({
      hasDatabaseConnection: () => false,
      strictMode: false,
    });

    expect(snap.ok).toBe(true);
    expect(snap.status).toBe("degraded");
    expect(snap.httpStatus).toBe(200);
    expect(snap.storageMode).toBe("memory_fallback");
    expect(snap.configured).toBe(false);
    expect(snap.schemaReady).toBe(false);
    expect(snap.missingTables).toHaveLength(12);
  });

  test("returns ready HTTP 200 with counts when PostgreSQL is connected and all 12 tables exist", async () => {
    const snap = await probeStateFlowDatabaseHealth({
      prismaClient: makeHealthyPrismaMock(),
      hasDatabaseConnection: () => true,
      strictMode: false,
    });

    expect(snap.ok).toBe(true);
    expect(snap.status).toBe("ready");
    expect(snap.httpStatus).toBe(200);
    expect(snap.storageMode).toBe("prisma_postgres");
    expect(snap.connected).toBe(true);
    expect(snap.schemaReady).toBe(true);
    expect(snap.presentTables).toHaveLength(12);
    expect(snap.missingTables).toHaveLength(0);
    expect(snap.counts).toEqual({
      workflows: 3,
      workspaces: 2,
      members: 4,
      reviews: 1,
      auditEvents: 2,
    });
  });

  test("reports degraded when schema is partially migrated and lists missing tables", async () => {
    const snap = await probeStateFlowDatabaseHealth({
      prismaClient: makeHealthyPrismaMock({
        tables: ["stateflow_workflows", "stateflow_workflow_revisions"],
      }),
      hasDatabaseConnection: () => true,
      strictMode: false,
    });

    expect(snap.ok).toBe(true);
    expect(snap.status).toBe("degraded");
    expect(snap.connected).toBe(true);
    expect(snap.schemaReady).toBe(false);
    expect(snap.presentTables).toHaveLength(2);
    expect(snap.missingTables).toHaveLength(10);
    expect(snap.missingTables).toContain("stateflow_workspaces");
  });

  test("fails closed with HTTP 503 unavailable when strictMode=true and DB is down, redacting credentials", async () => {
    const rawMsg =
      "P1001: Can't reach postgresql://postgres:superSecret99@db.host:5432/prod";
    expect(redactDatabaseCredentials(rawMsg)).not.toContain("superSecret99");

    const snap = await probeStateFlowDatabaseHealth({
      prismaClient: makeHealthyPrismaMock({
        pingError: new Error(rawMsg),
      }),
      hasDatabaseConnection: () => true,
      strictMode: true,
    });

    expect(snap.ok).toBe(false);
    expect(snap.status).toBe("unavailable");
    expect(snap.httpStatus).toBe(503);
    expect(snap.degradedReason).toContain("***");
    expect(snap.degradedReason).not.toContain("superSecret99");
  });

  test("GET /api/stateflow/health honors strict env toggle and emits diagnostics headers", async () => {
    const prevDb = process.env.DATABASE_URL;
    const prevStrict = process.env.STATEFLOW_STRICT_DB;
    delete process.env.DATABASE_URL;
    process.env.STATEFLOW_STRICT_DB = "true";

    try {
      const response = await getHealthRoute();
      expect(response.status).toBe(503);
      expect(response.headers.get("X-StateFlow-Strict-DB")).toBe("true");
      expect(response.headers.get("X-StateFlow-Schema-Ready")).toBe("false");
      const body = (await response.json()) as { status: string };
      expect(body.status).toBe("unavailable");
    } finally {
      if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
      else delete process.env.DATABASE_URL;
      if (prevStrict !== undefined)
        process.env.STATEFLOW_STRICT_DB = prevStrict;
      else delete process.env.STATEFLOW_STRICT_DB;
    }
  });

  test("seedStateFlowPresetsAndWorkspaces idempotently seeds presets and governance workspaces", async () => {
    const workflows: Array<{ id: string; presetId: string }> = [];
    const revisions: unknown[] = [];
    const workspaces = new Map<string, unknown>();
    const members = new Map<string, unknown>();

    const mockPrisma = {
      stateFlowWorkflow: {
        async findMany(args: { where?: { presetId?: string } }) {
          return workflows.filter((w) => w.presetId === args.where?.presetId);
        },
        async create(args: { data: { presetId: string } }) {
          const row = { id: `wf-${workflows.length + 1}`, ...args.data };
          workflows.push(row);
          return row;
        },
      },
      stateFlowWorkflowRevision: {
        async create(args: { data: unknown }) {
          revisions.push(args.data);
          return args.data;
        },
      },
      stateFlowWorkspace: {
        async upsert(args: {
          where: { id: string };
          create: unknown;
          update: unknown;
        }) {
          const existing = workspaces.get(args.where.id);
          const next = existing
            ? { ...(existing as object), ...(args.update as object) }
            : args.create;
          workspaces.set(args.where.id, next);
          return next;
        },
      },
      stateFlowWorkspaceMember: {
        async upsert(args: {
          where: { workspaceId_email: { workspaceId: string; email: string } };
          create: unknown;
          update: unknown;
        }) {
          const key = `${args.where.workspaceId_email.workspaceId}:${args.where.workspaceId_email.email}`;
          const existing = members.get(key);
          const next = existing
            ? { ...(existing as object), ...(args.update as object) }
            : args.create;
          members.set(key, next);
          return next;
        },
      },
    };

    const first = await seedStateFlowPresetsAndWorkspaces(mockPrisma as never);
    expect(first.seededPresets).toEqual(["ecommerce", "pms", "fintech"]);
    expect(first.skippedPresets).toEqual([]);
    expect(first.workspaceCount).toBeGreaterThanOrEqual(2);
    expect(first.memberCount).toBeGreaterThanOrEqual(3);
    expect(revisions).toHaveLength(3);

    const second = await seedStateFlowPresetsAndWorkspaces(mockPrisma as never);
    expect(second.seededPresets).toEqual([]);
    expect(second.skippedPresets).toEqual(["ecommerce", "pms", "fintech"]);
    expect(workflows).toHaveLength(3);
  });
});
