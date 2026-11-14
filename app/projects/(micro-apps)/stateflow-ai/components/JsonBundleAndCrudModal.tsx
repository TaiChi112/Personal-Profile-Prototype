"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  Info,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  BusinessRequirementItem,
  BusinessRequirementPriority,
  EdgeType,
  StateEdge,
  StateNode,
} from "../engine/types";
import { composeGraph, useStateFlowStore } from "../store/useStateFlowStore";

export interface JsonBundleAndCrudModalProps {
  open: boolean;
  initialTab: "io" | "crud";
  onClose: () => void;
}

export function JsonBundleAndCrudModal({
  open,
  initialTab,
  onClose,
}: JsonBundleAndCrudModalProps) {
  const state = useStateFlowStore();
  const [activeTab, setActiveTab] = useState<"io" | "crud">(initialTab);
  const [exportScope, setExportScope] = useState<
    "FULL_PROJECT" | "REQUIREMENT_SLICE"
  >("FULL_PROJECT");
  const [jsonText, setJsonText] = useState("");
  const [ioFeedback, setIoFeedback] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  // Interactive CRUD form states
  const [reqCode, setReqCode] = useState("BR-04");
  const [reqTitle, setReqTitle] = useState("");
  const [reqSummary, setReqSummary] = useState("");
  const [reqPriority, setReqPriority] =
    useState<BusinessRequirementPriority>("MUST");
  const [reqCriteria, setReqCriteria] = useState("");
  const [reqSelectedNodes, setReqSelectedNodes] = useState<string[]>([]);

  const [nodeId, setNodeId] = useState("");
  const [nodeLabel, setNodeLabel] = useState("");
  const [nodeSub, setNodeSub] = useState("");
  const [nodeApiPath, setNodeApiPath] = useState("/api/orders/verify");
  const [nodeHttpMethod, setNodeHttpMethod] =
    useState<NonNullable<StateNode["agentSpec"]>["httpMethod"]>("POST");

  const [edgeId, setEdgeId] = useState("");
  const [edgeFrom, setEdgeFrom] = useState("");
  const [edgeTo, setEdgeTo] = useState("");
  const [edgeLabel, setEdgeLabel] = useState("");
  const [edgeType, setEdgeType] = useState<EdgeType>("forward");
  const [edgeGuard, setEdgeGuard] = useState("");

  const { nodes, edges } = React.useMemo(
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

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!open) return;
    const defaultScope =
      state.selectedRequirementId !== "ALL"
        ? "REQUIREMENT_SLICE"
        : "FULL_PROJECT";
    setExportScope(defaultScope);
    setJsonText(state.exportJsonBundleString(defaultScope));
    setIoFeedback(null);
    if (nodes[0] && !edgeFrom) setEdgeFrom(nodes[0].id);
    if (nodes[1] && !edgeTo) setEdgeTo(nodes[1].id);
  }, [open, state.selectedRequirementId]);

  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleRefreshExport = (
    nextScope: "FULL_PROJECT" | "REQUIREMENT_SLICE",
  ) => {
    setExportScope(nextScope);
    setJsonText(state.exportJsonBundleString(nextScope));
    setIoFeedback(null);
  };

  const handleCopyJson = async () => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(jsonText);
      setIoFeedback({
        tone: "success",
        text: "คัดลอก JSON Bundle ลง Clipboard เรียบร้อยแล้ว",
      });
    } catch {
      state.setClipboardFallbackText(jsonText);
      setIoFeedback({
        tone: "error",
        text: "Browser บล็อก Clipboard อัตโนมัติ ระบบได้เปิดช่องคัดลอกสำรองด้านล่างให้แล้ว",
      });
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([jsonText], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const suffix =
      exportScope === "REQUIREMENT_SLICE" &&
      state.selectedRequirementId !== "ALL"
        ? `-${state.selectedRequirementId.toLowerCase()}`
        : "-full";
    a.href = url;
    a.download = `stateflow-${state.presetId}${suffix}.stateflow.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleImport = (mode: "REPLACE" | "MERGE") => {
    const res = state.importJsonBundle(jsonText, mode);
    if (!res.valid) {
      setIoFeedback({
        tone: "error",
        text: res.error || "Import JSON ไม่สำเร็จ",
      });
      return;
    }
    setIoFeedback({
      tone: "success",
      text: res.summary || "Import JSON สำเร็จ",
    });
  };

  const handleSaveRequirement = (e: React.FormEvent) => {
    e.preventDefault();
    const id = reqCode.trim() || `BR-0${state.requirements.length + 1}`;
    const item: BusinessRequirementItem = {
      id,
      code: id,
      title: reqTitle.trim() || `Requirement ${id}`,
      summary:
        reqSummary.trim() ||
        "กำหนดขอบเขตการทำงานของ State Diagram สำหรับ AI Agent",
      priority: reqPriority,
      acceptanceCriteria: reqCriteria
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
      nodeIds:
        reqSelectedNodes.length > 0
          ? reqSelectedNodes
          : nodes.slice(0, 2).map((n) => n.id),
      edgeIds: edges
        .filter(
          (edge) =>
            reqSelectedNodes.includes(edge.from) &&
            reqSelectedNodes.includes(edge.to),
        )
        .map((edge) => edge.id),
    };
    state.upsertBusinessRequirement(item);
    setReqTitle("");
    setReqSummary("");
    setReqCriteria("");
  };

  const handleSaveNode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId =
      nodeId.trim() || `state_${Date.now().toString(36).slice(-4)}`;
    const existing = nodes.find((n) => n.id === cleanId);
    const newNode: StateNode = {
      id: cleanId,
      label: nodeLabel.trim() || `${nodes.length + 1}. ${cleanId}`,
      sub: nodeSub.trim() || "Custom State",
      x: existing?.x ?? Math.min(860, 180 + nodes.length * 130),
      y: existing?.y ?? 260,
      traffic: existing?.traffic ?? "50%",
      agentSpec: {
        httpMethod: nodeHttpMethod,
        apiPath: nodeApiPath.trim() || "/api/stateflow/step",
      },
    };
    state.upsertNodeDirect(
      newNode,
      state.selectedRequirementId !== "ALL"
        ? [state.selectedRequirementId]
        : undefined,
    );
    setNodeId("");
    setNodeLabel("");
    setNodeSub("");
  };

  const handleSaveEdge = (e: React.FormEvent) => {
    e.preventDefault();
    if (!edgeFrom || !edgeTo) return;
    const newEdge: StateEdge = {
      id: edgeId.trim() || `edge_${Date.now().toString(36).slice(-4)}`,
      from: edgeFrom,
      to: edgeTo,
      label: edgeLabel.trim() || `${edgeFrom} -> ${edgeTo}`,
      type: edgeType,
      prob: "50%",
      ...(edgeGuard.trim() ? { guardCondition: edgeGuard.trim() } : {}),
    };
    state.upsertEdgeDirect(
      newEdge,
      state.selectedRequirementId !== "ALL"
        ? [state.selectedRequirementId]
        : undefined,
    );
    setEdgeId("");
    setEdgeLabel("");
    setEdgeGuard("");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="StateFlow Portable JSON Bundle and Graph CRUD Studio"
      data-testid="bundle-and-crud-modal"
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div className="w-full max-w-4xl bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileCode2 className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-bold text-white">
              StateFlow AI Studio: Portable JSON Bundle &amp; Full Graph CRUD
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="tab-bundle-io"
              onClick={() => setActiveTab("io")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                activeTab === "io"
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              Export / Import JSON
            </button>
            <button
              type="button"
              data-testid="tab-crud-studio"
              onClick={() => setActiveTab("crud")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                activeTab === "crud"
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              Interactive CRUD Studio
            </button>
            <button
              type="button"
              aria-label="Close Modal"
              data-testid="close-bundle-modal-btn"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-4 overflow-y-auto space-y-4 flex-1">
          {activeTab === "io" ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950 p-3 rounded-xl border border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-300">
                    Export Scope:
                  </span>
                  <button
                    type="button"
                    data-testid="scope-full-project-btn"
                    onClick={() => handleRefreshExport("FULL_PROJECT")}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                      exportScope === "FULL_PROJECT"
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-800 text-slate-300"
                    }`}
                  >
                    Full System Workflow ({nodes.length} States)
                  </button>
                  <button
                    type="button"
                    data-testid="scope-req-slice-btn"
                    onClick={() => handleRefreshExport("REQUIREMENT_SLICE")}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                      exportScope === "REQUIREMENT_SLICE"
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-800 text-slate-300"
                    }`}
                  >
                    Selected Business Requirement Slice (
                    {state.selectedRequirementId})
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="bundle-copy-btn"
                    onClick={() => void handleCopyJson()}
                    className="px-2.5 py-1 rounded-lg text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy JSON</span>
                  </button>
                  <button
                    type="button"
                    data-testid="bundle-download-btn"
                    onClick={handleDownloadJson}
                    className="px-2.5 py-1 rounded-lg text-xs bg-cyan-600/30 hover:bg-cyan-600/40 text-cyan-200 border border-cyan-500/40 flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download .stateflow.json</span>
                  </button>
                </div>
              </div>

              {ioFeedback && (
                <div
                  data-testid="bundle-io-feedback"
                  className={`p-2.5 rounded-xl border text-xs flex items-center gap-2 ${
                    ioFeedback.tone === "success"
                      ? "bg-emerald-950/40 border-emerald-500/40 text-emerald-200"
                      : "bg-rose-950/40 border-rose-500/40 text-rose-200"
                  }`}
                >
                  {ioFeedback.tone === "success" ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{ioFeedback.text}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="bundle-json-textarea"
                  className="block text-xs font-semibold text-slate-300 mb-1"
                >
                  StateFlowBundleV2 JSON (แก้ไขหรือวาง JSON ที่ Export ไว้เพื่อ Import
                  ลง Blank Canvas หรือ Merge เข้ากราฟปัจจุบัน):
                </label>
                <textarea
                  id="bundle-json-textarea"
                  data-testid="bundle-json-textarea"
                  value={jsonText}
                  onChange={(e) => setJsonText(e.target.value)}
                  rows={13}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 p-3 font-mono text-xs text-emerald-300 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  data-testid="modal-start-blank-canvas-btn"
                  onClick={() => {
                    state.startBlankCanvas();
                    setIoFeedback({
                      tone: "success",
                      text: "สร้าง New Blank Canvas แล้ว สามารถวาง JSON ด้านบนแล้วกด Import & Replace Canvas ได้ทันที",
                    });
                  }}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 cursor-pointer"
                >
                  1. Reset to New Blank Canvas
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="bundle-import-merge-btn"
                    onClick={() => handleImport("MERGE")}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-100 border border-indigo-500/40 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Smart Merge into Graph</span>
                  </button>
                  <button
                    type="button"
                    data-testid="bundle-import-replace-btn"
                    onClick={() => handleImport("REPLACE")}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import &amp; Replace Canvas</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Column 1: Business Requirements CRUD */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-3">
                <h3 className="text-xs font-bold text-indigo-300 uppercase">
                  1. Business Requirements ({state.requirements.length})
                </h3>
                <form onSubmit={handleSaveRequirement} className="space-y-2">
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      data-testid="crud-req-code-input"
                      aria-label="Requirement Code"
                      placeholder="Code (e.g. BR-04)"
                      value={reqCode}
                      onChange={(e) => setReqCode(e.target.value)}
                      className="w-24 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white"
                    />
                    <select
                      aria-label="Requirement Priority"
                      value={reqPriority}
                      onChange={(e) =>
                        setReqPriority(
                          e.target.value as BusinessRequirementPriority,
                        )
                      }
                      className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white"
                    >
                      <option value="MUST">MUST</option>
                      <option value="SHOULD">SHOULD</option>
                      <option value="OPTIONAL">OPTIONAL</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    data-testid="crud-req-title-input"
                    aria-label="Requirement Title"
                    placeholder="ชื่อ Business Requirement"
                    value={reqTitle}
                    onChange={(e) => setReqTitle(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                  <input
                    type="text"
                    aria-label="Requirement Summary"
                    placeholder="คำอธิบายสั้นๆ"
                    value={reqSummary}
                    onChange={(e) => setReqSummary(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                  <textarea
                    aria-label="Requirement Acceptance Criteria"
                    placeholder="Acceptance Criteria (บรรทัดละ 1 ข้อ)"
                    value={reqCriteria}
                    onChange={(e) => setReqCriteria(e.target.value)}
                    rows={2}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                  <div className="text-[11px] text-slate-400">
                    ผูกกับ States:
                    <div className="flex flex-wrap gap-1 mt-1">
                      {nodes.map((n) => {
                        const checked = reqSelectedNodes.includes(n.id);
                        return (
                          <button
                            key={n.id}
                            type="button"
                            aria-label={`Toggle state ${n.id} for requirement`}
                            aria-pressed={checked}
                            onClick={() =>
                              setReqSelectedNodes((prev) =>
                                checked
                                  ? prev.filter((id) => id !== n.id)
                                  : [...prev, n.id],
                              )
                            }
                            className={`px-1.5 py-0.5 rounded text-[10px] border cursor-pointer ${
                              checked
                                ? "bg-indigo-600 text-white border-indigo-400"
                                : "bg-slate-900 text-slate-400 border-slate-800"
                            }`}
                          >
                            {n.id}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <button
                    type="submit"
                    data-testid="crud-save-req-btn"
                    className="w-full py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add / Update Requirement</span>
                  </button>
                </form>

                <div className="space-y-1.5 max-h-40 overflow-y-auto pt-2 border-t border-slate-800">
                  {state.requirements.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-2 bg-slate-900 px-2.5 py-1.5 rounded-lg text-xs"
                    >
                      <span className="truncate text-slate-200">
                        <strong>{r.code}:</strong> {r.title}
                      </span>
                      <button
                        type="button"
                        aria-label={`Delete requirement ${r.code}`}
                        onClick={() => state.deleteBusinessRequirement(r.id)}
                        className="text-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Column 2: State Nodes & AI Agent Spec CRUD */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-3">
                <h3 className="text-xs font-bold text-cyan-300 uppercase">
                  2. State Nodes &amp; AI Spec ({nodes.length})
                </h3>
                <form onSubmit={handleSaveNode} className="space-y-2">
                  <input
                    type="text"
                    data-testid="crud-node-id-input"
                    aria-label="State Node ID"
                    placeholder="State ID (e.g. fraud_gate)"
                    value={nodeId}
                    onChange={(e) => setNodeId(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                  <input
                    type="text"
                    data-testid="crud-node-label-input"
                    aria-label="State Node Display Label"
                    placeholder="Display Label (e.g. 6. Fraud Check)"
                    value={nodeLabel}
                    onChange={(e) => setNodeLabel(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                  <input
                    type="text"
                    aria-label="State Node Subtitle or Description"
                    placeholder="Subtitle / Description"
                    value={nodeSub}
                    onChange={(e) => setNodeSub(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                  <div className="flex gap-1.5">
                    <select
                      aria-label="State Node HTTP Method"
                      value={nodeHttpMethod}
                      onChange={(e) =>
                        setNodeHttpMethod(
                          e.target.value as NonNullable<
                            StateNode["agentSpec"]
                          >["httpMethod"],
                        )
                      }
                      className="w-24 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white"
                    >
                      <option value="POST">POST</option>
                      <option value="GET">GET</option>
                      <option value="PATCH">PATCH</option>
                      <option value="WEBHOOK">WEBHOOK</option>
                    </select>
                    <input
                      type="text"
                      aria-label="API Route for AI Agent"
                      placeholder="API Route for AI Agent"
                      value={nodeApiPath}
                      onChange={(e) => setNodeApiPath(e.target.value)}
                      className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    data-testid="crud-save-node-btn"
                    className="w-full py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add / Update State Node</span>
                  </button>
                </form>

                <div className="space-y-1.5 max-h-40 overflow-y-auto pt-2 border-t border-slate-800">
                  {nodes.map((n) => (
                    <div
                      key={n.id}
                      className="flex items-center justify-between gap-2 bg-slate-900 px-2.5 py-1.5 rounded-lg text-xs"
                    >
                      <span className="truncate text-slate-200">
                        <strong>{n.id}:</strong> {n.label}
                      </span>
                      <button
                        type="button"
                        aria-label={`Delete state node ${n.id}`}
                        data-testid={`crud-delete-node-${n.id}`}
                        onClick={() => state.deleteNodeDirect(n.id)}
                        className="text-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Column 3: State Edges CRUD */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-3">
                <h3 className="text-xs font-bold text-emerald-300 uppercase">
                  3. Transitions / Edges ({edges.length})
                </h3>
                <form onSubmit={handleSaveEdge} className="space-y-2">
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      data-testid="crud-edge-from-select"
                      aria-label="Source state node"
                      value={edgeFrom}
                      onChange={(e) => setEdgeFrom(e.target.value)}
                      className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                    >
                      {nodes.map((n) => (
                        <option key={n.id} value={n.id}>
                          From: {n.id}
                        </option>
                      ))}
                    </select>
                    <select
                      data-testid="crud-edge-to-select"
                      aria-label="Target state node"
                      value={edgeTo}
                      onChange={(e) => setEdgeTo(e.target.value)}
                      className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                    >
                      {nodes.map((n) => (
                        <option key={n.id} value={n.id}>
                          To: {n.id}
                        </option>
                      ))}
                    </select>
                  </div>
                  <select
                    aria-label="Edge transition type"
                    value={edgeType}
                    onChange={(e) => setEdgeType(e.target.value as EdgeType)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                  >
                    <option value="forward">forward (+20 Pts)</option>
                    <option value="loop">loop (+35 Pts)</option>
                    <option value="fallback">fallback (+45 Pts)</option>
                    <option value="leapfrog">leapfrog (+60 Pts)</option>
                  </select>
                  <input
                    type="text"
                    data-testid="crud-edge-label-input"
                    aria-label="Transition Label"
                    placeholder="Transition Label (e.g. ผ่านเกณฑ์อนุมัติ)"
                    value={edgeLabel}
                    onChange={(e) => setEdgeLabel(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                  <input
                    type="text"
                    aria-label="Guard condition"
                    placeholder="Guard Condition (e.g. score >= 700)"
                    value={edgeGuard}
                    onChange={(e) => setEdgeGuard(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                  <button
                    type="submit"
                    data-testid="crud-save-edge-btn"
                    className="w-full py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add / Update Transition</span>
                  </button>
                </form>

                <div className="space-y-1.5 max-h-40 overflow-y-auto pt-2 border-t border-slate-800">
                  {edges.map((e) => (
                    <div
                      key={e.id}
                      className="flex items-center justify-between gap-2 bg-slate-900 px-2.5 py-1.5 rounded-lg text-xs"
                    >
                      <span className="truncate text-slate-200">
                        <strong>
                          {e.from} -&gt; {e.to}:
                        </strong>{" "}
                        {e.label}
                      </span>
                      <button
                        type="button"
                        aria-label={`Delete transition from ${e.from} to ${e.to}`}
                        onClick={() => state.deleteEdgeDirect(e.id)}
                        className="text-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function StateFlowToastAndFallbackBanner() {
  const state = useStateFlowStore();

  if (state.toastNotifications.length === 0 && !state.clipboardFallbackText) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="stateflow-toast-banner"
      className="fixed bottom-16 lg:bottom-4 right-3 sm:right-4 z-40 max-w-md w-[calc(100vw-1.5rem)] space-y-2 pointer-events-auto"
    >
      {state.clipboardFallbackText && (
        <div
          data-testid="clipboard-fallback-box"
          className="p-3 rounded-xl bg-slate-900 border border-amber-500/50 shadow-2xl space-y-1.5"
        >
          <div className="flex items-center justify-between text-xs font-bold text-amber-300">
            <span>Manual Copy Fallback (Browser Blocked Clipboard)</span>
            <button
              type="button"
              onClick={() => state.setClipboardFallbackText(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <input
            type="text"
            readOnly
            value={state.clipboardFallbackText}
            onFocus={(e) => e.currentTarget.select()}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-xs font-mono text-slate-200"
          />
        </div>
      )}

      {state.toastNotifications.slice(0, 2).map((toast) => (
        <div
          key={toast.id}
          className={`p-3 rounded-xl border shadow-xl backdrop-blur flex items-start justify-between gap-2.5 text-xs ${
            toast.tone === "error"
              ? "bg-rose-950/95 border-rose-500/50 text-rose-100"
              : toast.tone === "warning"
                ? "bg-amber-950/95 border-amber-500/50 text-amber-100"
                : toast.tone === "success"
                  ? "bg-emerald-950/95 border-emerald-500/50 text-emerald-100"
                  : "bg-slate-900/95 border-slate-700 text-slate-100"
          }`}
        >
          <div className="flex items-start gap-2">
            {toast.tone === "error" ? (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            ) : toast.tone === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
            )}
            <div>
              <div className="font-bold">{toast.title}</div>
              {toast.detail && (
                <div className="text-[11px] opacity-90 mt-0.5">
                  {toast.detail}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {toast.retryActionLabel && (
              <button
                type="button"
                data-testid="toast-retry-btn"
                onClick={() => void state.saveWorkflowSnapshotToApi()}
                className="px-2 py-1 rounded bg-white/15 hover:bg-white/25 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>{toast.retryActionLabel}</span>
              </button>
            )}
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => state.dismissToast(toast.id)}
              className="p-1 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
