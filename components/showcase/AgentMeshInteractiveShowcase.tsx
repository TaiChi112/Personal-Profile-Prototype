"use client";

import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Database,
  GitBranch,
  Layers,
  Lock,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Terminal,
  Unlock,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  AlertBanner,
  Badge,
  type BadgeVariant,
  Button,
  Card,
  cn,
  StatCard,
  type TabOption,
  Tabs,
} from "@/app/components/primitives";
import {
  type AgentMeshShowcaseData,
  getAgentMeshShowcaseData,
  type ReplayStepEvent,
  type ShowcaseArchitectureNode,
  type ShowcaseNodeRole,
} from "@/lib/agent-mesh-showcase";

export interface AgentMeshInteractiveShowcaseProps {
  initialData?: AgentMeshShowcaseData;
}

type SectionTab = "all" | "topology" | "replay" | "tradeoffs";

const VIEW_TABS: ReadonlyArray<TabOption<SectionTab>> = [
  { id: "all", label: "All Modules", testId: "mesh-tab-all" },
  {
    id: "topology",
    label: "Topology & Inspector",
    testId: "mesh-tab-topology",
  },
  { id: "replay", label: "Replay Simulator", testId: "mesh-tab-replay" },
  { id: "tradeoffs", label: "Trade-Offs Matrix", testId: "mesh-tab-tradeoffs" },
];

const NODE_COORDS: Record<ShowcaseNodeRole, { x: number; y: number }> = {
  coordinator: { x: 240, y: 48 },
  worker_pro: { x: 110, y: 150 },
  worker_flash: { x: 370, y: 150 },
  gatekeeper: { x: 110, y: 256 },
  sqlite_ledger: { x: 240, y: 256 },
  smoke_probe: { x: 370, y: 256 },
};

const ROLE_LABELS: Record<ShowcaseNodeRole, string> = {
  coordinator: "Coordinator",
  worker_pro: "Pro Worker",
  worker_flash: "Flash Worker",
  gatekeeper: "AST/SAST Gatekeeper",
  sqlite_ledger: "SQLite WAL Ledger",
  smoke_probe: "Live Smoke Probe",
};

function renderRoleIcon(role: ShowcaseNodeRole) {
  switch (role) {
    case "coordinator":
      return <GitBranch className="w-4 h-4 text-indigo-500" />;
    case "worker_pro":
    case "worker_flash":
      return <Cpu className="w-4 h-4 text-cyan-500" />;
    case "gatekeeper":
      return <ShieldCheck className="w-4 h-4 text-amber-500" />;
    case "sqlite_ledger":
      return <Database className="w-4 h-4 text-emerald-500" />;
    case "smoke_probe":
      return <Activity className="w-4 h-4 text-violet-500" />;
  }
}

function getVerdictVariant(
  verdict: ReplayStepEvent["gateVerdict"],
): BadgeVariant {
  if (verdict === "BLOCK_HITL") return "danger";
  if (verdict === "WARN") return "warning";
  return "success";
}

function getPhaseVariant(phase: ReplayStepEvent["phase"]): BadgeVariant {
  switch (phase) {
    case "dispatch":
      return "accent";
    case "parallel_exec":
      return "info";
    case "ast_gatekeeper":
      return "warning";
    case "hitl_block":
      return "danger";
    case "auto_drain":
      return "neutral";
    case "verified":
      return "success";
  }
}

function getNodeCoord(node: ShowcaseArchitectureNode, index: number) {
  const mapped = NODE_COORDS[node.role];
  if (mapped) return mapped;
  const col = index % 3;
  const row = Math.floor(index / 3);
  return { x: 90 + col * 150, y: 60 + row * 120 };
}

/** Interactive architecture topology, replay simulator, and engineering trade-off showcase. */
export function AgentMeshInteractiveShowcase({
  initialData,
}: AgentMeshInteractiveShowcaseProps) {
  const data = useMemo(
    () => initialData ?? getAgentMeshShowcaseData(),
    [initialData],
  );

  const [activeTab, setActiveTab] = useState<SectionTab>("all");
  const [selectedNodeId, setSelectedNodeId] = useState<string>(
    () => data.nodes[0]?.id ?? "",
  );
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const totalSteps = data.replaySteps.length;
  const safeStepIndex =
    totalSteps > 0 ? Math.min(stepIndex, totalSteps - 1) : 0;
  const currentStep = data.replaySteps[safeStepIndex];

  const selectedNode = useMemo(
    () =>
      data.nodes.find((node) => node.id === selectedNodeId) ??
      data.nodes[0] ??
      null,
    [data.nodes, selectedNodeId],
  );

  const nodeIndexMap = useMemo(() => {
    const map = new Map<
      string,
      { node: ShowcaseArchitectureNode; index: number }
    >();
    data.nodes.forEach((node, index) => {
      map.set(node.id, { node, index });
    });
    return map;
  }, [data.nodes]);

  const edges = useMemo(() => {
    const list: Array<{ from: string; to: string }> = [];
    const seen = new Set<string>();
    for (const node of data.nodes) {
      for (const target of node.connections) {
        if (!nodeIndexMap.has(target)) continue;
        const key = `${node.id}->${target}`;
        if (!seen.has(key)) {
          seen.add(key);
          list.push({ from: node.id, to: target });
        }
      }
    }
    return list;
  }, [data.nodes, nodeIndexMap]);

  const connectedNodeIds = useMemo(() => {
    const set = new Set<string>();
    if (!selectedNode) return set;
    for (const target of selectedNode.connections) set.add(target);
    for (const node of data.nodes) {
      if (node.connections.includes(selectedNode.id)) set.add(node.id);
    }
    return set;
  }, [data.nodes, selectedNode]);

  useEffect(() => {
    if (!isPlaying || totalSteps <= 1) return;
    const timer = setInterval(() => {
      setStepIndex((prev) => {
        if (prev >= totalSteps - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 2200);
    return () => clearInterval(timer);
  }, [isPlaying, totalSteps]);

  const activeReplayNodes = useMemo(
    () => new Set(currentStep?.activeNodeIds ?? []),
    [currentStep],
  );

  const handleStepNext = () => {
    setIsPlaying(false);
    setStepIndex((prev) => Math.min(prev + 1, Math.max(0, totalSteps - 1)));
  };

  const handleStepPrev = () => {
    setIsPlaying(false);
    setStepIndex((prev) => Math.max(prev - 1, 0));
  };

  const handleReset = () => {
    setIsPlaying(false);
    setStepIndex(0);
  };

  const showTopology = activeTab === "all" || activeTab === "topology";
  const showReplay = activeTab === "all" || activeTab === "replay";
  const showTradeoffs = activeTab === "all" || activeTab === "tradeoffs";

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      <Card tone="elevated" className="p-5 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="accent">ARCHITECTURE CASE STUDY</Badge>
              <Badge variant="success">SANITIZED TELEMETRY</Badge>
            </div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
              {data.projectTitle}
            </h2>
            <p className="max-w-3xl text-xs leading-relaxed text-slate-600 dark:text-slate-300 sm:text-sm">
              {data.subtitle}
            </p>
          </div>
          <div className="w-full md:w-auto md:min-w-[340px]">
            <Tabs
              options={VIEW_TABS}
              value={activeTab}
              onChange={setActiveTab}
              ariaLabel="Showcase sections"
            />
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Workers Supported"
            value={data.metrics.workersSupported}
            subtitle="Concurrent multi-lane orchestrator"
            icon={<Cpu className="w-4 h-4 text-indigo-500" />}
            testId="mesh-stat-workers"
          />
          <StatCard
            label="Verify Log Reduction"
            value={`${data.metrics.verifyLogReductionPct}%`}
            subtitle="Compact verify:gate digests"
            icon={<Terminal className="w-4 h-4 text-emerald-500" />}
            testId="mesh-stat-reduction"
          />
          <StatCard
            label="HITL Security"
            value={data.metrics.hitlSecurityControls}
            subtitle="OWASP ASI01-ASI10 coverage"
            icon={<ShieldCheck className="w-4 h-4 text-amber-500" />}
            testId="mesh-stat-security"
          />
          <StatCard
            label="Lock Fencing"
            value={data.metrics.lockFencingMode}
            subtitle="Monotonic fencing token guard"
            icon={<Database className="w-4 h-4 text-cyan-500" />}
            testId="mesh-stat-fencing"
          />
        </div>
      </Card>

      {showTopology ? (
        <section aria-labelledby="mesh-topology-heading" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3
                id="mesh-topology-heading"
                className="text-base font-bold text-slate-900 dark:text-white sm:text-lg"
              >
                Interactive Architecture Topology & Node Inspector
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Select any of the {data.nodes.length} mesh nodes to highlight
                active edges, lane routing, and invariants.
              </p>
            </div>
            {currentStep ? (
              <Badge variant="info">
                Replay Step {safeStepIndex + 1}: {currentStep.phase}
              </Badge>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <Card tone="panel" className="p-4 lg:col-span-7 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/70">
                <svg
                  viewBox="0 0 480 304"
                  aria-hidden="true"
                  className="h-52 w-full"
                >
                  {edges.map((edge) => {
                    const src = nodeIndexMap.get(edge.from);
                    const dst = nodeIndexMap.get(edge.to);
                    if (!src || !dst) return null;
                    const p1 = getNodeCoord(src.node, src.index);
                    const p2 = getNodeCoord(dst.node, dst.index);
                    const isSelectedEdge =
                      selectedNode?.id === edge.from ||
                      selectedNode?.id === edge.to;
                    const isReplayActiveEdge =
                      activeReplayNodes.has(edge.from) &&
                      activeReplayNodes.has(edge.to);

                    return (
                      <line
                        key={`${edge.from}-${edge.to}`}
                        x1={p1.x}
                        y1={p1.y}
                        x2={p2.x}
                        y2={p2.y}
                        strokeWidth={
                          isSelectedEdge || isReplayActiveEdge ? 2.5 : 1.25
                        }
                        strokeDasharray={isReplayActiveEdge ? undefined : "4 3"}
                        className={cn(
                          "transition-colors duration-200",
                          isReplayActiveEdge
                            ? "stroke-cyan-500"
                            : isSelectedEdge
                              ? "stroke-indigo-500"
                              : "stroke-slate-300 dark:stroke-slate-700",
                        )}
                      />
                    );
                  })}

                  {data.nodes.map((node, idx) => {
                    const pos = getNodeCoord(node, idx);
                    const isSelected = selectedNode?.id === node.id;
                    const isConnected = connectedNodeIds.has(node.id);
                    const isReplayActive = activeReplayNodes.has(node.id);

                    return (
                      <g
                        key={node.id}
                        transform={`translate(${pos.x}, ${pos.y})`}
                      >
                        <circle
                          r={isSelected ? 22 : 18}
                          className={cn(
                            "transition-all duration-200",
                            isSelected
                              ? "fill-indigo-600 stroke-indigo-300"
                              : isReplayActive
                                ? "fill-cyan-600 stroke-cyan-300"
                                : isConnected
                                  ? "fill-indigo-100 stroke-indigo-500 dark:fill-indigo-950 dark:stroke-indigo-400"
                                  : "fill-white stroke-slate-300 dark:fill-slate-900 dark:stroke-slate-700",
                          )}
                          strokeWidth={isSelected || isReplayActive ? 2.5 : 1.5}
                        />
                        <text
                          y={33}
                          textAnchor="middle"
                          className="fill-slate-700 text-[10px] font-semibold dark:fill-slate-200"
                        >
                          {node.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {data.nodes.map((node) => {
                  const isSelected = selectedNode?.id === node.id;
                  const isConnected = connectedNodeIds.has(node.id);
                  const isReplayActive = activeReplayNodes.has(node.id);

                  return (
                    <Button
                      key={node.id}
                      layout="card"
                      variant={isSelected ? "secondary" : "subtle"}
                      size="sm"
                      onClick={() => setSelectedNodeId(node.id)}
                      data-testid={`mesh-node-${node.id}`}
                      aria-pressed={isSelected}
                      className={cn(
                        "gap-2 p-3",
                        isSelected &&
                          "ring-2 ring-indigo-500 border-indigo-500/60",
                        !isSelected &&
                          isConnected &&
                          "border-indigo-400/60 dark:border-indigo-500/50",
                      )}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {renderRoleIcon(node.role)}
                          <span className="truncate text-xs font-bold text-slate-900 dark:text-white">
                            {node.label}
                          </span>
                        </div>
                        {isReplayActive ? (
                          <Badge variant="info">ACTIVE</Badge>
                        ) : isConnected ? (
                          <Badge variant="accent">EDGE</Badge>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono">{node.lane}</span>
                        <span>|</span>
                        <span>{node.modelLabel}</span>
                      </div>
                    </Button>
                  );
                })}
              </div>
            </Card>

            <Card tone="panel" className="p-4 sm:p-5 lg:col-span-5 space-y-4">
              {selectedNode ? (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        {renderRoleIcon(selectedNode.role)}
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                          {selectedNode.label}
                        </h4>
                      </div>
                      <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {selectedNode.accountAlias}
                      </p>
                    </div>
                    <Badge variant="accent">
                      {ROLE_LABELS[selectedNode.role]}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <Card tone="subtle" className="p-2.5">
                      <span className="block text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Lane Routing
                      </span>
                      <span className="mt-0.5 block font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {selectedNode.lane}
                      </span>
                    </Card>
                    <Card tone="subtle" className="p-2.5">
                      <span className="block text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Model Alias
                      </span>
                      <span className="mt-0.5 block font-semibold text-slate-900 dark:text-slate-100">
                        {selectedNode.modelLabel}
                      </span>
                    </Card>
                  </div>

                  <div className="space-y-1">
                    <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Responsibility
                    </h5>
                    <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      {selectedNode.responsibility}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Safety & Execution Invariants
                    </h5>
                    <ul className="space-y-1.5">
                      {selectedNode.invariants.map((inv) => (
                        <li
                          key={inv}
                          className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300"
                        >
                          <CheckCircle2 className="mt-0.5 w-3.5 h-3.5 shrink-0 text-emerald-500" />
                          <span>{inv}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-1.5">
                    <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Active Connections ({selectedNode.connections.length})
                    </h5>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedNode.connections.map((targetId) => {
                        const target = nodeIndexMap.get(targetId)?.node;
                        return (
                          <Button
                            key={targetId}
                            variant="outline"
                            size="xs"
                            onClick={() => setSelectedNodeId(targetId)}
                          >
                            <ArrowRight className="w-3 h-3" />
                            <span>{target?.label ?? targetId}</span>
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                </>
              ) : null}
            </Card>
          </div>
        </section>
      ) : null}

      {showReplay && currentStep ? (
        <section aria-labelledby="mesh-replay-heading" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3
                id="mesh-replay-heading"
                className="text-base font-bold text-slate-900 dark:text-white sm:text-lg"
              >
                Interactive Replay Simulator
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Step through parallel FILE_LOCK isolation, AST Gatekeeper
                BLOCK_HITL recovery, and zero-token auto-drain.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant="primary"
                size="xs"
                onClick={() => setIsPlaying(true)}
                disabled={isPlaying || safeStepIndex >= totalSteps - 1}
                data-testid="replay-play"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Play</span>
              </Button>
              <Button
                variant="secondary"
                size="xs"
                onClick={() => setIsPlaying(false)}
                disabled={!isPlaying}
                data-testid="replay-pause"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>Pause</span>
              </Button>
              <Button
                variant="outline"
                size="xs"
                onClick={handleStepPrev}
                disabled={safeStepIndex <= 0}
                data-testid="replay-prev"
              >
                <SkipBack className="w-3.5 h-3.5" />
                <span>Step Prev</span>
              </Button>
              <Button
                variant="outline"
                size="xs"
                onClick={handleStepNext}
                disabled={safeStepIndex >= totalSteps - 1}
                data-testid="replay-next"
              >
                <span>Step Next</span>
                <SkipForward className="w-3.5 h-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="xs"
                onClick={handleReset}
                data-testid="replay-reset"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </Button>
            </div>
          </div>

          <Card tone="panel" className="p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {data.replaySteps.map((step, idx) => {
                const isCurrent = idx === safeStepIndex;
                return (
                  <Button
                    key={`${step.phase}-${step.stepIndex}`}
                    layout="card"
                    variant={isCurrent ? "primary" : "subtle"}
                    size="xs"
                    onClick={() => {
                      setIsPlaying(false);
                      setStepIndex(idx);
                    }}
                    data-testid={`replay-step-${step.phase}`}
                    className="gap-1.5 p-2.5"
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span className="font-mono text-[10px]">0{idx + 1}</span>
                      <Badge variant={getVerdictVariant(step.gateVerdict)}>
                        {step.gateVerdict}
                      </Badge>
                    </div>
                    <span className="truncate font-mono text-[10px] font-semibold">
                      {step.phase}
                    </span>
                  </Button>
                );
              })}
            </div>

            {currentStep.gateVerdict === "BLOCK_HITL" ? (
              <AlertBanner
                tone="danger"
                icon={<ShieldAlert className="w-4 h-4 text-rose-500" />}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    AST/SAST Gatekeeper triggered <strong>BLOCK_HITL</strong> on
                    risky boundary diff (fence #{currentStep.fenceToken}).
                    Operator approval required to resume.
                  </span>
                  {safeStepIndex < totalSteps - 1 ? (
                    <Button
                      variant="danger"
                      size="xs"
                      onClick={handleStepNext}
                      data-testid="replay-hitl-approve"
                    >
                      Approve HITL Recovery
                    </Button>
                  ) : null}
                </div>
              </AlertBanner>
            ) : currentStep.phase === "hitl_block" ? (
              <AlertBanner
                tone="success"
                icon={<ShieldCheck className="w-4 h-4 text-emerald-500" />}
              >
                HITL Approval Recorded: Operator approved risk boundary diff
                (fence #{currentStep.fenceToken}); worker execution resumed.
              </AlertBanner>
            ) : currentStep.phase === "auto_drain" ? (
              <AlertBanner
                tone="info"
                icon={<Unlock className="w-4 h-4 text-indigo-500" />}
              >
                Zero-Token Auto-Drain: all worker leases released cleanly and
                idle panes returned to zero-cost standby.
              </AlertBanner>
            ) : currentStep.phase === "verified" ? (
              <AlertBanner
                tone="success"
                icon={<CheckCircle2 className="w-4 h-4 text-emerald-500" />}
              >
                Verification gate passed with{" "}
                {data.metrics.verifyLogReductionPct}% log reduction digest
                archived.
              </AlertBanner>
            ) : null}

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-7">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={getPhaseVariant(currentStep.phase)}>
                    {currentStep.phase}
                  </Badge>
                  <Badge variant={getVerdictVariant(currentStep.gateVerdict)}>
                    {currentStep.gateVerdict}
                  </Badge>
                  <Badge variant="neutral">
                    fence #{currentStep.fenceToken}
                  </Badge>
                  <Badge variant="neutral">{currentStep.durationMs}ms</Badge>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    {currentStep.title}
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {currentStep.summary}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Active Mesh Nodes
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {currentStep.activeNodeIds.map((nodeId) => {
                      const target = nodeIndexMap.get(nodeId)?.node;
                      return (
                        <Button
                          key={nodeId}
                          variant="outline"
                          size="xs"
                          onClick={() => setSelectedNodeId(nodeId)}
                        >
                          <Layers className="w-3 h-3" />
                          <span>{target?.label ?? nodeId}</span>
                        </Button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="space-y-3 lg:col-span-5">
                <Card tone="subtle" className="p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Active FILE_LOCK Leases
                    </span>
                    <Badge
                      variant={
                        currentStep.activeLocks.length > 0
                          ? "warning"
                          : "neutral"
                      }
                    >
                      {currentStep.activeLocks.length} locked
                    </Badge>
                  </div>
                  {currentStep.activeLocks.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {currentStep.activeLocks.map((lockPath) => (
                        <Badge key={lockPath} variant="info">
                          <Lock className="w-3 h-3" />
                          <span>FILE_LOCK {lockPath}</span>
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      All file locks drained and released.
                    </p>
                  )}
                </Card>

                <Card tone="subtle" className="p-3 space-y-1.5">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Compressed Verification Digest
                  </span>
                  <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-slate-800 dark:text-slate-200">
                    {currentStep.logDigest}
                  </pre>
                </Card>
              </div>
            </div>
          </Card>
        </section>
      ) : null}

      {showTradeoffs ? (
        <section aria-labelledby="mesh-tradeoffs-heading" className="space-y-3">
          <div>
            <h3
              id="mesh-tradeoffs-heading"
              className="text-base font-bold text-slate-900 dark:text-white sm:text-lg"
            >
              Engineering Trade-Offs Matrix
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Architectural decisions balancing OWASP ASI01-ASI10 controls,
              SQLite WAL fencing, AST blast-radius checks, and 99% verification
              log compression.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {data.tradeoffs.map((item) => (
              <Card
                key={item.id}
                tone="panel"
                className="flex flex-col justify-between p-4 sm:p-5 space-y-3"
                data-testid={`tradeoff-card-${item.id}`}
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant="accent">{item.pillar}</Badge>
                    <div className="flex flex-wrap gap-1">
                      {item.owaspControls.map((ctrl) => (
                        <Badge key={ctrl} variant="neutral">
                          {ctrl}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    {item.title}
                  </h4>
                  <div className="space-y-1.5 text-xs">
                    <p className="text-slate-700 dark:text-slate-300">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        Decision:{" "}
                      </span>
                      {item.decision}
                    </p>
                    <p className="text-slate-600 dark:text-slate-400">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        Rejected Alternative:{" "}
                      </span>
                      {item.alternativeRejected}
                    </p>
                  </div>
                </div>

                <Card tone="accent" className="px-3 py-2">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                    Measured Impact
                  </span>
                  <span className="text-xs font-medium text-slate-900 dark:text-white">
                    {item.measuredImpact}
                  </span>
                </Card>
              </Card>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

export default AgentMeshInteractiveShowcase;
