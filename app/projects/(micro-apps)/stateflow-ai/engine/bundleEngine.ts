import {
  COMPLEXITY_WEIGHTS,
  COST_PER_POINT_THB,
  calculateComplexityMetrics,
} from "./complexityEngine";
import { generateMermaidStateDiagram } from "./codegenEngine";
import type {
  BusinessRequirementItem,
  ChangeOrderDraftItem,
  ComplexityMetrics,
  EdgeType,
  RequirementFilterMode,
  SowBaselineSnapshot,
  StateEdge,
  StateNode,
  WorkflowPresetId,
} from "./types";

export interface StateFlowBundleV2 {
  schemaVersion: "2.0";
  bundleType: "FULL_PROJECT" | "REQUIREMENT_SLICE";
  exportedAt: string;
  project: {
    id: string;
    presetId: WorkflowPresetId;
    name: string;
    subtitle: string;
    workflowSlug: string;
    quotaLimit: number;
    baseCost: number;
    basePoints: number;
  };
  businessRequirements: BusinessRequirementItem[];
  graph: {
    nodes: StateNode[];
    edges: StateEdge[];
  };
  metrics: ComplexityMetrics;
  agentImplementationGuide: {
    targetStack: string;
    recommendedPrompt: string;
    mermaidDiagram: string;
  };
  sowGovernance?: {
    baseline: SowBaselineSnapshot | null;
    changeOrders: ChangeOrderDraftItem[];
    activeChangeOrderNumber?: string;
  };
}

export interface RequirementSliceMetrics {
  requirementId: string;
  nodeCount: number;
  edgeCount: number;
  points: number;
  estimatedCostThb: number;
}

export function calculateRequirementSliceMetrics(
  requirement: BusinessRequirementItem,
  allNodes: StateNode[],
  allEdges: StateEdge[],
): RequirementSliceMetrics {
  const nodeSet = new Set(requirement.nodeIds);
  const edgeSet = new Set(requirement.edgeIds);

  const sliceNodes = allNodes.filter((n) => nodeSet.has(n.id));
  const sliceEdges = allEdges.filter(
    (e) => edgeSet.has(e.id) || (nodeSet.has(e.from) && nodeSet.has(e.to)),
  );

  let points = sliceNodes.length * COMPLEXITY_WEIGHTS.node;
  for (const edge of sliceEdges) {
    points += COMPLEXITY_WEIGHTS[edge.type] ?? COMPLEXITY_WEIGHTS.forward;
  }

  return {
    requirementId: requirement.id,
    nodeCount: sliceNodes.length,
    edgeCount: sliceEdges.length,
    points,
    estimatedCostThb: points * COST_PER_POINT_THB,
  };
}

export interface FilteredRequirementGraph {
  visibleNodes: StateNode[];
  visibleEdges: StateEdge[];
  activeNodeIdSet: Set<string>;
  activeEdgeIdSet: Set<string>;
  isFiltered: boolean;
  activeRequirement: BusinessRequirementItem | null;
}

export function filterGraphByRequirement(
  nodes: StateNode[],
  edges: StateEdge[],
  requirements: BusinessRequirementItem[],
  selectedRequirementId: string,
  filterMode: RequirementFilterMode,
): FilteredRequirementGraph {
  if (!selectedRequirementId || selectedRequirementId === "ALL") {
    return {
      visibleNodes: nodes,
      visibleEdges: edges,
      activeNodeIdSet: new Set(nodes.map((n) => n.id)),
      activeEdgeIdSet: new Set(edges.map((e) => e.id)),
      isFiltered: false,
      activeRequirement: null,
    };
  }

  const req = requirements.find((r) => r.id === selectedRequirementId) ?? null;
  if (!req) {
    return {
      visibleNodes: nodes,
      visibleEdges: edges,
      activeNodeIdSet: new Set(nodes.map((n) => n.id)),
      activeEdgeIdSet: new Set(edges.map((e) => e.id)),
      isFiltered: false,
      activeRequirement: null,
    };
  }

  const activeNodeIdSet = new Set(req.nodeIds);
  const activeEdgeIdSet = new Set<string>();

  for (const edge of edges) {
    if (
      req.edgeIds.includes(edge.id) ||
      (activeNodeIdSet.has(edge.from) && activeNodeIdSet.has(edge.to))
    ) {
      activeEdgeIdSet.add(edge.id);
      activeNodeIdSet.add(edge.from);
      activeNodeIdSet.add(edge.to);
    }
  }

  if (filterMode === "isolate") {
    const visibleNodes = nodes.filter((n) => activeNodeIdSet.has(n.id));
    const visibleNodeIds = new Set(visibleNodes.map((n) => n.id));
    const visibleEdges = edges.filter(
      (e) =>
        activeEdgeIdSet.has(e.id) &&
        visibleNodeIds.has(e.from) &&
        visibleNodeIds.has(e.to),
    );
    return {
      visibleNodes,
      visibleEdges,
      activeNodeIdSet,
      activeEdgeIdSet,
      isFiltered: true,
      activeRequirement: req,
    };
  }

  return {
    visibleNodes: nodes,
    visibleEdges: edges,
    activeNodeIdSet,
    activeEdgeIdSet,
    isFiltered: true,
    activeRequirement: req,
  };
}

export function exportStateFlowBundle(params: {
  presetId: WorkflowPresetId;
  projectTitle: string;
  projectSubtitle: string;
  workflowSlug: string;
  quotaLimit: number;
  baseCost: number;
  basePoints: number;
  nodes: StateNode[];
  edges: StateEdge[];
  requirements: BusinessRequirementItem[];
  scope: "FULL_PROJECT" | "REQUIREMENT_SLICE";
  selectedRequirementId?: string;
  sowGovernance?: StateFlowBundleV2["sowGovernance"];
}): StateFlowBundleV2 {
  const isSlice =
    params.scope === "REQUIREMENT_SLICE" &&
    Boolean(params.selectedRequirementId) &&
    params.selectedRequirementId !== "ALL";

  let targetRequirements = params.requirements;
  let targetNodes = params.nodes;
  let targetEdges = params.edges;

  if (isSlice && params.selectedRequirementId) {
    const filtered = filterGraphByRequirement(
      params.nodes,
      params.edges,
      params.requirements,
      params.selectedRequirementId,
      "isolate",
    );
    if (filtered.activeRequirement) {
      targetRequirements = [filtered.activeRequirement];
      targetNodes = filtered.visibleNodes;
      targetEdges = filtered.visibleEdges;
    }
  }

  const metrics = calculateComplexityMetrics(
    targetNodes,
    targetEdges,
    params.quotaLimit,
    params.baseCost,
  );

  return {
    schemaVersion: "2.0",
    bundleType: isSlice ? "REQUIREMENT_SLICE" : "FULL_PROJECT",
    exportedAt: new Date().toISOString(),
    project: {
      id: `${params.workflowSlug}_${isSlice ? params.selectedRequirementId : "full"}`,
      presetId: params.presetId,
      name: params.projectTitle,
      subtitle: params.projectSubtitle,
      workflowSlug: params.workflowSlug,
      quotaLimit: params.quotaLimit,
      baseCost: params.baseCost,
      basePoints: params.basePoints,
    },
    businessRequirements: targetRequirements.map((r) => ({
      ...r,
      acceptanceCriteria: [...r.acceptanceCriteria],
      nodeIds: [...r.nodeIds],
      edgeIds: [...r.edgeIds],
    })),
    graph: {
      nodes: targetNodes.map((n) => ({ ...n })),
      edges: targetEdges.map((e) => ({ ...e })),
    },
    metrics,
    agentImplementationGuide: {
      targetStack: "Next.js App Router + TypeScript + Zod + Playwright",
      recommendedPrompt:
        "Implement state transitions, API handlers, guard conditions, and Playwright E2E tests strictly adhering to businessRequirements, graph.nodes, and graph.edges in this StateFlowBundleV2 specification.",
      mermaidDiagram: generateMermaidStateDiagram(
        params.workflowSlug,
        targetNodes,
        targetEdges,
      ),
    },
    ...(params.sowGovernance ? { sowGovernance: params.sowGovernance } : {}),
  };
}

const VALID_EDGE_TYPES: Set<EdgeType> = new Set([
  "forward",
  "loop",
  "fallback",
  "leapfrog",
]);

export function parseAndImportStateFlowBundle(
  rawJson: string,
  currentState: {
    nodes: StateNode[];
    edges: StateEdge[];
    requirements: BusinessRequirementItem[];
  },
  mode: "REPLACE" | "MERGE",
): {
  valid: boolean;
  error?: string;
  projectTitle?: string;
  nodes?: StateNode[];
  edges?: StateEdge[];
  requirements?: BusinessRequirementItem[];
  sowGovernance?: StateFlowBundleV2["sowGovernance"];
  summary?: string;
} {
  let parsed: Record<string, unknown>;
  try {
    const candidate = JSON.parse(rawJson);
    if (
      !candidate ||
      typeof candidate !== "object" ||
      Array.isArray(candidate)
    ) {
      return { valid: false, error: "JSON root must be an object." };
    }
    parsed = candidate as Record<string, unknown>;
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : "Invalid JSON syntax.",
    };
  }

  const graphObj =
    parsed.graph && typeof parsed.graph === "object"
      ? (parsed.graph as Record<string, unknown>)
      : parsed;

  const rawNodes = Array.isArray(graphObj.nodes) ? graphObj.nodes : null;
  const rawEdges = Array.isArray(graphObj.edges) ? graphObj.edges : [];

  if (!rawNodes || rawNodes.length === 0) {
    return {
      valid: false,
      error: "JSON bundle must contain a non-empty 'nodes' array.",
    };
  }

  const importedNodes: StateNode[] = [];
  const seenNodeIds = new Set<string>();
  for (let i = 0; i < rawNodes.length; i++) {
    const item = rawNodes[i] as Record<string, unknown>;
    if (!item || typeof item.id !== "string" || !item.id.trim()) {
      return {
        valid: false,
        error: `Node at index ${i} is missing a valid 'id'.`,
      };
    }
    const id = item.id.trim();
    if (seenNodeIds.has(id)) {
      return {
        valid: false,
        error: `Duplicate node id '${id}' detected in import bundle at index ${i}.`,
      };
    }
    seenNodeIds.add(id);
    const label =
      typeof item.label === "string" && item.label.trim()
        ? item.label.trim()
        : id;
    const sub =
      typeof item.sub === "string" && item.sub.trim()
        ? item.sub.trim()
        : "Imported State";
    const x =
      typeof item.x === "number" && Number.isFinite(item.x)
        ? Math.max(80, Math.min(920, item.x))
        : Math.min(880, 140 + i * 170);
    const y =
      typeof item.y === "number" && Number.isFinite(item.y)
        ? Math.max(60, Math.min(540, item.y))
        : 300;
    const traffic =
      typeof item.traffic === "string" && item.traffic.trim()
        ? item.traffic.trim()
        : "50%";

    importedNodes.push({
      id,
      label,
      sub,
      x,
      y,
      traffic,
      ...(typeof item.isAddon === "boolean" ? { isAddon: item.isAddon } : {}),
      ...(Array.isArray(item.acceptanceCriteria)
        ? {
            acceptanceCriteria: item.acceptanceCriteria
              .filter(
                (c): c is string =>
                  typeof c === "string" && c.trim().length > 0,
              )
              .map((c) => c.trim()),
          }
        : {}),
      ...(item.agentSpec && typeof item.agentSpec === "object"
        ? { agentSpec: item.agentSpec as StateNode["agentSpec"] }
        : {}),
    });
  }

  const importedEdges: StateEdge[] = [];
  const seenEdgeIds = new Set<string>();
  for (let i = 0; i < rawEdges.length; i++) {
    const item = rawEdges[i] as Record<string, unknown>;
    if (
      !item ||
      typeof item.from !== "string" ||
      !item.from.trim() ||
      typeof item.to !== "string" ||
      !item.to.trim()
    ) {
      return {
        valid: false,
        error: `Edge at index ${i} must include 'from' and 'to' node IDs.`,
      };
    }
    const edgeType =
      typeof item.type === "string" &&
      VALID_EDGE_TYPES.has(item.type as EdgeType)
        ? (item.type as EdgeType)
        : "forward";

    let rawId =
      typeof item.id === "string" && item.id.trim()
        ? item.id.trim()
        : `imp_e_${i + 1}`;
    if (seenEdgeIds.has(rawId)) {
      rawId = `${rawId}_${i + 1}`;
    }
    seenEdgeIds.add(rawId);

    importedEdges.push({
      id: rawId,
      from: item.from.trim(),
      to: item.to.trim(),
      label:
        typeof item.label === "string" && item.label.trim()
          ? item.label.trim()
          : `${item.from.trim()} -> ${item.to.trim()}`,
      type: edgeType,
      prob:
        typeof item.prob === "string" && item.prob.trim()
          ? item.prob.trim()
          : "50%",
      ...(typeof item.guardCondition === "string"
        ? { guardCondition: item.guardCondition }
        : {}),
    });
  }

  const rawReqs = Array.isArray(parsed.businessRequirements)
    ? parsed.businessRequirements
    : [];
  const importedReqs: BusinessRequirementItem[] = [];
  const seenReqIds = new Set<string>();
  for (let i = 0; i < rawReqs.length; i++) {
    const r = rawReqs[i] as Record<string, unknown>;
    if (!r || typeof r !== "object") continue;
    let id =
      typeof r.id === "string" && r.id.trim() ? r.id.trim() : `BR-0${i + 1}`;
    if (seenReqIds.has(id)) {
      id = `${id}_${i + 1}`;
    }
    seenReqIds.add(id);

    const rawAc = Array.isArray(r.acceptanceCriteria)
      ? r.acceptanceCriteria
          .filter(
            (x): x is string => typeof x === "string" && x.trim().length > 0,
          )
          .map((x) => x.trim())
      : [];
    const acceptanceCriteria =
      rawAc.length > 0
        ? rawAc
        : ["Verify state transitions match imported specification"];

    importedReqs.push({
      id,
      code: typeof r.code === "string" && r.code.trim() ? r.code.trim() : id,
      title:
        typeof r.title === "string" && r.title.trim()
          ? r.title.trim()
          : `Imported Requirement ${id}`,
      summary:
        typeof r.summary === "string" && r.summary.trim()
          ? r.summary.trim()
          : "Imported from StateFlow JSON bundle",
      priority:
        r.priority === "MUST" ||
        r.priority === "SHOULD" ||
        r.priority === "OPTIONAL"
          ? r.priority
          : "MUST",
      acceptanceCriteria,
      nodeIds: Array.isArray(r.nodeIds)
        ? r.nodeIds.filter((x): x is string => typeof x === "string")
        : importedNodes.map((n) => n.id),
      edgeIds: Array.isArray(r.edgeIds)
        ? r.edgeIds.filter((x): x is string => typeof x === "string")
        : importedEdges.map((e) => e.id),
    });
  }

  let finalNodes: StateNode[];
  let finalEdges: StateEdge[];
  let finalReqs: BusinessRequirementItem[];

  if (mode === "REPLACE") {
    finalNodes = importedNodes;
    finalEdges = importedEdges;
    finalReqs =
      importedReqs.length > 0
        ? importedReqs
        : [
            {
              id: "BR-01",
              code: "BR-01",
              title: "Imported Core Workflow Requirement",
              summary: "สร้างอัตโนมัติจากการ Import JSON AST",
              priority: "MUST",
              acceptanceCriteria: [
                "ตรวจสอบลำดับการทำงานของ State และ Transition ทั้งหมด",
              ],
              nodeIds: importedNodes.map((n) => n.id),
              edgeIds: importedEdges.map((e) => e.id),
            },
          ];
  } else {
    const nodeMap = new Map<string, StateNode>();
    for (const n of currentState.nodes) nodeMap.set(n.id, { ...n });
    for (const n of importedNodes) nodeMap.set(n.id, { ...n });
    finalNodes = Array.from(nodeMap.values());

    const edgeMap = new Map<string, StateEdge>();
    for (const e of currentState.edges) edgeMap.set(e.id, { ...e });
    for (const e of importedEdges) edgeMap.set(e.id, { ...e });
    finalEdges = Array.from(edgeMap.values());

    const reqMap = new Map<string, BusinessRequirementItem>();
    for (const r of currentState.requirements) reqMap.set(r.id, { ...r });
    for (const r of importedReqs) reqMap.set(r.id, { ...r });
    finalReqs = Array.from(reqMap.values());
  }

  const finalNodeIds = new Set(finalNodes.map((n) => n.id));
  for (const edge of finalEdges) {
    if (!finalNodeIds.has(edge.from) || !finalNodeIds.has(edge.to)) {
      return {
        valid: false,
        error: `Edge '${edge.id}' references missing node ('${edge.from}' -> '${edge.to}').`,
      };
    }
  }

  const projectObj =
    parsed.project && typeof parsed.project === "object"
      ? (parsed.project as Record<string, unknown>)
      : null;
  const projectTitle =
    projectObj && typeof projectObj.name === "string" && projectObj.name.trim()
      ? projectObj.name.trim()
      : undefined;

  let sowGovernance: StateFlowBundleV2["sowGovernance"] = undefined;
  if (
    parsed.sowGovernance &&
    typeof parsed.sowGovernance === "object" &&
    !Array.isArray(parsed.sowGovernance)
  ) {
    const rawGov = parsed.sowGovernance as Record<string, unknown>;
    const baseline =
      rawGov.baseline && typeof rawGov.baseline === "object"
        ? (rawGov.baseline as SowBaselineSnapshot)
        : null;
    const changeOrders = Array.isArray(rawGov.changeOrders)
      ? (rawGov.changeOrders as ChangeOrderDraftItem[])
      : [];
    sowGovernance = {
      baseline,
      changeOrders,
      ...(typeof rawGov.activeChangeOrderNumber === "string"
        ? { activeChangeOrderNumber: rawGov.activeChangeOrderNumber }
        : {}),
    };
  }

  return {
    valid: true,
    projectTitle,
    nodes: finalNodes,
    edges: finalEdges,
    requirements: finalReqs,
    sowGovernance,
    summary:
      mode === "REPLACE"
        ? `Imported and replaced graph (${finalNodes.length} states, ${finalEdges.length} edges, ${finalReqs.length} requirements)`
        : `Merged JSON into graph (${finalNodes.length} states, ${finalEdges.length} edges, ${finalReqs.length} requirements)`,
  };
}
