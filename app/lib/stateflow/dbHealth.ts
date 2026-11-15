import {
  DEFAULT_PLATFORM_DB_TIMEOUT_MS,
  isStrictDbMode,
  type PlatformStorageMode,
  redactDatabaseCredentials,
  withTimeoutGuard,
} from "@/app/lib/platform/resilientRepo";
import { prisma as defaultPrisma } from "@/app/lib/prisma";

export const REQUIRED_STATEFLOW_TABLES = [
  "stateflow_workflows",
  "stateflow_workflow_revisions",
  "stateflow_workspaces",
  "stateflow_workspace_members",
  "stateflow_mcp_tokens",
  "stateflow_review_packages",
  "stateflow_review_comments",
  "stateflow_approval_audit_events",
  "stateflow_billing_events",
  "stateflow_usage_ledger_entries",
  "stateflow_webhook_endpoints",
  "stateflow_webhook_deliveries",
] as const;

export type StateFlowTableName = (typeof REQUIRED_STATEFLOW_TABLES)[number];

export interface StateFlowDbCounts {
  workflows: number;
  workspaces: number;
  members: number;
  reviews: number;
  auditEvents: number;
}

export interface StateFlowDbHealthSnapshot {
  ok: boolean;
  status: "ready" | "degraded" | "unavailable";
  httpStatus: 200 | 503;
  storageMode: PlatformStorageMode;
  configured: boolean;
  connected: boolean;
  schemaReady: boolean;
  strictMode: boolean;
  latencyMs: number | null;
  presentTables: string[];
  missingTables: string[];
  counts: StateFlowDbCounts | null;
  degradedReason: string | null;
  checkedAt: string;
}

export interface StateFlowHealthPrismaLike {
  $queryRawUnsafe<T = unknown>(query: string): Promise<T>;
  stateFlowWorkflow: { count(): Promise<number> };
  stateFlowWorkspace: { count(): Promise<number> };
  stateFlowWorkspaceMember: { count(): Promise<number> };
  stateFlowReviewPackage: { count(): Promise<number> };
  stateFlowApprovalAuditEvent: { count(): Promise<number> };
}

export interface ProbeStateFlowDbHealthOptions {
  prismaClient?: StateFlowHealthPrismaLike;
  hasDatabaseConnection?: () => boolean;
  strictMode?: boolean;
  timeoutMs?: number;
  now?: () => Date;
}

function extractTableNames(rows: unknown): string[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .map((row) => {
      if (!row || typeof row !== "object") return null;
      const record = row as Record<string, unknown>;
      const raw = record.table_name ?? record.tablename ?? record.name;
      return typeof raw === "string" ? raw : null;
    })
    .filter((name): name is string => Boolean(name));
}

/**
 * Probes PostgreSQL connectivity, StateFlow schema readiness (8 tables), and seeded counts
 * within a bounded timeout without leaking database credentials.
 */
export async function probeStateFlowDatabaseHealth(
  options: ProbeStateFlowDbHealthOptions = {},
): Promise<StateFlowDbHealthSnapshot> {
  const checkedAt = (options.now?.() ?? new Date()).toISOString();
  const strictMode = options.strictMode ?? isStrictDbMode();
  const configured =
    options.hasDatabaseConnection?.() ??
    Boolean(process.env.DATABASE_URL?.trim());
  const timeoutMs = options.timeoutMs ?? DEFAULT_PLATFORM_DB_TIMEOUT_MS;
  const prismaClient =
    options.prismaClient ??
    (defaultPrisma as unknown as StateFlowHealthPrismaLike);

  if (!configured) {
    const status = strictMode ? "unavailable" : "degraded";
    return {
      ok: !strictMode,
      status,
      httpStatus: strictMode ? 503 : 200,
      storageMode: "memory_fallback",
      configured: false,
      connected: false,
      schemaReady: false,
      strictMode,
      latencyMs: null,
      presentTables: [],
      missingTables: [...REQUIRED_STATEFLOW_TABLES],
      counts: null,
      degradedReason: "DATABASE_URL is not configured.",
      checkedAt,
    };
  }

  const startedAt = Date.now();
  try {
    await withTimeoutGuard(
      prismaClient.$queryRawUnsafe("SELECT 1"),
      timeoutMs,
      "stateflow-health:ping",
      "stateflow-health",
    );
    const latencyMs = Math.max(0, Date.now() - startedAt);

    const tableRows = await withTimeoutGuard(
      prismaClient.$queryRawUnsafe<Array<{ table_name?: string }>>(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE 'stateflow_%'",
      ),
      timeoutMs,
      "stateflow-health:tables",
      "stateflow-health",
    );

    const discovered = new Set(extractTableNames(tableRows));
    const presentTables = REQUIRED_STATEFLOW_TABLES.filter((table) =>
      discovered.has(table),
    );
    const missingTables = REQUIRED_STATEFLOW_TABLES.filter(
      (table) => !discovered.has(table),
    );
    const schemaReady = missingTables.length === 0;

    if (!schemaReady) {
      const status = strictMode ? "unavailable" : "degraded";
      return {
        ok: !strictMode,
        status,
        httpStatus: strictMode ? 503 : 200,
        storageMode: "memory_fallback",
        configured: true,
        connected: true,
        schemaReady: false,
        strictMode,
        latencyMs,
        presentTables: [...presentTables],
        missingTables: [...missingTables],
        counts: null,
        degradedReason: `Missing StateFlow schema tables (${missingTables.length}/${REQUIRED_STATEFLOW_TABLES.length}): ${missingTables.join(", ")}`,
        checkedAt,
      };
    }

    const [workflows, workspaces, members, reviews, auditEvents] =
      await withTimeoutGuard(
        Promise.all([
          prismaClient.stateFlowWorkflow.count(),
          prismaClient.stateFlowWorkspace.count(),
          prismaClient.stateFlowWorkspaceMember.count(),
          prismaClient.stateFlowReviewPackage.count(),
          prismaClient.stateFlowApprovalAuditEvent.count(),
        ]),
        timeoutMs,
        "stateflow-health:counts",
        "stateflow-health",
      );

    return {
      ok: true,
      status: "ready",
      httpStatus: 200,
      storageMode: "prisma_postgres",
      configured: true,
      connected: true,
      schemaReady: true,
      strictMode,
      latencyMs,
      presentTables: [...presentTables],
      missingTables: [],
      counts: {
        workflows,
        workspaces,
        members,
        reviews,
        auditEvents,
      },
      degradedReason: null,
      checkedAt,
    };
  } catch (error) {
    const latencyMs = Math.max(0, Date.now() - startedAt);
    const rawReason = error instanceof Error ? error.message : String(error);
    const safeReason = redactDatabaseCredentials(rawReason);
    const status = strictMode ? "unavailable" : "degraded";

    return {
      ok: !strictMode,
      status,
      httpStatus: strictMode ? 503 : 200,
      storageMode: "memory_fallback",
      configured: true,
      connected: false,
      schemaReady: false,
      strictMode,
      latencyMs,
      presentTables: [],
      missingTables: [...REQUIRED_STATEFLOW_TABLES],
      counts: null,
      degradedReason: safeReason,
      checkedAt,
    };
  }
}
