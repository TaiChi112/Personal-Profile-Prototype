import { calculateComplexityMetrics } from "@/app/projects/(micro-apps)/stateflow-ai/engine/complexityEngine";
import type { WorkflowPresetId } from "@/app/projects/(micro-apps)/stateflow-ai/engine/types";
import { WORKFLOW_PRESETS } from "@/app/projects/(micro-apps)/stateflow-ai/store/presets";
import type { SavedWorkflowRecord } from "@/app/lib/stateflow/contracts";

export interface ListWorkflowsInput {
  presetId?: WorkflowPresetId;
  limit: number;
  cursor?: string;
}

export interface ListWorkflowsResult {
  items: SavedWorkflowRecord[];
  nextCursor: string | null;
  total: number;
}

export interface CreateWorkflowInput {
  title: string;
  description: string;
  presetId: WorkflowPresetId;
  tags: string[];
  activeAddons: string[];
  nodes: SavedWorkflowRecord["nodes"];
  edges: SavedWorkflowRecord["edges"];
}

export interface UpdateWorkflowInput {
  title?: string;
  description?: string;
  presetId?: WorkflowPresetId;
  tags?: string[];
  activeAddons?: string[];
  nodes?: SavedWorkflowRecord["nodes"];
  edges?: SavedWorkflowRecord["edges"];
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
      title: "PMS Performance Governance Benchmark",
      description:
        "AI-drafted SMART goal, evidence check-in, and manager calibration workflow.",
      tags: ["benchmark", "hr", "pms"],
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
    return {
      id: seed.id,
      title: seed.title,
      description: seed.description,
      presetId: seed.presetId,
      tags: [...seed.tags],
      activeAddons: [],
      nodes,
      edges,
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

  resetToSeedSync(): void {
    this.records = buildSeedRecords();
    this.idempotencyIndex.clear();
  }

  async list(query: ListWorkflowsInput): Promise<ListWorkflowsResult> {
    const filtered = query.presetId
      ? this.records.filter((item) => item.presetId === query.presetId)
      : this.records;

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
      items: slice.map((item) => ({ ...item })),
      nextCursor,
      total: filtered.length,
    };
  }

  async getById(workflowId: string): Promise<SavedWorkflowRecord | null> {
    const found = this.records.find((item) => item.id === workflowId);
    return found ? { ...found } : null;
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

    const created: SavedWorkflowRecord = {
      id,
      title: input.title,
      description: input.description,
      presetId: input.presetId,
      tags: [...input.tags],
      activeAddons: [...input.activeAddons],
      nodes,
      edges,
      metrics: computeRecordMetrics(input.presetId, nodes, edges),
      source: "USER_SNAPSHOT",
      createdAt: now,
      updatedAt: now,
    };

    this.records.unshift(created);
    if (cleanKey) {
      this.idempotencyIndex.set(cleanKey, created.id);
    }

    return { workflow: { ...created }, idempotentReplay: false };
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
      metrics: computeRecordMetrics(nextPresetId, nextNodes, nextEdges),
      updatedAt: new Date().toISOString(),
    };

    this.records[idx] = updated;
    return { ...updated };
  }

  async delete(workflowId: string): Promise<boolean> {
    const before = this.records.length;
    this.records = this.records.filter((item) => item.id !== workflowId);
    return this.records.length < before;
  }
}

let activeWorkflowRepo: StateFlowWorkflowRepository | null = null;

export function getStateFlowWorkflowRepository(): StateFlowWorkflowRepository {
  if (!activeWorkflowRepo) {
    activeWorkflowRepo = new MemoryStateFlowWorkflowRepository();
  }
  return activeWorkflowRepo;
}

export function setStateFlowWorkflowRepository(
  repo: StateFlowWorkflowRepository | null,
): void {
  activeWorkflowRepo = repo;
}
