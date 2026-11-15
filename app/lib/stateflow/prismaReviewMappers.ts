import {
  type ApprovalAuditEvent,
  type ApprovalAuditEventRole,
  type ApprovalAuditEventType,
  type ChangeOrderDelta,
  type ClientReviewPackage,
  type ClientReviewPackageStatus,
  computeAuditEventHash,
  type ReviewComment,
  type ReviewCommentRole,
  type ReviewCommentTargetType,
  type SowBaseline,
  type SowGraphDiffResult,
} from "@/app/projects/(micro-apps)/stateflow-ai/engine/sowDiffEngine";
import type {
  StateEdge,
  StateNode,
} from "@/app/projects/(micro-apps)/stateflow-ai/engine/types";

export interface PrismaReviewPackageRow {
  id: string;
  reviewToken: string;
  workflowId: string;
  workspaceId: string;
  presetId: string;
  changeOrderId: string;
  status: string;
  pinHash: string | null;
  baselineJson: unknown;
  changeOrderJson: unknown;
  proposedNodesJson: unknown;
  proposedEdgesJson: unknown;
  proposedMetricsJson: unknown;
  diffSummaryJson: unknown;
  creatorName: string;
  decisionSignerName: string | null;
  decisionComment: string | null;
  decidedAt: Date | string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
  comments?: PrismaReviewCommentRow[];
  auditTrail?: PrismaApprovalAuditRow[];
}

export interface PrismaReviewCommentRow {
  id: string;
  reviewToken: string;
  targetType: string;
  targetId: string;
  targetLabel?: string | null;
  authorName: string;
  authorRole: string;
  body: string;
  createdAt: Date | string;
}

export interface PrismaApprovalAuditRow {
  id: string;
  reviewToken: string;
  workflowId: string;
  workspaceId: string;
  eventType: string;
  actorUserId: string;
  actorRole: string;
  metadataJson: unknown;
  previousHash: string | null;
  currentHash: string;
  createdAt: Date | string;
}

export interface PrismaDurableReviewClientLike {
  stateFlowReviewPackage: {
    create(args: unknown): Promise<PrismaReviewPackageRow>;
    findUnique(args: unknown): Promise<PrismaReviewPackageRow | null>;
    update(args: unknown): Promise<PrismaReviewPackageRow>;
  };
  stateFlowReviewComment: {
    create(args: unknown): Promise<PrismaReviewCommentRow>;
  };
  stateFlowApprovalAuditEvent: {
    create(args: unknown): Promise<PrismaApprovalAuditRow>;
  };
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

/** Shared SHA-256 chained audit event builder matching verifyApprovalAuditChain. */
export function buildChainedAuditEvent(params: {
  workflowId: string;
  workspaceId: string;
  eventType: ApprovalAuditEventType;
  actorUserId: string;
  actorRole: ApprovalAuditEventRole;
  metadataJson: Record<string, unknown>;
  previousHash: string;
  createdAt: string;
}): ApprovalAuditEvent {
  const payload = {
    id: `audit_${crypto.randomUUID()}`,
    workflowId: params.workflowId,
    workspaceId: params.workspaceId,
    eventType: params.eventType,
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    metadataJson: params.metadataJson,
    previousHash: params.previousHash,
    createdAt: params.createdAt,
  };
  const eventHash = computeAuditEventHash(payload, params.previousHash);
  return {
    ...payload,
    eventHash,
    currentHash: eventHash,
  };
}

export function mapCommentRow(row: PrismaReviewCommentRow): ReviewComment {
  return {
    id: row.id,
    reviewToken: row.reviewToken,
    targetType: row.targetType as ReviewCommentTargetType,
    targetId: row.targetId === "WORKFLOW" ? undefined : row.targetId,
    targetLabel: row.targetLabel ?? undefined,
    authorName: row.authorName,
    authorRole: row.authorRole as ReviewCommentRole,
    message: row.body,
    createdAt: toIso(row.createdAt),
  };
}

export function mapAuditRow(row: PrismaApprovalAuditRow): ApprovalAuditEvent {
  return {
    id: row.id,
    workflowId: row.workflowId,
    workspaceId: row.workspaceId,
    eventType: row.eventType as ApprovalAuditEventType,
    actorUserId: row.actorUserId,
    actorRole: row.actorRole as ApprovalAuditEventRole,
    metadataJson:
      row.metadataJson && typeof row.metadataJson === "object"
        ? (row.metadataJson as Record<string, unknown>)
        : {},
    previousHash: row.previousHash ?? undefined,
    eventHash: row.currentHash,
    currentHash: row.currentHash,
    createdAt: toIso(row.createdAt),
  };
}

export function mapPackageRow(
  row: PrismaReviewPackageRow,
): ClientReviewPackage {
  const baseline = row.baselineJson as SowBaseline;
  const changeOrder = row.changeOrderJson as ChangeOrderDelta;
  const proposedNodes = Array.isArray(row.proposedNodesJson)
    ? (row.proposedNodesJson as StateNode[])
    : [];
  const proposedEdges = Array.isArray(row.proposedEdgesJson)
    ? (row.proposedEdgesJson as StateEdge[])
    : [];
  const comments = (row.comments ?? []).map(mapCommentRow);
  const auditEvents = (row.auditTrail ?? []).map(mapAuditRow);
  const status = row.status as ClientReviewPackageStatus;
  const hasPin = Boolean(row.pinHash);

  return {
    reviewToken: row.reviewToken,
    workflowId: row.workflowId,
    presetId:
      row.presetId === "pms" || row.presetId === "fintech"
        ? row.presetId
        : "ecommerce",
    workspaceId: row.workspaceId,
    baseline,
    baselineSnapshot: baseline,
    changeOrder,
    proposedNodes,
    proposedEdges,
    proposedMetrics:
      row.proposedMetricsJson && typeof row.proposedMetricsJson === "object"
        ? (row.proposedMetricsJson as Record<string, unknown>)
        : undefined,
    diff: row.diffSummaryJson as SowGraphDiffResult | undefined,
    status,
    comments,
    auditEvents,
    auditLog: auditEvents,
    requiresPin: hasPin,
    hasPin,
    hashedPin: row.pinHash ?? undefined,
    pinHash: row.pinHash ?? undefined,
    clientSignatureName: row.decisionSignerName ?? undefined,
    clientDecisionNote: row.decisionComment ?? undefined,
    clientSignedAt: row.decidedAt ? toIso(row.decidedAt) : undefined,
    decision:
      row.decisionSignerName && (status === "APPROVED" || status === "REJECTED")
        ? {
            decision: status,
            signerName: row.decisionSignerName,
            note: row.decisionComment ?? undefined,
            decisionNote: row.decisionComment ?? undefined,
          }
        : undefined,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

/** Returns the previous audit event hash or genesis 64-zero sentinel. */
export function getLastAuditHash(pkg: ClientReviewPackage): string {
  const last = pkg.auditEvents[pkg.auditEvents.length - 1];
  return last?.currentHash ?? last?.eventHash ?? "0".repeat(64);
}

/** Builds a Prisma `stateFlowApprovalAuditEvent` create payload from a chained domain event. */
export function toAuditCreateData(
  event: ApprovalAuditEvent,
  reviewToken?: string,
) {
  return {
    id: event.id,
    ...(reviewToken ? { reviewToken } : {}),
    workflowId: event.workflowId,
    workspaceId: event.workspaceId,
    eventType: event.eventType,
    actorUserId: event.actorUserId,
    actorRole: event.actorRole,
    metadataJson: event.metadataJson,
    previousHash: event.previousHash ?? "0".repeat(64),
    currentHash: event.currentHash,
    createdAt: new Date(event.createdAt),
  };
}
