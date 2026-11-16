"use client";

import type React from "react";
import { useState, useCallback } from "react";
import {
  ReactFlow,
  Controls,
  Background,
  applyNodeChanges,
  applyEdgeChanges,
  type Node,
  type Edge,
  type NodeChange,
  type EdgeChange,
  MarkerType,
  Panel,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Activity,
  Settings,
  Cpu,
  Bot,
  GitBranch,
  ArrowRight,
  Download,
  AlertTriangle,
  CheckSquare,
  Target,
} from "lucide-react";
import { motion } from "framer-motion";
import { MicroAppShell } from "@/app/components/layout/MicroAppShell";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  StatCard,
} from "@/app/components/primitives";
import type {
  AiExecutionMode,
  AiRuntimeSource,
} from "@/app/lib/ai/bridgeRuntime";
import {
  buildDeterministicAgenticPatch,
  type AgenticTestingPatch,
} from "./localFallback";

interface AgenticIntentApiResponse extends AgenticTestingPatch {
  bridgeMeta?: {
    source?: AiRuntimeSource | "FALLBACK_TRIGGERED";
  };
}

const baseNodes: Node[] = [
  {
    id: "1",
    position: { x: 250, y: 50 },
    data: { label: "Start: Order Placed" },
    type: "input",
    style: { color: "#0f172a", fontWeight: "bold" },
  },
  {
    id: "2",
    position: { x: 250, y: 150 },
    data: { label: "Payment Processing" },
    style: { color: "#0f172a", fontWeight: "bold" },
  },
  {
    id: "3",
    position: { x: 250, y: 250 },
    data: { label: "Order Fulfilled" },
    type: "output",
    style: { color: "#0f172a", fontWeight: "bold" },
  },
];

const baseEdges: Edge[] = [
  {
    id: "e1-2",
    source: "1",
    target: "2",
    markerEnd: { type: MarkerType.ArrowClosed },
  },
  {
    id: "e2-3",
    source: "2",
    target: "3",
    markerEnd: { type: MarkerType.ArrowClosed },
  },
];

export default function AgenticTestingPage() {
  const [nodes, setNodes] = useState<Node[]>(baseNodes);
  const [edges, setEdges] = useState<Edge[]>(baseEdges);
  const [input, setInput] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [aiMode, setAiMode] = useState<AiExecutionMode>("AUTO");
  const [aiSourceBadge, setAiSourceBadge] = useState<AiRuntimeSource>("IDLE");
  const [logs, setLogs] = useState<
    { id: string; text: string; type: "info" | "mcp" | "success" }[]
  >([]);

  // Version Control State
  const [version, setVersion] = useState<"v1.0" | "v2.0">("v1.0");
  const [v2Nodes, setV2Nodes] = useState<Node[]>([]);
  const [v2Edges, setV2Edges] = useState<Edge[]>([]);

  // Enterprise Metrics
  const [metrics, setMetrics] = useState({
    testCases: 8,
    complexity: 15,
    qaScore: 92,
    coverage: 85,
    edgeCasesFound: 12,
    highRiskNodes: 1,
    medRiskNodes: 2,
    lowRiskNodes: 0,
  });

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      if (version === "v1.0") {
        setNodes((nds) => applyNodeChanges(changes, nds));
      } else {
        setV2Nodes((nds) => applyNodeChanges(changes, nds));
      }
    },
    [version],
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      if (version === "v1.0") {
        setEdges((eds) => applyEdgeChanges(changes, eds));
      } else {
        setV2Edges((eds) => applyEdgeChanges(changes, eds));
      }
    },
    [version],
  );

  const addLog = (text: string, type: "info" | "mcp" | "success" = "info") => {
    setLogs((prev) => [
      ...prev,
      { id: Date.now().toString() + Math.random(), text, type },
    ]);
  };

  const applyGraphPatch = (data: AgenticTestingPatch) => {
    addLog(`AI Action: ${data.impact.logMessage}`, "success");

    // Create V2 proposed state
    let updatedNodes = [...nodes];
    let updatedEdges = [...edges];

    if (data.nodesToAdd && data.nodesToAdd.length > 0) {
      // Adjust existing nodes downward
      updatedNodes = updatedNodes.map((n) => ({
        ...n,
        position: {
          x: n.position.x,
          y: n.position.y + data.nodesToAdd.length * 100,
        },
        style: { ...n.style, opacity: 0.6 }, // Dim old nodes in diff view
      }));

      // Add new nodes with highlight
      const newNodes: Node[] = data.nodesToAdd.map((n, index) => ({
        id: n.id,
        position: { x: 250, y: 150 + index * 100 },
        data: { label: `${n.label} [AI]` },
        style: {
          border: "2px dashed #10b981",
          background: "#ecfdf5",
          color: "#047857",
          fontWeight: "bold",
          boxShadow: "0 4px 6px -1px rgba(16, 185, 129, 0.1)",
        },
      }));
      updatedNodes = [...updatedNodes, ...newNodes];
    }

    if (data.edgesToRemove && data.edgesToRemove.length > 0) {
      // Mark removed edges as red dashed
      updatedEdges = updatedEdges.map((e) => {
        if (data.edgesToRemove.includes(e.id)) {
          return {
            ...e,
            style: {
              stroke: "#ef4444",
              strokeWidth: 2,
              strokeDasharray: "5 5",
            },
            animated: false,
          };
        }
        return e;
      });
    }

    if (data.edgesToAdd && data.edgesToAdd.length > 0) {
      const addedEdges = data.edgesToAdd.map((e, idx) => ({
        id: `e-${e.source}-${e.target}-${idx}`,
        source: e.source,
        target: e.target,
        markerEnd: { type: MarkerType.ArrowClosed, color: "#10b981" },
        style: { stroke: "#10b981", strokeWidth: 2 },
        animated: true,
      }));
      updatedEdges = [...updatedEdges, ...addedEdges];
    }

    setV2Nodes(updatedNodes);
    setV2Edges(updatedEdges);
    setVersion("v2.0"); // Auto-switch to V2

    // Update Enterprise Metrics
    setMetrics((prev) => ({
      ...prev,
      testCases: prev.testCases + data.impact.testCasesAdded,
      complexity: prev.complexity + data.impact.complexityIncrease,
      qaScore: Math.min(100, prev.qaScore + 3), // Positive reinforcement
      coverage: Math.min(100, prev.coverage + 2),
      edgeCasesFound: prev.edgeCasesFound + Math.floor(Math.random() * 3) + 1,
      highRiskNodes: prev.highRiskNodes + 1,
      medRiskNodes:
        prev.medRiskNodes + (data.nodesToAdd.length - 1 > 0 ? 1 : 0),
    }));
  };

  const handleProcessIntent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) {
      return;
    }

    const userIntent = input;
    setInput("");
    setIsProcessing(true);
    addLog(`User Intent: "${userIntent}"`, "info");

    const normalizedNodes = nodes.map((n) => ({
      id: n.id,
      label: typeof n.data?.label === "string" ? n.data.label : n.id,
    }));
    const normalizedEdges = edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
    }));

    if (aiMode === "LOCAL_ONLY") {
      const localPatch = buildDeterministicAgenticPatch(
        userIntent,
        normalizedNodes,
        normalizedEdges,
      );
      applyGraphPatch(localPatch);
      setAiSourceBadge("LOCAL_ONLY");
      setIsProcessing(false);
      return;
    }

    const controller = new AbortController();
    const clientTimer = setTimeout(() => controller.abort(), 8_000);

    try {
      const response = await fetch("/api/agentic-testing/intent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: userIntent,
          currentNodes: nodes,
          currentEdges: edges,
        }),
      });

      if (!response.ok) {
        throw new Error("API Error");
      }
      const data = (await response.json()) as AgenticIntentApiResponse;

      applyGraphPatch(data);
      setAiSourceBadge(
        data.bridgeMeta?.source === "LIVE_GEMINI"
          ? "LIVE_GEMINI"
          : "LOCAL_FALLBACK",
      );
    } catch (err) {
      addLog("Error communicating with AI Backend", "info");
      setAiSourceBadge("LOCAL_FALLBACK");
      console.error(err);
    } finally {
      clearTimeout(clientTimer);
      setIsProcessing(false);
    }
  };

  const handleExportPMS = () => {
    alert("Exporting QA Performance Data to HR/PMS System...");
  };

  return (
    <MicroAppShell
      title="Agentic Testing Simulator"
      statusLabel="ENTERPRISE"
      statusVariant="info"
      backHref="/projects"
      backLabel="Projects"
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            data-testid="agentic-testing-ai-source-badge"
            variant={
              aiSourceBadge === "LIVE_GEMINI"
                ? "success"
                : aiSourceBadge === "LOCAL_FALLBACK"
                  ? "warning"
                  : "neutral"
            }
          >
            {aiSourceBadge}
          </Badge>

          <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-800 gap-1">
            <Button
              type="button"
              size="xs"
              variant={aiMode === "AUTO" ? "primary" : "ghost"}
              onClick={() => {
                setAiMode("AUTO");
                setAiSourceBadge("IDLE");
              }}
              className="font-mono"
            >
              AUTO
            </Button>
            <Button
              type="button"
              size="xs"
              variant={aiMode === "LOCAL_ONLY" ? "primary" : "ghost"}
              onClick={() => {
                setAiMode("LOCAL_ONLY");
                setAiSourceBadge("LOCAL_ONLY");
              }}
              className="font-mono"
            >
              LOCAL_ONLY
            </Button>
          </div>

          <div className="flex bg-slate-100 dark:bg-slate-900 p-1 rounded-lg border border-slate-200 dark:border-slate-800 gap-1">
            <Button
              type="button"
              size="xs"
              variant={version === "v1.0" ? "secondary" : "ghost"}
              onClick={() => setVersion("v1.0")}
            >
              v1.0 Current
            </Button>
            <Button
              type="button"
              size="xs"
              variant={version === "v2.0" ? "primary" : "ghost"}
              onClick={() => setVersion("v2.0")}
              disabled={v2Nodes.length === 0}
            >
              <GitBranch className="w-3.5 h-3.5" /> v2.0 Proposed
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col lg:flex-row min-h-[calc(100vh-4rem)] text-slate-800 dark:text-slate-200 font-sans">
        {/* LEFT SIDEBAR: QA Scorecard & Risk Panel */}
        <aside className="w-full lg:w-80 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex flex-col overflow-y-auto">
          <div className="p-5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-4 flex items-center gap-2">
              <Target className="w-4 h-4" /> QA Performance
            </h2>

            <Card tone="accent" className="p-4">
              <div className="flex justify-between items-end mb-2">
                <span className="text-indigo-600 dark:text-indigo-400 font-medium">
                  Sprint Score
                </span>
                <span className="text-3xl font-black text-indigo-700 dark:text-indigo-300">
                  {metrics.qaScore}
                </span>
              </div>
              <div className="w-full bg-indigo-200 dark:bg-indigo-900/50 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-indigo-600 h-full"
                  style={{ width: `${metrics.qaScore}%` }}
                />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
                <div className="flex flex-col">
                  <span className="text-slate-500">Coverage</span>
                  <span className="font-bold">{metrics.coverage}%</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-slate-500">Edge Cases</span>
                  <span className="font-bold">{metrics.edgeCasesFound}</span>
                </div>
              </div>
            </Card>

            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={handleExportPMS}
              className="mt-4 w-full"
            >
              <Download className="w-4 h-4" /> Export to PMS
            </Button>
          </div>

          <div className="p-5 flex-1">
            <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-4 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" /> Risk-Based Weighting
            </h2>
            <div className="space-y-3">
              <div className="p-3 rounded-lg border border-red-200 bg-red-50 dark:bg-red-900/10 dark:border-red-900/30">
                <div className="flex justify-between items-center mb-1">
                  <span className="font-semibold text-red-700 dark:text-red-400">
                    High Risk Nodes
                  </span>
                  <Badge variant="danger">{metrics.highRiskNodes}</Badge>
                </div>
                <p className="text-xs text-red-600/80 dark:text-red-400/80">
                  Requires exhaustive path testing. (+
                  {metrics.highRiskNodes * 5} TC)
                </p>
              </div>

              <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-900/10 dark:border-amber-900/30">
                <div className="flex justify-between items-center mb-1">
                  <span className="font-semibold text-amber-700 dark:text-amber-400">
                    Medium Risk Nodes
                  </span>
                  <Badge variant="warning">{metrics.medRiskNodes}</Badge>
                </div>
                <p className="text-xs text-amber-600/80 dark:text-amber-400/80">
                  Requires positive &amp; negative testing. (+
                  {metrics.medRiskNodes * 3} TC)
                </p>
              </div>

              <div className="p-3 rounded-lg border border-green-200 bg-green-50 dark:bg-green-900/10 dark:border-green-900/30">
                <div className="flex justify-between items-center mb-1">
                  <span className="font-semibold text-green-700 dark:text-green-400">
                    Low Risk Nodes
                  </span>
                  <Badge variant="success">{metrics.lowRiskNodes}</Badge>
                </div>
                <p className="text-xs text-green-600/80 dark:text-green-400/80">
                  Happy path testing only. (+{metrics.lowRiskNodes * 1} TC)
                </p>
              </div>
            </div>
          </div>
        </aside>

        {/* CENTER PANEL: Visual Diff Diagram */}
        <div className="flex-1 flex flex-col min-h-[420px]">
          <div className="flex-1 relative bg-slate-50/50 dark:bg-slate-900/50">
            <ReactFlow
              nodes={version === "v1.0" ? nodes : v2Nodes}
              edges={version === "v1.0" ? edges : v2Edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              fitView
              colorMode="system"
            >
              <Background gap={16} size={1.5} color="#cbd5e1" />
              <Controls />
              {version === "v2.0" && (
                <Panel
                  position="top-center"
                  className="bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 px-4 py-2 rounded-full font-semibold text-sm shadow-sm flex items-center gap-2 mt-4 border border-emerald-200 dark:border-emerald-800"
                >
                  <CheckSquare className="w-4 h-4" /> Visual Diff: Highlighted
                  changes generated by AI
                </Panel>
              )}
            </ReactFlow>
          </div>

          {/* NLP Input Bar */}
          <div className="p-4 bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800">
            <form
              onSubmit={handleProcessIntent}
              className="flex gap-3 max-w-4xl mx-auto items-center"
            >
              <div className="relative flex-1">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none z-10">
                  <Settings
                    className={`w-4 h-4 ${isProcessing ? "text-blue-500 animate-spin" : "text-slate-400"}`}
                  />
                </div>
                <Input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Instruct AI to modify workflow (e.g., 'Add a manual review step before order fulfillment')"
                  disabled={isProcessing}
                  className="pl-10 pr-4 py-2.5 shadow-sm"
                />
              </div>
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={isProcessing || !input.trim()}
                className="px-6 py-2.5"
              >
                {isProcessing ? "Processing..." : "Execute"}
                <ArrowRight className="w-4 h-4" />
              </Button>
            </form>
          </div>
        </div>

        {/* RIGHT SIDEBAR: MCP Logs & Global Metrics */}
        <aside className="w-full lg:w-80 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex flex-col">
          <div className="p-5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-4 flex items-center gap-2">
              <Activity className="w-4 h-4" /> Global Impact
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <StatCard
                tone="subtle"
                align="center"
                label="Total Test Cases"
                value={metrics.testCases}
                valueClassName="text-xl font-black"
              />
              <StatCard
                tone="subtle"
                align="center"
                label="Complexity"
                value={`${metrics.complexity}%`}
                valueClassName="text-xl font-black"
              />
            </div>
          </div>

          <div className="flex-1 flex flex-col overflow-hidden">
            <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider p-5 pb-2 flex items-center gap-2">
              <Cpu className="w-4 h-4" /> MCP Execution Log
            </h2>
            <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-2 font-mono text-[11px]">
              {logs.length === 0 ? (
                <EmptyState className="mt-6" title="Awaiting AI execution..." />
              ) : (
                logs.map((log) => (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    key={log.id}
                    className={`p-2.5 rounded-md border flex items-start gap-2 ${
                      log.type === "mcp"
                        ? "bg-slate-900 text-green-400 border-slate-800 shadow-inner"
                        : log.type === "success"
                          ? "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/50"
                          : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <span className="mt-0.5 opacity-50">{">"}</span>
                    <span className="break-all">{log.text}</span>
                  </motion.div>
                ))
              )}
            </div>
          </div>
        </aside>
      </div>
    </MicroAppShell>
  );
}
