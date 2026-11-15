export type EdgeType = "forward" | "loop" | "fallback" | "leapfrog";

export type RolePerspective = "client" | "qa" | "dev" | "mcp";

export type SimulationMode = "best" | "worst" | "leapfrog" | "mining" | null;

export type WorkflowPresetId = "ecommerce" | "pms" | "fintech";

export type BusinessRequirementPriority = "MUST" | "SHOULD" | "OPTIONAL";

export type RequirementFilterMode = "dim" | "isolate";

export interface NodeAgentSpec {
  httpMethod?:
    | "GET"
    | "POST"
    | "PUT"
    | "PATCH"
    | "DELETE"
    | "WEBHOOK"
    | "WORKER";
  apiPath?: string;
  requestSchema?: string;
  responseSchema?: string;
  implementationNotes?: string;
}

export interface StateNode {
  id: string;
  label: string;
  sub: string;
  x: number;
  y: number;
  traffic: string;
  isAddon?: boolean;
  acceptanceCriteria?: string[];
  agentSpec?: NodeAgentSpec;
}

export type TransitionControlMode =
  | "AUTOMATED"
  | "HITL_APPROVAL"
  | "HYBRID_GUARD";

export interface StateEdge {
  id: string;
  from: string;
  to: string;
  label: string;
  type: EdgeType;
  prob: string;
  guardCondition?: string;
  controlMode?: TransitionControlMode;
}

export interface BusinessRequirementItem {
  id: string;
  code: string;
  title: string;
  summary: string;
  priority: BusinessRequirementPriority;
  acceptanceCriteria: string[];
  nodeIds: string[];
  edgeIds: string[];
}

export interface CanvasPanelVisibility {
  leftSidebar: boolean;
  requirementBar: boolean;
  rightSidebar: boolean;
}

export interface StateFlowToastItem {
  id: string;
  tone: "info" | "success" | "warning" | "error";
  title: string;
  detail?: string;
  persistenceMode?: "postgresql" | "memory_fallback";
  retryActionLabel?: string;
  createdAt: number;
}

export interface AddonDefinition {
  id: string;
  title: string;
  description: string;
  summaryTag: string;
  impactLabel: string;
  nodesToAdd: StateNode[];
  edgesToAdd: StateEdge[];
}

export interface SimulationStep {
  node: string;
  edge: string | null;
}

export interface WorkflowPreset {
  id: WorkflowPresetId;
  name: string;
  subtitle: string;
  workflowSlug: string;
  quotaLimit: number;
  baseCost: number;
  basePoints: number;
  baseNodes: StateNode[];
  baseEdges: StateEdge[];
  businessRequirements?: BusinessRequirementItem[];
  addons: AddonDefinition[];
  samplePrompts: {
    id: string;
    label: string;
    prompt: string;
  }[];
  simulations: {
    best: SimulationStep[];
    worst: SimulationStep[];
    leapfrog: SimulationStep[];
  };
}

export interface ComplexityMetrics {
  nodeCount: number;
  edgeCount: number;
  forwardCount: number;
  loopCount: number;
  fallbackCount: number;
  leapfrogCount: number;
  cyclomatic: number;
  possiblePaths: number;
  points: number;
  cost: number;
  overQuota: boolean;
  costDeltaFromBase: number;
}

export interface ParsedIntentResult {
  node: StateNode;
  edges: StateEdge[];
  summary: string;
}

export interface CompoundIntentResult {
  nodes: StateNode[];
  edges: StateEdge[];
  summary: string;
}

export interface OptimizationResult {
  applied: boolean;
  beforePoints: number;
  afterPoints: number;
  beforeCost: number;
  afterCost: number;
  savingsThb: number;
  removedFallbackIds: string[];
  addedNode?: StateNode;
  addedEdges?: StateEdge[];
  summary: string;
  nextNodes: StateNode[];
  nextEdges: StateEdge[];
}

export interface GraphSnapshot {
  baseNodes: StateNode[];
  baseEdges: StateEdge[];
  activeAddons: string[];
  customNodes: StateNode[];
  customEdges: StateEdge[];
  selectedNodeId: string;
}

export type McpToolName =
  | "read_ssot_graph"
  | "mutate_state_graph"
  | "evaluate_nxn_matrix"
  | "generate_qa_playwright"
  | "optimize_topology";

export interface IntentParserAdapter {
  id: string;
  parse(
    promptText: string,
    existingNodes: StateNode[],
    customSeqNumber: number,
  ): Promise<CompoundIntentResult> | CompoundIntentResult;
}

export type ChangeOrderStatus =
  | "DRAFT"
  | "PENDING_CLIENT_APPROVAL"
  | "APPROVED"
  | "REJECTED";

export interface SowBaselineSnapshot {
  id: string;
  workflowId: string;
  workspaceId: string;
  baselineVersion: number;
  name: string;
  lockedAt: string;
  lockedByUserId: string;
  lockedByUserName: string;
  basePoints: number;
  baseCostThb: number;
  baseNodeCount: number;
  baseEdgeCount: number;
  cyclomaticComplexity: number;
  possiblePaths: number;
  nodes: StateNode[];
  edges: StateEdge[];
  businessRequirements?: BusinessRequirementItem[];
  snapshotBundleJson?: string;
  clientSignatureName?: string;
  clientSignedAt?: string;
  version?: number;
  nodeCount?: number;
  edgeCount?: number;
}

export interface ChangeOrderDraftItem {
  id: string;
  baselineId: string;
  workflowId: string;
  workspaceId: string;
  changeOrderNumber: string;
  status: ChangeOrderStatus;
  requestedAt: string;
  requestedBy: string;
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
  businessJustification: string;
  clientReviewToken?: string;
}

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
