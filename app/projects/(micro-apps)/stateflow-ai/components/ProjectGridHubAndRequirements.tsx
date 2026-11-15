"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileJson,
  Filter,
  FolderKanban,
  Layers,
  ListChecks,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { calculateRequirementSliceMetrics } from "../engine/bundleEngine";
import type { WorkflowPresetId } from "../engine/types";
import {
  PRESET_BUSINESS_REQUIREMENTS,
  WORKFLOW_PRESETS,
} from "../store/presets";
import { composeGraph, useStateFlowStore } from "../store/useStateFlowStore";

interface ProjectGridHubProps {
  onSelectPreset: (presetId: WorkflowPresetId) => void;
  onStartBlank: () => void;
  onOpenImportModal: () => void;
  onLoadSavedWorkflow?: (workflowId: string) => void;
}

export function StateFlowProjectGridHub({
  onSelectPreset,
  onStartBlank,
  onOpenImportModal,
  onLoadSavedWorkflow,
}: ProjectGridHubProps) {
  const state = useStateFlowStore();
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  useEffect(() => {
    if (!showDiagnostics || typeof window === "undefined") return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowDiagnostics(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showDiagnostics]);

  const presetCards: Array<{
    presetId: WorkflowPresetId;
    badgeColor: string;
    domainLabel: string;
  }> = [
    {
      presetId: "ecommerce",
      badgeColor: "text-cyan-300 border-cyan-500/30 bg-cyan-950/30",
      domainLabel: "Retail & Payment State Machine",
    },
    {
      presetId: "pms",
      badgeColor: "text-indigo-300 border-indigo-500/30 bg-indigo-950/30",
      domainLabel: "HR Governance & Approval Cycle",
    },
    {
      presetId: "fintech",
      badgeColor: "text-emerald-300 border-emerald-500/30 bg-emerald-950/30",
      domainLabel: "FinTech Underwriting & e-KYC",
    },
  ];

  return (
    <section
      data-testid="project-grid-hub"
      className="flex-1 overflow-y-auto bg-slate-950 px-4 sm:px-8 py-8 sm:py-10"
    >
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Clean Directory Hero */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 border-b border-slate-800/80">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-cyan-300 bg-cyan-950/40 border border-cyan-500/30 px-2.5 py-1 rounded-full">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>
                Engineer-Controlled State Architecture &amp; AI Agent Specs
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              StateFlow AI
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              เลือกโปรเจกต์เพื่อสำรวจ Business Requirements รายข้อควบคู่กับ State
              Diagram ภาพรวม หรือสร้าง Blank Canvas ใหม่ภายใต้ Guardrails ที่ Engineer
              กำหนดสำหรับสั่งงาน AI Agent
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 relative">
            <button
              type="button"
              data-testid="hub-diagnostics-btn"
              aria-label="Engine Status & Diagnostics"
              aria-haspopup="dialog"
              aria-expanded={showDiagnostics}
              onClick={() => {
                const nextOpen = !showDiagnostics;
                setShowDiagnostics(nextOpen);
                if (nextOpen) {
                  void state.fetchDbHealth();
                }
              }}
              className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Server className="w-3.5 h-3.5 text-slate-400" />
              <span>Engine Status</span>
            </button>
            <button
              type="button"
              data-testid="open-bundle-modal-btn"
              onClick={onOpenImportModal}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileJson className="w-3.5 h-3.5 text-cyan-400" />
              <span>Import .stateflow.json</span>
            </button>
            <button
              type="button"
              onClick={onStartBlank}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-lg shadow-indigo-600/20 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Blank Canvas</span>
            </button>

            {showDiagnostics && (
              <div
                role="dialog"
                aria-modal="false"
                aria-label="Engine Status and Runtime Diagnostics"
                data-testid="hub-diagnostics-popover"
                className="absolute right-0 top-12 w-72 p-3.5 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl z-30 text-xs space-y-2"
              >
                <div className="flex items-center justify-between text-slate-200 font-semibold">
                  <span>Runtime Diagnostics</span>
                  <button
                    type="button"
                    onClick={() => setShowDiagnostics(false)}
                    aria-label="Close Diagnostics Popover"
                    data-testid="close-hub-diagnostics-btn"
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="space-y-1 text-[11px] font-mono text-slate-300 bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <span>
                      Storage:{" "}
                      {state.persistenceModeBadge === "postgresql"
                        ? "PostgreSQL (Prisma Active)"
                        : "In-Memory Fallback (DB Ready)"}
                    </span>
                    <button
                      type="button"
                      data-testid="hub-refresh-db-health-btn"
                      aria-label="Refresh Database Health"
                      onClick={() => void state.fetchDbHealth()}
                      className="text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${
                          state.isDbHealthChecking ? "animate-spin" : ""
                        }`}
                      />
                    </button>
                  </div>
                  {state.dbHealth && (
                    <div className="text-[10px] text-slate-400 pt-0.5 border-t border-slate-800/80 space-y-0.5">
                      <div>
                        DB Probe: {state.dbHealth.status.toUpperCase()} (tables{" "}
                        {state.dbHealth.presentTables.length}/8
                        {state.dbHealth.latencyMs !== null
                          ? `, ${state.dbHealth.latencyMs}ms`
                          : ""}
                        )
                      </div>
                      <div>
                        Strict DB:{" "}
                        {state.dbHealth.strictMode
                          ? "ON (503)"
                          : "OFF (Fail-Open)"}
                      </div>
                    </div>
                  )}
                  <div>Execution Gate: Engineer Spec -&gt; Local/Bridge</div>
                  <div>Source Badge: {state.aiSourceBadge}</div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Project Cards Grid */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <FolderKanban className="w-3.5 h-3.5 text-indigo-400" />
              <span>State Diagram Blueprints</span>
            </h2>
            <span className="text-xs text-slate-500">
              Select a workflow to inspect Requirements &amp; State Topology
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {presetCards.map((item) => {
              const preset = WORKFLOW_PRESETS[item.presetId];
              const reqs = PRESET_BUSINESS_REQUIREMENTS[item.presetId];
              return (
                <button
                  key={item.presetId}
                  type="button"
                  data-testid={`grid-card-${item.presetId}`}
                  onClick={() => onSelectPreset(item.presetId)}
                  className="text-left p-5 rounded-2xl border border-slate-800 bg-slate-900/70 hover:bg-slate-900 hover:border-indigo-500/60 transition-all flex flex-col justify-between gap-4 cursor-pointer group shadow-lg"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded-md border ${item.badgeColor}`}
                      >
                        {reqs.length} BUSINESS REQS
                      </span>
                      <span className="text-xs font-mono text-slate-300">
                        {preset.basePoints} Pts
                      </span>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400 mb-0.5">
                        {item.domainLabel}
                      </div>
                      <h3 className="text-sm font-bold text-white group-hover:text-cyan-200 transition-colors">
                        {preset.name}
                      </h3>
                      <p className="text-xs text-slate-400 mt-1.5 line-clamp-2 leading-relaxed">
                        {preset.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
                    <span className="text-slate-400 font-mono">
                      {preset.baseNodes.length} States /{" "}
                      {preset.baseEdges.length} Edges
                    </span>
                    <span className="text-indigo-300 group-hover:text-cyan-300 font-semibold inline-flex items-center gap-1">
                      <span>Open Studio</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </span>
                  </div>
                </button>
              );
            })}

            {/* Blank Canvas Card */}
            <button
              type="button"
              data-testid="grid-card-blank"
              onClick={onStartBlank}
              className="text-left p-5 rounded-2xl border border-dashed border-cyan-500/40 bg-cyan-950/10 hover:bg-cyan-950/20 hover:border-cyan-400 transition-all flex flex-col justify-between gap-4 cursor-pointer group"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-md border text-cyan-300 border-cyan-500/30 bg-cyan-500/10">
                    CUSTOM / PORTABLE JSON
                  </span>
                  <Plus className="w-4 h-4 text-cyan-400 group-hover:scale-110 transition-transform" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-cyan-200">
                    + New Blank Canvas
                  </h3>
                  <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                    เริ่มกระดาน State ใหม่ตั้งแต่ต้น หรือ Import ไฟล์ .stateflow.json ที่
                    Export เก็บไว้กลับมาสานต่อ
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
                <span className="text-slate-400 font-mono">
                  Supports Full &amp; Slice JSON
                </span>
                <span className="text-cyan-300 font-semibold inline-flex items-center gap-1">
                  <span>Start Blank</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>
          </div>
        </div>

        {/* Saved Snapshots Quick Resume */}
        {state.savedWorkflows.length > 0 && (
          <div className="space-y-3 pt-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-emerald-400" />
              <span>Saved Snapshots ({state.savedWorkflows.length})</span>
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {state.savedWorkflows.slice(0, 6).map((wf) => (
                <button
                  key={wf.id}
                  type="button"
                  onClick={() => onLoadSavedWorkflow?.(wf.id)}
                  className="text-left p-3.5 rounded-xl border border-slate-800 bg-slate-900/50 hover:bg-slate-900 hover:border-emerald-500/50 transition flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-100 truncate">
                      {wf.title}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                      {wf.nodes.length} States · {wf.edges.length} Edges ·{" "}
                      {wf.businessRequirements?.length ?? 0} Reqs
                    </div>
                  </div>
                  <span className="text-[11px] font-medium text-emerald-300 shrink-0">
                    Resume
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

interface BusinessRequirementBarProps {
  onOpenManageModal: () => void;
}

export function BusinessRequirementExplorerBar({
  onOpenManageModal,
}: BusinessRequirementBarProps) {
  const state = useStateFlowStore();
  const [showAcDetails, setShowAcDetails] = useState(false);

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

  const activeReq = state.requirements.find(
    (r) => r.id === state.selectedRequirementId,
  );
  const activeSlice = useMemo(
    () =>
      activeReq
        ? calculateRequirementSliceMetrics(activeReq, nodes, edges)
        : null,
    [activeReq, nodes, edges],
  );

  return (
    <section
      data-testid="business-requirement-bar"
      className="bg-slate-900/80 border-b border-slate-800 px-3 sm:px-5 py-2 shrink-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Horizontal Requirement Filter Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 max-w-full flex-1">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 mr-1 shrink-0">
            <ListChecks className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden sm:inline">Requirements:</span>
          </span>

          {/* Default: All Overview */}
          <button
            type="button"
            data-testid="req-card-ALL"
            aria-pressed={state.selectedRequirementId === "ALL"}
            onClick={() => state.setSelectedRequirement("ALL")}
            className={`shrink-0 px-2.5 py-1 rounded-lg border text-xs font-medium transition cursor-pointer ${
              state.selectedRequirementId === "ALL"
                ? "bg-indigo-600/30 border-indigo-400 text-white"
                : "bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700"
            }`}
          >
            All Workflow ({nodes.length} States)
          </button>

          {state.requirements.map((req) => {
            const selected = state.selectedRequirementId === req.id;
            const slice = calculateRequirementSliceMetrics(req, nodes, edges);
            return (
              <button
                key={req.id}
                type="button"
                data-testid={`req-card-${req.id}`}
                aria-pressed={selected}
                onClick={() => state.setSelectedRequirement(req.id)}
                className={`shrink-0 px-2.5 py-1 rounded-lg border text-xs transition flex items-center gap-1.5 cursor-pointer ${
                  selected
                    ? "bg-cyan-950/70 border-cyan-400 text-white"
                    : "bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700"
                }`}
              >
                <span className="font-mono text-[10px] text-cyan-300 font-semibold">
                  {req.code}
                </span>
                <span className="truncate max-w-[140px]">{req.title}</span>
                <span className="text-[10px] font-mono text-emerald-300 hidden md:inline">
                  {slice.points}p
                </span>
              </button>
            );
          })}
        </div>

        {/* Compact Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {activeReq && (
            <button
              type="button"
              data-testid="toggle-req-ac-details"
              onClick={() => setShowAcDetails((v) => !v)}
              className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-cyan-300 hover:border-cyan-500/60 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Spec Details ({activeReq.acceptanceCriteria.length})</span>
              {showAcDetails ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
          )}

          <div className="inline-flex rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-[10px]">
            <button
              type="button"
              data-testid="req-filter-mode-dim"
              onClick={() => state.setRequirementFilterMode("dim")}
              className={`px-2 py-1 rounded-md cursor-pointer inline-flex items-center gap-1 ${
                state.requirementFilterMode === "dim"
                  ? "bg-indigo-600 text-white font-semibold"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Filter className="w-2.5 h-2.5" />
              <span>Dim 20%</span>
            </button>
            <button
              type="button"
              data-testid="req-filter-mode-isolate"
              onClick={() => state.setRequirementFilterMode("isolate")}
              className={`px-2 py-1 rounded-md cursor-pointer ${
                state.requirementFilterMode === "isolate"
                  ? "bg-cyan-600 text-white font-semibold"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Isolate
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenManageModal}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] text-slate-200 inline-flex items-center gap-1 cursor-pointer"
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span className="hidden sm:inline">Edit Specs</span>
          </button>
        </div>
      </div>

      {/* Expandable Acceptance Criteria Drawer (On-Demand Only -> Keeps Canvas >= 70%) */}
      {activeReq && activeSlice && showAcDetails && (
        <div
          data-testid="selected-requirement-detail"
          className="mt-2 p-3 rounded-xl bg-slate-950/90 border border-cyan-500/30 flex flex-col lg:flex-row lg:items-start justify-between gap-3"
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-cyan-300 font-mono">
                {activeReq.code}
              </span>
              <span className="text-xs font-bold text-white">
                {activeReq.title}
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                {activeSlice.nodeCount} States / {activeSlice.edgeCount}{" "}
                Transitions · {activeSlice.points} Pts (~
                {activeSlice.estimatedCostThb.toLocaleString()} THB)
              </span>
            </div>
            <p className="text-xs text-slate-400">{activeReq.summary}</p>
          </div>
          <div className="flex flex-wrap gap-1.5 shrink-0 lg:max-w-lg">
            {activeReq.acceptanceCriteria.map((ac, idx) => (
              <span
                key={`${activeReq.id}-ac-${idx}`}
                className="text-[11px] text-slate-200 bg-slate-900 border border-slate-800 px-2 py-1 rounded-lg inline-flex items-center gap-1"
              >
                <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                <span>{ac}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
