import { z } from "zod";
import {
  canonicalizeJson,
  computeChainedPayloadHash,
  GENESIS_AUDIT_HASH,
  sha256Hex,
} from "@/app/lib/platform/cryptoAudit";
import {
  BusinessRequirementSchema,
  StateEdgeSchema,
  StateNodeSchema,
} from "@/app/lib/stateflow/contracts";
import type {
  BusinessRequirementItem,
  ComplexityMetrics,
  NodeAgentSpec,
  StateEdge,
  StateNode,
  WorkflowPreset,
} from "./types";

export const SowBaselineSchema = z.object({
  id: z.string().min(1),
  workflowId: z.string().min(1),
  workspaceId: z.string().min(1).default("default-workspace"),
  baselineVersion: z.number().int().positive(),
  name: z.string().min(1).max(120),
  lockedAt: z.string().datetime(),
  lockedByUserId: z.string().min(1),
  lockedByUserName: z.string().min(1),
  basePoints: z.number().int().nonnegative(),
  baseCostThb: z.number().int().nonnegative(),
  baseNodeCount: z.number().int().nonnegative(),
  baseEdgeCount: z.number().int().nonnegative(),
  cyclomaticComplexity: z.number().int().nonnegative(),
  possiblePaths: z.number().int().nonnegative(),
  nodes: z.array(StateNodeSchema),
  edges: z.array(StateEdgeSchema),
  businessRequirements: z.array(BusinessRequirementSchema).optional(),
  snapshotBundleJson: z.string().optional(),
  clientSignatureName: z.string().optional(),
  clientSignedAt: z.string().datetime().optional(),
});

export type SowBaseline = z.infer<typeof SowBaselineSchema>;

export const ChangeOrderDeltaSchema = z.object({
  id: z.string().min(1),
  baselineId: z.string().min(1),
  workflowId: z.string().min(1),
  workspaceId: z.string().min(1).default("default-workspace"),
  changeOrderNumber: z
    .string()
    .regex(/^CO-\d{4}$/, "Change order number must follow CO-XXXX format"),
  status: z
    .enum(["DRAFT", "PENDING_CLIENT_APPROVAL", "APPROVED", "REJECTED"])
    .default("DRAFT"),
  requestedAt: z.string().datetime(),
  requestedBy: z.string().min(1),
  addedNodeIds: z.array(z.string()),
  removedNodeIds: z.array(z.string()),
  modifiedNodeIds: z.array(z.string()),
  addedEdgeIds: z.array(z.string()),
  removedEdgeIds: z.array(z.string()),
  modifiedEdgeIds: z.array(z.string()),
  deltaNodes: z.number().int(),
  deltaEdges: z.number().int(),
  deltaPoints: z.number().int(),
  deltaCostThb: z.number().int(),
  cyclomaticDelta: z.number().int(),
  testPathsDelta: z.number().int(),
  businessJustification: z
    .string()
    .trim()
    .min(5, "Business justification must be at least 5 characters")
    .max(1000),
  clientReviewToken: z.string().optional(),
});

export type ChangeOrderDelta = z.infer<typeof ChangeOrderDeltaSchema>;

export interface SowGraphDiffResult {
  addedNodeIds: string[];
  removedNodeIds: string[];
  modifiedNodeIds: string[];
  addedEdgeIds: string[];
  removedEdgeIds: string[];
  modifiedEdgeIds: string[];
  deltaNodes: number;
  deltaEdges: number;
  deltaPoints: number;
  deltaCostThb: number;
  cyclomaticDelta: number;
  testPathsDelta: number;
  hasDrift: boolean;
  removedNodes: StateNode[];
  removedEdges: StateEdge[];
}

function areStringArraysEqual(a?: string[], b?: string[]): boolean {
  const arrA = Array.isArray(a) ? a.map((s) => s.trim()) : [];
  const arrB = Array.isArray(b) ? b.map((s) => s.trim()) : [];
  if (arrA.length !== arrB.length) return false;
  for (let i = 0; i < arrA.length; i++) {
    if (arrA[i] !== arrB[i]) return false;
  }
  return true;
}

function areAgentSpecsEqual(a?: NodeAgentSpec, b?: NodeAgentSpec): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return (
    (a.httpMethod ?? "") === (b.httpMethod ?? "") &&
    (a.apiPath ?? "").trim() === (b.apiPath ?? "").trim() &&
    (a.requestSchema ?? "").trim() === (b.requestSchema ?? "").trim() &&
    (a.responseSchema ?? "").trim() === (b.responseSchema ?? "").trim() &&
    (a.implementationNotes ?? "").trim() ===
      (b.implementationNotes ?? "").trim()
  );
}

/**
 * Checks semantic equality between two nodes.
 * Strictly ignores canvas layout coordinates (x, y) and traffic simulation counters.
 */
export function areNodesSemanticallyEqual(a: StateNode, b: StateNode): boolean {
  if (a.label.trim() !== b.label.trim()) return false;
  if (a.sub.trim() !== b.sub.trim()) return false;
  if (!areStringArraysEqual(a.acceptanceCriteria, b.acceptanceCriteria)) {
    return false;
  }
  if (!areAgentSpecsEqual(a.agentSpec, b.agentSpec)) {
    return false;
  }
  return true;
}

/**
 * Checks semantic equality between two edges.
 */
export function areEdgesSemanticallyEqual(a: StateEdge, b: StateEdge): boolean {
  if (a.from.trim() !== b.from.trim()) return false;
  if (a.to.trim() !== b.to.trim()) return false;
  if (a.label.trim() !== b.label.trim()) return false;
  if (a.type !== b.type) return false;
  const guardA = (a.guardCondition ?? "").trim();
  const guardB = (b.guardCondition ?? "").trim();
  if (guardA !== guardB) return false;
  return true;
}

export interface CreateSowBaselineParams {
  id?: string;
  workflowId?: string;
  workspaceId?: string;
  baselineVersion?: number;
  name?: string;
  lockedAt?: string;
  lockedByUserId?: string;
  lockedByUserName?: string;
  nodes: StateNode[];
  edges: StateEdge[];
  requirements?: BusinessRequirementItem[];
  metrics: ComplexityMetrics;
  preset?: WorkflowPreset;
}

export function createSowBaselineSnapshot(
  params: CreateSowBaselineParams,
): SowBaseline {
  const workflowId =
    params.workflowId ??
    params.preset?.workflowSlug ??
    params.preset?.id ??
    "ecommerce";
  const baselineVersion = params.baselineVersion ?? 1;
  const name =
    params.name ??
    `${params.preset?.name ?? "Workflow"} SOW Baseline v${baselineVersion}`;
  const lockedAt = params.lockedAt ?? new Date().toISOString();
  const id = params.id ?? `sow_${workflowId}_v${baselineVersion}_${Date.now()}`;

  const candidate = {
    id,
    workflowId,
    workspaceId: params.workspaceId ?? "default-workspace",
    baselineVersion,
    name,
    lockedAt,
    lockedByUserId: params.lockedByUserId ?? "usr_architect_lead",
    lockedByUserName: params.lockedByUserName ?? "Lead Systems Architect",
    basePoints: params.metrics.points,
    baseCostThb: params.metrics.cost,
    baseNodeCount: params.nodes.length,
    baseEdgeCount: params.edges.length,
    cyclomaticComplexity: params.metrics.cyclomatic,
    possiblePaths: params.metrics.possiblePaths,
    nodes: params.nodes.map((n) => ({
      ...n,
      acceptanceCriteria: n.acceptanceCriteria ? [...n.acceptanceCriteria] : [],
      agentSpec: n.agentSpec ? { ...n.agentSpec } : undefined,
    })),
    edges: params.edges.map((e) => ({ ...e })),
    businessRequirements: params.requirements?.map((r) => ({
      ...r,
      acceptanceCriteria: [...r.acceptanceCriteria],
      nodeIds: [...r.nodeIds],
      edgeIds: [...r.edgeIds],
    })),
  };

  return SowBaselineSchema.parse(candidate);
}

export function computeSowDiff(
  baseline: SowBaseline,
  currentNodes: StateNode[],
  currentEdges: StateEdge[],
  currentMetrics: ComplexityMetrics,
): SowGraphDiffResult {
  const baselineNodeMap = new Map<string, StateNode>();
  for (const n of baseline.nodes) {
    baselineNodeMap.set(n.id, n);
  }

  const currentNodeMap = new Map<string, StateNode>();
  for (const n of currentNodes) {
    currentNodeMap.set(n.id, n);
  }

  const addedNodeIds: string[] = [];
  const modifiedNodeIds: string[] = [];
  const removedNodeIds: string[] = [];

  for (const [id, currNode] of currentNodeMap.entries()) {
    const baseNode = baselineNodeMap.get(id);
    if (!baseNode) {
      addedNodeIds.push(id);
    } else if (!areNodesSemanticallyEqual(baseNode, currNode)) {
      modifiedNodeIds.push(id);
    }
  }

  for (const id of baselineNodeMap.keys()) {
    if (!currentNodeMap.has(id)) {
      removedNodeIds.push(id);
    }
  }

  const baselineEdgeMap = new Map<string, StateEdge>();
  for (const e of baseline.edges) {
    baselineEdgeMap.set(e.id, e);
  }

  const currentEdgeMap = new Map<string, StateEdge>();
  for (const e of currentEdges) {
    currentEdgeMap.set(e.id, e);
  }

  const addedEdgeIds: string[] = [];
  const modifiedEdgeIds: string[] = [];
  const removedEdgeIds: string[] = [];

  for (const [id, currEdge] of currentEdgeMap.entries()) {
    const baseEdge = baselineEdgeMap.get(id);
    if (!baseEdge) {
      addedEdgeIds.push(id);
    } else if (!areEdgesSemanticallyEqual(baseEdge, currEdge)) {
      modifiedEdgeIds.push(id);
    }
  }

  for (const id of baselineEdgeMap.keys()) {
    if (!currentEdgeMap.has(id)) {
      removedEdgeIds.push(id);
    }
  }

  const deltaNodes = currentNodes.length - baseline.baseNodeCount;
  const deltaEdges = currentEdges.length - baseline.baseEdgeCount;
  const deltaPoints = currentMetrics.points - baseline.basePoints;
  const deltaCostThb = currentMetrics.cost - baseline.baseCostThb;
  const cyclomaticDelta =
    currentMetrics.cyclomatic - baseline.cyclomaticComplexity;
  const testPathsDelta = currentMetrics.possiblePaths - baseline.possiblePaths;

  const hasDrift =
    addedNodeIds.length > 0 ||
    removedNodeIds.length > 0 ||
    modifiedNodeIds.length > 0 ||
    addedEdgeIds.length > 0 ||
    removedEdgeIds.length > 0 ||
    modifiedEdgeIds.length > 0 ||
    deltaPoints !== 0 ||
    deltaCostThb !== 0;

  const removedNodeIdSet = new Set(removedNodeIds);
  const removedEdgeIdSet = new Set(removedEdgeIds);

  const removedNodes = baseline.nodes.filter((n) => removedNodeIdSet.has(n.id));
  const removedEdges = baseline.edges.filter((e) => removedEdgeIdSet.has(e.id));

  return {
    addedNodeIds,
    removedNodeIds,
    modifiedNodeIds,
    addedEdgeIds,
    removedEdgeIds,
    modifiedEdgeIds,
    deltaNodes,
    deltaEdges,
    deltaPoints,
    deltaCostThb,
    cyclomaticDelta,
    testPathsDelta,
    hasDrift,
    removedNodes,
    removedEdges,
  };
}

export interface BuildChangeOrderDeltaParams {
  id?: string;
  coId?: string;
  changeOrderNumber?: string;
  baseline: SowBaseline;
  currentNodes: StateNode[];
  currentEdges: StateEdge[];
  currentMetrics: ComplexityMetrics;
  diff: SowGraphDiffResult;
  businessJustification: string;
  requestedBy?: string;
  existingChangeOrders?: ChangeOrderDelta[];
}

export function buildChangeOrderDelta(
  params: BuildChangeOrderDeltaParams,
): ChangeOrderDelta {
  let coNumber = params.changeOrderNumber;
  if (!coNumber && params.coId && /^CO-\d{4}$/.test(params.coId)) {
    coNumber = params.coId;
  }
  if (!coNumber) {
    const existing = params.existingChangeOrders ?? [];
    let maxSeq = 0;
    for (const item of existing) {
      const match = item.changeOrderNumber.match(/^CO-(\d{4})$/);
      if (match) {
        const parsed = parseInt(match[1], 10);
        if (!isNaN(parsed) && parsed > maxSeq) {
          maxSeq = parsed;
        }
      }
    }
    coNumber = `CO-${String(maxSeq + 1).padStart(4, "0")}`;
  }

  const requestedAt = new Date().toISOString();
  const id =
    params.id ?? `co_${params.baseline.workflowId}_${coNumber}_${Date.now()}`;

  const candidate = {
    id,
    baselineId: params.baseline.id,
    workflowId: params.baseline.workflowId,
    workspaceId: params.baseline.workspaceId ?? "default-workspace",
    changeOrderNumber: coNumber,
    status: "DRAFT" as const,
    requestedAt,
    requestedBy: params.requestedBy ?? "Presales Systems Architect",
    addedNodeIds: params.diff.addedNodeIds,
    removedNodeIds: params.diff.removedNodeIds,
    modifiedNodeIds: params.diff.modifiedNodeIds,
    addedEdgeIds: params.diff.addedEdgeIds,
    removedEdgeIds: params.diff.removedEdgeIds,
    modifiedEdgeIds: params.diff.modifiedEdgeIds,
    deltaNodes: params.diff.deltaNodes,
    deltaEdges: params.diff.deltaEdges,
    deltaPoints: params.diff.deltaPoints,
    deltaCostThb: params.diff.deltaCostThb,
    cyclomaticDelta: params.diff.cyclomaticDelta,
    testPathsDelta: params.diff.testPathsDelta,
    businessJustification: params.businessJustification,
  };

  return ChangeOrderDeltaSchema.parse(candidate);
}

// ---------------------------------------------------------------------------
// Isomorphic Cryptographic Engine (Delegated to @/app/lib/platform/cryptoAudit)
// ---------------------------------------------------------------------------

export { canonicalizeJson, sha256Hex };

// ---------------------------------------------------------------------------
// Cryptographic Audit Event Schema & Hash Chaining
// ---------------------------------------------------------------------------

export const ApprovalAuditEventTypeSchema = z.enum([
  "BASELINE_LOCKED",
  "CHANGE_ORDER_CREATED",
  "CHANGE_ORDER_SUBMITTED",
  "REVIEW_COMMENT_ADDED",
  "CHANGE_ORDER_APPROVED",
  "CHANGE_ORDER_REJECTED",
  "COMPLIANCE_PACK_EXPORTED",
]);
export type ApprovalAuditEventType = z.infer<
  typeof ApprovalAuditEventTypeSchema
>;

export const ApprovalAuditEventRoleSchema = z.enum([
  "ADMIN",
  "ARCHITECT",
  "PRESALES",
  "CLIENT",
  "AUDITOR",
]);
export type ApprovalAuditEventRole = z.infer<
  typeof ApprovalAuditEventRoleSchema
>;

export const ApprovalAuditEventSchema = z.object({
  id: z.string().min(1),
  workflowId: z.string().min(1),
  workspaceId: z.string().min(1).default("default-workspace"),
  eventType: ApprovalAuditEventTypeSchema,
  actorUserId: z.string().min(1),
  actorRole: ApprovalAuditEventRoleSchema,
  ipAddress: z.string().optional(),
  userAgent: z.string().optional(),
  metadataJson: z.record(z.string(), z.unknown()).default({}),
  previousHash: z.string().length(64).optional(),
  eventHash: z.string().length(64),
  currentHash: z.string().length(64).optional(),
  createdAt: z.string().datetime(),
});
export type ApprovalAuditEvent = z.infer<typeof ApprovalAuditEventSchema>;

/**
 * Computes a verifiable, deterministic SHA-256 hash chaining consecutive audit events.
 * Handles canonical key sorting and genesis hash defaults.
 */
export function computeAuditEventHash(
  event: Omit<ApprovalAuditEvent, "eventHash">,
  previousHash: string = GENESIS_AUDIT_HASH,
): string {
  const normPrevHash =
    previousHash && previousHash.length === 64
      ? previousHash
      : event.previousHash && event.previousHash.length === 64
        ? event.previousHash
        : GENESIS_AUDIT_HASH;

  return computeChainedPayloadHash(
    {
      id: event.id,
      workflowId: event.workflowId,
      workspaceId: event.workspaceId ?? "default-workspace",
      eventType: event.eventType,
      actorUserId: event.actorUserId,
      actorRole: event.actorRole,
      ipAddress: event.ipAddress ?? "",
      userAgent: event.userAgent ?? "",
      metadataJson: event.metadataJson ?? {},
      createdAt: event.createdAt,
    },
    normPrevHash,
  );
}

// ---------------------------------------------------------------------------
// Review Comments, Decision Request & Client Review Package Schemas
// ---------------------------------------------------------------------------

export const ReviewCommentTargetTypeSchema = z.enum([
  "WORKFLOW",
  "NODE",
  "EDGE",
]);
export type ReviewCommentTargetType = z.infer<
  typeof ReviewCommentTargetTypeSchema
>;

export const ReviewCommentRoleSchema = z
  .enum(["CLIENT", "ARCHITECT", "PRESALES"])
  .default("CLIENT");
export type ReviewCommentRole = z.infer<typeof ReviewCommentRoleSchema>;

export const ReviewCommentSchema = z.object({
  id: z.string().min(1),
  reviewToken: z.string().min(1),
  targetType: ReviewCommentTargetTypeSchema.default("WORKFLOW"),
  targetId: z.string().optional(),
  targetLabel: z.string().optional(),
  authorName: z.string().trim().min(2).max(80),
  authorRole: ReviewCommentRoleSchema,
  message: z.string().trim().min(2).max(1000),
  createdAt: z.string().datetime(),
});
export type ReviewComment = z.infer<typeof ReviewCommentSchema>;

export const ClientDecisionTypeSchema = z.enum(["APPROVED", "REJECTED"]);
export type ClientDecisionType = z.infer<typeof ClientDecisionTypeSchema>;

export const ClientDecisionRequestSchema = z.object({
  decision: ClientDecisionTypeSchema,
  signerName: z.string().trim().min(2).max(80),
  note: z.string().trim().max(1000).optional(),
  decisionNote: z.string().trim().max(1000).optional(),
  pin: z.string().trim().min(4).max(8).optional(),
});
export type ClientDecisionRequest = z.infer<typeof ClientDecisionRequestSchema>;

export const ClientReviewPackageStatusSchema = z.enum([
  "DRAFT",
  "PENDING_CLIENT_APPROVAL",
  "PENDING_REVIEW",
  "APPROVED",
  "REJECTED",
]);
export type ClientReviewPackageStatus = z.infer<
  typeof ClientReviewPackageStatusSchema
>;
export const ReviewPackageStatusSchema = ClientReviewPackageStatusSchema;
export type ReviewPackageStatus = ClientReviewPackageStatus;

export const ClientReviewPackageSchema = z.object({
  reviewToken: z.string().min(1),
  workflowId: z.string().min(1),
  presetId: z.enum(["ecommerce", "pms", "fintech"]).default("ecommerce"),
  workspaceId: z.string().min(1).default("default-workspace"),
  baseline: SowBaselineSchema,
  baselineSnapshot: SowBaselineSchema.optional(),
  changeOrder: ChangeOrderDeltaSchema,
  proposedNodes: z.array(StateNodeSchema),
  proposedEdges: z.array(StateEdgeSchema),
  proposedMetrics: z.record(z.string(), z.unknown()).optional(),
  diff: z.custom<SowGraphDiffResult>().optional(),
  status: ClientReviewPackageStatusSchema.default("PENDING_CLIENT_APPROVAL"),
  comments: z.array(ReviewCommentSchema).default([]),
  auditEvents: z.array(ApprovalAuditEventSchema).default([]),
  auditLog: z.array(ApprovalAuditEventSchema).optional(),
  requiresPin: z.boolean().default(false),
  hasPin: z.boolean().default(false),
  hashedPin: z.string().optional(),
  pinHash: z.string().optional(),
  clientSignatureName: z.string().optional(),
  clientDecisionNote: z.string().optional(),
  clientSignedAt: z.string().datetime().optional(),
  decision: ClientDecisionRequestSchema.optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type ClientReviewPackage = z.infer<typeof ClientReviewPackageSchema>;
