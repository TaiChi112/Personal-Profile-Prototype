import { z } from "zod";
import {
  buildPlatformHeaders,
  buildProblemResponse,
  type PlatformStorageHeaderMode,
} from "@/app/lib/platform/problem";
import type {
  ApprovalAuditEvent,
  ChangeOrderDelta,
  SowBaseline,
} from "@/app/projects/(micro-apps)/stateflow-ai/engine/sowDiffEngine";
import { WORKFLOW_PRESETS } from "@/app/projects/(micro-apps)/stateflow-ai/store/presets";

export const EdgeTypeSchema = z.enum([
  "forward",
  "loop",
  "fallback",
  "leapfrog",
]);

export const TransitionControlModeSchema = z.enum([
  "AUTOMATED",
  "HITL_APPROVAL",
  "HYBRID_GUARD",
]);

export const WorkflowPresetIdSchema = z.enum(["ecommerce", "pms", "fintech"]);
export const RolePerspectiveSchema = z.enum(["client", "qa", "dev", "mcp"]);
export const MobileWorkbenchTabSchema = z.enum(["build", "diagram", "inspect"]);
export type MobileWorkbenchTab = z.infer<typeof MobileWorkbenchTabSchema>;

export const NodeAgentSpecSchema = z.object({
  httpMethod: z
    .enum(["GET", "POST", "PUT", "PATCH", "DELETE", "WEBHOOK", "WORKER"])
    .optional(),
  apiPath: z.string().trim().max(160).optional(),
  requestSchema: z.string().max(1000).optional(),
  responseSchema: z.string().max(1000).optional(),
  implementationNotes: z.string().max(1000).optional(),
});

export const StateNodeSchema = z.object({
  id: z.string().trim().min(1).max(80),
  label: z.string().trim().min(1).max(120),
  sub: z.string().trim().min(1).max(160),
  x: z.number().min(0).max(2000),
  y: z.number().min(0).max(2000),
  traffic: z.string().trim().min(1).max(32),
  isAddon: z.boolean().optional(),
  acceptanceCriteria: z
    .array(z.string().trim().min(1).max(300))
    .max(25)
    .optional(),
  agentSpec: NodeAgentSpecSchema.optional(),
});

export const StateEdgeSchema = z.object({
  id: z.string().trim().min(1).max(80),
  from: z.string().trim().min(1).max(80),
  to: z.string().trim().min(1).max(80),
  label: z.string().trim().min(1).max(120),
  type: EdgeTypeSchema,
  prob: z.string().trim().min(1).max(32),
  guardCondition: z.string().trim().max(300).optional(),
  controlMode: TransitionControlModeSchema.optional(),
});

export const BusinessRequirementPrioritySchema = z.enum([
  "MUST",
  "SHOULD",
  "OPTIONAL",
]);

export const BusinessRequirementSchema = z.object({
  id: z.string().trim().min(1).max(80),
  code: z.string().trim().min(1).max(32),
  title: z.string().trim().min(1).max(160),
  summary: z.string().trim().max(500).optional().default(""),
  priority: BusinessRequirementPrioritySchema.optional().default("MUST"),
  acceptanceCriteria: z
    .array(z.string().trim().min(1).max(300))
    .max(25)
    .optional()
    .default([]),
  nodeIds: z
    .array(z.string().trim().min(1).max(80))
    .max(60)
    .optional()
    .default([]),
  edgeIds: z
    .array(z.string().trim().min(1).max(80))
    .max(200)
    .optional()
    .default([]),
});

export const EvaluateGraphRequestSchema = z.object({
  presetId: WorkflowPresetIdSchema.optional().default("ecommerce"),
  nodes: z.array(StateNodeSchema).min(1).max(60),
  edges: z.array(StateEdgeSchema).max(200),
  quotaLimit: z.number().int().min(50).max(10_000).optional(),
  baseCost: z.number().int().min(0).max(10_000_000).optional(),
  includeCodegen: z.boolean().optional().default(true),
});

export const CreateWorkflowSchema = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(300).optional().default(""),
  presetId: WorkflowPresetIdSchema.default("ecommerce"),
  tags: z.array(z.string().trim().min(1).max(32)).max(8).optional().default([]),
  activeAddons: z
    .array(z.string().trim().min(1).max(80))
    .max(20)
    .optional()
    .default([]),
  nodes: z.array(StateNodeSchema).min(1).max(60),
  edges: z.array(StateEdgeSchema).max(200),
  businessRequirements: z
    .array(BusinessRequirementSchema)
    .max(50)
    .optional()
    .default([]),
  workspaceId: z.string().trim().min(1).max(80).optional(),
});

export const UpdateWorkflowSchema = z
  .object({
    title: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(300).optional(),
    presetId: WorkflowPresetIdSchema.optional(),
    tags: z.array(z.string().trim().min(1).max(32)).max(8).optional(),
    activeAddons: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
    nodes: z.array(StateNodeSchema).min(1).max(60).optional(),
    edges: z.array(StateEdgeSchema).max(200).optional(),
    businessRequirements: z.array(BusinessRequirementSchema).max(50).optional(),
  })
  .refine(
    (value) => Object.keys(value).length > 0,
    "At least one field must be provided to update a workflow.",
  );

export const WorkflowListQuerySchema = z.object({
  presetId: WorkflowPresetIdSchema.optional(),
  workspaceId: z.string().trim().min(1).max(80).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().trim().min(1).max(120).optional(),
});

export const SowBaselineSummarySchema = z.object({
  isLocked: z.boolean(),
  baselineVersion: z.number().int().positive().optional(),
  lockedAt: z.string().datetime().optional(),
  basePoints: z.number().int().nonnegative().optional(),
  baseCostThb: z.number().int().nonnegative().optional(),
  activeChangeOrderCount: z.number().int().nonnegative().optional(),
  hasDrift: z.boolean().optional(),
});
export type SowBaselineSummary = z.infer<typeof SowBaselineSummarySchema>;

export const WorkflowMetricsSchema = z.object({
  nodeCount: z.number().int().nonnegative(),
  edgeCount: z.number().int().nonnegative(),
  cyclomatic: z.number().int().nonnegative(),
  possiblePaths: z.number().int().nonnegative(),
  points: z.number().int().nonnegative(),
  cost: z.number().int().nonnegative(),
  overQuota: z.boolean(),
  costDeltaFromBase: z.number().int(),
  baselineSummary: SowBaselineSummarySchema.optional(),
});
export type WorkflowMetrics = z.infer<typeof WorkflowMetricsSchema>;

export interface SavedWorkflowRecord {
  id: string;
  workspaceId?: string;
  title: string;
  description: string;
  presetId: z.infer<typeof WorkflowPresetIdSchema>;
  tags: string[];
  activeAddons: string[];
  nodes: z.infer<typeof StateNodeSchema>[];
  edges: z.infer<typeof StateEdgeSchema>[];
  businessRequirements: z.infer<typeof BusinessRequirementSchema>[];
  metrics: WorkflowMetrics;
  source: "MOCK_SEED" | "USER_SNAPSHOT";
  createdAt: string;
  updatedAt: string;
}

export function validateGraphReferences(
  nodes: Array<{ id: string }>,
  edges: Array<{ id: string; from: string; to: string }>,
): string | null {
  const nodeIds = new Set(nodes.map((n) => n.id));
  for (const edge of edges) {
    if (!nodeIds.has(edge.from)) {
      return `Edge '${edge.id}' references missing source node '${edge.from}'.`;
    }
    if (!nodeIds.has(edge.to)) {
      return `Edge '${edge.id}' references missing target node '${edge.to}'.`;
    }
  }
  return null;
}

export function isPresetSlug(
  value?: string | null,
): value is keyof typeof WORKFLOW_PRESETS {
  if (!value) return false;
  return Object.hasOwn(WORKFLOW_PRESETS, value);
}

export interface StateFlowProblemDetail {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  issues?: unknown[];
}

export function buildStateFlowProblem(
  problem: StateFlowProblemDetail,
): Response {
  return buildProblemResponse(problem, {
    "X-StateFlow-API-Version": "1.0",
  });
}

export const STATEFLOW_NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
  "X-StateFlow-API-Version": "1.0",
  "X-StateFlow-Storage": "memory_fallback",
} as const;

export type StateFlowStorageHeaderMode = PlatformStorageHeaderMode;

export function buildStateFlowResponseHeaders(
  storageMode: StateFlowStorageHeaderMode = "memory_fallback",
): Record<string, string> {
  return buildPlatformHeaders({
    apiVersion: "1.0",
    versionHeaderName: "X-StateFlow-API-Version",
    storageHeaderName: "X-StateFlow-Storage",
    storageMode,
  });
}

// ---------------------------------------------------------------------------
// Client Review Portal Contracts & Polymorphic Action Union
// ---------------------------------------------------------------------------

export const CreateReviewPackageSchema = z.object({
  workflowId: z.string().min(1),
  presetId: WorkflowPresetIdSchema.default("ecommerce"),
  workspaceId: z.string().min(1).default("default-workspace"),
  changeOrderId: z.string().optional(),
  baseline: z.custom<SowBaseline>(
    (val) => Boolean(val && typeof val === "object"),
    "Baseline snapshot is required",
  ),
  changeOrder: z.custom<ChangeOrderDelta>(
    (val) => Boolean(val && typeof val === "object"),
    "Change order delta is required",
  ),
  proposedNodes: z.array(StateNodeSchema).min(1),
  proposedEdges: z.array(StateEdgeSchema),
  proposedMetrics: WorkflowMetricsSchema.optional(),
  accessPin: z.string().trim().min(4).max(8).optional(),
  pin: z.string().trim().min(4).max(8).optional(),
  creatorName: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .optional()
    .default("Presales Systems Architect"),
  authorUserId: z.string().min(1).optional().default("usr_architect"),
  authorRole: z
    .enum(["ADMIN", "ARCHITECT", "PRESALES"])
    .optional()
    .default("ARCHITECT"),
});
export type CreateReviewPackageInput = z.infer<
  typeof CreateReviewPackageSchema
>;

export const ReviewDecisionSchema = z.object({
  action: z.literal("SUBMIT_DECISION").optional(),
  decision: z.enum(["APPROVED", "REJECTED"]),
  signerName: z.string().trim().min(2).max(80),
  note: z.string().trim().max(1000).optional(),
  decisionNote: z.string().trim().max(1000).optional(),
  pin: z.string().trim().min(4).max(8).optional(),
});
export type ReviewDecision = z.infer<typeof ReviewDecisionSchema>;
export type ReviewDecisionInput = ReviewDecision;

export const AddReviewCommentSchema = z.object({
  action: z.literal("ADD_COMMENT").optional(),
  targetType: z.enum(["WORKFLOW", "NODE", "EDGE"]).default("WORKFLOW"),
  targetId: z.string().optional(),
  targetLabel: z.string().optional(),
  authorName: z.string().trim().min(2).max(80),
  authorRole: z.enum(["CLIENT", "ARCHITECT", "PRESALES"]).default("CLIENT"),
  message: z.string().trim().min(2).max(1000),
  pin: z.string().trim().min(4).max(8).optional(),
});
export type AddReviewComment = z.infer<typeof AddReviewCommentSchema>;
export type AddReviewCommentInput = AddReviewComment;

export const VerifyPinSchema = z.object({
  action: z.literal("VERIFY_PIN").optional(),
  pin: z.string().trim().min(4).max(8),
});
export type VerifyPin = z.infer<typeof VerifyPinSchema>;
export type VerifyPinInput = VerifyPin;

export const ReviewTokenActionSchema = z.discriminatedUnion("action", [
  ReviewDecisionSchema.extend({ action: z.literal("SUBMIT_DECISION") }),
  AddReviewCommentSchema.extend({ action: z.literal("ADD_COMMENT") }),
  VerifyPinSchema.extend({ action: z.literal("VERIFY_PIN") }),
]);
export type ReviewTokenAction = z.infer<typeof ReviewTokenActionSchema>;

// ---------------------------------------------------------------------------
// EPIC-043 Phase 3: Compliance Evidence Pack & Regression Receipt Contracts
// ---------------------------------------------------------------------------

export const TestExecutionReceiptSchema = z.object({
  runner: z.enum(["playwright-mbt", "bun-unit", "synthetic-static"]),
  status: z.enum(["PASSED", "FAILED", "NOT_EXECUTED"]),
  executedAt: z.string().datetime(),
  totalCases: z.number().int().nonnegative(),
  passedCases: z.number().int().nonnegative(),
  failedCases: z.number().int().nonnegative(),
  mbtSpecSha256: z.string().length(64),
  ciRunUrl: z.string().url().optional(),
});
export type TestExecutionReceipt = z.infer<typeof TestExecutionReceiptSchema>;

export const ComplianceExportFormatSchema = z.enum(["json", "markdown", "csv"]);
export type ComplianceExportFormat = z.infer<
  typeof ComplianceExportFormatSchema
>;

export const ComplianceEvidenceRequestSchema = z.object({
  workflowId: z.string().trim().min(1).max(120),
  presetId: WorkflowPresetIdSchema.default("ecommerce"),
  workspaceId: z.string().trim().min(1).max(120).default("default-workspace"),
  nodes: z.array(StateNodeSchema).min(1).max(60),
  edges: z.array(StateEdgeSchema).max(200),
  businessRequirements: z.array(BusinessRequirementSchema).max(50).default([]),
  baseline: z
    .custom<SowBaseline>(
      (val) => val === undefined || Boolean(val && typeof val === "object"),
      "Invalid baseline snapshot",
    )
    .optional(),
  changeOrders: z
    .array(
      z.custom<ChangeOrderDelta>(
        (val) => Boolean(val && typeof val === "object"),
        "Invalid change order item",
      ),
    )
    .max(50)
    .default([]),
  reviewToken: z.string().trim().min(1).max(120).optional(),
  auditEvents: z
    .array(
      z.custom<ApprovalAuditEvent>(
        (val) => Boolean(val && typeof val === "object"),
        "Invalid audit event item",
      ),
    )
    .max(500)
    .optional(),
  ciTestReceipt: TestExecutionReceiptSchema.optional(),
  auditorName: z.string().trim().min(2).max(80).default("Internal Auditor"),
  format: ComplianceExportFormatSchema.default("json"),
});
export type ComplianceEvidenceRequest = z.infer<
  typeof ComplianceEvidenceRequestSchema
>;
