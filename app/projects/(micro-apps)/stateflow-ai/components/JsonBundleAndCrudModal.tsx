"use client";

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
import React, { useEffect, useState } from "react";
import {
  AlertBanner,
  Button,
  Card,
  DialogModal,
  Input,
  Select,
  Textarea,
} from "@/app/components/primitives";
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
    <DialogModal
      open={open}
      onClose={onClose}
      dialogTestId="bundle-and-crud-modal"
      closeTestId="close-bundle-modal-btn"
      closeLabel="Close Modal"
      maxWidthClass="max-w-4xl"
      titleId="bundle-and-crud-modal-title"
      title={
        <span className="inline-flex items-center gap-2 text-sm">
          <FileCode2 className="w-4 h-4 text-cyan-400" />
          <span>
            StateFlow AI Studio: Portable JSON Bundle &amp; Full Graph CRUD
          </span>
        </span>
      }
      subtitle={
        <div className="flex flex-wrap items-center gap-1.5 mt-2">
          <Button
            type="button"
            size="xs"
            variant={activeTab === "io" ? "primary" : "secondary"}
            data-testid="tab-bundle-io"
            onClick={() => setActiveTab("io")}
          >
            Export / Import JSON
          </Button>
          <Button
            type="button"
            size="xs"
            variant={activeTab === "crud" ? "primary" : "secondary"}
            data-testid="tab-crud-studio"
            onClick={() => setActiveTab("crud")}
          >
            Interactive CRUD Studio
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {activeTab === "io" ? (
          <div className="space-y-3">
            <Card
              tone="subtle"
              className="p-3 flex flex-wrap items-center justify-between gap-2"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-300">
                  Export Scope:
                </span>
                <Button
                  type="button"
                  size="xs"
                  variant={
                    exportScope === "FULL_PROJECT" ? "primary" : "secondary"
                  }
                  data-testid="scope-full-project-btn"
                  onClick={() => handleRefreshExport("FULL_PROJECT")}
                >
                  Full System Workflow ({nodes.length} States)
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant={
                    exportScope === "REQUIREMENT_SLICE"
                      ? "primary"
                      : "secondary"
                  }
                  data-testid="scope-req-slice-btn"
                  onClick={() => handleRefreshExport("REQUIREMENT_SLICE")}
                >
                  Selected Business Requirement Slice (
                  {state.selectedRequirementId})
                </Button>
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="xs"
                  variant="secondary"
                  data-testid="bundle-copy-btn"
                  onClick={() => void handleCopyJson()}
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy JSON</span>
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  data-testid="bundle-download-btn"
                  onClick={handleDownloadJson}
                  className="text-cyan-200 border-cyan-500/40"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download .stateflow.json</span>
                </Button>
              </div>
            </Card>

            {ioFeedback && (
              <AlertBanner
                data-testid="bundle-io-feedback"
                tone={ioFeedback.tone === "success" ? "success" : "danger"}
                icon={
                  ioFeedback.tone === "success" ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <AlertTriangle className="w-4 h-4" />
                  )
                }
              >
                {ioFeedback.text}
              </AlertBanner>
            )}

            <Textarea
              id="bundle-json-textarea"
              label="StateFlowBundleV2 JSON (แก้ไขหรือวาง JSON ที่ Export ไว้เพื่อ Import ลง Blank Canvas หรือ Merge เข้ากราฟปัจจุบัน):"
              data-testid="bundle-json-textarea"
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              rows={13}
              className="font-mono text-xs text-emerald-300"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                data-testid="modal-start-blank-canvas-btn"
                onClick={() => {
                  state.startBlankCanvas();
                  setIoFeedback({
                    tone: "success",
                    text: "สร้าง New Blank Canvas แล้ว สามารถวาง JSON ด้านบนแล้วกด Import & Replace Canvas ได้ทันที",
                  });
                }}
                className="text-emerald-300"
              >
                1. Reset to New Blank Canvas
              </Button>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  data-testid="bundle-import-merge-btn"
                  onClick={() => handleImport("MERGE")}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Smart Merge into Graph</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  data-testid="bundle-import-replace-btn"
                  onClick={() => handleImport("REPLACE")}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import &amp; Replace Canvas</span>
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Column 1: Business Requirements CRUD */}
            <Card tone="subtle" className="p-3 space-y-3">
              <h3 className="text-xs font-bold text-indigo-300 uppercase">
                1. Business Requirements ({state.requirements.length})
              </h3>
              <form onSubmit={handleSaveRequirement} className="space-y-2">
                <div className="flex gap-1.5">
                  <Input
                    type="text"
                    controlSize="sm"
                    data-testid="crud-req-code-input"
                    aria-label="Requirement Code"
                    placeholder="Code (e.g. BR-04)"
                    value={reqCode}
                    onChange={(e) => setReqCode(e.target.value)}
                    wrapperClassName="w-24"
                  />
                  <Select
                    controlSize="sm"
                    aria-label="Requirement Priority"
                    value={reqPriority}
                    onChange={(e) =>
                      setReqPriority(
                        e.target.value as BusinessRequirementPriority,
                      )
                    }
                    wrapperClassName="flex-1"
                    options={[
                      { value: "MUST", label: "MUST" },
                      { value: "SHOULD", label: "SHOULD" },
                      { value: "OPTIONAL", label: "OPTIONAL" },
                    ]}
                  />
                </div>
                <Input
                  type="text"
                  controlSize="sm"
                  data-testid="crud-req-title-input"
                  aria-label="Requirement Title"
                  placeholder="ชื่อ Business Requirement"
                  value={reqTitle}
                  onChange={(e) => setReqTitle(e.target.value)}
                />
                <Input
                  type="text"
                  controlSize="sm"
                  aria-label="Requirement Summary"
                  placeholder="คำอธิบายสั้นๆ"
                  value={reqSummary}
                  onChange={(e) => setReqSummary(e.target.value)}
                />
                <Textarea
                  controlSize="sm"
                  aria-label="Requirement Acceptance Criteria"
                  placeholder="Acceptance Criteria (บรรทัดละ 1 ข้อ)"
                  value={reqCriteria}
                  onChange={(e) => setReqCriteria(e.target.value)}
                  rows={2}
                />
                <div className="text-[11px] text-slate-400">
                  ผูกกับ States:
                  <div className="flex flex-wrap gap-1 mt-1">
                    {nodes.map((n) => {
                      const checked = reqSelectedNodes.includes(n.id);
                      return (
                        <Button
                          key={n.id}
                          type="button"
                          size="xs"
                          variant={checked ? "primary" : "subtle"}
                          aria-label={`Toggle state ${n.id} for requirement`}
                          aria-pressed={checked}
                          onClick={() =>
                            setReqSelectedNodes((prev) =>
                              checked
                                ? prev.filter((id) => id !== n.id)
                                : [...prev, n.id],
                            )
                          }
                          className="px-1.5 py-0.5 text-[10px]"
                        >
                          {n.id}
                        </Button>
                      );
                    })}
                  </div>
                </div>
                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  data-testid="crud-save-req-btn"
                  className="w-full"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add / Update Requirement</span>
                </Button>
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
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Delete requirement ${r.code}`}
                      onClick={() => state.deleteBusinessRequirement(r.id)}
                      className="text-rose-400 hover:text-rose-300 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </Card>

            {/* Column 2: State Nodes & AI Agent Spec CRUD */}
            <Card tone="subtle" className="p-3 space-y-3">
              <h3 className="text-xs font-bold text-cyan-300 uppercase">
                2. State Nodes &amp; AI Spec ({nodes.length})
              </h3>
              <form onSubmit={handleSaveNode} className="space-y-2">
                <Input
                  type="text"
                  controlSize="sm"
                  data-testid="crud-node-id-input"
                  aria-label="State Node ID"
                  placeholder="State ID (e.g. fraud_gate)"
                  value={nodeId}
                  onChange={(e) => setNodeId(e.target.value)}
                />
                <Input
                  type="text"
                  controlSize="sm"
                  data-testid="crud-node-label-input"
                  aria-label="State Node Display Label"
                  placeholder="Display Label (e.g. 6. Fraud Check)"
                  value={nodeLabel}
                  onChange={(e) => setNodeLabel(e.target.value)}
                />
                <Input
                  type="text"
                  controlSize="sm"
                  aria-label="State Node Subtitle or Description"
                  placeholder="Subtitle / Description"
                  value={nodeSub}
                  onChange={(e) => setNodeSub(e.target.value)}
                />
                <div className="flex gap-1.5">
                  <Select
                    controlSize="sm"
                    aria-label="State Node HTTP Method"
                    value={nodeHttpMethod}
                    onChange={(e) =>
                      setNodeHttpMethod(
                        e.target.value as NonNullable<
                          StateNode["agentSpec"]
                        >["httpMethod"],
                      )
                    }
                    wrapperClassName="w-24"
                    options={[
                      { value: "POST", label: "POST" },
                      { value: "GET", label: "GET" },
                      { value: "PATCH", label: "PATCH" },
                      { value: "WEBHOOK", label: "WEBHOOK" },
                    ]}
                  />
                  <Input
                    type="text"
                    controlSize="sm"
                    aria-label="API Route for AI Agent"
                    placeholder="API Route for AI Agent"
                    value={nodeApiPath}
                    onChange={(e) => setNodeApiPath(e.target.value)}
                    wrapperClassName="flex-1"
                  />
                </div>
                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  data-testid="crud-save-node-btn"
                  className="w-full"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add / Update State Node</span>
                </Button>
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
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Delete state node ${n.id}`}
                      data-testid={`crud-delete-node-${n.id}`}
                      onClick={() => state.deleteNodeDirect(n.id)}
                      className="text-rose-400 hover:text-rose-300 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </Card>

            {/* Column 3: State Edges CRUD */}
            <Card tone="subtle" className="p-3 space-y-3">
              <h3 className="text-xs font-bold text-emerald-300 uppercase">
                3. Transitions / Edges ({edges.length})
              </h3>
              <form onSubmit={handleSaveEdge} className="space-y-2">
                <div className="grid grid-cols-2 gap-1.5">
                  <Select
                    controlSize="sm"
                    data-testid="crud-edge-from-select"
                    aria-label="Source state node"
                    value={edgeFrom}
                    onChange={(e) => setEdgeFrom(e.target.value)}
                  >
                    {nodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        From: {n.id}
                      </option>
                    ))}
                  </Select>
                  <Select
                    controlSize="sm"
                    data-testid="crud-edge-to-select"
                    aria-label="Target state node"
                    value={edgeTo}
                    onChange={(e) => setEdgeTo(e.target.value)}
                  >
                    {nodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        To: {n.id}
                      </option>
                    ))}
                  </Select>
                </div>
                <Select
                  controlSize="sm"
                  aria-label="Edge transition type"
                  value={edgeType}
                  onChange={(e) => setEdgeType(e.target.value as EdgeType)}
                  options={[
                    { value: "forward", label: "forward (+20 Pts)" },
                    { value: "loop", label: "loop (+35 Pts)" },
                    { value: "fallback", label: "fallback (+45 Pts)" },
                    { value: "leapfrog", label: "leapfrog (+60 Pts)" },
                  ]}
                />
                <Input
                  type="text"
                  controlSize="sm"
                  data-testid="crud-edge-label-input"
                  aria-label="Transition Label"
                  placeholder="Transition Label (e.g. ผ่านเกณฑ์อนุมัติ)"
                  value={edgeLabel}
                  onChange={(e) => setEdgeLabel(e.target.value)}
                />
                <Input
                  type="text"
                  controlSize="sm"
                  aria-label="Guard condition"
                  placeholder="Guard Condition (e.g. score >= 700)"
                  value={edgeGuard}
                  onChange={(e) => setEdgeGuard(e.target.value)}
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  data-testid="crud-save-edge-btn"
                  className="w-full"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add / Update Transition</span>
                </Button>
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
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Delete transition from ${e.from} to ${e.to}`}
                      onClick={() => state.deleteEdgeDirect(e.id)}
                      className="text-rose-400 hover:text-rose-300 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}
      </div>
    </DialogModal>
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
        <Card
          tone="elevated"
          data-testid="clipboard-fallback-box"
          className="p-3 border-amber-500/50 space-y-1.5"
        >
          <div className="flex items-center justify-between text-xs font-bold text-amber-300">
            <span>Manual Copy Fallback (Browser Blocked Clipboard)</span>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label="Dismiss clipboard fallback"
              onClick={() => state.setClipboardFallbackText(null)}
              className="p-1"
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>
          <Input
            type="text"
            controlSize="sm"
            readOnly
            aria-label="Manual copy bundle text"
            value={state.clipboardFallbackText}
            onFocus={(e) => e.currentTarget.select()}
            className="font-mono text-xs"
          />
        </Card>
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
              <Button
                type="button"
                size="xs"
                variant="subtle"
                data-testid="toast-retry-btn"
                onClick={() => void state.saveWorkflowSnapshotToApi()}
              >
                <RefreshCw className="w-3 h-3" />
                <span>{toast.retryActionLabel}</span>
              </Button>
            )}
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label="Dismiss notification"
              onClick={() => state.dismissToast(toast.id)}
              className="p-1"
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}
