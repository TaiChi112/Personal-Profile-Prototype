"use client";

import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  GitBranch,
  Lightbulb,
  Lock,
  Play,
  Plug,
  Printer,
  RefreshCw,
  Rocket,
  Send,
  ShieldCheck,
  Terminal,
  Undo2,
  X,
  Zap,
} from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import {
  generateChangeOrderQuotationMarkdown,
  generateMermaidStateDiagram,
  generatePlaywrightMbtSpec,
  generateQuotationReportMarkdown,
} from "../engine/codegenEngine";
import {
  ARCHITECTURAL_BASE_FEE_THB,
  applyWebhookCostOptimization,
  COMPLEXITY_WEIGHTS,
  COST_PER_POINT_THB,
  calculateComplexityMetrics,
} from "../engine/complexityEngine";
import { canPerformAction } from "../engine/rbacEngine";
import { computeSowDiff } from "../engine/sowDiffEngine";
import type { McpToolName } from "../engine/types";
import { WORKFLOW_PRESETS } from "../store/presets";
import { composeGraph, useStateFlowStore } from "../store/useStateFlowStore";
import { ComplianceEvidencePanel } from "./ComplianceEvidencePanel";

function downloadTextFile(filename: string, content: string, mimeType: string) {
  if (typeof window === "undefined") return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

interface RightInspectorSidebarProps {
  onClose?: () => void;
}

export function RightInspectorSidebar({
  onClose,
}: RightInspectorSidebarProps = {}) {
  const state = useStateFlowStore();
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

  const selectedNode =
    nodes.find((n) => n.id === state.selectedNodeId) || nodes[0];
  const incoming = selectedNode
    ? edges.filter((e) => e.to === selectedNode.id)
    : [];
  const outgoing = selectedNode
    ? edges.filter((e) => e.from === selectedNode.id)
    : [];

  const deltaNodes = nodes.length - preset.baseNodes.length;
  const deltaEdges = edges.length - preset.baseEdges.length;
  const deltaCost = metrics.costDeltaFromBase;

  const [justification, setJustification] = useState("");

  const sowDiff = useMemo(
    () =>
      state.activeSowBaseline
        ? computeSowDiff(state.activeSowBaseline, nodes, edges, metrics)
        : null,
    [state.activeSowBaseline, nodes, edges, metrics],
  );

  const nextCoSeq = state.changeOrders.reduce((max, item) => {
    const match = item.changeOrderNumber.match(/^CO-(\d{4})$/);
    if (!match) return max;
    const parsed = parseInt(match[1], 10);
    return isNaN(parsed) ? max : Math.max(max, parsed);
  }, 0);
  const nextCoId = `CO-${String(nextCoSeq + 1).padStart(4, "0")}`;

  // Dev AST JSON editor state
  const astPayloadString = useMemo(
    () =>
      JSON.stringify(
        {
          workflowId: preset.workflowSlug,
          metrics: {
            nodes: metrics.nodeCount,
            edges: metrics.edgeCount,
            cyclomatic: metrics.cyclomatic,
            quotaPts: metrics.points,
            estimatedCostTHB: metrics.cost,
          },
          nodes: nodes.map((n) => ({
            id: n.id,
            label: n.label,
            sub: n.sub,
            x: n.x,
            y: n.y,
            traffic: n.traffic,
          })),
          edges: edges.map((e) => ({
            id: e.id,
            from: e.from,
            to: e.to,
            label: e.label,
            type: e.type,
            prob: e.prob,
          })),
        },
        null,
        2,
      ),
    [preset.workflowSlug, metrics, nodes, edges],
  );

  const [devJsonInput, setDevJsonInput] = useState(astPayloadString);
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [qaSubTab, setQaSubTab] = useState<
    "paths" | "playwright" | "mermaid" | "compliance"
  >("paths");
  const [qaCopied, setQaCopied] = useState(false);
  const [mcpArgsInput, setMcpArgsInput] = useState(
    '{\n  "includeMetrics": true,\n  "format": "playwright"\n}',
  );

  const optimizationPreview = useMemo(
    () =>
      applyWebhookCostOptimization(
        nodes,
        edges,
        preset.quotaLimit,
        preset.baseCost,
      ),
    [nodes, edges, preset.quotaLimit, preset.baseCost],
  );

  const playwrightCode = useMemo(
    () => generatePlaywrightMbtSpec(preset, nodes, edges, metrics),
    [preset, nodes, edges, metrics],
  );

  const mermaidCode = useMemo(
    () => generateMermaidStateDiagram(preset.workflowSlug, nodes, edges),
    [preset.workflowSlug, nodes, edges],
  );

  useEffect(() => {
    setDevJsonInput(astPayloadString);
    setJsonError(null);
  }, [astPayloadString]);

  const handleParseAst = () => {
    const res = state.applyJsonAst(devJsonInput);
    if (!res.valid) {
      setJsonError(res.error || "Invalid JSON AST");
    } else {
      setJsonError(null);
    }
  };

  const handleCopyText = async (
    text: string,
    setFlag: (val: boolean) => void,
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      setFlag(true);
      setTimeout(() => setFlag(false), 1500);
    } catch {
      setFlag(false);
    }
  };

  const handleCopyJson = () => handleCopyText(devJsonInput, setCopied);

  const getRoleHeader = () => {
    switch (state.activeRole) {
      case "client":
        return {
          title: "มุมมองผู้บริหาร & ลูกค้า (Executive View)",
          sub: "วิเคราะห์ความคุ้มค่า ความเสี่ยง และทางเลือกลดต้นทุน",
        };
      case "qa":
        return {
          title: "มุมมอง QA & Tester (Model-Based Testing)",
          sub: "รายการ Test Paths ที่สกัดจาก State Specification",
        };
      case "dev":
        return {
          title: "มุมมอง Developer (Live JSON AST Parser)",
          sub: "แก้ไข JSON สดเพื่อปรับโครงสร้างกราฟและงบประมาณทันที",
        };
      case "mcp":
        return {
          title: "MCP Tooling & Agent Guardrails",
          sub: "Model Context Protocol สำหรับให้ Engineer คุม Agent ภายนอก",
        };
    }
  };

  const roleHeader = getRoleHeader();
  const leapfrogEdges = edges.filter((e) => e.type === "leapfrog");
  const loopAndFallbackEdges = edges.filter(
    (e) => e.type === "loop" || e.type === "fallback",
  );

  return (
    <aside
      aria-label="Workflow Inspector"
      className="w-full h-full bg-slate-900/95 backdrop-blur-md border border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden shrink-0"
    >
      {/* Dynamic Role Panel Header */}
      <div className="p-4 border-b border-slate-800 bg-slate-950/60 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-indigo-400">
            {roleHeader.title}
          </h2>
          <p className="text-[11px] text-slate-400">{roleHeader.sub}</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Inspector Drawer"
              data-testid="close-right-drawer-btn"
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Panel Content Container */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {state.activeRole === "client" && (
          <>
            {selectedNode && (
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                <div className="text-[10px] text-indigo-400 font-bold uppercase">
                  State ที่เลือกอยู่ตอนนี้
                </div>
                <div className="text-sm font-bold text-white mt-0.5">
                  {selectedNode.label} ({selectedNode.sub})
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-slate-900 p-2 rounded-lg border border-slate-800">
                    <span className="text-slate-400 block text-[10px]">
                      ทางเข้า (Incoming)
                    </span>
                    <span className="font-mono font-bold text-emerald-400">
                      {incoming.length} เงื่อนไข
                    </span>
                  </div>
                  <div className="bg-slate-900 p-2 rounded-lg border border-slate-800">
                    <span className="text-slate-400 block text-[10px]">
                      ทางออก (Outgoing)
                    </span>
                    <span className="font-mono font-bold text-amber-400">
                      {outgoing.length} เงื่อนไข
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* SOW Scope Governance Controls */}
            {!state.activeSowBaseline ? (
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-wider">
                    SOW Scope Governance
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded font-mono bg-slate-900 text-slate-400 border border-slate-800">
                    Unlocked
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  ล็อคกราฟปัจจุบันเป็น SOW Baseline v1 เพื่อติดตาม Scope Drift
                  และประเมินราคา Change-Order
                </p>
                <button
                  type="button"
                  data-testid="lock-sow-baseline-btn"
                  disabled={
                    !canPerformAction(
                      state.activeEnterpriseRole,
                      "baseline:lock",
                    )
                  }
                  onClick={() => state.lockSowBaseline()}
                  className="w-full py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer shadow-lg shadow-indigo-950/50"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Lock Baseline v1 (SOW)</span>
                </button>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-indigo-950/30 border border-indigo-500/40 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    <span className="text-xs font-bold text-indigo-200">
                      Baseline v{state.activeSowBaseline.baselineVersion} Locked
                    </span>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded font-mono bg-indigo-900/60 text-indigo-300 border border-indigo-500/30">
                    v{state.activeSowBaseline.baselineVersion}
                  </span>
                </div>
                <div className="text-[11px] text-slate-300 space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-400">ชื่อ Baseline:</span>
                    <span className="font-medium text-white truncate max-w-[170px]">
                      {state.activeSowBaseline.name}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">ขอบเขตฐาน:</span>
                    <span className="font-mono text-slate-200">
                      {state.activeSowBaseline.baseNodeCount} States,{" "}
                      {state.activeSowBaseline.baseEdgeCount} Edges
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">งบประมาณฐาน:</span>
                    <span className="font-mono text-emerald-400 font-bold">
                      {state.activeSowBaseline.baseCostThb.toLocaleString()} THB
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">ล็อคเมื่อ:</span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {new Date(
                        state.activeSowBaseline.lockedAt,
                      ).toLocaleTimeString()}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-1 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => state.toggleDiffHighlight()}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-[10px] font-medium border transition cursor-pointer flex items-center justify-center gap-1 ${
                      state.isDiffHighlightEnabled
                        ? "bg-emerald-950/60 text-emerald-300 border-emerald-500/40"
                        : "bg-slate-900 text-slate-400 border-slate-800"
                    }`}
                  >
                    <span>
                      Diff Highlight:{" "}
                      {state.isDiffHighlightEnabled ? "ON" : "OFF"}
                    </span>
                  </button>
                  <button
                    type="button"
                    data-testid="unlock-sow-baseline-btn"
                    onClick={() => state.unlockSowBaseline()}
                    className="py-1.5 px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-rose-300 border border-slate-800 text-[10px] font-medium transition cursor-pointer"
                  >
                    Unlock / Reset Baseline
                  </button>
                </div>
              </div>
            )}

            {/* Change-Order Impact & Scope Summary */}
            <div
              data-testid="change-order-impact-summary"
              className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-wider">
                  Change-Order Impact Summary
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded font-mono bg-indigo-950/60 text-indigo-300 border border-indigo-500/30">
                  Baseline vs. Scope Impact
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                เปรียบเทียบขอบเขต Baseline กับ State Topology ปัจจุบัน เพื่อคำนวณ Scope
                Delta ป้องกัน Scope Creep
              </p>
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <div className="bg-slate-900/80 px-2 py-1.5 rounded border border-slate-800/80">
                  <span className="text-[10px] text-slate-400 block">
                    Scope Delta
                  </span>
                  <span className="text-xs font-mono font-semibold text-slate-200">
                    {sowDiff
                      ? `${sowDiff.deltaNodes >= 0 ? `+${sowDiff.deltaNodes}` : sowDiff.deltaNodes} States / ${sowDiff.deltaEdges >= 0 ? `+${sowDiff.deltaEdges}` : sowDiff.deltaEdges} Edges`
                      : `${deltaNodes >= 0 ? `+${deltaNodes}` : deltaNodes} States / ${deltaEdges >= 0 ? `+${deltaEdges}` : deltaEdges} Edges`}
                  </span>
                </div>
                <div className="bg-slate-900/80 px-2 py-1.5 rounded border border-slate-800/80">
                  <span className="text-[10px] text-slate-400 block">
                    Budget Delta
                  </span>
                  <span className="text-xs font-mono font-semibold text-emerald-400">
                    {sowDiff
                      ? sowDiff.deltaCostThb === 0
                        ? "Baseline (0 THB)"
                        : sowDiff.deltaCostThb > 0
                          ? `+${sowDiff.deltaCostThb.toLocaleString()} THB`
                          : `${sowDiff.deltaCostThb.toLocaleString()} THB`
                      : deltaCost === 0
                        ? "Baseline (0 THB)"
                        : deltaCost > 0
                          ? `+${deltaCost.toLocaleString()} THB`
                          : `${deltaCost.toLocaleString()} THB`}
                  </span>
                </div>
              </div>

              {sowDiff && (
                <>
                  <div className="grid grid-cols-3 gap-1 text-[10px] font-mono pt-1 text-center">
                    <div className="bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 rounded py-1 px-1">
                      +{sowDiff.addedNodeIds.length} Added
                    </div>
                    <div className="bg-amber-950/40 border border-amber-500/30 text-amber-300 rounded py-1 px-1">
                      {sowDiff.modifiedNodeIds.length} Modified
                    </div>
                    <div className="bg-rose-950/40 border border-rose-500/30 text-rose-300 rounded py-1 px-1">
                      -{sowDiff.removedNodeIds.length} Removed
                    </div>
                  </div>
                  <div className="text-[10px] text-slate-400 flex justify-between pt-1 border-t border-slate-800/80">
                    <span>Regression Blast Radius:</span>
                    <span className="font-mono text-slate-200">
                      {sowDiff.testPathsDelta >= 0
                        ? `+${sowDiff.testPathsDelta}`
                        : sowDiff.testPathsDelta}{" "}
                      test paths
                    </span>
                  </div>
                </>
              )}
            </div>

            {/* Change-Order Drafting Panel */}
            {state.activeSowBaseline && (
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider">
                    Draft Change-Order
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">
                    {nextCoId}
                  </span>
                </div>
                <div>
                  <label
                    htmlFor="co-justification"
                    className="text-[10px] text-slate-400 block mb-1"
                  >
                    Business Justification (ระบุเหตุผลทางธุรกิจอย่างน้อย 5 ตัวอักษร)
                  </label>
                  <textarea
                    id="co-justification"
                    data-testid="co-justification-input"
                    value={justification}
                    onChange={(e) => setJustification(e.target.value)}
                    placeholder="ระบุเหตุผลทางธุรกิจ เช่น เพิ่มขั้นตอน Fraud Check เพื่อลดความเสี่ยงการฉ้อโกง..."
                    rows={2}
                    className="w-full text-xs bg-slate-900 border border-slate-700 rounded-lg p-2 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500 resize-none"
                  />
                </div>
                <button
                  type="button"
                  data-testid="create-change-order-btn"
                  disabled={
                    !canPerformAction(state.activeEnterpriseRole, "co:draft") ||
                    justification.trim().length < 5 ||
                    !sowDiff?.hasDrift
                  }
                  onClick={() => {
                    const res = state.createChangeOrderDraft(justification);
                    if (res.ok) setJustification("");
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <span>Create Change-Order Draft ({nextCoId})</span>
                </button>
              </div>
            )}

            {/* Change-Order Ledgers List & Actions */}
            {state.changeOrders.length > 0 && (
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-wider">
                    Change-Order Ledgers ({state.changeOrders.length})
                  </span>
                </div>
                <div className="space-y-2">
                  {state.changeOrders.map((co) => (
                    <div
                      key={co.id}
                      className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono font-bold text-amber-300">
                          {co.changeOrderNumber}
                        </span>
                        <span
                          className={`text-[9px] px-1.5 py-0.5 rounded font-mono border ${
                            co.status === "APPROVED"
                              ? "bg-emerald-950/80 text-emerald-300 border-emerald-700"
                              : co.status === "PENDING_CLIENT_APPROVAL"
                                ? "bg-amber-950/80 text-amber-300 border-amber-700"
                                : co.status === "REJECTED"
                                  ? "bg-rose-950/80 text-rose-300 border-rose-700"
                                  : "bg-slate-800 text-slate-300 border-slate-700"
                          }`}
                        >
                          {co.status}
                        </span>
                      </div>
                      {co.clientSignatureName && (
                        <div className="text-[10px] text-emerald-300 flex items-center gap-1 bg-emerald-950/40 px-2 py-1 rounded border border-emerald-800/50">
                          <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                          <span className="truncate">
                            Signed by: {co.clientSignatureName}
                            {co.clientSignedAt
                              ? ` (${new Date(co.clientSignedAt).toLocaleDateString()})`
                              : ""}
                          </span>
                        </div>
                      )}
                      <p className="text-[11px] text-slate-300 italic line-clamp-2">
                        &ldquo;{co.businessJustification}&rdquo;
                      </p>
                      <div className="flex justify-between text-[10px] font-mono text-slate-400 pt-1">
                        <span>
                          Delta: {co.deltaCostThb >= 0 ? "+" : ""}
                          {co.deltaCostThb.toLocaleString()} THB
                        </span>
                        <span>
                          {co.deltaNodes >= 0 ? "+" : ""}
                          {co.deltaNodes} States /{" "}
                          {co.deltaEdges >= 0 ? "+" : ""}
                          {co.deltaEdges} Edges
                        </span>
                      </div>
                      {/* Review & Portal Actions */}
                      <div className="grid grid-cols-2 gap-1.5 pt-1">
                        <button
                          type="button"
                          data-testid="send-co-review-btn"
                          onClick={() =>
                            state.publishChangeOrderForReview(co.id)
                          }
                          className="py-1 px-2 rounded-lg bg-indigo-950 hover:bg-indigo-900 text-[10px] font-medium text-indigo-200 border border-indigo-700/60 flex items-center justify-center gap-1 cursor-pointer transition"
                          title="Publish Change Order for client review or copy shareable link"
                        >
                          <Send className="w-3 h-3" />
                          <span>
                            {co.clientReviewToken
                              ? "Copy Review Link"
                              : "Send to Client / Copy Review Link"}
                          </span>
                        </button>

                        <button
                          type="button"
                          data-testid="sync-co-status-btn"
                          onClick={() => state.syncChangeOrderStatus(co.id)}
                          className="py-1 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-medium text-cyan-300 border border-slate-700 flex items-center justify-center gap-1 cursor-pointer transition"
                          title="Sync client approval status from review API"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Sync Status</span>
                        </button>
                      </div>

                      {/* Open Portal Link if reviewToken exists */}
                      {co.clientReviewToken && (
                        <a
                          href={`/projects/stateflow-ai/review/${co.clientReviewToken}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid="open-co-portal-btn"
                          className="w-full py-1 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-medium text-amber-200 border border-slate-700 flex items-center justify-center gap-1 cursor-pointer transition"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span data-testid="open-co-portal-link">
                            Open Portal ({co.clientReviewToken.slice(0, 8)}...)
                          </span>
                        </a>
                      )}

                      {/* 1-Click Promotion Button for Approved Change Orders */}
                      {co.status === "APPROVED" && (
                        <button
                          type="button"
                          data-testid="promote-co-baseline-btn"
                          onClick={() =>
                            state.promoteApprovedChangeOrderToBaseline(co.id)
                          }
                          className="w-full py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] font-bold text-white border border-emerald-400/60 shadow-lg flex items-center justify-center gap-1.5 cursor-pointer transition"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>
                            Promote Approved CO to Baseline v
                            {(state.activeSowBaseline?.baselineVersion ?? 1) +
                              1}
                          </span>
                        </button>
                      )}
                      <div className="grid grid-cols-2 gap-1.5 pt-1.5">
                        <button
                          type="button"
                          data-testid="export-change-order-md-btn"
                          onClick={() => {
                            if (!state.activeSowBaseline) return;
                            const md = generateChangeOrderQuotationMarkdown(
                              preset,
                              co,
                              state.activeSowBaseline,
                              {
                                currentNodes: nodes,
                                currentEdges: edges,
                                currentMetrics: metrics,
                                diff: sowDiff ?? undefined,
                              },
                            );
                            downloadTextFile(
                              `${preset.workflowSlug}-${co.changeOrderNumber}.md`,
                              md,
                              "text/markdown;charset=utf-8",
                            );
                          }}
                          className="py-1 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-medium text-amber-300 border border-slate-700 flex items-center justify-center gap-1 cursor-pointer transition"
                        >
                          <Download className="w-3 h-3" />
                          <span>Export Change-Order (.md)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (typeof window !== "undefined") {
                              window.print();
                            }
                          }}
                          className="py-1 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-medium text-slate-200 border border-slate-700 flex items-center justify-center gap-1 cursor-pointer transition"
                        >
                          <Printer className="w-3 h-3" />
                          <span>Print / Save PDF</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* AI Cost & Impact Advisor */}
            <div
              className={`p-3.5 rounded-xl border ${
                metrics.overQuota
                  ? "bg-rose-950/30 border-rose-500/40"
                  : "bg-indigo-950/20 border-indigo-500/30"
              }`}
            >
              <div className="flex items-center gap-2 mb-1.5">
                <Bot className="w-4 h-4 text-indigo-300" />
                <span
                  className={`text-xs font-bold ${
                    metrics.overQuota ? "text-rose-300" : "text-indigo-300"
                  }`}
                >
                  Architecture &amp; Cost Telemetry
                </span>
              </div>
              <div className="text-xs text-slate-300 leading-relaxed flex items-start gap-2">
                {metrics.overQuota ? (
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                )}
                <p>
                  {metrics.overQuota ? (
                    <>
                      <strong>
                        เกินโควต้าความซับซ้อน ({metrics.points}/{preset.quotaLimit}{" "}
                        Pts):
                      </strong>{" "}
                      การแทรก State และเส้นย้อนกลับแบบ Many-to-Many ทำให้ทีมต้องเขียนดัก
                      Test Case เพิ่มเป็น{" "}
                      <strong>{metrics.possiblePaths} เส้นทาง</strong>
                    </>
                  ) : (
                    <>
                      <strong>
                        อยู่ในงบโควต้า ({metrics.points}/{preset.quotaLimit} Pts):
                      </strong>{" "}
                      ระบบมีความซับซ้อนระดับจัดการได้ มีเส้นทางที่ต้องทดสอบรวม{" "}
                      <strong>{metrics.possiblePaths} รูปแบบ</strong>
                    </>
                  )}
                </p>
              </div>

              {optimizationPreview.applied ? (
                <div className="mt-3 p-2.5 rounded-lg bg-slate-950/90 border border-emerald-500/30 space-y-2">
                  <div className="text-[11px] font-bold text-emerald-400 flex items-center gap-1.5">
                    <Lightbulb className="w-3.5 h-3.5" />
                    <span>
                      Architect Review: Scope &amp; Cost Optimization:
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300">
                    แทนที่จะสร้างลูป Fallback ย้อนกลับหลายเส้น แนะนำให้รวบ{" "}
                    <strong>
                      {optimizationPreview.removedFallbackIds.length} เส้น
                    </strong>{" "}
                    เข้า <strong>Webhook Queue ทางเดียว</strong> ลดลงเหลือ{" "}
                    <strong>{optimizationPreview.afterPoints} Pts</strong>{" "}
                    ประหยัดงบได้{" "}
                    <strong>
                      {optimizationPreview.savingsThb.toLocaleString()} THB
                    </strong>
                  </p>
                  <button
                    type="button"
                    onClick={() => state.optimizeGraphCost()}
                    className="w-full py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>Apply Webhook Optimization Now</span>
                  </button>
                </div>
              ) : (
                state.undoSnapshot && (
                  <div className="mt-3 p-2.5 rounded-lg bg-slate-950/90 border border-amber-500/30 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-amber-300">
                      ปรับโครงสร้างกราฟล่าสุดแล้ว
                    </span>
                    <button
                      type="button"
                      onClick={() => state.undoLastGraphChange()}
                      className="text-[11px] bg-slate-800 hover:bg-slate-700 text-amber-300 px-2.5 py-1 rounded-md border border-slate-700 inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Undo2 className="w-3 h-3" />
                      <span>Undo</span>
                    </button>
                  </div>
                )
              )}
            </div>

            {/* Executive Export Actions */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `${preset.workflowSlug}-quotation.md`,
                    generateQuotationReportMarkdown(
                      preset,
                      nodes,
                      edges,
                      metrics,
                    ),
                    "text/markdown;charset=utf-8",
                  )
                }
                className="py-2 px-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[11px] font-medium text-indigo-300 flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Report (.md)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `${preset.workflowSlug}-ssot.json`,
                    astPayloadString,
                    "application/json;charset=utf-8",
                  )
                }
                className="py-2 px-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[11px] font-medium text-emerald-300 flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export AST (.json)</span>
              </button>
            </div>

            {/* Graph-Driven Transparent Cost Breakdown */}
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
              <div className="font-bold text-slate-300 mb-1">
                โครงสร้างการคำนวณจากกราฟจริง (Graph-Driven):
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Architectural Base Setup:</span>
                <span className="font-mono text-slate-200">
                  {metrics.nodeCount === 0
                    ? "0 THB"
                    : `${ARCHITECTURAL_BASE_FEE_THB.toLocaleString()} THB`}
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>
                  States ({metrics.nodeCount} x {COMPLEXITY_WEIGHTS.node} Pts):
                </span>
                <span className="font-mono text-slate-200">
                  +
                  {(
                    metrics.nodeCount *
                    COMPLEXITY_WEIGHTS.node *
                    COST_PER_POINT_THB
                  ).toLocaleString()}{" "}
                  THB
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>
                  Forward Edges ({metrics.forwardCount} x{" "}
                  {COMPLEXITY_WEIGHTS.forward} Pts):
                </span>
                <span className="font-mono text-emerald-300">
                  +
                  {(
                    metrics.forwardCount *
                    COMPLEXITY_WEIGHTS.forward *
                    COST_PER_POINT_THB
                  ).toLocaleString()}{" "}
                  THB
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>
                  Retry Loops ({metrics.loopCount} x {COMPLEXITY_WEIGHTS.loop}{" "}
                  Pts):
                </span>
                <span className="font-mono text-amber-300">
                  +
                  {(
                    metrics.loopCount *
                    COMPLEXITY_WEIGHTS.loop *
                    COST_PER_POINT_THB
                  ).toLocaleString()}{" "}
                  THB
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>
                  Fallbacks ({metrics.fallbackCount} x{" "}
                  {COMPLEXITY_WEIGHTS.fallback} Pts):
                </span>
                <span className="font-mono text-rose-300">
                  +
                  {(
                    metrics.fallbackCount *
                    COMPLEXITY_WEIGHTS.fallback *
                    COST_PER_POINT_THB
                  ).toLocaleString()}{" "}
                  THB
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>
                  Leapfrog Skips ({metrics.leapfrogCount} x{" "}
                  {COMPLEXITY_WEIGHTS.leapfrog} Pts):
                </span>
                <span className="font-mono text-purple-300">
                  +
                  {(
                    metrics.leapfrogCount *
                    COMPLEXITY_WEIGHTS.leapfrog *
                    COST_PER_POINT_THB
                  ).toLocaleString()}{" "}
                  THB
                </span>
              </div>
              <div className="pt-2 border-t border-slate-800 flex justify-between font-bold text-white">
                <span>รวมประมาณการ ({metrics.points} Pts):</span>
                <span className="font-mono text-indigo-300">
                  {metrics.cost.toLocaleString()} THB
                </span>
              </div>
            </div>
          </>
        )}

        {state.activeRole === "qa" && (
          <>
            <div className="flex bg-slate-950 p-1 rounded-lg border border-slate-800 gap-1">
              {(
                [
                  { id: "paths", label: "Paths", Icon: Rocket },
                  { id: "playwright", label: "Playwright", Icon: FileCode2 },
                  { id: "mermaid", label: "Mermaid", Icon: GitBranch },
                  { id: "compliance", label: "Compliance", Icon: ShieldCheck },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  data-testid={`qa-subtab-${id}`}
                  onClick={() => setQaSubTab(id)}
                  className={`flex-1 py-1.5 px-2 rounded-md text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer transition ${
                    qaSubTab === id
                      ? "bg-indigo-600 text-white"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-900"
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {qaSubTab === "paths" && (
              <>
                <div className="p-3 rounded-xl bg-emerald-950/20 border border-emerald-500/30">
                  <div className="text-xs font-bold text-emerald-300 mb-1 flex items-center gap-1.5">
                    <Rocket className="w-3.5 h-3.5" />
                    <span>1. Best Case (Happy Path)</span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-300 bg-slate-950 p-2 rounded">
                    {nodes.map((n) => n.label).join(" -> ")}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-purple-950/20 border border-purple-500/30">
                  <div className="text-xs font-bold text-purple-300 mb-1 flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5" />
                    <span>
                      2. Leapfrog / Bypass Cases ({leapfrogEdges.length})
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-300 bg-slate-950 p-2 rounded space-y-1">
                    {leapfrogEdges.length > 0 ? (
                      leapfrogEdges.map((le) => (
                        <div key={le.id}>
                          {le.from} -&gt; [{le.label}] -&gt; {le.to}
                        </div>
                      ))
                    ) : (
                      <span className="text-slate-400">
                        ยังไม่ได้เปิดใช้งานเงื่อนไขข้าม State (Leapfrog)
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-rose-950/20 border border-rose-500/30">
                  <div className="text-xs font-bold text-rose-300 mb-1 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>
                      3. Worst / Edge Cases ({loopAndFallbackEdges.length})
                    </span>
                  </div>
                  <ul className="text-[11px] font-mono text-slate-300 space-y-1.5 bg-slate-950 p-2.5 rounded">
                    {loopAndFallbackEdges.map((edge) => (
                      <li
                        key={edge.id}
                        className={
                          edge.type === "fallback"
                            ? "text-rose-300"
                            : "text-amber-300"
                        }
                      >
                        [{edge.type.toUpperCase()}] {edge.from} -&gt; {edge.to}{" "}
                        ({edge.label})
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            )}

            {qaSubTab === "compliance" && (
              <ComplianceEvidencePanel
                preset={preset}
                nodes={nodes}
                edges={edges}
                requirements={state.requirements}
                baseline={state.activeSowBaseline}
                changeOrders={state.changeOrders}
                onSelectTransition={(edgeId, targetNodeId) => {
                  state.selectNode(targetNodeId);
                  useStateFlowStore.setState({
                    highlightedNodeId: targetNodeId,
                    highlightedEdgeIds: [edgeId],
                  });
                }}
                onDownloadFile={downloadTextFile}
              />
            )}

            {(qaSubTab === "playwright" || qaSubTab === "mermaid") && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-300">
                    {qaSubTab === "playwright"
                      ? "Generated Playwright MBT (.spec.ts)"
                      : "Generated Mermaid stateDiagram-v2"}
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          qaSubTab === "playwright"
                            ? playwrightCode
                            : mermaidCode,
                          setQaCopied,
                        )
                      }
                      className="text-[11px] bg-slate-800 hover:bg-slate-700 text-indigo-300 px-2 py-1 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                    >
                      {qaCopied ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span>คัดลอกแล้ว</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>คัดลอก</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadTextFile(
                          qaSubTab === "playwright"
                            ? `${preset.workflowSlug}.spec.ts`
                            : `${preset.workflowSlug}.mmd`,
                          qaSubTab === "playwright"
                            ? playwrightCode
                            : mermaidCode,
                          "text/plain;charset=utf-8",
                        )
                      }
                      className="text-[11px] bg-emerald-600 hover:bg-emerald-500 text-white px-2 py-1 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>Download</span>
                    </button>
                  </div>
                </div>
                <pre className="text-[10px] font-mono bg-slate-950 p-3 rounded-xl border border-slate-800 text-emerald-300 overflow-x-auto max-h-80 leading-relaxed">
                  {qaSubTab === "playwright" ? playwrightCode : mermaidCode}
                </pre>
              </div>
            )}
          </>
        )}

        {state.activeRole === "dev" && (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-300 font-semibold">
                Live Canonical JSON AST
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={handleParseAst}
                  className="text-[11px] bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-1 rounded-lg font-medium shadow inline-flex items-center gap-1 cursor-pointer"
                >
                  <Zap className="w-3 h-3" />
                  <span>Parse &amp; Render</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="text-[11px] bg-slate-800 hover:bg-slate-700 text-indigo-300 px-2.5 py-1 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span>คัดลอกแล้ว</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>คัดลอก</span>
                    </>
                  )}
                </button>
              </div>
            </div>
            <p className="text-[11px] text-slate-400">
              ลองแก้ไข <code>nodes</code> หรือ <code>edges</code> ด้านล่างแล้วกด{" "}
              <strong>Parse &amp; Render</strong> กราฟและราคาประเมินจะเปลี่ยนทันที
            </p>
            {jsonError && (
              <div className="text-[11px] text-rose-400 bg-rose-950/50 border border-rose-500/40 p-2 rounded-lg font-mono">
                Error: {jsonError}
              </div>
            )}
            <textarea
              rows={17}
              aria-label="Direct Graph AST JSON Editor"
              value={devJsonInput}
              onChange={(e) => setDevJsonInput(e.target.value)}
              className="w-full text-[11px] font-mono bg-slate-950 p-3 rounded-xl border border-slate-800 text-emerald-300 focus:outline-none focus:border-indigo-500 leading-relaxed"
            />
          </>
        )}

        {state.activeRole === "mcp" && (
          <>
            <div className="p-3 rounded-xl bg-slate-950 border border-cyan-500/30 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-cyan-400 flex items-center gap-1.5">
                  <Plug className="w-3.5 h-3.5" />
                  <span>MCP Server Endpoint</span>
                </span>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full font-mono">
                  Simulated Active
                </span>
              </div>
              <div className="text-[11px] font-mono bg-slate-900 p-2 rounded border border-slate-800 text-slate-300">
                mcp://stateflow-ssot.internal:8080/sse
              </div>
              <p className="text-[11px] text-slate-400">
                จำลองการเรียกใช้ MCP Tool ที่ Engineer เปิดสิทธิ์ให้ Agent
                ภายนอกใช้อ่านและขยาย State AST
              </p>
            </div>

            <div>
              <label
                htmlFor="mcp-args-input"
                className="text-[11px] font-semibold text-slate-300 block mb-1"
              >
                Tool Arguments (JSON):
              </label>
              <textarea
                id="mcp-args-input"
                rows={3}
                value={mcpArgsInput}
                onChange={(e) => setMcpArgsInput(e.target.value)}
                className="w-full text-[10px] font-mono bg-slate-950 p-2 rounded-xl border border-slate-800 text-indigo-300 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-300">
                Exposed MCP Tools (คลิกเพื่อรันด้วย JSON Arguments ด้านบน):
              </div>

              {(
                [
                  {
                    tool: "read_ssot_graph",
                    title: "1. read_ssot_graph()",
                    desc: "อ่าน Canonical AST Nodes, Edges และ Complexity Metrics ปัจจุบัน",
                    colorClass:
                      "hover:border-cyan-500/50 text-cyan-400 bg-cyan-500/20 text-cyan-300",
                  },
                  {
                    tool: "mutate_state_graph",
                    title: "2. mutate_state_graph()",
                    desc: "แปลง Human Intention (ใส่คีย์ intent ใน JSON) เป็น Node & Edges ใหม่",
                    colorClass:
                      "hover:border-indigo-500/50 text-indigo-400 bg-indigo-500/20 text-indigo-300",
                  },
                  {
                    tool: "evaluate_nxn_matrix",
                    title: "3. evaluate_nxn_matrix()",
                    desc: "คำนวณผลกระทบ N x N, Cyclomatic Complexity และประมาณการต้นทุน THB",
                    colorClass:
                      "hover:border-amber-500/50 text-amber-400 bg-amber-500/20 text-amber-300",
                  },
                  {
                    tool: "generate_qa_playwright",
                    title: "4. generate_qa_playwright()",
                    desc: 'สังเคราะห์ Playwright .spec.ts หรือ Mermaid (format: "mermaid")',
                    colorClass:
                      "hover:border-emerald-500/50 text-emerald-400 bg-emerald-500/20 text-emerald-300",
                  },
                  {
                    tool: "optimize_topology",
                    title: "5. optimize_topology()",
                    desc: "รวบเส้น Fallback ซ้ำซ้อนเป็น Webhook Queue ลดความซับซ้อนอัตโนมัติ",
                    colorClass:
                      "hover:border-purple-500/50 text-purple-400 bg-purple-500/20 text-purple-300",
                  },
                ] as {
                  tool: McpToolName;
                  title: string;
                  desc: string;
                  colorClass: string;
                }[]
              ).map((item) => {
                const [borderHover, titleColor, badgeBg, badgeText] =
                  item.colorClass.split(" ");
                const canRunMcp = canPerformAction(
                  state.activeEnterpriseRole,
                  "mcp:execute",
                );
                return (
                  <button
                    key={item.tool}
                    type="button"
                    disabled={!canRunMcp}
                    onClick={() =>
                      state.runMcpToolWithParams(item.tool, mcpArgsInput)
                    }
                    className={`w-full text-left p-2.5 rounded-xl bg-slate-950 hover:bg-slate-900 border border-slate-800 ${borderHover} cursor-pointer transition-all disabled:opacity-40 disabled:cursor-not-allowed`}
                  >
                    <div className="flex justify-between items-center">
                      <span
                        className={`text-xs font-mono font-bold ${titleColor}`}
                      >
                        {item.title}
                      </span>
                      <span
                        className={`text-[10px] ${badgeBg} ${badgeText} px-1.5 py-0.5 rounded inline-flex items-center gap-1`}
                      >
                        {canRunMcp ? "Run" : "Locked"}{" "}
                        <Play className="w-2.5 h-2.5" />
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      {item.desc}
                    </p>
                  </button>
                );
              })}
            </div>

            <div>
              <div className="text-[11px] font-mono text-slate-400 mb-1 flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5" />
                <span>JSON-RPC 2.0 Live Log:</span>
              </div>
              <pre className="text-[10px] font-mono bg-slate-950 p-2.5 rounded-xl border border-slate-800 text-cyan-300 overflow-x-auto h-36 leading-relaxed">
                {state.mcpLog}
              </pre>
            </div>
          </>
        )}
      </div>

      {/* Bottom Section: N x N Matrix Mini Map */}
      <div className="p-4 border-t border-slate-800 bg-slate-950/80">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-slate-300">
            ตารางความสัมพันธ์ State (N x N Matrix)
          </span>
          <span className="text-[10px] font-mono text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded">
            {metrics.nodeCount} x {metrics.nodeCount}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-center font-mono text-[10px] border-collapse">
            <thead>
              <tr>
                <th className="p-1 text-slate-500 border border-slate-800">
                  From\To
                </th>
                {nodes.map((n, idx) => (
                  <th
                    key={`h-${n.id}`}
                    className="p-1 text-slate-300 border border-slate-800"
                    title={n.label}
                  >
                    S{idx + 1}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {nodes.map((rowNode, rIdx) => (
                <tr key={`r-${rowNode.id}`}>
                  <td
                    className="p-1 font-bold text-slate-300 border border-slate-800"
                    title={rowNode.label}
                  >
                    S{rIdx + 1}
                  </td>
                  {nodes.map((colNode) => {
                    const match = edges.find(
                      (e) => e.from === rowNode.id && e.to === colNode.id,
                    );
                    let cellClass = "text-slate-700";
                    let symbol = ".";
                    if (match) {
                      symbol = "1";
                      if (match.type === "forward")
                        cellClass =
                          "bg-emerald-500/20 text-emerald-300 font-bold";
                      if (match.type === "loop")
                        cellClass = "bg-amber-500/20 text-amber-300 font-bold";
                      if (match.type === "fallback")
                        cellClass = "bg-rose-500/20 text-rose-300 font-bold";
                      if (match.type === "leapfrog")
                        cellClass =
                          "bg-purple-500/20 text-purple-300 font-bold";
                    }
                    return (
                      <td
                        key={`c-${rowNode.id}-${colNode.id}`}
                        className={`p-1 border border-slate-800 ${cellClass}`}
                      >
                        {symbol}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Dedicated Print View for Window.print() */}
      {state.activeSowBaseline && state.changeOrders.length > 0 && (
        <div
          id="change-order-print-view"
          className="hidden print:block fixed inset-0 bg-white text-black p-8 font-sans z-50 overflow-y-auto"
        >
          <div className="border-b-2 border-slate-900 pb-4 mb-6">
            <h1 className="text-xl font-bold tracking-tight">
              StateFlow AI Change-Order Quotation &amp; Scope Revision
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Workflow: {preset.name} ({preset.workflowSlug}) | Baseline:{" "}
              {state.activeSowBaseline.name} (v
              {state.activeSowBaseline.baselineVersion})
            </p>
          </div>
          <div className="space-y-6">
            {state.changeOrders.map((co) => (
              <div
                key={`print-${co.id}`}
                className="space-y-4 border-b border-slate-300 pb-6"
              >
                <div className="flex justify-between items-center">
                  <h2 className="text-base font-bold">
                    {co.changeOrderNumber} - {co.status}
                  </h2>
                  <span className="text-xs text-slate-500">
                    {new Date(co.requestedAt).toLocaleDateString()}
                  </span>
                </div>
                <div className="bg-slate-100 p-3 rounded text-sm italic">
                  &ldquo;{co.businessJustification}&rdquo;
                </div>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="font-semibold">Budget Variance:</span>{" "}
                    {co.deltaCostThb >= 0 ? "+" : ""}
                    {co.deltaCostThb.toLocaleString()} THB ({co.deltaPoints}{" "}
                    Pts)
                  </div>
                  <div>
                    <span className="font-semibold">Scope Variance:</span>{" "}
                    {co.deltaNodes >= 0 ? "+" : ""}
                    {co.deltaNodes} States, {co.deltaEdges >= 0 ? "+" : ""}
                    {co.deltaEdges} Edges
                  </div>
                </div>
                <div className="pt-4 border-t border-slate-200 grid grid-cols-2 gap-8 text-xs">
                  <div>
                    <p className="font-bold mb-8">
                      Authorized Client Representative
                    </p>
                    <p className="border-t border-slate-400 pt-1">
                      Signature &amp; Date
                    </p>
                  </div>
                  <div>
                    <p className="font-bold mb-8">
                      Lead Systems Architect (
                      {state.activeSowBaseline?.lockedByUserName})
                    </p>
                    <p className="border-t border-slate-400 pt-1">
                      Signature &amp; Date
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
