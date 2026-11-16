"use client";

import {
  Activity,
  ArrowLeft,
  Bot,
  Briefcase,
  Check,
  Code2,
  Cpu,
  FileJson,
  GitBranch,
  Layers,
  PanelLeft,
  PanelRight,
  Plug,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  Share2,
  Shield,
  SlidersHorizontal,
  TestTube2,
  Workflow,
  X,
} from "lucide-react";
import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertBanner } from "@/app/components/primitives";
import { isPresetSlug } from "@/app/lib/stateflow/contracts";
import { calculateComplexityMetrics } from "../engine/complexityEngine";
import { canPerformAction } from "../engine/rbacEngine";
import type { RolePerspective, WorkflowPresetId } from "../engine/types";
import { WORKFLOW_PRESETS } from "../store/presets";
import { composeGraph, useStateFlowStore } from "../store/useStateFlowStore";
import { CustomStateModal } from "./CustomStateModal";
import { GovernanceControlPlaneModal } from "./GovernanceControlPlaneModal";
import {
  JsonBundleAndCrudModal,
  StateFlowToastAndFallbackBanner,
} from "./JsonBundleAndCrudModal";
import { LeftOrchestratorSidebar } from "./LeftOrchestratorSidebar";
import {
  BusinessRequirementExplorerBar,
  StateFlowProjectGridHub,
} from "./ProjectGridHubAndRequirements";
import { RightInspectorSidebar } from "./RightInspectorSidebar";
import { StateCanvasSvg } from "./StateCanvasSvg";

export interface StateFlowWorkbenchProps {
  initialPresetId?: WorkflowPresetId | "custom";
}

function isValidRole(value: string | null): value is RolePerspective {
  return (
    value === "client" || value === "qa" || value === "dev" || value === "mcp"
  );
}

function isValidMobileTab(
  value: string | null,
): value is "build" | "diagram" | "inspect" {
  return value === "build" || value === "diagram" || value === "inspect";
}

export function StateFlowWorkbench({
  initialPresetId,
}: StateFlowWorkbenchProps) {
  const state = useStateFlowStore();
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [isBundleModalOpen, setIsBundleModalOpen] = useState(false);
  const [isGovernanceModalOpen, setIsGovernanceModalOpen] = useState(false);
  const [bundleModalTab, setBundleModalTab] = useState<"io" | "crud">("io");
  const canWriteWorkflow = canPerformAction(
    state.activeEnterpriseRole,
    "workflow:write",
  );
  const [isEnginePopoverOpen, setIsEnginePopoverOpen] = useState(false);
  const [viewSurface, setViewSurface] = useState<"hub" | "studio">(
    initialPresetId ? "studio" : "hub",
  );
  const [isHydrated, setIsHydrated] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const hasHydratedUrlRef = useRef(false);

  const preset = WORKFLOW_PRESETS[state.presetId];
  const { nodes, edges } = useMemo(
    () => composeGraph(state),
    [
      state.presetId,
      state.activeAddons,
      state.baseNodes,
      state.baseEdges,
      state.customNodes,
      state.customEdges,
    ],
  );

  const metrics = useMemo(
    () =>
      calculateComplexityMetrics(
        nodes,
        edges,
        preset.quotaLimit,
        preset.baseCost,
      ),
    [nodes, edges, preset.quotaLimit, preset.baseCost],
  );

  // Hydrate Zustand from localStorage, apply initial route/URL query, and fetch saved snapshots
  useEffect(() => {
    if (hasHydratedUrlRef.current) return;
    hasHydratedUrlRef.current = true;

    const bootstrap = async () => {
      await useStateFlowStore.persist?.rehydrate?.();
      const store = useStateFlowStore.getState();

      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        const queryPreset = params.get("preset");
        const queryRole = params.get("role");
        const queryTab = params.get("tab");
        const queryBridge = params.get("bridge") || params.get("ai");
        const queryWorkflowId = params.get("workflow");

        if (initialPresetId === "custom") {
          store.startBlankCanvas();
          setViewSurface("studio");
        } else if (initialPresetId && isPresetSlug(initialPresetId)) {
          store.setPreset(initialPresetId);
          setViewSurface("studio");
        } else if (isPresetSlug(queryPreset)) {
          store.setPreset(queryPreset);
          setViewSurface("studio");
        } else if (queryWorkflowId) {
          setViewSurface("studio");
        }

        if (isValidRole(queryRole)) {
          store.setRole(queryRole);
        }
        if (isValidMobileTab(queryTab)) {
          store.setMobileTab(queryTab);
        }
        if (queryBridge === "AUTO" || queryBridge === "LOCAL_ONLY") {
          store.setAiMode(queryBridge);
        }
        if (queryWorkflowId) {
          await store.loadWorkflowById(queryWorkflowId);
        }
      }

      setIsHydrated(true);
      await store.syncSessionGovernance();
      await store.loadWorkflowsFromApi();
    };

    void bootstrap();
  }, [initialPresetId]);

  // Listen to browser Back/Forward navigation between Hub and Studio
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handlePopState = () => {
      const path = window.location.pathname;
      const params = new URLSearchParams(window.location.search);
      const hasPresetQuery = isPresetSlug(params.get("preset"));
      if (
        (path === "/projects/stateflow-ai" ||
          path === "/projects/stateflow-ai/") &&
        !hasPresetQuery &&
        !params.get("workflow")
      ) {
        setViewSurface("hub");
      } else {
        setViewSurface("studio");
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Keyboard Escape dismissal for modals, popovers, and slide-over drawers
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isBundleModalOpen) {
          setIsBundleModalOpen(false);
          e.preventDefault();
        } else if (isCustomModalOpen) {
          setIsCustomModalOpen(false);
          e.preventDefault();
        } else if (isEnginePopoverOpen) {
          setIsEnginePopoverOpen(false);
          e.preventDefault();
        } else if (state.panelVisibility.leftSidebar) {
          state.toggleCanvasPanel("leftSidebar");
          e.preventDefault();
        } else if (state.panelVisibility.rightSidebar) {
          state.toggleCanvasPanel("rightSidebar");
          e.preventDefault();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    isBundleModalOpen,
    isCustomModalOpen,
    isEnginePopoverOpen,
    state.panelVisibility.leftSidebar,
    state.panelVisibility.rightSidebar,
  ]);

  // Synchronize current Studio state with URL query parameters cleanly
  useEffect(() => {
    if (!isHydrated || typeof window === "undefined") return;
    if (viewSurface === "hub") return;

    const url = new URL(window.location.href);
    const onSubRoute =
      window.location.pathname !== "/projects/stateflow-ai" &&
      window.location.pathname !== "/projects/stateflow-ai/";
    if (!onSubRoute) {
      url.searchParams.set("preset", state.presetId);
    }
    url.searchParams.set("role", state.activeRole);
    url.searchParams.set("tab", state.activeMobileTab);
    url.searchParams.set("bridge", state.aiMode);
    if (state.activeWorkflowId) {
      url.searchParams.set("workflow", state.activeWorkflowId);
    } else {
      url.searchParams.delete("workflow");
    }
    window.history.replaceState({}, "", url.toString());
  }, [
    isHydrated,
    viewSurface,
    state.presetId,
    state.activeRole,
    state.activeMobileTab,
    state.aiMode,
    state.activeWorkflowId,
  ]);

  const enterStudioForPreset = (presetId: WorkflowPresetId) => {
    state.setPreset(presetId);
    setViewSurface("studio");
    if (typeof window !== "undefined") {
      window.history.pushState(
        {},
        "",
        `/projects/stateflow-ai/${presetId}?role=${state.activeRole}&tab=${state.activeMobileTab}`,
      );
    }
  };

  const enterBlankCanvasStudio = () => {
    state.startBlankCanvas("Custom Blank State Diagram");
    setViewSurface("studio");
    if (typeof window !== "undefined") {
      window.history.pushState({}, "", `/projects/stateflow-ai/custom`);
    }
  };

  const returnToHub = () => {
    setViewSurface("hub");
    if (typeof window !== "undefined") {
      window.history.pushState({}, "", "/projects/stateflow-ai");
    }
  };

  const handleLoadSavedWorkflow = async (workflowId: string) => {
    const res = await state.loadWorkflowById(workflowId);
    if (res.ok) {
      setViewSurface("studio");
      if (typeof window !== "undefined") {
        window.history.pushState(
          {},
          "",
          `/projects/stateflow-ai/${useStateFlowStore.getState().presetId}?workflow=${encodeURIComponent(workflowId)}`,
        );
      }
    }
  };

  const handleRoleSelect = (role: RolePerspective) => {
    state.setRole(role);
    if (!state.panelVisibility.rightSidebar) {
      state.toggleCanvasPanel("rightSidebar");
    }
    state.setMobileTab("inspect");
  };

  const handleCopyShareUrl = async () => {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      state.setClipboardFallbackText(window.location.href);
    }
  };

  const handleSaveSnapshot = async () => {
    await state.saveWorkflowSnapshotToApi();
  };

  const quotaRatio = Math.min(
    100,
    Math.round((metrics.points / preset.quotaLimit) * 100),
  );

  const roles: Array<{
    id: RolePerspective;
    label: string;
    icon: React.ReactNode;
  }> = [
    {
      id: "client",
      label: "Client ROI",
      icon: <Briefcase className="w-3.5 h-3.5" />,
    },
    {
      id: "qa",
      label: "QA Tests",
      icon: <TestTube2 className="w-3.5 h-3.5" />,
    },
    {
      id: "dev",
      label: "Dev JSON",
      icon: <Code2 className="w-3.5 h-3.5" />,
    },
    {
      id: "mcp",
      label: "MCP Tools",
      icon: <Plug className="w-3.5 h-3.5" />,
    },
  ];

  const activeTitle = state.isBlankCanvasMode
    ? state.customProjectTitle || "Custom Blank State Diagram"
    : preset.name;

  return (
    <div
      data-hydrated={isHydrated ? "true" : "false"}
      className="dark min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans"
    >
      {/* STEP 1: DEDICATED PROJECT GRID HUB (/projects/stateflow-ai) */}
      {viewSurface === "hub" ? (
        <StateFlowProjectGridHub
          onSelectPreset={enterStudioForPreset}
          onStartBlank={enterBlankCanvasStudio}
          onOpenImportModal={() => {
            setBundleModalTab("io");
            setIsBundleModalOpen(true);
          }}
          onLoadSavedWorkflow={(id) => {
            void handleLoadSavedWorkflow(id);
          }}
        />
      ) : (
        /* STEP 2: CLEAN STUDIO WORKSPACE (/projects/stateflow-ai/[presetId]) */
        <>
          {/* Slim Responsive Studio Command Bar */}
          <header
            data-testid="stateflow-studio-workspace"
            className="bg-slate-900/95 border-b border-slate-800 px-3 py-2 flex flex-wrap items-center justify-between gap-2 z-20 shrink-0"
          >
            {/* Left: Hub Back Link + Active Project & Preset Select */}
            <div className="flex items-center gap-2 min-w-0 shrink-0">
              <button
                type="button"
                data-testid="back-to-hub-btn"
                onClick={returnToHub}
                className="px-2 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Projects</span>
              </button>

              <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center shadow shrink-0">
                <Workflow className="w-3.5 h-3.5 text-white" />
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <h1 className="text-xs sm:text-sm font-bold tracking-tight text-white truncate max-w-[180px] sm:max-w-[230px]">
                  {activeTitle}
                </h1>
                <select
                  id="preset-select"
                  aria-label="Workflow Preset"
                  value={state.presetId}
                  onChange={(e) => {
                    const next = e.target.value as WorkflowPresetId;
                    enterStudioForPreset(next);
                  }}
                  className="hidden md:block bg-slate-950 border border-slate-700 text-slate-200 text-[11px] rounded-lg px-2 py-1 focus:outline-none focus:border-cyan-500 max-w-[140px]"
                >
                  <option value="ecommerce">E-Commerce</option>
                  <option value="pms">HR Calibration</option>
                  <option value="fintech">FinTech KYC</option>
                </select>
              </div>
            </div>

            {/* Center: Perspective Triggers (Opens Floating Right Drawer) */}
            <div className="hidden lg:flex items-center gap-0.5 bg-slate-950/90 p-0.5 rounded-xl border border-slate-800 shrink-0">
              {roles.map((r) => {
                const active =
                  state.activeRole === r.id &&
                  state.panelVisibility.rightSidebar;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => handleRoleSelect(r.id)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 transition-all cursor-pointer ${
                      active
                        ? "bg-indigo-600 text-white shadow"
                        : state.activeRole === r.id
                          ? "bg-slate-800/80 text-indigo-300"
                          : "text-slate-400 hover:text-white hover:bg-slate-800/60"
                    }`}
                  >
                    {r.icon}
                    <span>{r.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Right: Drawers, Save/Bundle, Diagnostics Popover & Compact Cost Pill */}
            <div className="flex items-center gap-1.5 relative shrink-0">
              <button
                type="button"
                data-testid="toggle-left-drawer"
                aria-label="Toggle Orchestrator Drawer"
                aria-controls="panel-build"
                aria-expanded={state.panelVisibility.leftSidebar}
                onClick={() => state.toggleCanvasPanel("leftSidebar")}
                className={`hidden lg:inline-flex px-2 py-1.5 rounded-lg border text-[11px] font-medium items-center gap-1 transition cursor-pointer ${
                  state.panelVisibility.leftSidebar
                    ? "bg-cyan-600/20 border-cyan-500/60 text-cyan-200"
                    : "bg-slate-950 border-slate-700 text-slate-300 hover:text-white hover:border-slate-500"
                }`}
              >
                <PanelLeft className="w-3.5 h-3.5" />
                <span>Orchestrator</span>
              </button>

              <button
                type="button"
                data-testid="toggle-right-drawer"
                aria-label="Toggle Inspector Drawer"
                aria-controls="panel-inspect"
                aria-expanded={state.panelVisibility.rightSidebar}
                onClick={() => state.toggleCanvasPanel("rightSidebar")}
                className={`hidden lg:inline-flex px-2 py-1.5 rounded-lg border text-[11px] font-medium items-center gap-1 transition cursor-pointer ${
                  state.panelVisibility.rightSidebar
                    ? "bg-indigo-600/20 border-indigo-500/60 text-indigo-200"
                    : "bg-slate-950 border-slate-700 text-slate-300 hover:text-white hover:border-slate-500"
                }`}
              >
                <PanelRight className="w-3.5 h-3.5" />
                <span>Inspector</span>
              </button>

              <button
                type="button"
                data-testid="open-governance-btn"
                onClick={() => setIsGovernanceModalOpen(true)}
                title="Enterprise Multi-Tenant Workspaces, RBAC & MCP Gateway"
                className="px-2 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-indigo-500/40 text-indigo-200 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5 text-indigo-400" />
                <span className="hidden xl:inline font-mono">
                  {state.activeWorkspaceId} · {state.activeEnterpriseRole}
                </span>
                <span className="xl:hidden">RBAC</span>
              </button>

              <button
                type="button"
                data-testid="save-workflow-btn"
                disabled={state.isWorkflowSyncing || !canWriteWorkflow}
                title={
                  canWriteWorkflow
                    ? "Save Workflow Snapshot"
                    : `Role ${state.activeEnterpriseRole} lacks workflow:write permission`
                }
                onClick={handleSaveSnapshot}
                className="px-2 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-300 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Save className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {state.isWorkflowSyncing ? "Saving..." : "Save"}
                </span>
              </button>

              <button
                type="button"
                data-testid="open-bundle-modal-btn"
                onClick={() => {
                  setBundleModalTab("io");
                  setIsBundleModalOpen(true);
                }}
                className="px-2 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <FileJson className="w-3.5 h-3.5 text-cyan-400" />
                <span className="hidden sm:inline">JSON</span>
              </button>

              <button
                type="button"
                data-testid="copy-share-url-btn"
                onClick={handleCopyShareUrl}
                title="Copy Shareable Link"
                className="hidden xl:inline-flex px-2 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs cursor-pointer"
              >
                {copiedUrl ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Share2 className="w-3.5 h-3.5" />
                )}
              </button>

              <button
                type="button"
                data-testid="engine-status-popover-btn"
                aria-label="Engine Status & Diagnostics"
                aria-haspopup="dialog"
                aria-expanded={isEnginePopoverOpen}
                onClick={() => {
                  const nextOpen = !isEnginePopoverOpen;
                  setIsEnginePopoverOpen(nextOpen);
                  if (nextOpen) {
                    void state.fetchDbHealth();
                  }
                }}
                title="Engineer Diagnostics & Guardrails Status"
                className="hidden md:inline-flex px-2 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-400 hover:text-white text-xs cursor-pointer"
              >
                <Server className="w-3.5 h-3.5" />
              </button>

              {/* Compact Cost & Quota Pill */}
              <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800">
                <div className="text-[11px] font-mono">
                  <span
                    className={
                      metrics.overQuota
                        ? "text-rose-400 font-bold"
                        : "text-emerald-400 font-bold"
                    }
                  >
                    {metrics.points} / {preset.quotaLimit} Pts
                  </span>
                </div>
                <span className="text-slate-700">|</span>
                <div
                  className={`text-xs font-bold font-mono ${
                    metrics.overQuota ? "text-rose-400" : "text-white"
                  }`}
                >
                  {metrics.cost.toLocaleString()} THB
                </div>
              </div>

              <button
                type="button"
                onClick={() => state.resetWorkflow()}
                title="Reset Canvas & Requirements"
                className="hidden sm:inline-flex px-2 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white text-xs items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>

              {/* Engine Diagnostics Popover */}
              {isEnginePopoverOpen && (
                <div
                  role="dialog"
                  aria-modal="false"
                  aria-label="Engine Status and Runtime Diagnostics"
                  data-testid="engine-status-popover"
                  className="absolute right-0 top-11 w-80 p-3.5 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl z-40 text-xs space-y-2.5"
                >
                  <div className="flex items-center justify-between font-semibold text-slate-100">
                    <span className="inline-flex items-center gap-1.5">
                      <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Engineer Control &amp; Runtime</span>
                    </span>
                    <button
                      type="button"
                      aria-label="Close Engine Diagnostics Popover"
                      data-testid="close-engine-popover-btn"
                      onClick={() => setIsEnginePopoverOpen(false)}
                      className="text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="bg-slate-950 border border-slate-800 rounded-lg p-2.5 space-y-1 text-[11px] font-mono text-slate-300">
                    <div className="flex items-center justify-between gap-2">
                      <span>
                        Storage:{" "}
                        {state.persistenceModeBadge === "postgresql"
                          ? "PostgreSQL (Prisma)"
                          : "In-Memory Fallback (DB Ready)"}
                      </span>
                      <button
                        type="button"
                        data-testid="refresh-db-health-btn"
                        aria-label="Refresh Database Health"
                        onClick={() => void state.fetchDbHealth()}
                        className="text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw
                          className={`w-3 h-3 ${
                            state.isDbHealthChecking ? "animate-spin" : ""
                          }`}
                        />
                        <span>Probe</span>
                      </button>
                    </div>
                    {state.dbHealth && (
                      <div className="text-[10px] text-slate-400 space-y-0.5 pt-0.5 border-t border-slate-800/80">
                        <div>
                          DB Probe: {state.dbHealth.status.toUpperCase()}{" "}
                          (tables {state.dbHealth.presentTables.length}/8
                          {state.dbHealth.latencyMs !== null
                            ? `, ${state.dbHealth.latencyMs}ms`
                            : ""}
                          )
                        </div>
                        <div>
                          Strict Policy:{" "}
                          {state.dbHealth.strictMode
                            ? "ON (503 Fail-Closed)"
                            : "OFF (Fail-Open)"}
                        </div>
                        {state.dbHealth.counts && (
                          <div>
                            Seeded: {state.dbHealth.counts.workspaces} ws /{" "}
                            {state.dbHealth.counts.workflows} wf
                          </div>
                        )}
                      </div>
                    )}
                    <div>
                      AI Bridge: {state.aiMode} ({state.aiSourceBadge})
                    </div>
                    <div>Circuit: {state.aiCircuitState}</div>
                    <div>
                      Quota Utilization: {quotaRatio}% ({metrics.points}/
                      {preset.quotaLimit})
                    </div>
                  </div>
                  {state.savedWorkflows.length > 0 && (
                    <div className="space-y-1">
                      <label
                        htmlFor="workflow-snapshot-select"
                        className="text-[11px] text-slate-400 block"
                      >
                        Switch Saved Snapshot:
                      </label>
                      <select
                        id="workflow-snapshot-select"
                        data-testid="workflow-snapshot-select"
                        value={state.activeWorkflowId ?? ""}
                        onChange={(e) => {
                          if (e.target.value) {
                            void state.loadWorkflowById(e.target.value);
                          }
                        }}
                        className="w-full bg-slate-950 border border-slate-700 text-slate-200 text-xs rounded-lg px-2 py-1.5"
                      >
                        <option value="">
                          Live Draft ({state.savedWorkflows.length} saved)
                        </option>
                        {state.savedWorkflows.map((wf) => (
                          <option key={wf.id} value={wf.id}>
                            {wf.title} ({wf.nodes.length}S)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}
            </div>
          </header>

          {state.authEnforced && !state.authenticatedUserEmail && (
            <div
              data-testid="auth-required-banner"
              className="px-3 pt-2 shrink-0"
            >
              <AlertBanner tone="warning">
                Enterprise Auth enforcement is active for this environment.{" "}
                <a
                  href="/api/auth/signin"
                  className="underline font-semibold text-white hover:text-blue-200"
                >
                  Sign in with Auth.js
                </a>{" "}
                to sync workspace snapshots and quotas.
              </AlertBanner>
            </div>
          )}

          {!canWriteWorkflow && (
            <div
              data-testid="rbac-readonly-banner"
              className="px-3 pt-2 shrink-0"
            >
              <AlertBanner tone="warning">
                Read-only RBAC preview active ({state.activeEnterpriseRole} in{" "}
                {state.activeWorkspaceId}): workflow topology mutations and
                snapshot saves are locked. Open RBAC to switch role.
              </AlertBanner>
            </div>
          )}

          {state.workspaceQuota &&
            (state.workspaceQuota.softWarning ||
              state.workspaceQuota.exceedsQuota) && (
              <div
                data-testid="workspace-quota-banner"
                className="px-3 pt-2 shrink-0"
              >
                <AlertBanner
                  tone={
                    state.workspaceQuota.exceedsQuota ? "danger" : "warning"
                  }
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {state.workspaceQuota.exceedsQuota
                        ? `Workspace quota exhausted (${state.workspaceQuota.usedPoints} / ${state.workspaceQuota.quotaPoints} pts).`
                        : `Workspace quota warning: ${state.workspaceQuota.utilizationPercent}% used (${state.workspaceQuota.remainingPoints} pts remaining).`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsGovernanceModalOpen(true)}
                      className="underline font-semibold text-white hover:text-cyan-200 cursor-pointer"
                    >
                      Manage Plan &amp; Quota
                    </button>
                  </div>
                </AlertBanner>
              </div>
            )}

          {/* Compact Single-Strip Business Requirements Bar (Default = All Workflow) */}
          {state.panelVisibility.requirementBar && (
            <BusinessRequirementExplorerBar
              onOpenManageModal={() => {
                setBundleModalTab("crud");
                setIsBundleModalOpen(true);
              }}
            />
          )}

          {/* Mobile Sticky Cost Bar (< 1024px) */}
          <div
            data-testid="mobile-sticky-cost-bar"
            className="lg:hidden sticky top-0 z-20 bg-slate-950/95 backdrop-blur border-b border-slate-800 px-3 py-2 flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-md border ${
                  metrics.overQuota
                    ? "bg-rose-950/60 border-rose-500/40 text-rose-300"
                    : "bg-emerald-950/50 border-emerald-500/30 text-emerald-300"
                }`}
              >
                {metrics.points}/{preset.quotaLimit} Pts
              </span>
              <span
                className={`text-sm font-extrabold font-mono ${
                  metrics.overQuota ? "text-rose-400" : "text-white"
                }`}
              >
                {metrics.cost.toLocaleString()} THB
              </span>
            </div>
            <button
              type="button"
              data-testid="mobile-reset-btn"
              onClick={() => state.resetWorkflow()}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-[11px] text-slate-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>

          {/* Main Studio Stage: Primary Canvas (>= 70% Viewport) + Floating Slide-Over Drawers */}
          <div className="flex-1 relative flex flex-col lg:block overflow-hidden pb-16 lg:pb-0">
            {/* Interactive Canvas Layer */}
            <div
              data-testid="panel-diagram"
              className={
                state.activeMobileTab === "diagram"
                  ? "flex-1 flex flex-col lg:contents"
                  : "hidden lg:contents flex-1"
              }
            >
              <StateCanvasSvg />
            </div>

            {/* Left Floating Drawer: Orchestrator Control Plane */}
            <section
              id="panel-build"
              data-testid="panel-build"
              aria-label="Orchestrator Control Plane Drawer"
              className={`${
                state.activeMobileTab === "build"
                  ? "block flex-1 overflow-y-auto p-2"
                  : "hidden"
              } ${
                state.panelVisibility.leftSidebar
                  ? "lg:block lg:p-0 lg:absolute lg:top-3 lg:bottom-3 lg:left-3 lg:w-80 lg:z-20"
                  : "lg:hidden"
              }`}
            >
              <LeftOrchestratorSidebar
                onOpenCustomModal={() => setIsCustomModalOpen(true)}
                onClose={() => state.toggleCanvasPanel("leftSidebar")}
              />
            </section>

            {/* Right Floating Drawer: Engineer & Client Inspector */}
            <section
              id="panel-inspect"
              data-testid="panel-inspect"
              aria-label="Inspector Drawer"
              className={`${
                state.activeMobileTab === "inspect"
                  ? "block flex-1 overflow-y-auto p-2"
                  : "hidden"
              } ${
                state.panelVisibility.rightSidebar
                  ? "lg:block lg:p-0 lg:absolute lg:top-3 lg:bottom-3 lg:right-3 lg:w-[25rem] lg:z-20"
                  : "lg:hidden"
              }`}
            >
              <RightInspectorSidebar
                onClose={() => state.toggleCanvasPanel("rightSidebar")}
              />
            </section>
          </div>

          {/* Mobile Bottom Tab Bar (Thumb-zone Navigation above z-40 floating terminal toggle) */}
          <div
            data-testid="mobile-workbench-tabs"
            role="tablist"
            aria-label="Mobile Workbench Navigation"
            className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-slate-900/95 backdrop-blur border-t border-slate-800 grid grid-cols-3 px-2 py-1.5 gap-1.5"
          >
            {(
              [
                {
                  id: "build",
                  label: "Orchestrate",
                  icon: <Bot className="w-4 h-4" />,
                },
                {
                  id: "diagram",
                  label: "Diagram",
                  icon: <GitBranch className="w-4 h-4" />,
                },
                {
                  id: "inspect",
                  label: "Inspect",
                  icon: <SlidersHorizontal className="w-4 h-4" />,
                },
              ] as const
            ).map(({ id, label, icon }) => {
              const selected = state.activeMobileTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  data-testid={`mobile-tab-${id}`}
                  aria-selected={selected}
                  onClick={() => state.setMobileTab(id)}
                  className={`min-h-[44px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    selected
                      ? "bg-indigo-600 text-white shadow-lg shadow-indigo-600/30"
                      : "bg-slate-950 text-slate-400 border border-slate-800 hover:text-white"
                  }`}
                >
                  {icon}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Custom State Insertion Modal */}
      <CustomStateModal
        open={isCustomModalOpen}
        onClose={() => setIsCustomModalOpen(false)}
      />

      {/* Portable JSON Export/Import & Full Interactive CRUD Modal */}
      <JsonBundleAndCrudModal
        open={isBundleModalOpen}
        initialTab={bundleModalTab}
        onClose={() => {
          setIsBundleModalOpen(false);
          // If the user started a Blank Canvas or imported JSON while on Hub, switch into Studio immediately
          if (
            viewSurface === "hub" &&
            useStateFlowStore.getState().isCustomAstOverride
          ) {
            setViewSurface("studio");
          }
        }}
      />

      {/* Enterprise Governance & Multi-Tenant RBAC Modal */}
      <GovernanceControlPlaneModal
        open={isGovernanceModalOpen}
        onClose={() => setIsGovernanceModalOpen(false)}
      />

      {/* Resilient Toast & Manual Clipboard Fallback Banner */}
      <StateFlowToastAndFallbackBanner />
    </div>
  );
}
