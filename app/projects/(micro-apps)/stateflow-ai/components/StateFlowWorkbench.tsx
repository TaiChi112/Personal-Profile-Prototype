"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BookmarkPlus,
  Briefcase,
  Check,
  Code2,
  Cpu,
  Database,
  Layers,
  Network,
  Plug,
  RotateCcw,
  SearchCheck,
  Share2,
  SlidersHorizontal,
} from "lucide-react";
import {
  MobileWorkbenchTabSchema,
  RolePerspectiveSchema,
  isPresetSlug,
  type MobileWorkbenchTab,
} from "@/app/lib/stateflow/contracts";
import { calculateComplexityMetrics } from "../engine/complexityEngine";
import type { RolePerspective, WorkflowPresetId } from "../engine/types";
import { WORKFLOW_PRESETS } from "../store/presets";
import { composeGraph, useStateFlowStore } from "../store/useStateFlowStore";
import { CustomStateModal } from "./CustomStateModal";
import { LeftOrchestratorSidebar } from "./LeftOrchestratorSidebar";
import { RightInspectorSidebar } from "./RightInspectorSidebar";
import { StateCanvasSvg } from "./StateCanvasSvg";

const ROLE_OPTIONS: {
  id: RolePerspective;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "client", label: "Client ROI", Icon: Briefcase },
  { id: "qa", label: "QA Tests", Icon: SearchCheck },
  { id: "dev", label: "Dev JSON AST", Icon: Code2 },
  { id: "mcp", label: "MCP Tools", Icon: Plug },
];

const MOBILE_TABS: {
  id: MobileWorkbenchTab;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "build", label: "Build", Icon: SlidersHorizontal },
  { id: "diagram", label: "Diagram", Icon: Network },
  { id: "inspect", label: "Inspect", Icon: Code2 },
];

const PRESET_ORDER: WorkflowPresetId[] = ["ecommerce", "pms", "fintech"];

export interface StateFlowWorkbenchProps {
  /** Optional clean URL preset slug (/projects/stateflow-ai/[presetId]). */
  initialPresetId?: WorkflowPresetId;
}

export function StateFlowWorkbench({
  initialPresetId,
}: StateFlowWorkbenchProps) {
  const state = useStateFlowStore();
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const hasHydratedUrlRef = useRef(false);

  // Hydrate initial URL query/route state cleanly without Suspense bailout.
  useEffect(() => {
    if (hasHydratedUrlRef.current) return;
    hasHydratedUrlRef.current = true;

    const search =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search)
        : null;

    const targetPreset =
      initialPresetId ??
      (() => {
        const param = search?.get("preset");
        return isPresetSlug(param) ? param : undefined;
      })();

    if (
      targetPreset &&
      targetPreset !== useStateFlowStore.getState().presetId
    ) {
      useStateFlowStore.getState().setPreset(targetPreset);
    }

    const roleParam = search?.get("role");
    const parsedRole = RolePerspectiveSchema.safeParse(roleParam);
    if (parsedRole.success) {
      useStateFlowStore.getState().setRole(parsedRole.data);
    }

    const tabParam = search?.get("tab");
    const parsedTab = MobileWorkbenchTabSchema.safeParse(tabParam);
    if (parsedTab.success) {
      useStateFlowStore.getState().setMobileTab(parsedTab.data);
    }

    const workflowParam = search?.get("workflow");
    void useStateFlowStore
      .getState()
      .loadWorkflowsFromApi()
      .then(() => {
        if (workflowParam) {
          void useStateFlowStore.getState().loadWorkflowById(workflowParam);
        }
      });
  }, [initialPresetId]);

  // Keep shareable URL synchronized with active workspace controls.
  useEffect(() => {
    if (!hasHydratedUrlRef.current || typeof window === "undefined") return;

    const url = new URL(window.location.href);
    const presetRoutePattern =
      /^(.*\/projects\/stateflow-ai)\/(ecommerce|pms|fintech)\/?$/;
    const routeMatch = url.pathname.match(presetRoutePattern);

    if (routeMatch) {
      url.pathname = `${routeMatch[1]}/${state.presetId}`;
      url.searchParams.delete("preset");
    } else {
      url.searchParams.set("preset", state.presetId);
    }

    url.searchParams.set("role", state.activeRole);
    url.searchParams.set("tab", state.activeMobileTab);
    if (state.activeWorkflowId) {
      url.searchParams.set("workflow", state.activeWorkflowId);
    } else {
      url.searchParams.delete("workflow");
    }

    const nextRelativeUrl = `${url.pathname}${url.search}${url.hash}`;
    const currentRelativeUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextRelativeUrl !== currentRelativeUrl) {
      window.history.replaceState(null, "", nextRelativeUrl);
    }
  }, [
    state.presetId,
    state.activeRole,
    state.activeMobileTab,
    state.activeWorkflowId,
  ]);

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

  const quotaPct = Math.min(
    100,
    Math.round((metrics.points / preset.quotaLimit) * 100),
  );

  const costDeltaLabel =
    metrics.costDeltaFromBase === 0
      ? "ฐานราคาเริ่มต้น"
      : metrics.costDeltaFromBase > 0
        ? `+${metrics.costDeltaFromBase.toLocaleString()} THB`
        : `${metrics.costDeltaFromBase.toLocaleString()} THB`;

  const handleCopyShareUrl = async () => {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard?.writeText(window.location.href);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    } catch {
      setShareCopied(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] lg:h-[calc(100vh-4rem)] w-full flex flex-col bg-slate-950 text-slate-200 overflow-x-hidden lg:overflow-hidden pb-16 lg:pb-0">
      {/* Executive Dashboard Header */}
      <header className="bg-slate-900 border-b border-slate-800 px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 shrink-0 z-20">
        {/* Left: Brand & Workflow Preset Switcher */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center font-bold text-white shadow-lg shadow-indigo-500/20 shrink-0">
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-bold text-white tracking-wide">
                StateFlow AI
              </h1>
              <span className="text-[10px] bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-2 py-0.5 rounded-full font-medium">
                Living SSOT &amp; Cost Engine
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Multi-Perspective N x N State Machine (Bridge Mode:{" "}
              {state.aiMode === "AUTO"
                ? "Gemini -> Local Fallback"
                : "Local SSOT Only"}
              )
            </p>
          </div>

          {/* Preset Selector */}
          <div className="flex items-center gap-1.5 bg-slate-800/80 border border-slate-700 rounded-lg px-2.5 py-1.5 ml-0 sm:ml-2 min-h-[40px] lg:min-h-0">
            <Layers className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <label htmlFor="preset-select" className="sr-only">
              Workflow Preset
            </label>
            <select
              id="preset-select"
              value={state.presetId}
              onChange={(e) =>
                state.setPreset(e.target.value as WorkflowPresetId)
              }
              className="bg-transparent text-xs font-medium text-slate-200 focus:outline-none cursor-pointer pr-1"
            >
              {PRESET_ORDER.map((id) => (
                <option key={id} value={id} className="bg-slate-900 text-white">
                  {WORKFLOW_PRESETS[id].name}
                </option>
              ))}
            </select>
          </div>

          {/* Mock/REST Saved Workflow Snapshot Controls */}
          <div className="flex items-center gap-1.5 bg-slate-950/80 border border-slate-800 rounded-lg px-2 py-1">
            <Database className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <label htmlFor="workflow-snapshot-select" className="sr-only">
              Saved Workflow Snapshot
            </label>
            <select
              id="workflow-snapshot-select"
              data-testid="workflow-snapshot-select"
              value={state.activeWorkflowId ?? ""}
              onChange={(e) => {
                const nextId = e.target.value;
                if (nextId) {
                  void state.loadWorkflowById(nextId);
                }
              }}
              className="bg-transparent text-[11px] text-slate-300 focus:outline-none cursor-pointer max-w-[140px] sm:max-w-[190px]"
            >
              <option value="" className="bg-slate-900 text-slate-300">
                Live Draft ({state.savedWorkflows.length} saved)
              </option>
              {state.savedWorkflows.map((wf) => (
                <option
                  key={wf.id}
                  value={wf.id}
                  className="bg-slate-900 text-white"
                >
                  {wf.title}
                </option>
              ))}
            </select>

            <button
              type="button"
              data-testid="save-workflow-btn"
              disabled={state.isWorkflowSyncing}
              onClick={() => void state.saveWorkflowSnapshotToApi()}
              title="บันทึก Snapshot ผ่าน POST /api/stateflow/workflows"
              className="text-[11px] bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 px-2 py-1 rounded flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <BookmarkPlus className="w-3 h-3" />
              <span className="hidden sm:inline">
                {state.isWorkflowSyncing ? "Saving..." : "Save API"}
              </span>
            </button>

            <button
              type="button"
              data-testid="copy-share-url-btn"
              onClick={() => void handleCopyShareUrl()}
              title="คัดลอก Shareable URL"
              className="text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 px-2 py-1 rounded flex items-center gap-1 cursor-pointer"
            >
              {shareCopied ? (
                <Check className="w-3 h-3 text-emerald-400" />
              ) : (
                <Share2 className="w-3 h-3" />
              )}
              <span className="hidden xl:inline">
                {shareCopied ? "Copied" : "Share URL"}
              </span>
            </button>
          </div>
        </div>

        {/* Center: 4-Role Perspective Switcher */}
        <div className="flex items-center bg-slate-800 p-1 rounded-lg border border-slate-700 overflow-x-auto max-w-full">
          {ROLE_OPTIONS.map(({ id, label, Icon }) => {
            const isActive = state.activeRole === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => state.setRole(id)}
                className={`min-h-[38px] lg:min-h-0 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  isActive
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-300 hover:text-white hover:bg-slate-700/60"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Right: Real-Time Cost & Complexity Quota Engine */}
        <div className="hidden lg:flex flex-wrap items-center gap-4">
          <div className="flex flex-col">
            <div className="flex justify-between items-center text-[11px] mb-1 gap-3">
              <span className="text-slate-400">Complexity Quota</span>
              <span
                className={`font-mono font-bold ${
                  metrics.overQuota ? "text-rose-400" : "text-cyan-400"
                }`}
              >
                {metrics.points} / {preset.quotaLimit} Pts
              </span>
            </div>
            <div className="w-36 sm:w-44 h-2 bg-slate-800 rounded-full overflow-hidden border border-slate-700">
              <div
                className={`h-full transition-all duration-300 ${
                  metrics.overQuota
                    ? "bg-rose-500"
                    : "bg-gradient-to-r from-cyan-400 to-indigo-500"
                }`}
                style={{ width: `${quotaPct}%` }}
              />
            </div>
          </div>

          <div className="border-l border-slate-800 pl-4 flex flex-col">
            <span className="text-[10px] text-slate-400 uppercase tracking-wider">
              Estimated Project Cost
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-base sm:text-lg font-bold font-mono text-emerald-400">
                {metrics.cost.toLocaleString()} THB
              </span>
              <span
                className={`text-[11px] px-1.5 py-0.5 rounded font-medium ${
                  metrics.costDeltaFromBase === 0
                    ? "bg-slate-800 text-slate-300"
                    : metrics.costDeltaFromBase > 0
                      ? "bg-amber-500/20 text-amber-300"
                      : "bg-emerald-500/20 text-emerald-300"
                }`}
              >
                {costDeltaLabel}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => state.resetWorkflow()}
            title="รีเซ็ต Workflow เป็นค่าเริ่มต้นของ Preset ปัจจุบัน"
            className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded-lg border border-slate-700 transition flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </header>

      {/* Mobile Sticky Live Cost & Quota Pill (< lg) */}
      <div
        data-testid="mobile-sticky-cost-bar"
        className="lg:hidden sticky top-0 z-20 bg-slate-900/95 backdrop-blur border-b border-slate-800 px-3 py-2 flex items-center justify-between gap-2 shrink-0"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded border ${
              metrics.overQuota
                ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
                : "bg-cyan-500/15 text-cyan-300 border-cyan-500/30"
            }`}
          >
            Quota {metrics.points}/{preset.quotaLimit}p
          </span>
          <span className="text-xs font-mono font-bold text-emerald-400 truncate">
            THB {metrics.cost.toLocaleString()}
          </span>
        </div>

        <button
          type="button"
          data-testid="mobile-reset-btn"
          onClick={() => state.resetWorkflow()}
          className="min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-[11px] flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset</span>
        </button>
      </div>

      {/* Main 3-Column Workspace on Desktop, Single Focused Panel on Mobile */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden min-h-0">
        <div
          data-testid="panel-build"
          className={
            state.activeMobileTab === "build"
              ? "flex flex-col flex-1 min-h-0 lg:contents"
              : "hidden lg:contents"
          }
        >
          <LeftOrchestratorSidebar
            onOpenCustomModal={() => setIsCustomModalOpen(true)}
          />
        </div>

        <div
          data-testid="panel-diagram"
          className={
            state.activeMobileTab === "diagram"
              ? "flex flex-col flex-1 min-h-[380px] lg:contents"
              : "hidden lg:contents"
          }
        >
          <StateCanvasSvg />
        </div>

        <div
          data-testid="panel-inspect"
          className={
            state.activeMobileTab === "inspect"
              ? "flex flex-col flex-1 min-h-0 lg:contents"
              : "hidden lg:contents"
          }
        >
          <RightInspectorSidebar />
        </div>
      </div>

      {/* Mobile Fixed Thumb-Zone Bottom Tab Bar (< lg) */}
      <nav
        aria-label="Mobile Workbench Navigation"
        data-testid="mobile-workbench-tabs"
        role="tablist"
        className="lg:hidden fixed bottom-0 inset-x-0 z-50 bg-slate-900/95 backdrop-blur border-t border-slate-800 px-2 py-1.5 flex items-center gap-1.5 shadow-[0_-8px_24px_rgba(0,0,0,0.45)]"
      >
        {MOBILE_TABS.map(({ id, label, Icon }) => {
          const isActive = state.activeMobileTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={`mobile-tab-${id}`}
              onClick={() => state.setMobileTab(id)}
              className={`min-h-[44px] flex-1 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                isActive
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-slate-800/60 text-slate-300 hover:bg-slate-800"
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Add Custom State Modal */}
      <CustomStateModal
        open={isCustomModalOpen}
        onClose={() => setIsCustomModalOpen(false)}
      />
    </div>
  );
}
