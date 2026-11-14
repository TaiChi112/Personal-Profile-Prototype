import { z } from "zod";
import { WORKFLOW_PRESETS } from "@/app/projects/(micro-apps)/stateflow-ai/store/presets";

export const EdgeTypeSchema = z.enum([
  "forward",
  "loop",
  "fallback",
  "leapfrog",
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
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().trim().min(1).max(120).optional(),
});

export interface SavedWorkflowRecord {
  id: string;
  title: string;
  description: string;
  presetId: z.infer<typeof WorkflowPresetIdSchema>;
  tags: string[];
  activeAddons: string[];
  nodes: z.infer<typeof StateNodeSchema>[];
  edges: z.infer<typeof StateEdgeSchema>[];
  businessRequirements: z.infer<typeof BusinessRequirementSchema>[];
  metrics: {
    nodeCount: number;
    edgeCount: number;
    cyclomatic: number;
    possiblePaths: number;
    points: number;
    cost: number;
    overQuota: boolean;
    costDeltaFromBase: number;
  };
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
  return Object.prototype.hasOwnProperty.call(WORKFLOW_PRESETS, value);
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
  return new Response(JSON.stringify(problem), {
    status: problem.status,
    headers: {
      "Content-Type": "application/problem+json; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "X-StateFlow-API-Version": "1.0",
    },
  });
}

export const STATEFLOW_NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
  "X-StateFlow-API-Version": "1.0",
  "X-StateFlow-Storage": "memory_fallback",
} as const;

export function buildStateFlowResponseHeaders(
  storageMode: "prisma_postgres" | "memory_fallback" = "memory_fallback",
): Record<string, string> {
  return {
    "Cache-Control": "no-store, max-age=0",
    "X-StateFlow-API-Version": "1.0",
    "X-StateFlow-Storage": storageMode,
  };
}
