import { Activity, Layers, Lock, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { MicroAppShell } from "@/app/components/layout/MicroAppShell";
import { Badge, Card, StatCard } from "@/app/components/primitives";
import { AgentMeshInteractiveShowcase } from "@/components/showcase/AgentMeshInteractiveShowcase";
import { getAgentMeshShowcaseData } from "@/lib/agent-mesh-showcase";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Multi-Account AI Agent Mesh Orchestrator | Case Study",
  description:
    "Interactive architecture case study and replay simulator for a multi-account AI agent mesh with SQLite WAL fencing tokens, AST blast-radius gatekeeping, and OWASP ASI01-ASI10 HITL controls.",
};

/** Portfolio case study route wrapping the interactive Agent Mesh showcase inside MicroAppShell. */
export default function AgentMeshOrchestratorCaseStudyPage() {
  const showcaseData = getAgentMeshShowcaseData();

  return (
    <MicroAppShell
      title="Multi-Account AI Agent Mesh Orchestrator"
      subtitle={showcaseData.subtitle}
      statusLabel="CASE STUDY"
      statusVariant="accent"
      statusTestId="agent-mesh-case-study-badge"
      backHref="/projects"
      backLabel="Projects"
      headerActions={
        <div className="hidden sm:flex flex-wrap items-center gap-1.5">
          <Badge variant="info">{showcaseData.metrics.workersSupported}</Badge>
          <Badge variant="success">
            -{showcaseData.metrics.verifyLogReductionPct}% Verify Logs
          </Badge>
          <Badge variant="warning">
            {showcaseData.metrics.hitlSecurityControls}
          </Badge>
          <Badge variant="neutral">
            {showcaseData.metrics.lockFencingMode}
          </Badge>
        </div>
      }
    >
      <div className="mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6">
        <Card
          tone="panel"
          className="p-4 sm:p-5 space-y-4"
          data-testid="agent-mesh-executive-header"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="accent">EPIC-079 SHOWCASE</Badge>
                <Badge variant="success">ZERO-PII SANITIZED</Badge>
              </div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white sm:text-lg">
                Executive Architecture Metrics &amp; Runtime Guardrails
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Production telemetry snapshot across multi-lane tmux worker
                panes, monotonic SQLite WAL file-lock fencing, AST/SAST
                pre-commit blast-radius gates, and live smoke probes.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              tone="subtle"
              label="Topology Nodes"
              value={showcaseData.nodes.length}
              subtitle="Coordinator, workers, gates, ledger"
              icon={<Layers className="w-4 h-4 text-indigo-500" />}
              testId="exec-stat-nodes"
            />
            <StatCard
              tone="subtle"
              label="Replay Lifecycle"
              value={`${showcaseData.replaySteps.length} Phases`}
              subtitle="Dispatch through Auto-Drain"
              icon={<Activity className="w-4 h-4 text-cyan-500" />}
              testId="exec-stat-replay"
            />
            <StatCard
              tone="subtle"
              label="Trade-Off Pillars"
              value={showcaseData.tradeoffs.length}
              subtitle="DDIA reliability &amp; FinOps"
              icon={<ShieldCheck className="w-4 h-4 text-amber-500" />}
              testId="exec-stat-tradeoffs"
            />
            <StatCard
              tone="subtle"
              label="Lock Isolation"
              value={showcaseData.metrics.lockFencingMode}
              subtitle="Zero overlapping file writes"
              icon={<Lock className="w-4 h-4 text-emerald-500" />}
              testId="exec-stat-isolation"
            />
          </div>
        </Card>
      </div>

      <AgentMeshInteractiveShowcase initialData={showcaseData} />
    </MicroAppShell>
  );
}
