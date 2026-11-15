import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type {
  AiExecutionMode,
  AiRuntimeSource,
  BridgeCircuitState,
} from "@/app/lib/ai/bridgeRuntime";
import type {
  MobileWorkbenchTab,
  SavedWorkflowRecord,
} from "@/app/lib/stateflow/contracts";
import type { StateFlowDbHealthSnapshot } from "@/app/lib/stateflow/dbHealth";
import {
  exportStateFlowBundle,
  parseAndImportStateFlowBundle,
} from "../engine/bundleEngine";
import {
  generateMermaidStateDiagram,
  generatePlaywrightMbtSpec,
} from "../engine/codegenEngine";
import {
  applyWebhookCostOptimization,
  calculateComplexityMetrics,
  parseCompoundNaturalLanguageIntent,
  validateAndParseAstJson,
} from "../engine/complexityEngine";
import type {
  EnterpriseRole,
  QuotaEvaluation,
  QuotaStatus,
} from "../engine/rbacEngine";
import {
  buildChangeOrderDelta,
  computeSowDiff,
  createSowBaselineSnapshot,
} from "../engine/sowDiffEngine";
import type {
  BusinessRequirementItem,
  CanvasPanelVisibility,
  ChangeOrderDraftItem,
  ChangeOrderStatus,
  GraphSnapshot,
  McpToolName,
  OptimizationResult,
  RequirementFilterMode,
  RolePerspective,
  SimulationMode,
  SowBaselineSnapshot,
  StateEdge,
  StateFlowToastItem,
  StateNode,
  WorkflowPresetId,
} from "../engine/types";
import { PRESET_BUSINESS_REQUIREMENTS, WORKFLOW_PRESETS } from "./presets";

declare module "../engine/types" {
  interface ChangeOrderDraftItem {
    clientReviewToken?: string;
    clientReviewUrl?: string;
    clientSignatureName?: string;
    clientSignedAt?: string;
    commentCount?: number;
  }
}

export interface CustomStatePayload {
  name: string;
  fromId: string;
  toId: string;
  hasLoop: boolean;
}

interface StateFlowState {
  presetId: WorkflowPresetId;
  activeRole: RolePerspective;
  selectedNodeId: string;
  activeAddons: string[];
  baseNodes: StateNode[];
  baseEdges: StateEdge[];
  customNodes: StateNode[];
  customEdges: StateEdge[];
  isCustomAstOverride: boolean;
  undoSnapshot: GraphSnapshot | null;

  // EPIC-038 Project Grid Hub, Business Requirements & Focus Canvas state
  isProjectGridOpen: boolean;
  isBlankCanvasMode: boolean;
  customProjectTitle: string | null;
  requirements: BusinessRequirementItem[];
  selectedRequirementId: string;
  requirementFilterMode: RequirementFilterMode;
  panelVisibility: CanvasPanelVisibility;
  persistenceModeBadge: "postgresql" | "memory_fallback";
  dbHealth: StateFlowDbHealthSnapshot | null;
  isDbHealthChecking: boolean;
  workspaceQuota: QuotaEvaluation | null;
  toastNotifications: StateFlowToastItem[];
  clipboardFallbackText: string | null;

  // Simulation & UI state
  simMode: SimulationMode;
  simStepIndex: number;
  highlightedNodeId: string | null;
  highlightedEdgeIds: string[];
  aiIntentStatus: string | null;
  aiMode: AiExecutionMode;
  aiSourceBadge: AiRuntimeSource;
  aiCircuitState: BridgeCircuitState;
  aiLatencyMs: number | null;
  isAiExecuting: boolean;
  mcpLog: string;

  // EPIC-037 URL/API & Mobile Workbench state
  activeMobileTab: MobileWorkbenchTab;
  activeWorkflowId: string | null;
  savedWorkflows: SavedWorkflowRecord[];
  isWorkflowSyncing: boolean;
  workflowApiNote: string | null;

  // SOW Scope Governance & Change-Order state (EPIC-041 Phase 1)
  activeSowBaseline: SowBaselineSnapshot | null;
  changeOrders: ChangeOrderDraftItem[];
  isDiffHighlightEnabled: boolean;

  // Multi-Tenant Enterprise Governance & RBAC (EPIC-045 Phase 4 + EPIC-047 Session Auth)
  activeWorkspaceId: string;
  activeEnterpriseRole: EnterpriseRole;
  authSource: "guest_header" | "auth_session";
  authenticatedUserEmail: string | null;
  sessionOverridesHeaders: boolean;
  authEnforced: boolean;

  // Actions
  setWorkspaceId: (workspaceId: string) => void;
  setEnterpriseRole: (role: EnterpriseRole) => void;
  syncSessionGovernance: () => Promise<void>;
  setPreset: (presetId: WorkflowPresetId) => void;
  setRole: (role: RolePerspective) => void;
  setMobileTab: (tab: MobileWorkbenchTab) => void;
  setAiMode: (mode: AiExecutionMode) => void;
  setProjectGridOpen: (open: boolean) => void;
  setSelectedRequirement: (reqId: string) => void;
  setRequirementFilterMode: (mode: RequirementFilterMode) => void;
  toggleCanvasPanel: (panel: keyof CanvasPanelVisibility | "focus_all") => void;
  startBlankCanvas: (projectTitle?: string) => void;
  lockSowBaseline: (name?: string) => void;
  unlockSowBaseline: () => void;
  toggleDiffHighlight: () => void;
  createChangeOrderDraft: (justification: string) => {
    ok: boolean;
    changeOrder?: ChangeOrderDraftItem;
    error?: string;
  };
  publishChangeOrderForReview: (
    coId: string,
    optionalPin?: string,
  ) => Promise<{
    ok: boolean;
    reviewToken?: string;
    reviewUrl?: string;
    error?: string;
  }>;
  syncChangeOrderStatus: (
    coId: string,
  ) => Promise<{ ok: boolean; status?: string; error?: string }>;
  promoteApprovedChangeOrderToBaseline: (coId: string) => {
    ok: boolean;
    newBaselineVersion?: number;
    baseline?: SowBaselineSnapshot;
    error?: string;
  };
  upsertBusinessRequirement: (item: BusinessRequirementItem) => void;
  deleteBusinessRequirement: (reqId: string) => void;
  upsertNodeDirect: (node: StateNode, linkedRequirementIds?: string[]) => void;
  deleteNodeDirect: (nodeId: string) => { ok: boolean; error?: string };
  upsertEdgeDirect: (
    edge: StateEdge,
    linkedRequirementIds?: string[],
  ) => { ok: boolean; error?: string };
  deleteEdgeDirect: (edgeId: string) => void;
  exportJsonBundleString: (
    scope: "FULL_PROJECT" | "REQUIREMENT_SLICE",
  ) => string;
  importJsonBundle: (
    rawJson: string,
    mode: "REPLACE" | "MERGE",
  ) => { valid: boolean; error?: string; summary?: string };
  pushToast: (toast: Omit<StateFlowToastItem, "id" | "createdAt">) => void;
  dismissToast: (id: string) => void;
  setClipboardFallbackText: (text: string | null) => void;
  loadWorkflowsFromApi: () => Promise<SavedWorkflowRecord[]>;
  fetchDbHealth: () => Promise<StateFlowDbHealthSnapshot | null>;
  syncQuotaHeaders: (headers: Headers) => void;
  setWorkspaceQuota: (quota: QuotaEvaluation | null) => void;
  saveWorkflowSnapshotToApi: (
    title?: string,
  ) => Promise<{ ok: boolean; workflow?: SavedWorkflowRecord; error?: string }>;
  loadWorkflowById: (
    workflowId: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  selectNode: (nodeId: string) => void;
  moveNode: (nodeId: string, x: number, y: number) => void;
  toggleAddon: (addonId: string) => void;
  addCustomState: (payload: CustomStatePayload) => void;
  executeAiIntention: (promptText: string) => { ok: boolean; summary: string };
  executeAiIntentionBridge: (promptText: string) => Promise<{
    ok: boolean;
    source: AiRuntimeSource;
    summary: string;
  }>;
  applyJsonAst: (rawJson: string) => { valid: boolean; error?: string };
  optimizeGraphCost: () => OptimizationResult;
  undoLastGraphChange: () => boolean;
  startSimulation: (mode: Exclude<SimulationMode, null>) => void;
  stepSimulation: () => void;
  stopSimulation: () => void;
  runMcpToolWithParams: (
    toolName: McpToolName,
    rawArgsJson?: string,
  ) => { ok: boolean; log: string; generatedCode?: string };
  triggerMcpTool: (toolName: McpToolName) => void;
  resetWorkflow: () => void;
}

export function composeGraph(state: {
  presetId: WorkflowPresetId;
  activeAddons: string[];
  baseNodes: StateNode[];
  baseEdges: StateEdge[];
  customNodes: StateNode[];
  customEdges: StateEdge[];
}): { nodes: StateNode[]; edges: StateEdge[] } {
  const preset = WORKFLOW_PRESETS[state.presetId];
  const nodes: StateNode[] = state.baseNodes.map((n) => ({ ...n }));
  const edges: StateEdge[] = state.baseEdges.map((e) => ({ ...e }));

  const existingNodeIds = new Set(nodes.map((n) => n.id));
  const existingEdgeIds = new Set(edges.map((e) => e.id));

  for (const addonId of state.activeAddons) {
    const addon = preset.addons.find((a) => a.id === addonId);
    if (!addon) continue;

    for (const node of addon.nodesToAdd) {
      if (!existingNodeIds.has(node.id)) {
        nodes.push({ ...node });
        existingNodeIds.add(node.id);
      }
    }
    for (const edge of addon.edgesToAdd) {
      if (!existingEdgeIds.has(edge.id)) {
        edges.push({ ...edge });
        existingEdgeIds.add(edge.id);
      }
    }
  }

  for (const cn of state.customNodes) {
    if (!existingNodeIds.has(cn.id)) {
      nodes.push({ ...cn });
      existingNodeIds.add(cn.id);
    }
  }
  for (const ce of state.customEdges) {
    if (!existingEdgeIds.has(ce.id)) {
      edges.push({ ...ce });
      existingEdgeIds.add(ce.id);
    }
  }

  return { nodes, edges };
}

function captureSnapshot(state: StateFlowState): GraphSnapshot {
  return {
    baseNodes: state.baseNodes.map((n) => ({ ...n })),
    baseEdges: state.baseEdges.map((e) => ({ ...e })),
    activeAddons: [...state.activeAddons],
    customNodes: state.customNodes.map((n) => ({ ...n })),
    customEdges: state.customEdges.map((e) => ({ ...e })),
    selectedNodeId: state.selectedNodeId,
  };
}

function getInitialSlice(presetId: WorkflowPresetId) {
  const preset = WORKFLOW_PRESETS[presetId];
  const presetReqs =
    preset.businessRequirements ?? PRESET_BUSINESS_REQUIREMENTS[presetId] ?? [];
  return {
    presetId,
    isBlankCanvasMode: false,
    customProjectTitle: null as string | null,
    requirements: presetReqs.map((r) => ({
      ...r,
      acceptanceCriteria: [...r.acceptanceCriteria],
      nodeIds: [...r.nodeIds],
      edgeIds: [...r.edgeIds],
    })),
    selectedRequirementId: "ALL",
    selectedNodeId: preset.baseNodes[1]?.id || preset.baseNodes[0].id,
    activeAddons: [] as string[],
    baseNodes: preset.baseNodes.map((n) => ({ ...n })),
    baseEdges: preset.baseEdges.map((e) => ({ ...e })),
    customNodes: [] as StateNode[],
    customEdges: [] as StateEdge[],
    isCustomAstOverride: false,
    undoSnapshot: null as GraphSnapshot | null,
    simMode: null as SimulationMode,
    simStepIndex: 0,
    highlightedNodeId: null as string | null,
    highlightedEdgeIds: [] as string[],
    aiIntentStatus: null as string | null,
    aiSourceBadge: "IDLE" as AiRuntimeSource,
    aiCircuitState: "CLOSED" as BridgeCircuitState,
    aiLatencyMs: null as number | null,
    isAiExecuting: false,
    activeSowBaseline: null as SowBaselineSnapshot | null,
    changeOrders: [] as ChangeOrderDraftItem[],
    isDiffHighlightEnabled: true,
  };
}

export const useStateFlowStore = create<StateFlowState>()(
  persist(
    (set, get) => ({
      ...getInitialSlice("ecommerce"),
      isProjectGridOpen: true,
      requirementFilterMode: "dim",
      panelVisibility: {
        leftSidebar: false,
        requirementBar: true,
        rightSidebar: false,
      },
      persistenceModeBadge: "memory_fallback",
      dbHealth: null,
      isDbHealthChecking: false,
      workspaceQuota: null,
      toastNotifications: [],
      clipboardFallbackText: null,
      activeRole: "client",
      aiMode: "AUTO",
      mcpLog: "// รอรับคำสั่งและสเปกจาก Engineer Orchestrator ผ่าน MCP Protocol...",
      activeMobileTab: "diagram",
      activeWorkflowId: null,
      savedWorkflows: [],
      isWorkflowSyncing: false,
      workflowApiNote: null,
      activeWorkspaceId: "default-workspace",
      activeEnterpriseRole: "ADMIN",
      authSource: "guest_header",
      authenticatedUserEmail: null,
      sessionOverridesHeaders: false,
      authEnforced: false,

      setWorkspaceId: (workspaceId) => {
        set({ activeWorkspaceId: workspaceId, savedWorkflows: [] });
        void get().syncSessionGovernance();
        void get().loadWorkflowsFromApi();
      },

      setEnterpriseRole: (activeEnterpriseRole) => {
        if (get().sessionOverridesHeaders) {
          get().pushToast({
            tone: "info",
            title: "Session Role Active",
            detail:
              "Persona preview switching is disabled while signed in with a verified Auth.js session.",
          });
          return;
        }
        set({ activeEnterpriseRole });
      },

      syncSessionGovernance: async () => {
        const current = get();
        try {
          const response = await fetch(
            `/api/stateflow/workspaces?workspaceId=${encodeURIComponent(current.activeWorkspaceId)}`,
            {
              method: "GET",
              headers: {
                "x-workspace-id": current.activeWorkspaceId,
                "x-actor-role": current.activeEnterpriseRole,
              },
              cache: "no-store",
            },
          );
          if (response.status === 401) {
            set({
              authEnforced: true,
              authenticatedUserEmail: null,
              sessionOverridesHeaders: false,
              authSource: "guest_header",
            });
            return;
          }
          if (!response.ok) return;
          const payload = (await response.json()) as {
            quota?: QuotaEvaluation;
            actor?: {
              email?: string | null;
              role?: EnterpriseRole;
              authSource?: "auth_session" | "guest_header";
              enforceAuth?: boolean;
              sessionOverridesHeaders?: boolean;
            };
          };
          if (payload.quota) {
            set({ workspaceQuota: payload.quota });
          }
          const actor = payload.actor;
          if (!actor) return;
          const sessionOverridesHeaders = Boolean(
            actor.sessionOverridesHeaders,
          );
          set({
            authSource: actor.authSource ?? "guest_header",
            authenticatedUserEmail: actor.email ?? null,
            sessionOverridesHeaders,
            authEnforced: Boolean(actor.enforceAuth),
            ...(sessionOverridesHeaders && actor.role
              ? { activeEnterpriseRole: actor.role }
              : {}),
          });
        } catch {
          // DDIA fail-open: preserve local guest studio state when API is unreachable.
        }
      },

      setWorkspaceQuota: (workspaceQuota) => set({ workspaceQuota }),

      syncQuotaHeaders: (headers) => {
        const limitRaw = headers.get("x-stateflow-quota-limit");
        const usedRaw = headers.get("x-stateflow-quota-used");
        const remainingRaw = headers.get("x-stateflow-quota-remaining");
        const percentRaw = headers.get("x-stateflow-quota-percent");
        const statusRaw = headers.get("x-stateflow-quota-status");
        if (!limitRaw || !usedRaw) return;
        const quotaPoints = Number(limitRaw);
        const usedPoints = Number(usedRaw);
        const remainingPoints = Number(
          remainingRaw ?? Math.max(0, quotaPoints - usedPoints),
        );
        const utilizationPercent = Number(
          percentRaw ??
            Math.min(
              100,
              Math.round((usedPoints / Math.max(1, quotaPoints)) * 100),
            ),
        );
        if (!Number.isFinite(quotaPoints) || !Number.isFinite(usedPoints)) {
          return;
        }
        const status: QuotaStatus =
          statusRaw === "exceeded" ||
          statusRaw === "soft_warning" ||
          statusRaw === "ok"
            ? statusRaw
            : usedPoints > quotaPoints
              ? "exceeded"
              : utilizationPercent >= 80
                ? "soft_warning"
                : "ok";
        const prevStatus = get().workspaceQuota?.status;
        set({
          workspaceQuota: {
            quotaPoints,
            usedPoints,
            projectedPoints: usedPoints,
            remainingPoints,
            utilizationPercent,
            exceedsQuota: status === "exceeded",
            softWarning: status === "soft_warning",
            status,
          },
        });
        if (status === "soft_warning" && prevStatus !== "soft_warning") {
          get().pushToast({
            tone: "warning",
            title: "Workspace Quota Nearing Ceiling",
            detail: `Utilization reached ${utilizationPercent}% (${remainingPoints} pts left).`,
          });
        }
      },

      pushToast: (toast) => {
        const nextItem: StateFlowToastItem = {
          ...toast,
          id: `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          createdAt: Date.now(),
        };
        set((s) => ({
          toastNotifications: [nextItem, ...s.toastNotifications].slice(0, 3),
        }));
      },

      dismissToast: (id) =>
        set((s) => ({
          toastNotifications: s.toastNotifications.filter((t) => t.id !== id),
        })),

      setClipboardFallbackText: (clipboardFallbackText) =>
        set({ clipboardFallbackText }),

      setProjectGridOpen: (isProjectGridOpen) => set({ isProjectGridOpen }),

      setSelectedRequirement: (selectedRequirementId) => {
        const current = get();
        if (selectedRequirementId === "ALL") {
          set({
            selectedRequirementId: "ALL",
            highlightedNodeId: null,
            highlightedEdgeIds: [],
          });
          return;
        }
        const found = current.requirements.find(
          (r) => r.id === selectedRequirementId,
        );
        set({
          selectedRequirementId,
          ...(found && found.nodeIds[0]
            ? { selectedNodeId: found.nodeIds[0] }
            : {}),
        });
      },

      setRequirementFilterMode: (requirementFilterMode) =>
        set({ requirementFilterMode }),

      toggleCanvasPanel: (panel) =>
        set((s) => {
          if (panel === "focus_all") {
            const anyVisible =
              s.panelVisibility.leftSidebar ||
              s.panelVisibility.requirementBar ||
              s.panelVisibility.rightSidebar;
            return {
              panelVisibility: anyVisible
                ? {
                    leftSidebar: false,
                    requirementBar: false,
                    rightSidebar: false,
                  }
                : {
                    leftSidebar: false,
                    requirementBar: true,
                    rightSidebar: false,
                  },
            };
          }
          return {
            panelVisibility: {
              ...s.panelVisibility,
              [panel]: !s.panelVisibility[panel],
            },
          };
        }),

      startBlankCanvas: (projectTitle) => {
        const title = projectTitle?.trim() || "Custom Blank State Diagram";
        const blankNodes: StateNode[] = [
          {
            id: "start_node",
            label: "1. Start State",
            sub: "จุดเริ่มต้นของระบบ",
            x: 240,
            y: 300,
            traffic: "100%",
          },
          {
            id: "end_node",
            label: "2. Completed State",
            sub: "สถานะสำเร็จ (End State)",
            x: 720,
            y: 300,
            traffic: "100%",
          },
        ];
        const blankEdges: StateEdge[] = [
          {
            id: "edge_init",
            from: "start_node",
            to: "end_node",
            label: "ดำเนินการสำเร็จ",
            type: "forward",
            prob: "100%",
          },
        ];
        const blankReqs: BusinessRequirementItem[] = [
          {
            id: "BR-01",
            code: "BR-01",
            title: "Core Happy Path Workflow",
            summary:
              "ความต้องการพื้นฐานเริ่มต้น สามารถแก้ไข เพิ่ม State หรือ Import JSON ทับได้ทันที",
            priority: "MUST",
            acceptanceCriteria: [
              "ระบบเปลี่ยนสถานะจาก Start State ไปยัง Completed State ได้ถูกต้อง",
            ],
            nodeIds: ["start_node", "end_node"],
            edgeIds: ["edge_init"],
          },
        ];
        set({
          ...getInitialSlice("ecommerce"),
          isBlankCanvasMode: true,
          customProjectTitle: title,
          baseNodes: blankNodes,
          baseEdges: blankEdges,
          requirements: blankReqs,
          selectedRequirementId: "ALL",
          selectedNodeId: "start_node",
          isCustomAstOverride: true,
          activeWorkflowId: null,
          mcpLog: `// เปิด Blank Canvas (${title}) พร้อมสำหรับการวาดใหม่หรือ Import JSON`,
        });
      },

      upsertBusinessRequirement: (item) =>
        set((s) => {
          const exists = s.requirements.some((r) => r.id === item.id);
          const next = exists
            ? s.requirements.map((r) => (r.id === item.id ? { ...item } : r))
            : [...s.requirements, { ...item }];
          return { requirements: next };
        }),

      deleteBusinessRequirement: (reqId) =>
        set((s) => ({
          requirements: s.requirements.filter((r) => r.id !== reqId),
          selectedRequirementId:
            s.selectedRequirementId === reqId ? "ALL" : s.selectedRequirementId,
        })),

      upsertNodeDirect: (node, linkedRequirementIds) =>
        set((s) => {
          const snapshot = captureSnapshot(s);
          const { nodes, edges } = composeGraph(s);
          const exists = nodes.some((n) => n.id === node.id);
          const nextNodes = exists
            ? nodes.map((n) => (n.id === node.id ? { ...node } : n))
            : [...nodes, { ...node }];

          const nextReqs = linkedRequirementIds
            ? s.requirements.map((r) => {
                const shouldLink = linkedRequirementIds.includes(r.id);
                const hasNode = r.nodeIds.includes(node.id);
                if (shouldLink && !hasNode) {
                  return { ...r, nodeIds: [...r.nodeIds, node.id] };
                }
                if (!shouldLink && hasNode) {
                  return {
                    ...r,
                    nodeIds: r.nodeIds.filter((id) => id !== node.id),
                  };
                }
                return r;
              })
            : s.requirements;

          return {
            undoSnapshot: snapshot,
            baseNodes: nextNodes,
            baseEdges: edges,
            activeAddons: [],
            customNodes: [],
            customEdges: [],
            isCustomAstOverride: true,
            selectedNodeId: node.id,
            requirements: nextReqs,
          };
        }),

      deleteNodeDirect: (nodeId) => {
        const s = get();
        const { nodes, edges } = composeGraph(s);
        if (nodes.length <= 1) {
          return {
            ok: false,
            error: "ต้องเหลืออย่างน้อย 1 State ในระบบ",
          };
        }
        const snapshot = captureSnapshot(s);
        const nextNodes = nodes.filter((n) => n.id !== nodeId);
        const nextEdges = edges.filter(
          (e) => e.from !== nodeId && e.to !== nodeId,
        );
        const nextReqs = s.requirements.map((r) => ({
          ...r,
          nodeIds: r.nodeIds.filter((id) => id !== nodeId),
        }));
        set({
          undoSnapshot: snapshot,
          baseNodes: nextNodes,
          baseEdges: nextEdges,
          activeAddons: [],
          customNodes: [],
          customEdges: [],
          isCustomAstOverride: true,
          selectedNodeId: nextNodes[0].id,
          requirements: nextReqs,
        });
        return { ok: true };
      },

      upsertEdgeDirect: (edge, linkedRequirementIds) => {
        const s = get();
        const { nodes, edges } = composeGraph(s);
        const nodeIds = new Set(nodes.map((n) => n.id));
        if (!nodeIds.has(edge.from) || !nodeIds.has(edge.to)) {
          return {
            ok: false,
            error: "ต้นทางหรือปลายทางของเส้นเชื่อมไม่มีอยู่ในกราฟ",
          };
        }
        const snapshot = captureSnapshot(s);
        const exists = edges.some((e) => e.id === edge.id);
        const nextEdges = exists
          ? edges.map((e) => (e.id === edge.id ? { ...edge } : e))
          : [...edges, { ...edge }];

        const nextReqs = linkedRequirementIds
          ? s.requirements.map((r) => {
              const shouldLink = linkedRequirementIds.includes(r.id);
              const hasEdge = r.edgeIds.includes(edge.id);
              if (shouldLink && !hasEdge) {
                return {
                  ...r,
                  edgeIds: [...r.edgeIds, edge.id],
                  nodeIds: Array.from(
                    new Set([...r.nodeIds, edge.from, edge.to]),
                  ),
                };
              }
              if (!shouldLink && hasEdge) {
                return {
                  ...r,
                  edgeIds: r.edgeIds.filter((id) => id !== edge.id),
                };
              }
              return r;
            })
          : s.requirements;

        set({
          undoSnapshot: snapshot,
          baseNodes: nodes,
          baseEdges: nextEdges,
          activeAddons: [],
          customNodes: [],
          customEdges: [],
          isCustomAstOverride: true,
          requirements: nextReqs,
        });
        return { ok: true };
      },

      deleteEdgeDirect: (edgeId) =>
        set((s) => {
          const snapshot = captureSnapshot(s);
          const { nodes, edges } = composeGraph(s);
          const nextEdges = edges.filter((e) => e.id !== edgeId);
          const nextReqs = s.requirements.map((r) => ({
            ...r,
            edgeIds: r.edgeIds.filter((id) => id !== edgeId),
          }));
          return {
            undoSnapshot: snapshot,
            baseNodes: nodes,
            baseEdges: nextEdges,
            activeAddons: [],
            customNodes: [],
            customEdges: [],
            isCustomAstOverride: true,
            requirements: nextReqs,
          };
        }),

      exportJsonBundleString: (scope) => {
        const s = get();
        const preset = WORKFLOW_PRESETS[s.presetId];
        const { nodes, edges } = composeGraph(s);
        const bundle = exportStateFlowBundle({
          presetId: s.presetId,
          projectTitle: s.customProjectTitle || preset.name,
          projectSubtitle: preset.subtitle,
          workflowSlug: s.isBlankCanvasMode
            ? "custom_blank_workflow"
            : preset.workflowSlug,
          quotaLimit: preset.quotaLimit,
          baseCost: preset.baseCost,
          basePoints: preset.basePoints,
          nodes,
          edges,
          requirements: s.requirements,
          scope,
          selectedRequirementId: s.selectedRequirementId,
          sowGovernance:
            s.activeSowBaseline || s.changeOrders.length > 0
              ? {
                  baseline: s.activeSowBaseline,
                  changeOrders: s.changeOrders,
                }
              : undefined,
        });
        return JSON.stringify(bundle, null, 2);
      },

      importJsonBundle: (rawJson, mode) => {
        const s = get();
        const { nodes, edges } = composeGraph(s);
        const res = parseAndImportStateFlowBundle(
          rawJson,
          { nodes, edges, requirements: s.requirements },
          mode,
        );
        if (!res.valid || !res.nodes || !res.edges || !res.requirements) {
          get().pushToast({
            tone: "error",
            title: "Import JSON ไม่สำเร็จ",
            detail: res.error || "โครงสร้าง JSON ไม่ถูกต้อง",
          });
          return { valid: false, error: res.error };
        }
        const snapshot = captureSnapshot(s);
        set({
          undoSnapshot: snapshot,
          baseNodes: res.nodes,
          baseEdges: res.edges,
          requirements: res.requirements,
          selectedRequirementId: "ALL",
          selectedNodeId: res.nodes[0].id,
          activeAddons: [],
          customNodes: [],
          customEdges: [],
          isCustomAstOverride: true,
          ...(res.projectTitle ? { customProjectTitle: res.projectTitle } : {}),
          ...(res.sowGovernance
            ? {
                activeSowBaseline: res.sowGovernance.baseline ?? null,
                changeOrders: res.sowGovernance.changeOrders ?? [],
                isDiffHighlightEnabled: Boolean(res.sowGovernance.baseline),
              }
            : {}),
        });
        get().pushToast({
          tone: "success",
          title:
            mode === "REPLACE"
              ? "Import แทนที่กราฟสำเร็จ"
              : "Merge JSON เข้ากราฟสำเร็จ",
          detail: res.summary,
        });
        return { valid: true, summary: res.summary };
      },

      setPreset: (presetId) => {
        set({
          ...getInitialSlice(presetId),
          activeWorkflowId: null,
          workflowApiNote: null,
          mcpLog:
            "// สลับ Preset เรียบร้อย: รอรับ Spec จาก Engineer Orchestrator...",
        });
      },

      setRole: (activeRole) => set({ activeRole }),

      setMobileTab: (activeMobileTab) => set({ activeMobileTab }),

      loadWorkflowsFromApi: async () => {
        const currentTenant = get();
        set({ isWorkflowSyncing: true });
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8_000);
        try {
          const response = await fetch(
            `/api/stateflow/workflows?limit=20&workspaceId=${encodeURIComponent(currentTenant.activeWorkspaceId)}`,
            {
              method: "GET",
              headers: {
                "x-workspace-id": currentTenant.activeWorkspaceId,
                "x-actor-role": currentTenant.activeEnterpriseRole,
              },
              cache: "no-store",
              signal: controller.signal,
            },
          );
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }
          const storageHeader = response.headers.get("x-stateflow-storage");
          const persistenceModeBadge =
            storageHeader === "prisma_postgres" ||
            storageHeader === "postgresql"
              ? "postgresql"
              : "memory_fallback";
          const payload = (await response.json()) as {
            items?: SavedWorkflowRecord[];
          };
          const items = Array.isArray(payload.items) ? payload.items : [];
          set({ savedWorkflows: items, persistenceModeBadge });
          return items;
        } catch (err) {
          set({
            workflowApiNote:
              err instanceof Error ? err.message : "Failed to load workflows",
            persistenceModeBadge: "memory_fallback",
          });
          return get().savedWorkflows;
        } finally {
          clearTimeout(timer);
          set({ isWorkflowSyncing: false });
        }
      },

      fetchDbHealth: async () => {
        set({ isDbHealthChecking: true });
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5_000);
        try {
          const response = await fetch("/api/stateflow/health", {
            method: "GET",
            cache: "no-store",
            signal: controller.signal,
          });
          const payload = (await response.json()) as StateFlowDbHealthSnapshot;
          set({
            dbHealth: payload,
            persistenceModeBadge:
              payload.storageMode === "prisma_postgres"
                ? "postgresql"
                : "memory_fallback",
          });
          return payload;
        } catch {
          return get().dbHealth;
        } finally {
          clearTimeout(timer);
          set({ isDbHealthChecking: false });
        }
      },

      saveWorkflowSnapshotToApi: async (title) => {
        const current = get();
        const { nodes, edges } = composeGraph(current);
        const preset = WORKFLOW_PRESETS[current.presetId];
        const snapshotTitle =
          title?.trim() ||
          `${current.customProjectTitle || preset.name} (${nodes.length} states)`;
        set({ isWorkflowSyncing: true, workflowApiNote: null });
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8_000);
        try {
          const response = await fetch("/api/stateflow/workflows", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Idempotency-Key": `${current.presetId}-${nodes.length}-${edges.length}-${Date.now()}`,
              "x-workspace-id": current.activeWorkspaceId,
              "x-actor-role": current.activeEnterpriseRole,
            },
            body: JSON.stringify({
              workspaceId: current.activeWorkspaceId,
              title: snapshotTitle,
              description: `Saved snapshot from ${preset.workflowSlug}`,
              presetId: current.presetId,
              tags: ["snapshot", current.presetId],
              activeAddons: current.activeAddons,
              nodes,
              edges,
              businessRequirements: current.requirements,
            }),
            signal: controller.signal,
          });
          get().syncQuotaHeaders(response.headers);
          if (!response.ok) {
            const problem = (await response.json()) as { detail?: string };
            throw new Error(problem.detail ?? `HTTP ${response.status}`);
          }
          const storageHeader = response.headers.get("x-stateflow-storage");
          const persistenceMode =
            storageHeader === "prisma_postgres" ||
            storageHeader === "postgresql"
              ? "postgresql"
              : "memory_fallback";
          const result = (await response.json()) as {
            workflow: SavedWorkflowRecord;
          };
          set((s) => ({
            activeWorkflowId: result.workflow.id,
            persistenceModeBadge: persistenceMode,
            savedWorkflows: [
              result.workflow,
              ...s.savedWorkflows.filter((w) => w.id !== result.workflow.id),
            ],
            workflowApiNote: `Saved snapshot ${result.workflow.id}`,
          }));
          get().pushToast({
            tone: "success",
            title: "บันทึก Workflow Snapshot สำเร็จ",
            detail: `${result.workflow.title} (${persistenceMode === "postgresql" ? "PostgreSQL" : "Mock Memory Fallback"})`,
            persistenceMode,
          });
          return { ok: true, workflow: result.workflow };
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : "Failed to save snapshot";
          set({ workflowApiNote: msg });
          get().pushToast({
            tone: "error",
            title: "บันทึก Snapshot ไม่สำเร็จ (Local State ยังอยู่ครบ)",
            detail: msg,
            retryActionLabel: "Retry Save",
          });
          return { ok: false, error: msg };
        } finally {
          clearTimeout(timer);
          set({ isWorkflowSyncing: false });
        }
      },

      loadWorkflowById: async (workflowId) => {
        const currentTenant = get();
        set({ isWorkflowSyncing: true, workflowApiNote: null });
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8_000);
        try {
          const response = await fetch(
            `/api/stateflow/workflows/${encodeURIComponent(workflowId)}`,
            {
              method: "GET",
              headers: {
                "x-workspace-id": currentTenant.activeWorkspaceId,
                "x-actor-role": currentTenant.activeEnterpriseRole,
              },
              cache: "no-store",
              signal: controller.signal,
            },
          );
          get().syncQuotaHeaders(response.headers);
          if (!response.ok) {
            const problem = (await response.json()) as { detail?: string };
            throw new Error(problem.detail ?? `HTTP ${response.status}`);
          }
          const result = (await response.json()) as {
            workflow: SavedWorkflowRecord;
          };
          const wf = result.workflow;
          const initialSlice = getInitialSlice(wf.presetId);
          set({
            ...initialSlice,
            baseNodes: wf.nodes.map((n) => ({ ...n })),
            baseEdges: wf.edges.map((e) => ({ ...e })),
            activeAddons: [...wf.activeAddons],
            requirements: Array.isArray(wf.businessRequirements)
              ? wf.businessRequirements.map((req) => ({
                  ...req,
                  acceptanceCriteria: [...(req.acceptanceCriteria ?? [])],
                  nodeIds: [...(req.nodeIds ?? [])],
                  edgeIds: [...(req.edgeIds ?? [])],
                }))
              : initialSlice.requirements,
            customProjectTitle: wf.title,
            isCustomAstOverride: true,
            activeWorkflowId: wf.id,
            workflowApiNote: `Loaded ${wf.title}`,
          });
          return { ok: true };
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : "Failed to load workflow";
          set({ workflowApiNote: msg });
          return { ok: false, error: msg };
        } finally {
          clearTimeout(timer);
          set({ isWorkflowSyncing: false });
        }
      },

      setAiMode: (aiMode) =>
        set({
          aiMode,
          aiSourceBadge: aiMode === "LOCAL_ONLY" ? "LOCAL_ONLY" : "IDLE",
        }),

      selectNode: (selectedNodeId) => set({ selectedNodeId }),

      moveNode: (nodeId, rawX, rawY) => {
        const x = Math.max(80, Math.min(920, Math.round(rawX)));
        const y = Math.max(50, Math.min(560, Math.round(rawY)));

        set((state) => ({
          baseNodes: state.baseNodes.map((n) =>
            n.id === nodeId ? { ...n, x, y } : n,
          ),
          customNodes: state.customNodes.map((n) =>
            n.id === nodeId ? { ...n, x, y } : n,
          ),
        }));
      },

      toggleAddon: (addonId) => {
        set((state) => {
          const exists = state.activeAddons.includes(addonId);
          const nextAddons = exists
            ? state.activeAddons.filter((id) => id !== addonId)
            : [...state.activeAddons, addonId];

          return {
            activeAddons: nextAddons,
            simMode: null,
            simStepIndex: 0,
            highlightedNodeId: null,
            highlightedEdgeIds: [],
          };
        });
      },

      addCustomState: ({ name, fromId, toId, hasLoop }) => {
        const state = get();
        const cleanName = name.trim() || "Custom_State";
        const newId = `custom_${state.customNodes.length + 1}_${Date.now().toString().slice(-4)}`;
        const ts = Date.now();
        const anchorStart = state.baseNodes[0]?.id || fromId;

        const newNode: StateNode = {
          id: newId,
          label: cleanName,
          sub: "Custom Add-on",
          x: 460 + ((state.customNodes.length * 55) % 240),
          y: 120 + ((state.customNodes.length * 45) % 180),
          traffic: "11%",
          isAddon: true,
        };

        const newEdges: StateEdge[] = [
          {
            id: `ce_${ts}_1`,
            from: fromId,
            to: newId,
            label: "เข้าเงื่อนไขพิเศษ",
            type: "forward",
            prob: "11%",
          },
          {
            id: `ce_${ts}_2`,
            from: newId,
            to: toId,
            label: "อนุมัติผ่าน",
            type: "forward",
            prob: "80%",
          },
        ];

        if (hasLoop) {
          newEdges.push(
            {
              id: `ce_${ts}_3`,
              from: newId,
              to: newId,
              label: "รอตรวจสอบซ้ำ",
              type: "loop",
              prob: "15%",
            },
            {
              id: `ce_${ts}_4`,
              from: newId,
              to: anchorStart,
              label: "ไม่อนุมัติ (รีเซ็ต)",
              type: "fallback",
              prob: "5%",
            },
          );
        }

        set({
          undoSnapshot: captureSnapshot(state),
          customNodes: [...state.customNodes, newNode],
          customEdges: [...state.customEdges, ...newEdges],
          selectedNodeId: newId,
          simMode: null,
          highlightedNodeId: null,
          highlightedEdgeIds: [],
        });
      },

      executeAiIntention: (promptText) => {
        const state = get();
        const { nodes } = composeGraph(state);
        const text =
          promptText.trim() ||
          WORKFLOW_PRESETS[state.presetId].samplePrompts[0]?.prompt ||
          "แทรกขั้นตอนตรวจสอบเพิ่มเติม";

        const parsed = parseCompoundNaturalLanguageIntent(
          text,
          nodes,
          state.customNodes.length,
        );

        set({
          undoSnapshot: captureSnapshot(state),
          customNodes: [...state.customNodes, ...parsed.nodes],
          customEdges: [...state.customEdges, ...parsed.edges],
          selectedNodeId:
            parsed.nodes[parsed.nodes.length - 1]?.id || state.selectedNodeId,
          aiIntentStatus: parsed.summary,
          aiSourceBadge:
            state.aiMode === "LOCAL_ONLY" ? "LOCAL_ONLY" : "LOCAL_FALLBACK",
          aiLatencyMs: 0,
          simMode: null,
          highlightedNodeId: null,
          highlightedEdgeIds: [],
        });

        return { ok: true, summary: parsed.summary };
      },

      executeAiIntentionBridge: async (promptText) => {
        const state = get();
        const text =
          promptText.trim() ||
          WORKFLOW_PRESETS[state.presetId].samplePrompts[0]?.prompt ||
          "แทรกขั้นตอนตรวจสอบเพิ่มเติม";

        if (state.aiMode === "LOCAL_ONLY") {
          const localRes = get().executeAiIntention(text);
          set({
            aiSourceBadge: "LOCAL_ONLY",
            aiLatencyMs: 0,
            isAiExecuting: false,
          });
          return {
            ok: localRes.ok,
            source: "LOCAL_ONLY",
            summary: localRes.summary,
          };
        }

        const { nodes, edges } = composeGraph(state);
        set({ isAiExecuting: true });

        const controller = new AbortController();
        const clientTimer = setTimeout(() => controller.abort(), 8_000);

        try {
          const res = await fetch("/api/stateflow/intent", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-workspace-id": state.activeWorkspaceId,
              "x-actor-role": state.activeEnterpriseRole,
            },
            signal: controller.signal,
            body: JSON.stringify({
              prompt: text,
              presetId: state.presetId,
              nodes: nodes.map((n) => ({
                id: n.id,
                label: n.label,
                sub: n.sub,
                x: n.x,
                y: n.y,
              })),
              edges: edges.map((e) => ({
                id: e.id,
                from: e.from,
                to: e.to,
                label: e.label,
                type: e.type,
              })),
            }),
          });

          get().syncQuotaHeaders(res.headers);
          if (res.status === 429) {
            const problem = (await res.json().catch(() => ({}))) as {
              detail?: string;
            };
            get().pushToast({
              tone: "error",
              title: "Workspace Quota Exceeded",
              detail:
                problem.detail ??
                "Upgrade workspace plan or reset usage cycle to run live AI synthesis.",
            });
          }
          const data = (await res.json()) as {
            ok?: boolean;
            source?: string;
            reason?: string;
            circuitState?: BridgeCircuitState;
            latencyMs?: number;
            patch?: {
              addNodes: Array<{
                id: string;
                label: string;
                sub: string;
                x: number;
                y: number;
                traffic: string;
              }>;
              addEdges: Array<{
                id: string;
                from: string;
                to: string;
                label: string;
                type: StateEdge["type"];
                prob: string;
              }>;
              explanation: string;
            };
          };

          if (
            res.ok &&
            data.ok &&
            data.patch &&
            data.patch.addNodes.length > 0
          ) {
            const stamp = Date.now().toString().slice(-4);
            const existingIds = new Set(nodes.map((n) => n.id));
            const idRemap = new Map<string, string>();

            const newNodes: StateNode[] = data.patch.addNodes.map((n, idx) => {
              const safeId = existingIds.has(n.id)
                ? `${n.id}_${stamp}_${idx}`
                : n.id;
              idRemap.set(n.id, safeId);
              existingIds.add(safeId);
              return {
                id: safeId,
                label: n.label,
                sub: n.sub,
                x: Math.max(80, Math.min(920, Math.round(n.x))),
                y: Math.max(50, Math.min(560, Math.round(n.y))),
                traffic: n.traffic,
                isAddon: true,
              };
            });

            const fallbackAnchor = nodes[0]?.id || newNodes[0].id;
            const newEdges: StateEdge[] = data.patch.addEdges.map((e, idx) => {
              const resolvedFrom = idRemap.get(e.from) ?? e.from;
              const resolvedTo = idRemap.get(e.to) ?? e.to;
              return {
                id: `gem_edge_${stamp}_${idx}_${e.id}`,
                from: existingIds.has(resolvedFrom)
                  ? resolvedFrom
                  : fallbackAnchor,
                to: existingIds.has(resolvedTo) ? resolvedTo : newNodes[0].id,
                label: e.label,
                type: e.type,
                prob: e.prob,
              };
            });

            const current = get();
            set({
              undoSnapshot: captureSnapshot(current),
              customNodes: [...current.customNodes, ...newNodes],
              customEdges: [...current.customEdges, ...newEdges],
              selectedNodeId:
                newNodes[newNodes.length - 1]?.id || current.selectedNodeId,
              aiIntentStatus: `${data.patch.explanation} [Live Gemini]`,
              aiSourceBadge: "LIVE_GEMINI",
              aiCircuitState: "CLOSED",
              aiLatencyMs: data.latencyMs ?? null,
              isAiExecuting: false,
              simMode: null,
              highlightedNodeId: null,
              highlightedEdgeIds: [],
            });

            return {
              ok: true,
              source: "LIVE_GEMINI",
              summary: data.patch.explanation,
            };
          }

          const localRes = get().executeAiIntention(text);
          set({
            aiSourceBadge: "LOCAL_FALLBACK",
            aiCircuitState: data.circuitState ?? "CLOSED",
            aiLatencyMs: data.latencyMs ?? 0,
            aiIntentStatus: `${localRes.summary} (Fallback: ${data.reason ?? "LOCAL_ENGINE"})`,
            isAiExecuting: false,
          });
          return {
            ok: localRes.ok,
            source: "LOCAL_FALLBACK",
            summary: localRes.summary,
          };
        } catch {
          const localRes = get().executeAiIntention(text);
          set({
            aiSourceBadge: "LOCAL_FALLBACK",
            aiCircuitState: "OPEN",
            aiLatencyMs: 0,
            aiIntentStatus: `${localRes.summary} (Fallback: NETWORK_OFFLINE)`,
            isAiExecuting: false,
          });
          return {
            ok: localRes.ok,
            source: "LOCAL_FALLBACK",
            summary: localRes.summary,
          };
        } finally {
          clearTimeout(clientTimer);
        }
      },

      applyJsonAst: (rawJson) => {
        const state = get();
        const result = validateAndParseAstJson(rawJson);
        if (!result.valid || !result.nodes || !result.edges) {
          return { valid: false, error: result.error || "Invalid JSON AST" };
        }

        set({
          undoSnapshot: captureSnapshot(state),
          baseNodes: result.nodes,
          baseEdges: result.edges,
          activeAddons: [],
          customNodes: [],
          customEdges: [],
          isCustomAstOverride: true,
          selectedNodeId: result.nodes[0]?.id || "",
          simMode: null,
          highlightedNodeId: null,
          highlightedEdgeIds: [],
        });

        return { valid: true };
      },

      optimizeGraphCost: () => {
        const state = get();
        const preset = WORKFLOW_PRESETS[state.presetId];
        const { nodes, edges } = composeGraph(state);
        const result = applyWebhookCostOptimization(
          nodes,
          edges,
          preset.quotaLimit,
          preset.baseCost,
        );

        if (!result.applied) {
          set({ aiIntentStatus: result.summary });
          return result;
        }

        set({
          undoSnapshot: captureSnapshot(state),
          baseNodes: result.nextNodes,
          baseEdges: result.nextEdges,
          activeAddons: [],
          customNodes: [],
          customEdges: [],
          isCustomAstOverride: true,
          selectedNodeId: result.addedNode?.id || state.selectedNodeId,
          aiIntentStatus: result.summary,
          simMode: null,
          highlightedNodeId: null,
          highlightedEdgeIds: [],
        });

        return result;
      },

      undoLastGraphChange: () => {
        const state = get();
        if (!state.undoSnapshot) return false;
        const snap = state.undoSnapshot;
        set({
          baseNodes: snap.baseNodes,
          baseEdges: snap.baseEdges,
          activeAddons: snap.activeAddons,
          customNodes: snap.customNodes,
          customEdges: snap.customEdges,
          selectedNodeId: snap.selectedNodeId,
          undoSnapshot: null,
          simMode: null,
          highlightedNodeId: null,
          highlightedEdgeIds: [],
          aiIntentStatus: "ย้อนกลับการเปลี่ยนแปลงล่าสุดเรียบร้อยแล้ว (Undo)",
        });
        return true;
      },

      startSimulation: (mode) => {
        const state = get();
        const preset = WORKFLOW_PRESETS[state.presetId];

        if (mode === "mining") {
          set({
            simMode: "mining",
            simStepIndex: 0,
            highlightedNodeId: null,
            highlightedEdgeIds: [],
          });
          return;
        }

        let nextAddons = state.activeAddons;
        if (
          mode === "leapfrog" &&
          preset.addons[0] &&
          !nextAddons.includes(preset.addons[0].id)
        ) {
          nextAddons = [...nextAddons, preset.addons[0].id];
        }

        const seq = preset.simulations[mode];
        const firstStep = seq[0];

        set({
          activeAddons: nextAddons,
          simMode: mode,
          simStepIndex: 1,
          highlightedNodeId: firstStep?.node || null,
          selectedNodeId: firstStep?.node || state.selectedNodeId,
          highlightedEdgeIds: firstStep?.edge ? [firstStep.edge] : [],
        });
      },

      stepSimulation: () => {
        const state = get();
        if (!state.simMode || state.simMode === "mining") return;

        const preset = WORKFLOW_PRESETS[state.presetId];
        const seq = preset.simulations[state.simMode];
        if (!seq || seq.length === 0) return;

        const resetCycle = state.simStepIndex >= seq.length;
        const idx = resetCycle ? 0 : state.simStepIndex;
        const item = seq[idx];

        const nextHighlightedEdges = resetCycle
          ? item.edge
            ? [item.edge]
            : []
          : item.edge && !state.highlightedEdgeIds.includes(item.edge)
            ? [...state.highlightedEdgeIds, item.edge]
            : state.highlightedEdgeIds;

        set({
          simStepIndex: idx + 1,
          highlightedNodeId: item.node,
          selectedNodeId: item.node,
          highlightedEdgeIds: nextHighlightedEdges,
        });
      },

      stopSimulation: () =>
        set({
          simMode: null,
          simStepIndex: 0,
          highlightedNodeId: null,
          highlightedEdgeIds: [],
        }),

      runMcpToolWithParams: (toolName, rawArgsJson) => {
        const state = get();
        const preset = WORKFLOW_PRESETS[state.presetId];

        let parsedArgs: Record<string, unknown> = {};
        if (rawArgsJson && rawArgsJson.trim()) {
          try {
            const candidate = JSON.parse(rawArgsJson);
            if (
              !candidate ||
              typeof candidate !== "object" ||
              Array.isArray(candidate)
            ) {
              const errLog = JSON.stringify(
                {
                  jsonrpc: "2.0",
                  error: {
                    code: -32602,
                    message:
                      "Invalid params: MCP tool arguments must be a JSON object",
                  },
                },
                null,
                2,
              );
              set({ mcpLog: errLog });
              return { ok: false, log: errLog };
            }
            parsedArgs = candidate as Record<string, unknown>;
          } catch (err) {
            const errLog = JSON.stringify(
              {
                jsonrpc: "2.0",
                error: {
                  code: -32700,
                  message:
                    err instanceof Error
                      ? err.message
                      : "Malformed JSON arguments",
                },
              },
              null,
              2,
            );
            set({ mcpLog: errLog });
            return { ok: false, log: errLog };
          }
        }

        const { nodes, edges } = composeGraph(state);
        const metrics = calculateComplexityMetrics(
          nodes,
          edges,
          preset.quotaLimit,
          preset.baseCost,
        );

        let log = "";
        let generatedCode: string | undefined;

        if (toolName === "read_ssot_graph") {
          const includeMetrics = parsedArgs.includeMetrics !== false;
          log = JSON.stringify(
            {
              jsonrpc: "2.0",
              method: "tools/call",
              params: {
                name: "read_ssot_graph",
                arguments: { includeMetrics },
              },
              result: {
                workflowSlug: preset.workflowSlug,
                nodeCount: nodes.length,
                edgeCount: edges.length,
                ...(includeMetrics ? { metrics } : {}),
                nodes: nodes.map((n) => ({ id: n.id, label: n.label })),
              },
            },
            null,
            2,
          );
        } else if (toolName === "mutate_state_graph") {
          const intentArg =
            typeof parsedArgs.intent === "string" && parsedArgs.intent.trim()
              ? parsedArgs.intent
              : preset.samplePrompts[preset.samplePrompts.length - 1]?.prompt ||
                "แทรกขั้นตอนตรวจสอบสต็อกคลังสินค้า";
          const res = get().executeAiIntention(intentArg);
          const nextGraph = composeGraph(get());
          const nextMetrics = calculateComplexityMetrics(
            nextGraph.nodes,
            nextGraph.edges,
            preset.quotaLimit,
            preset.baseCost,
          );
          log = JSON.stringify(
            {
              jsonrpc: "2.0",
              method: "tools/call",
              params: {
                name: "mutate_state_graph",
                arguments: { intent: intentArg, autoCalculateCost: true },
              },
              result: {
                status: "AST_UPDATED",
                summary: res.summary,
                newQuotaPoints: nextMetrics.points,
                estimatedCostTHB: nextMetrics.cost,
              },
            },
            null,
            2,
          );
        } else if (toolName === "evaluate_nxn_matrix") {
          const includePaths = parsedArgs.includePaths !== false;
          log = JSON.stringify(
            {
              jsonrpc: "2.0",
              method: "tools/call",
              params: {
                name: "evaluate_nxn_matrix",
                arguments: { includePaths },
              },
              result: {
                matrixSize: `${metrics.nodeCount}x${metrics.nodeCount}`,
                cyclomaticComplexity: metrics.cyclomatic,
                combinatorialTestPaths: metrics.possiblePaths,
                quotaPoints: metrics.points,
                estimatedCostTHB: metrics.cost,
                ...(includePaths
                  ? {
                      breakdown: {
                        forward: metrics.forwardCount,
                        loop: metrics.loopCount,
                        fallback: metrics.fallbackCount,
                        leapfrog: metrics.leapfrogCount,
                      },
                    }
                  : {}),
              },
            },
            null,
            2,
          );
        } else if (toolName === "generate_qa_playwright") {
          const format =
            parsedArgs.format === "mermaid" ? "mermaid" : "playwright";
          generatedCode =
            format === "mermaid"
              ? generateMermaidStateDiagram(preset.workflowSlug, nodes, edges)
              : generatePlaywrightMbtSpec(preset, nodes, edges, metrics);
          log = generatedCode;
        } else if (toolName === "optimize_topology") {
          const opt = get().optimizeGraphCost();
          log = JSON.stringify(
            {
              jsonrpc: "2.0",
              method: "tools/call",
              params: {
                name: "optimize_topology",
                arguments: { mode: "webhook_queue" },
              },
              result: {
                applied: opt.applied,
                beforePoints: opt.beforePoints,
                afterPoints: opt.afterPoints,
                savingsThb: opt.savingsThb,
                removedFallbackCount: opt.removedFallbackIds.length,
                summary: opt.summary,
              },
            },
            null,
            2,
          );
        }

        set({ mcpLog: log });
        return { ok: true, log, generatedCode };
      },

      triggerMcpTool: (toolName) => {
        get().runMcpToolWithParams(toolName);
      },

      lockSowBaseline: (name) => {
        const state = get();
        const preset = WORKFLOW_PRESETS[state.presetId];
        const { nodes, edges } = composeGraph(state);
        const metrics = calculateComplexityMetrics(
          nodes,
          edges,
          preset.quotaLimit,
          preset.baseCost,
        );
        const snapshot = createSowBaselineSnapshot({
          workflowId: state.presetId,
          preset,
          name:
            name ??
            (state.customProjectTitle
              ? `${state.customProjectTitle} SOW Baseline v1`
              : undefined),
          nodes,
          edges,
          requirements: state.requirements,
          metrics,
        });
        set({
          activeSowBaseline: snapshot,
          isDiffHighlightEnabled: true,
        });
        get().pushToast({
          tone: "success",
          title: "SOW Baseline v1 Locked",
          detail: `Locked ${nodes.length} states, ${edges.length} transitions (${metrics.points} Pts / ${metrics.cost.toLocaleString()} THB).`,
        });
      },

      unlockSowBaseline: () => {
        set({
          activeSowBaseline: null,
          isDiffHighlightEnabled: false,
        });
        get().pushToast({
          tone: "info",
          title: "SOW Baseline Unlocked",
          detail:
            "Baseline lock cleared. Current graph is now in working draft mode.",
        });
      },

      toggleDiffHighlight: () => {
        set((s) => ({ isDiffHighlightEnabled: !s.isDiffHighlightEnabled }));
      },

      createChangeOrderDraft: (justification) => {
        const state = get();
        if (!state.activeSowBaseline) {
          return { ok: false, error: "No active SOW baseline locked" };
        }
        const trimmed = (justification ?? "").trim();
        if (trimmed.length < 5) {
          return {
            ok: false,
            error: "Business justification must be at least 5 characters",
          };
        }
        const preset = WORKFLOW_PRESETS[state.presetId];
        const { nodes, edges } = composeGraph(state);
        const currentMetrics = calculateComplexityMetrics(
          nodes,
          edges,
          preset.quotaLimit,
          preset.baseCost,
        );
        const diff = computeSowDiff(
          state.activeSowBaseline,
          nodes,
          edges,
          currentMetrics,
        );

        try {
          const draft = buildChangeOrderDelta({
            baseline: state.activeSowBaseline,
            currentNodes: nodes,
            currentEdges: edges,
            currentMetrics,
            diff,
            businessJustification: trimmed,
            existingChangeOrders: state.changeOrders,
          });

          set((s) => ({
            changeOrders: [...s.changeOrders, draft],
          }));

          const sign = draft.deltaCostThb >= 0 ? "+" : "";
          get().pushToast({
            tone: "success",
            title: `Drafted ${draft.changeOrderNumber}`,
            detail: `Budget variance: ${sign}${draft.deltaCostThb.toLocaleString()} THB (${draft.deltaPoints} Pts).`,
          });

          return { ok: true, changeOrder: draft };
        } catch (err) {
          const message =
            err instanceof Error
              ? err.message
              : "Failed to create change order";
          return { ok: false, error: message };
        }
      },

      publishChangeOrderForReview: async (
        coId: string,
        optionalPin?: string,
      ) => {
        const state = get();
        const co = state.changeOrders.find((item) => item.id === coId);
        if (!co) {
          return { ok: false, error: "Change order not found" };
        }
        if (!state.activeSowBaseline) {
          return { ok: false, error: "No active SOW baseline locked" };
        }

        const preset = WORKFLOW_PRESETS[state.presetId];
        const { nodes, edges } = composeGraph(state);
        const metrics = calculateComplexityMetrics(
          nodes,
          edges,
          preset.quotaLimit,
          preset.baseCost,
        );

        try {
          const res = await fetch("/api/stateflow/reviews", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-workspace-id": state.activeWorkspaceId,
              "x-actor-role": state.activeEnterpriseRole,
            },
            body: JSON.stringify({
              workflowId: state.presetId,
              presetId: state.presetId,
              workspaceId: state.activeWorkspaceId,
              changeOrderId: co.id,
              baseline: state.activeSowBaseline,
              changeOrder: co,
              proposedNodes: nodes,
              proposedEdges: edges,
              proposedMetrics: metrics,
              pin: optionalPin,
              creatorName: co.requestedBy || "Presales Systems Architect",
              authorUserId: "usr_architect",
              authorRole: state.activeEnterpriseRole,
            }),
          });

          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(
              (err as { detail?: string }).detail ?? `HTTP ${res.status}`,
            );
          }

          const payload = await res.json();
          const reviewToken =
            payload.reviewToken || payload.package?.reviewToken;
          const reviewUrl =
            payload.reviewUrl ?? `/projects/stateflow-ai/review/${reviewToken}`;

          set((s) => ({
            changeOrders: s.changeOrders.map((item) =>
              item.id === coId
                ? {
                    ...item,
                    status: "PENDING_CLIENT_APPROVAL" as ChangeOrderStatus,
                    clientReviewToken: reviewToken,
                    clientReviewUrl: reviewUrl,
                  }
                : item,
            ),
          }));

          try {
            if (typeof navigator !== "undefined" && navigator.clipboard) {
              const fullUrl =
                typeof window !== "undefined"
                  ? `${window.location.origin}${reviewUrl}`
                  : reviewUrl;
              await navigator.clipboard.writeText(fullUrl);
            }
          } catch {
            set({ clipboardFallbackText: reviewUrl });
          }

          get().pushToast({
            tone: "success",
            title: "Review Package Published",
            detail: `Shareable link created for ${co.changeOrderNumber}. URL copied to clipboard.`,
          });

          return { ok: true, reviewToken, reviewUrl };
        } catch (err) {
          const fallbackToken = `rev_${co.changeOrderNumber.toLowerCase()}_${Date.now()}`;
          const fallbackUrl = `/projects/stateflow-ai/review/${fallbackToken}`;
          set((s) => ({
            changeOrders: s.changeOrders.map((item) =>
              item.id === coId
                ? {
                    ...item,
                    status: "PENDING_CLIENT_APPROVAL" as ChangeOrderStatus,
                    clientReviewToken: fallbackToken,
                    clientReviewUrl: fallbackUrl,
                  }
                : item,
            ),
          }));

          get().pushToast({
            tone: "success",
            title: "Review Package Published (Offline)",
            detail: `Local review link created for ${co.changeOrderNumber}.`,
          });

          return {
            ok: true,
            reviewToken: fallbackToken,
            reviewUrl: fallbackUrl,
          };
        }
      },

      syncChangeOrderStatus: async (coId: string) => {
        const state = get();
        const co = state.changeOrders.find(
          (item) => item.id === coId || item.clientReviewToken === coId,
        );
        if (!co) {
          return { ok: false, error: "Change order not found" };
        }
        const reviewToken = co.clientReviewToken;
        if (!reviewToken) {
          return {
            ok: false,
            error: "Change order has not been published for review yet",
          };
        }

        try {
          const res = await fetch(
            `/api/stateflow/reviews/${encodeURIComponent(reviewToken)}`,
            {
              method: "GET",
              cache: "no-store",
            },
          );

          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(
              (err as { detail?: string }).detail ?? `HTTP ${res.status}`,
            );
          }

          const data = await res.json();
          const pkg = data.package;

          if (pkg) {
            const nextStatus = pkg.status as ChangeOrderStatus;
            const signerName =
              pkg.signature?.signerName ??
              (pkg.decision as { signerName?: string })?.signerName ??
              pkg.clientSignatureName;
            const signedAt =
              pkg.signature?.signedAt ??
              (pkg.decision as { decidedAt?: string })?.decidedAt ??
              pkg.clientSignedAt ??
              (nextStatus === "APPROVED" ? pkg.updatedAt : undefined);
            const commentCount = Array.isArray(pkg.comments)
              ? pkg.comments.length
              : undefined;

            set((s) => ({
              changeOrders: s.changeOrders.map((item) =>
                item.id === co.id
                  ? {
                      ...item,
                      status: nextStatus,
                      clientSignatureName:
                        signerName ?? item.clientSignatureName,
                      clientSignedAt: signedAt ?? item.clientSignedAt,
                      commentCount: commentCount ?? item.commentCount,
                    }
                  : item,
              ),
            }));

            get().pushToast({
              tone: nextStatus === "APPROVED" ? "success" : "info",
              title: `Change Order ${co.changeOrderNumber} Synced: ${nextStatus}`,
              detail: signerName
                ? `Signed by ${signerName}.`
                : `Status is ${nextStatus}.`,
            });

            return { ok: true, status: nextStatus };
          }

          return { ok: true, status: co.status };
        } catch (err) {
          const message =
            err instanceof Error
              ? err.message
              : "Failed to sync change order status";
          get().pushToast({
            tone: "error",
            title: "Sync Failed",
            detail: message,
          });
          return { ok: false, error: message };
        }
      },

      promoteApprovedChangeOrderToBaseline: (coId: string) => {
        const state = get();
        const co = state.changeOrders.find((c) => c.id === coId);
        if (!co) {
          return { ok: false, error: "Change order not found" };
        }
        if (co.status !== "APPROVED") {
          return {
            ok: false,
            error: "Change order must be APPROVED before promoting to baseline",
          };
        }
        if (!state.activeSowBaseline) {
          return { ok: false, error: "No active SOW baseline" };
        }

        const preset = WORKFLOW_PRESETS[state.presetId];
        const { nodes, edges } = composeGraph(state);
        const metrics = calculateComplexityMetrics(
          nodes,
          edges,
          preset.quotaLimit,
          preset.baseCost,
        );
        const nextVersion = state.activeSowBaseline.baselineVersion + 1;

        const snapshot = createSowBaselineSnapshot({
          workflowId: state.presetId,
          preset,
          baselineVersion: nextVersion,
          name: `${state.customProjectTitle ?? preset.name} SOW Baseline v${nextVersion}`,
          nodes,
          edges,
          requirements: state.requirements,
          metrics,
        });

        const newBaseline: SowBaselineSnapshot = {
          ...snapshot,
          clientSignatureName: co.clientSignatureName,
          clientSignedAt: co.clientSignedAt,
        };

        set({
          activeSowBaseline: newBaseline,
          isDiffHighlightEnabled: true,
        });

        get().pushToast({
          tone: "success",
          title: `Promoted to Baseline v${nextVersion}`,
          detail: `Current graph re-anchored as baseline contract (${metrics.points} Pts / ${metrics.cost.toLocaleString()} THB).`,
        });

        return {
          ok: true,
          newBaselineVersion: nextVersion,
          baseline: newBaseline,
        };
      },

      resetWorkflow: () => {
        const currentPreset = get().presetId;
        set({
          ...getInitialSlice(currentPreset),
          mcpLog: "// รีเซ็ต Workflow กลับสู่ค่าเริ่มต้นแล้ว",
        });
      },
    }),
    {
      name: "stateflow-ai-studio-store-v3",
      version: 3,
      migrate: (persistedState: unknown) => {
        const state = (
          persistedState && typeof persistedState === "object"
            ? persistedState
            : {}
        ) as Record<string, unknown>;
        const presetId = (state.presetId as WorkflowPresetId) || "ecommerce";
        const defaultReqs = PRESET_BUSINESS_REQUIREMENTS[presetId] ?? [];
        return {
          ...state,
          presetId,
          requirements:
            Array.isArray(state.requirements) && state.requirements.length > 0
              ? state.requirements
              : defaultReqs,
          selectedRequirementId:
            (state.selectedRequirementId as string) || "ALL",
          requirementFilterMode:
            (state.requirementFilterMode as RequirementFilterMode) || "dim",
          panelVisibility: state.panelVisibility ?? {
            leftSidebar: false,
            requirementBar: true,
            rightSidebar: false,
          },
          isBlankCanvasMode: Boolean(state.isBlankCanvasMode),
          customProjectTitle:
            (state.customProjectTitle as string | null) ?? null,
          persistenceModeBadge: "memory_fallback",
          dbHealth: null,
          isDbHealthChecking: false,
          workspaceQuota: null,
          toastNotifications: [],
          clipboardFallbackText: null,
          activeSowBaseline:
            (state.activeSowBaseline as SowBaselineSnapshot | null) ?? null,
          changeOrders: Array.isArray(state.changeOrders)
            ? (state.changeOrders as ChangeOrderDraftItem[])
            : [],
          isDiffHighlightEnabled:
            typeof state.isDiffHighlightEnabled === "boolean"
              ? state.isDiffHighlightEnabled
              : true,
        };
      },
      storage:
        typeof window !== "undefined"
          ? createJSONStorage(() => localStorage)
          : undefined,
      skipHydration: true,
    },
  ),
);

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
}

export interface MigrateLocalStorageOptions {
  force?: boolean;
}

export function migrateLocalStorageV2ToV3(
  storage?: StorageLike,
  options: MigrateLocalStorageOptions = {},
): boolean {
  try {
    const activeStorage =
      storage ??
      (typeof window !== "undefined" ? window.localStorage : undefined);
    if (!activeStorage) return false;

    // Preserve existing v3 state if user already has current data unless forced
    const existingV3 = activeStorage.getItem("stateflow-ai-studio-store-v3");
    if (existingV3 && !options.force) {
      return false;
    }

    const legacyRaw =
      activeStorage.getItem("stateflow-ai-studio-store-v2") ??
      activeStorage.getItem("stateflow-ai-ssot-store-v1");
    if (!legacyRaw) return false;

    const parsed = JSON.parse(legacyRaw) as
      | {
          state?: Record<string, unknown>;
          version?: number;
        }
      | Record<string, unknown>;

    const legacyState =
      parsed && typeof parsed === "object" && "state" in parsed && parsed.state
        ? (parsed.state as Record<string, unknown>)
        : (parsed as Record<string, unknown>);

    const presetId = (legacyState?.presetId as WorkflowPresetId) || "ecommerce";
    const defaultReqs = PRESET_BUSINESS_REQUIREMENTS[presetId] ?? [];

    const migratedState = {
      ...legacyState,
      presetId,
      requirements:
        Array.isArray(legacyState?.requirements) &&
        legacyState.requirements.length > 0
          ? legacyState.requirements
          : defaultReqs,
      selectedRequirementId:
        (legacyState?.selectedRequirementId as string) || "ALL",
      requirementFilterMode:
        (legacyState?.requirementFilterMode as RequirementFilterMode) || "dim",
      panelVisibility: legacyState?.panelVisibility ?? {
        leftSidebar: false,
        requirementBar: true,
        rightSidebar: false,
      },
      isBlankCanvasMode: Boolean(legacyState?.isBlankCanvasMode),
      customProjectTitle:
        (legacyState?.customProjectTitle as string | null) ?? null,
      persistenceModeBadge: "memory_fallback",
      dbHealth: null,
      isDbHealthChecking: false,
      workspaceQuota: null,
      toastNotifications: [],
      clipboardFallbackText: null,
      activeSowBaseline: null,
      changeOrders: [],
      isDiffHighlightEnabled: true,
    };

    activeStorage.setItem(
      "stateflow-ai-studio-store-v3",
      JSON.stringify({ state: migratedState, version: 3 }),
    );

    // Safely retire legacy key once migrated to prevent repeated overwrite loops
    if (typeof activeStorage.removeItem === "function") {
      activeStorage.removeItem("stateflow-ai-studio-store-v2");
      activeStorage.removeItem("stateflow-ai-ssot-store-v1");
    }

    return true;
  } catch (error) {
    console.warn(
      "[stateflow] Failed to migrate localStorage schema v2 to v3:",
      error,
    );
    return false;
  }
}

if (typeof window !== "undefined") {
  try {
    migrateLocalStorageV2ToV3();
  } catch {
    // Graceful no-op in restricted browser environments
  }
}
