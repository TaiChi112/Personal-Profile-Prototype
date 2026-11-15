import {
  isStrictDbMode,
  type PlatformStorageMode,
  withDbFallback,
  withTimeoutGuard,
} from "@/app/lib/platform/resilientRepo";
import { prisma as defaultPrisma } from "@/app/lib/prisma";
import type { SavedWorkflowRecord } from "@/app/lib/stateflow/contracts";
import { calculateComplexityMetrics } from "@/app/projects/(micro-apps)/stateflow-ai/engine/complexityEngine";
import type {
  BusinessRequirementItem,
  WorkflowPresetId,
} from "@/app/projects/(micro-apps)/stateflow-ai/engine/types";
import {
  PRESET_BUSINESS_REQUIREMENTS,
  WORKFLOW_PRESETS,
} from "@/app/projects/(micro-apps)/stateflow-ai/store/presets";

export type StateFlowStorageMode = PlatformStorageMode;

export const STATEFLOW_DB_TIMEOUT_MS = 2500;

export interface ListWorkflowsInput {
  presetId?: WorkflowPresetId;
  workspaceId?: string;
  limit: number;
  cursor?: string;
}

export interface ListWorkflowsResult {
  items: SavedWorkflowRecord[];
  nextCursor: string | null;
  total: number;
}

export interface CreateWorkflowInput {
  workspaceId?: string;
  title: string;
  description: string;
  presetId: WorkflowPresetId;
  tags: string[];
  activeAddons: string[];
  nodes: SavedWorkflowRecord["nodes"];
  edges: SavedWorkflowRecord["edges"];
  businessRequirements?: SavedWorkflowRecord["businessRequirements"];
}

export interface UpdateWorkflowInput {
  title?: string;
  description?: string;
  presetId?: WorkflowPresetId;
  tags?: string[];
  activeAddons?: string[];
  nodes?: SavedWorkflowRecord["nodes"];
  edges?: SavedWorkflowRecord["edges"];
  businessRequirements?: SavedWorkflowRecord["businessRequirements"];
}

export interface StateFlowWorkflowRepository {
  list(query: ListWorkflowsInput): Promise<ListWorkflowsResult>;
  getById(workflowId: string): Promise<SavedWorkflowRecord | null>;
  create(
    input: CreateWorkflowInput,
    idempotencyKey?: string,
  ): Promise<{ workflow: SavedWorkflowRecord; idempotentReplay: boolean }>;
  update(
    workflowId: string,
    patch: UpdateWorkflowInput,
  ): Promise<SavedWorkflowRecord | null>;
  delete(workflowId: string): Promise<boolean>;
  resetToSeedSync?(): void;
  getStorageMode?(): StateFlowStorageMode;
}

function cloneRequirements(
  reqs?: BusinessRequirementItem[],
): BusinessRequirementItem[] {
  if (!Array.isArray(reqs)) return [];
  return reqs.map((req) => ({
    ...req,
    acceptanceCriteria: [...(req.acceptanceCriteria ?? [])],
    nodeIds: [...(req.nodeIds ?? [])],
    edgeIds: [...(req.edgeIds ?? [])],
  }));
}

function cloneWorkflowRecord(item: SavedWorkflowRecord): SavedWorkflowRecord {
  return {
    ...item,
    tags: [...item.tags],
    activeAddons: [...item.activeAddons],
    nodes: item.nodes.map((n) => ({ ...n })),
    edges: item.edges.map((e) => ({ ...e })),
    businessRequirements: cloneRequirements(item.businessRequirements),
    metrics: { ...item.metrics },
  };
}

function computeRecordMetrics(
  presetId: WorkflowPresetId,
  nodes: SavedWorkflowRecord["nodes"],
  edges: SavedWorkflowRecord["edges"],
): SavedWorkflowRecord["metrics"] {
  const preset = WORKFLOW_PRESETS[presetId];
  const m = calculateComplexityMetrics(
    nodes,
    edges,
    preset.quotaLimit,
    preset.baseCost,
  );
  return {
    nodeCount: m.nodeCount,
    edgeCount: m.edgeCount,
    cyclomatic: m.cyclomatic,
    possiblePaths: m.possiblePaths,
    points: m.points,
    cost: m.cost,
    overQuota: m.overQuota,
    costDeltaFromBase: m.costDeltaFromBase,
  };
}

function buildSeedRecords(): SavedWorkflowRecord[] {
  const seeds: Array<{
    id: string;
    presetId: WorkflowPresetId;
    title: string;
    description: string;
    tags: string[];
  }> = [
    {
      id: "wf-ecommerce-checkout-v1",
      presetId: "ecommerce",
      title: "E-Commerce Checkout Benchmark",
      description:
        "Canonical 5-state checkout flow calibrated at 320 Pts / 125,000 THB.",
      tags: ["benchmark", "checkout", "retail"],
    },
    {
      id: "wf-pms-calibration-v1",
      presetId: "pms",
      title: "HR Goal & Calibration Workflow Benchmark",
      description:
        "Engineer-directed HITL goal setting, evidence check-in, and calibration flow.",
      tags: ["benchmark", "hr", "calibration"],
    },
    {
      id: "wf-fintech-kyc-v1",
      presetId: "fintech",
      title: "FinTech e-KYC & Loan Gate Benchmark",
      description:
        "Multi-stage identity verification, credit scoring, and compliance gate.",
      tags: ["benchmark", "fintech", "kyc"],
    },
  ];

  const baseTimestamp = "2026-11-14T00:00:00.000Z";
  return seeds.map((seed) => {
    const preset = WORKFLOW_PRESETS[seed.presetId];
    const nodes = preset.baseNodes.map((n) => ({ ...n }));
    const edges = preset.baseEdges.map((e) => ({ ...e }));
    const businessRequirements = cloneRequirements(
      PRESET_BUSINESS_REQUIREMENTS[seed.presetId],
    );
    return {
      id: seed.id,
      workspaceId: "default-workspace",
      title: seed.title,
      description: seed.description,
      presetId: seed.presetId,
      tags: [...seed.tags],
      activeAddons: [],
      nodes,
      edges,
      businessRequirements,
      metrics: computeRecordMetrics(seed.presetId, nodes, edges),
      source: "MOCK_SEED",
      createdAt: baseTimestamp,
      updatedAt: baseTimestamp,
    };
  });
}

export class MemoryStateFlowWorkflowRepository
  implements StateFlowWorkflowRepository
{
  private records: SavedWorkflowRecord[] = buildSeedRecords();
  private idempotencyIndex = new Map<string, string>();

  getStorageMode(): StateFlowStorageMode {
    return "memory_fallback";
  }

  resetToSeedSync(): void {
    this.records = buildSeedRecords();
    this.idempotencyIndex.clear();
  }

  async list(query: ListWorkflowsInput): Promise<ListWorkflowsResult> {
    let filtered = this.records;
    if (query.presetId) {
      filtered = filtered.filter((item) => item.presetId === query.presetId);
    }
    if (query.workspaceId) {
      filtered = filtered.filter(
        (item) =>
          (item.workspaceId ?? "default-workspace") === query.workspaceId,
      );
    }

    let startIndex = 0;
    if (query.cursor) {
      const idx = filtered.findIndex((item) => item.id === query.cursor);
      if (idx >= 0) {
        startIndex = idx + 1;
      }
    }

    const slice = filtered.slice(startIndex, startIndex + query.limit);
    const hasMore = startIndex + slice.length < filtered.length;
    const nextCursor = hasMore ? (slice[slice.length - 1]?.id ?? null) : null;

    return {
      items: slice.map(cloneWorkflowRecord),
      nextCursor,
      total: filtered.length,
    };
  }

  async getById(workflowId: string): Promise<SavedWorkflowRecord | null> {
    const found = this.records.find((item) => item.id === workflowId);
    return found ? cloneWorkflowRecord(found) : null;
  }

  async create(
    input: CreateWorkflowInput,
    idempotencyKey?: string,
  ): Promise<{ workflow: SavedWorkflowRecord; idempotentReplay: boolean }> {
    const cleanKey = idempotencyKey?.trim();
    if (cleanKey) {
      const existingId = this.idempotencyIndex.get(cleanKey);
      if (existingId) {
        const existing = await this.getById(existingId);
        if (existing) {
          return { workflow: existing, idempotentReplay: true };
        }
      }
    }

    const now = new Date().toISOString();
    const id = `wf-${input.presetId}-${crypto.randomUUID().slice(0, 8)}`;
    const nodes = input.nodes.map((n) => ({ ...n }));
    const edges = input.edges.map((e) => ({ ...e }));
    const businessRequirements = cloneRequirements(
      input.businessRequirements && input.businessRequirements.length > 0
        ? input.businessRequirements
        : [],
    );

    const created: SavedWorkflowRecord = {
      id,
      workspaceId: input.workspaceId ?? "default-workspace",
      title: input.title,
      description: input.description,
      presetId: input.presetId,
      tags: [...input.tags],
      activeAddons: [...input.activeAddons],
      nodes,
      edges,
      businessRequirements,
      metrics: computeRecordMetrics(input.presetId, nodes, edges),
      source: "USER_SNAPSHOT",
      createdAt: now,
      updatedAt: now,
    };

    this.records.unshift(created);
    if (cleanKey) {
      this.idempotencyIndex.set(cleanKey, created.id);
    }

    return { workflow: cloneWorkflowRecord(created), idempotentReplay: false };
  }

  async update(
    workflowId: string,
    patch: UpdateWorkflowInput,
  ): Promise<SavedWorkflowRecord | null> {
    const idx = this.records.findIndex((item) => item.id === workflowId);
    if (idx < 0) return null;

    const current = this.records[idx]!;
    const nextPresetId = patch.presetId ?? current.presetId;
    const nextNodes = patch.nodes
      ? patch.nodes.map((n) => ({ ...n }))
      : current.nodes;
    const nextEdges = patch.edges
      ? patch.edges.map((e) => ({ ...e }))
      : current.edges;
    const nextRequirements =
      patch.businessRequirements !== undefined
        ? cloneRequirements(patch.businessRequirements)
        : current.businessRequirements;

    const updated: SavedWorkflowRecord = {
      ...current,
      title: patch.title ?? current.title,
      description: patch.description ?? current.description,
      presetId: nextPresetId,
      tags: patch.tags ? [...patch.tags] : current.tags,
      activeAddons: patch.activeAddons
        ? [...patch.activeAddons]
        : current.activeAddons,
      nodes: nextNodes,
      edges: nextEdges,
      businessRequirements: nextRequirements,
      metrics: computeRecordMetrics(nextPresetId, nextNodes, nextEdges),
      updatedAt: new Date().toISOString(),
    };

    this.records[idx] = updated;
    return cloneWorkflowRecord(updated);
  }

  async delete(workflowId: string): Promise<boolean> {
    const before = this.records.length;
    this.records = this.records.filter((item) => item.id !== workflowId);
    return this.records.length < before;
  }
}

interface PrismaWorkflowRow {
  id: string;
  workspaceId?: string;
  presetId: string;
  title: string;
  description: string;
  tagsJson: unknown;
  addonsJson: unknown;
  nodesJson: unknown;
  edgesJson: unknown;
  reqsJson: unknown;
  metricsJson: unknown;
  source: string;
  version: number;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface PrismaStateFlowClientLike {
  stateFlowWorkflow: {
    findMany(args: unknown): Promise<PrismaWorkflowRow[]>;
    count(args?: unknown): Promise<number>;
    findUnique(args: unknown): Promise<PrismaWorkflowRow | null>;
    create(args: unknown): Promise<PrismaWorkflowRow>;
    update(args: unknown): Promise<PrismaWorkflowRow>;
    delete(args: unknown): Promise<PrismaWorkflowRow>;
  };
  stateFlowWorkflowRevision: {
    create(args: unknown): Promise<unknown>;
  };
}

function mapPrismaRowToSavedWorkflow(
  row: PrismaWorkflowRow,
): SavedWorkflowRecord {
  const presetId = (
    row.presetId === "pms" || row.presetId === "fintech"
      ? row.presetId
      : "ecommerce"
  ) as WorkflowPresetId;
  const nodes = Array.isArray(row.nodesJson)
    ? (row.nodesJson as SavedWorkflowRecord["nodes"])
    : [];
  const edges = Array.isArray(row.edgesJson)
    ? (row.edgesJson as SavedWorkflowRecord["edges"])
    : [];
  const metrics =
    row.metricsJson && typeof row.metricsJson === "object"
      ? (row.metricsJson as SavedWorkflowRecord["metrics"])
      : computeRecordMetrics(presetId, nodes, edges);
  return {
    id: row.id,
    workspaceId: row.workspaceId ?? "default-workspace",
    title: row.title,
    description: row.description ?? "",
    presetId,
    tags: Array.isArray(row.tagsJson) ? (row.tagsJson as string[]) : [],
    activeAddons: Array.isArray(row.addonsJson)
      ? (row.addonsJson as string[])
      : [],
    nodes,
    edges,
    businessRequirements: Array.isArray(row.reqsJson)
      ? cloneRequirements(row.reqsJson as BusinessRequirementItem[])
      : [],
    metrics,
    source: row.source === "MOCK_SEED" ? "MOCK_SEED" : "USER_SNAPSHOT",
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt),
    updatedAt:
      row.updatedAt instanceof Date
        ? row.updatedAt.toISOString()
        : String(row.updatedAt),
  };
}

export class PrismaStateFlowWorkflowRepository
  implements StateFlowWorkflowRepository
{
  private readonly prismaClient: PrismaStateFlowClientLike;
  private idempotencyIndex = new Map<string, string>();

  constructor(prismaClient?: PrismaStateFlowClientLike) {
    this.prismaClient =
      prismaClient ?? (defaultPrisma as unknown as PrismaStateFlowClientLike);
  }

  getStorageMode(): StateFlowStorageMode {
    return "prisma_postgres";
  }

  async list(query: ListWorkflowsInput): Promise<ListWorkflowsResult> {
    const whereFilters: Record<string, unknown> = {};
    if (query.presetId) whereFilters.presetId = query.presetId;
    if (query.workspaceId) whereFilters.workspaceId = query.workspaceId;
    const where =
      Object.keys(whereFilters).length > 0 ? whereFilters : undefined;
    const [rows, total] = await Promise.all([
      this.prismaClient.stateFlowWorkflow.findMany({
        where,
        take: query.limit + 1,
        ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
        orderBy: { updatedAt: "desc" },
      }),
      this.prismaClient.stateFlowWorkflow.count({ where }),
    ]);

    const hasMore = rows.length > query.limit;
    const slice = hasMore ? rows.slice(0, query.limit) : rows;
    const nextCursor = hasMore ? (slice[slice.length - 1]?.id ?? null) : null;

    return {
      items: slice.map(mapPrismaRowToSavedWorkflow),
      nextCursor,
      total,
    };
  }

  async getById(workflowId: string): Promise<SavedWorkflowRecord | null> {
    const row = await this.prismaClient.stateFlowWorkflow.findUnique({
      where: { id: workflowId },
    });
    return row ? mapPrismaRowToSavedWorkflow(row) : null;
  }

  async create(
    input: CreateWorkflowInput,
    idempotencyKey?: string,
  ): Promise<{ workflow: SavedWorkflowRecord; idempotentReplay: boolean }> {
    const cleanKey = idempotencyKey?.trim();
    if (cleanKey) {
      const existingId = this.idempotencyIndex.get(cleanKey);
      if (existingId) {
        const existing = await this.getById(existingId);
        if (existing) {
          return { workflow: existing, idempotentReplay: true };
        }
      }
    }

    const metrics = computeRecordMetrics(
      input.presetId,
      input.nodes,
      input.edges,
    );
    const businessRequirements = cloneRequirements(input.businessRequirements);

    const created = await this.prismaClient.stateFlowWorkflow.create({
      data: {
        workspaceId: input.workspaceId ?? "default-workspace",
        presetId: input.presetId,
        title: input.title,
        description: input.description,
        tagsJson: input.tags,
        addonsJson: input.activeAddons,
        nodesJson: input.nodes,
        edgesJson: input.edges,
        reqsJson: businessRequirements,
        metricsJson: metrics,
        source: "USER_SNAPSHOT",
        version: 1,
      },
    });

    await this.prismaClient.stateFlowWorkflowRevision
      .create({
        data: {
          workflowId: created.id,
          version: 1,
          bundleJson: {
            nodes: input.nodes,
            edges: input.edges,
            businessRequirements,
            metrics,
          },
          changeNote: "Initial snapshot saved",
        },
      })
      .catch(() => {
        // Revision log is best-effort and must not fail the workflow write
      });

    if (cleanKey) {
      this.idempotencyIndex.set(cleanKey, created.id);
    }

    return {
      workflow: mapPrismaRowToSavedWorkflow(created),
      idempotentReplay: false,
    };
  }

  async update(
    workflowId: string,
    patch: UpdateWorkflowInput,
  ): Promise<SavedWorkflowRecord | null> {
    const existing = await this.getById(workflowId);
    if (!existing) return null;

    const nextPresetId = patch.presetId ?? existing.presetId;
    const nextNodes = patch.nodes ?? existing.nodes;
    const nextEdges = patch.edges ?? existing.edges;
    const nextReqs =
      patch.businessRequirements !== undefined
        ? cloneRequirements(patch.businessRequirements)
        : existing.businessRequirements;
    const nextMetrics = computeRecordMetrics(
      nextPresetId,
      nextNodes,
      nextEdges,
    );

    const updated = await this.prismaClient.stateFlowWorkflow.update({
      where: { id: workflowId },
      data: {
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.description !== undefined
          ? { description: patch.description }
          : {}),
        ...(patch.presetId !== undefined ? { presetId: nextPresetId } : {}),
        ...(patch.tags !== undefined ? { tagsJson: patch.tags } : {}),
        ...(patch.activeAddons !== undefined
          ? { addonsJson: patch.activeAddons }
          : {}),
        ...(patch.nodes !== undefined ? { nodesJson: nextNodes } : {}),
        ...(patch.edges !== undefined ? { edgesJson: nextEdges } : {}),
        ...(patch.businessRequirements !== undefined
          ? { reqsJson: nextReqs }
          : {}),
        metricsJson: nextMetrics,
        version: { increment: 1 },
      },
    });

    await this.prismaClient.stateFlowWorkflowRevision
      .create({
        data: {
          workflowId: updated.id,
          version: updated.version,
          bundleJson: {
            nodes: nextNodes,
            edges: nextEdges,
            businessRequirements: nextReqs,
            metrics: nextMetrics,
          },
          changeNote: patch.title
            ? `Updated: ${patch.title}`
            : "Workflow updated",
        },
      })
      .catch(() => {
        // Revision log is best-effort
      });

    return mapPrismaRowToSavedWorkflow(updated);
  }

  async delete(workflowId: string): Promise<boolean> {
    try {
      await this.prismaClient.stateFlowWorkflow.delete({
        where: { id: workflowId },
      });
      return true;
    } catch (err) {
      // Only treat "not found" as false; rethrow connection/infra errors so failover triggers
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? (err as { code?: unknown }).code
          : undefined;
      const message = err instanceof Error ? err.message : "";
      if (
        code === "P2025" ||
        /record to delete does not exist/i.test(message)
      ) {
        return false;
      }
      throw err;
    }
  }
}

export interface ResilientRepositoryOptions {
  primary?: StateFlowWorkflowRepository;
  fallback?: MemoryStateFlowWorkflowRepository;
  timeoutMs?: number;
  hasDatabaseConnection?: () => boolean;
  strictMode?: boolean | (() => boolean);
}

export class ResilientStateFlowWorkflowRepository
  implements StateFlowWorkflowRepository
{
  private readonly primary: StateFlowWorkflowRepository;
  private readonly fallback: MemoryStateFlowWorkflowRepository;
  private readonly timeoutMs: number;
  private readonly hasDatabaseConnection: () => boolean;
  private readonly strictMode: boolean | (() => boolean);
  private lastStorageMode: StateFlowStorageMode;

  constructor(options: ResilientRepositoryOptions = {}) {
    this.primary = options.primary ?? new PrismaStateFlowWorkflowRepository();
    this.fallback = options.fallback ?? new MemoryStateFlowWorkflowRepository();
    this.timeoutMs = options.timeoutMs ?? STATEFLOW_DB_TIMEOUT_MS;
    this.hasDatabaseConnection =
      options.hasDatabaseConnection ??
      (() => Boolean(process.env.DATABASE_URL?.trim()));
    this.strictMode = options.strictMode ?? isStrictDbMode;
    this.lastStorageMode = this.hasDatabaseConnection()
      ? "prisma_postgres"
      : "memory_fallback";
  }

  getStorageMode(): StateFlowStorageMode {
    return this.lastStorageMode;
  }

  resetToSeedSync(): void {
    this.fallback.resetToSeedSync();
  }

  private async runWithFailover<T>(
    label: string,
    primaryCall: () => Promise<T>,
    fallbackCall: () => Promise<T>,
  ): Promise<T> {
    const result = await withDbFallback({
      label: `stateflow-repo:${label}`,
      primary: primaryCall,
      fallback: fallbackCall,
      timeoutMs: this.timeoutMs,
      hasDatabaseConnection: this.hasDatabaseConnection,
      strictMode: this.strictMode,
      onFallback: (mode, message) => {
        this.lastStorageMode = mode;
        if (mode === "memory_fallback" && message) {
          console.warn(
            `[stateflow-repo] Failover to MemoryStateFlowWorkflowRepository on ${label}: ${message}`,
          );
        }
      },
    });
    return result.value;
  }

  list(query: ListWorkflowsInput): Promise<ListWorkflowsResult> {
    return this.runWithFailover(
      "list",
      () => this.primary.list(query),
      () => this.fallback.list(query),
    );
  }

  getById(workflowId: string): Promise<SavedWorkflowRecord | null> {
    return this.runWithFailover(
      "getById",
      () => this.primary.getById(workflowId),
      () => this.fallback.getById(workflowId),
    );
  }

  create(
    input: CreateWorkflowInput,
    idempotencyKey?: string,
  ): Promise<{ workflow: SavedWorkflowRecord; idempotentReplay: boolean }> {
    return this.runWithFailover(
      "create",
      () => this.primary.create(input, idempotencyKey),
      () => this.fallback.create(input, idempotencyKey),
    );
  }

  update(
    workflowId: string,
    patch: UpdateWorkflowInput,
  ): Promise<SavedWorkflowRecord | null> {
    return this.runWithFailover(
      "update",
      () => this.primary.update(workflowId, patch),
      () => this.fallback.update(workflowId, patch),
    );
  }

  delete(workflowId: string): Promise<boolean> {
    return this.runWithFailover(
      "delete",
      () => this.primary.delete(workflowId),
      () => this.fallback.delete(workflowId),
    );
  }
}

let activeWorkflowRepo: StateFlowWorkflowRepository | null = null;

export function getStateFlowWorkflowRepository(): StateFlowWorkflowRepository {
  if (!activeWorkflowRepo) {
    activeWorkflowRepo = new ResilientStateFlowWorkflowRepository();
  }
  return activeWorkflowRepo;
}

export function setStateFlowWorkflowRepository(
  repo: StateFlowWorkflowRepository | null,
): void {
  activeWorkflowRepo = repo;
}
