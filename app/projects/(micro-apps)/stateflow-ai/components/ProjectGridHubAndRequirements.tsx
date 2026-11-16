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
import { Badge, Button, Card } from "@/app/components/primitives";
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
            <Button
              size="sm"
              variant="secondary"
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
            >
              <Server className="w-3.5 h-3.5 text-slate-400" />
              <span>Engine Status</span>
            </Button>
            <Button
              size="sm"
              variant="secondary"
              data-testid="open-bundle-modal-btn"
              onClick={onOpenImportModal}
            >
              <FileJson className="w-3.5 h-3.5 text-cyan-400" />
              <span>Import .stateflow.json</span>
            </Button>
            <Button size="sm" variant="primary" onClick={onStartBlank}>
              <Plus className="w-4 h-4" />
              <span>New Blank Canvas</span>
            </Button>

            {showDiagnostics && (
              <Card
                tone="elevated"
                role="dialog"
                aria-modal="false"
                aria-label="Engine Status and Runtime Diagnostics"
                data-testid="hub-diagnostics-popover"
                className="absolute right-0 top-12 w-72 p-3.5 shadow-2xl z-30 text-xs space-y-2"
              >
                <div className="flex items-center justify-between text-slate-200 font-semibold">
                  <span>Runtime Diagnostics</span>
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => setShowDiagnostics(false)}
                    aria-label="Close Diagnostics Popover"
                    data-testid="close-hub-diagnostics-btn"
                    className="p-1 h-auto"
                  >
                    <X className="w-3.5 h-3.5" />
                  </Button>
                </div>
                <div className="space-y-1 text-[11px] font-mono text-slate-300 bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <span>
                      Storage:{" "}
                      {state.persistenceModeBadge === "postgresql"
                        ? "PostgreSQL (Prisma Active)"
                        : "In-Memory Fallback (DB Ready)"}
                    </span>
                    <Button
                      size="xs"
                      variant="ghost"
                      data-testid="hub-refresh-db-health-btn"
                      aria-label="Refresh Database Health"
                      onClick={() => void state.fetchDbHealth()}
                      className="text-cyan-400 hover:text-cyan-300 p-1 h-auto"
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${
                          state.isDbHealthChecking ? "animate-spin" : ""
                        }`}
                      />
                    </Button>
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
              </Card>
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
                <Button
                  key={item.presetId}
                  layout="card"
                  variant="subtle"
                  data-testid={`grid-card-${item.presetId}`}
                  onClick={() => onSelectPreset(item.presetId)}
                  className="p-5 h-auto rounded-2xl border-slate-800 bg-slate-900/70 hover:bg-slate-900 hover:border-indigo-500/60 gap-4 group shadow-lg font-normal whitespace-normal"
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
                </Button>
              );
            })}

            {/* Blank Canvas Card */}
            <Button
              layout="card"
              variant="outline"
              data-testid="grid-card-blank"
              onClick={onStartBlank}
              className="p-5 h-auto rounded-2xl border-dashed border-cyan-500/40 bg-cyan-950/10 hover:bg-cyan-950/20 hover:border-cyan-400 gap-4 group font-normal whitespace-normal"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Badge variant="info">CUSTOM / PORTABLE JSON</Badge>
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
            </Button>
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
                <Button
                  key={wf.id}
                  layout="card"
                  variant="subtle"
                  onClick={() => onLoadSavedWorkflow?.(wf.id)}
                  className="p-3.5 h-auto rounded-xl border-slate-800 bg-slate-900/50 hover:bg-slate-900 hover:border-emerald-500/50 flex-row items-center gap-3 font-normal whitespace-normal"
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
                </Button>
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
          <Button
            size="xs"
            variant={
              state.selectedRequirementId === "ALL" ? "subtle" : "secondary"
            }
            data-testid="req-card-ALL"
            aria-pressed={state.selectedRequirementId === "ALL"}
            onClick={() => state.setSelectedRequirement("ALL")}
            className={`shrink-0 ${
              state.selectedRequirementId === "ALL"
                ? "bg-indigo-600/30 border-indigo-400 text-white"
                : ""
            }`}
          >
            All Workflow ({nodes.length} States)
          </Button>

          {state.requirements.map((req) => {
            const selected = state.selectedRequirementId === req.id;
            const slice = calculateRequirementSliceMetrics(req, nodes, edges);
            return (
              <Button
                key={req.id}
                size="xs"
                variant={selected ? "subtle" : "secondary"}
                data-testid={`req-card-${req.id}`}
                aria-pressed={selected}
                onClick={() => state.setSelectedRequirement(req.id)}
                className={`shrink-0 font-normal ${
                  selected ? "bg-cyan-950/70 border-cyan-400 text-white" : ""
                }`}
              >
                <span className="font-mono text-[10px] text-cyan-300 font-semibold">
                  {req.code}
                </span>
                <span className="truncate max-w-[140px]">{req.title}</span>
                <span className="text-[10px] font-mono text-emerald-300 hidden md:inline">
                  {slice.points}p
                </span>
              </Button>
            );
          })}
        </div>

        {/* Compact Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {activeReq && (
            <Button
              size="xs"
              variant="secondary"
              data-testid="toggle-req-ac-details"
              onClick={() => setShowAcDetails((v) => !v)}
              className="text-cyan-300 hover:border-cyan-500/60"
            >
              <span>Spec Details ({activeReq.acceptanceCriteria.length})</span>
              {showAcDetails ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </Button>
          )}

          <div className="inline-flex rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-[10px] gap-0.5">
            <Button
              size="xs"
              variant={
                state.requirementFilterMode === "dim" ? "primary" : "ghost"
              }
              data-testid="req-filter-mode-dim"
              onClick={() => state.setRequirementFilterMode("dim")}
              className="px-2 py-1"
            >
              <Filter className="w-2.5 h-2.5" />
              <span>Dim 20%</span>
            </Button>
            <Button
              size="xs"
              variant={
                state.requirementFilterMode === "isolate" ? "primary" : "ghost"
              }
              data-testid="req-filter-mode-isolate"
              onClick={() => state.setRequirementFilterMode("isolate")}
              className="px-2 py-1"
            >
              Isolate
            </Button>
          </div>

          <Button size="xs" variant="secondary" onClick={onOpenManageModal}>
            <SlidersHorizontal className="w-3 h-3" />
            <span className="hidden sm:inline">Edit Specs</span>
          </Button>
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
