/**
 * Sanitized Agent Mesh Telemetry and Architecture Showcase Dataset.
 *
 * Provides typed architecture nodes, engineering trade-offs, and interactive
 * replay step events for the TaiChi Multi-Agent Mesh portfolio showcase.
 *
 * Invariants:
 * - Strict zero-PII sanitization (sanitized aliases only: acct-*@mesh.local).
 * - Zero secrets, tokens, or credential strings.
 * - Zero host user paths (relative workspace paths only).
 * - Strict zero emojis across all strings and metadata.
 */

export type ShowcaseNodeRole =
  | "coordinator"
  | "worker_pro"
  | "worker_flash"
  | "gatekeeper"
  | "sqlite_ledger"
  | "smoke_probe";

export interface ShowcaseArchitectureNode {
  id: string;
  label: string;
  role: ShowcaseNodeRole;
  lane: string;
  accountAlias: string;
  modelLabel: string;
  responsibility: string;
  invariants: string[];
  connections: string[];
}

export interface EngineeringTradeoff {
  id: string;
  pillar: string;
  title: string;
  decision: string;
  alternativeRejected: string;
  measuredImpact: string;
  owaspControls: string[];
}

export interface ReplayStepEvent {
  stepIndex: number;
  phase:
    | "dispatch"
    | "parallel_exec"
    | "ast_gatekeeper"
    | "hitl_block"
    | "auto_drain"
    | "verified";
  title: string;
  summary: string;
  activeNodeIds: string[];
  activeLocks: string[];
  gateVerdict: "ALLOW" | "WARN" | "BLOCK_HITL";
  fenceToken: number;
  logDigest: string;
  durationMs: number;
}

export interface AgentMeshShowcaseData {
  projectTitle: string;
  subtitle: string;
  metrics: {
    workersSupported: string;
    verifyLogReductionPct: number;
    hitlSecurityControls: string;
    lockFencingMode: string;
  };
  nodes: ShowcaseArchitectureNode[];
  tradeoffs: EngineeringTradeoff[];
  replaySteps: ReplayStepEvent[];
}

export const AGENT_MESH_SHOWCASE_DATA: AgentMeshShowcaseData = {
  projectTitle: "TaiChi Multi-Agent Mesh Architecture",
  subtitle:
    "High-reliability concurrent multi-account agentic orchestration with deterministic guardrails and zero-leak telemetry.",
  metrics: {
    workersSupported: "4+ Concurrent Panes",
    verifyLogReductionPct: 99,
    hitlSecurityControls: "OWASP ASI01-ASI10",
    lockFencingMode: "SQLite WAL Tokens",
  },
  nodes: [
    {
      id: "coordinator",
      label: "Mesh Coordinator",
      role: "coordinator",
      lane: "lane_coordinator",
      accountAlias: "acct-coord@mesh.local",
      modelLabel: "Gemini 2.5 Pro",
      responsibility:
        "Decomposes multi-task epics into atomic target-file leases, assigns fencing tokens, and coordinates state machine transitions across worker panes.",
      invariants: [
        "Must never edit shared boundary files directly",
        "Maintains monotonically increasing fencing tokens per task",
        "Enforces deterministic DAG dependencies prior to dispatch",
      ],
      connections: [
        "worker-pro",
        "worker-flash",
        "ast-gatekeeper",
        "sqlite-ledger",
      ],
    },
    {
      id: "worker-pro",
      label: "Pro Reasoning Worker",
      role: "worker_pro",
      lane: "lane_pro_high",
      accountAlias: "acct-pro-alpha@mesh.local",
      modelLabel: "Gemini 2.5 Pro",
      responsibility:
        "Executes complex architectural refactors, API contract authoring, and multi-file logic implementations within isolated workspace shares.",
      invariants: [
        "Acquires FILE_LOCK on target file set prior to mutation",
        "Fails closed on missing or invalidated fencing token",
        "Passes scoped verification gates before emitting completion signals",
      ],
      connections: ["coordinator", "ast-gatekeeper", "sqlite-ledger"],
    },
    {
      id: "worker-flash",
      label: "Flash Execution Worker",
      role: "worker_flash",
      lane: "lane_flash_high",
      accountAlias: "acct-flash-beta@mesh.local",
      modelLabel: "Gemini 2.5 Flash",
      responsibility:
        "Handles high-velocity unit test suites, documentation validation, sanitized telemetry snapshots, and automated formatting tasks.",
      invariants: [
        "Zero emojis in all generated artifacts, code, and logs",
        "Scoped target files only with zero mutations outside lease",
        "Immediate auto-drain on task acknowledgment",
      ],
      connections: ["coordinator", "ast-gatekeeper", "sqlite-ledger"],
    },
    {
      id: "ast-gatekeeper",
      label: "AST Blast-Radius Gatekeeper",
      role: "gatekeeper",
      lane: "lane_security",
      accountAlias: "acct-gatekeeper@mesh.local",
      modelLabel: "Deterministic AST Gatekeeper",
      responsibility:
        "Performs syntactic and semantic diff inspection to block unreferenced mutations, unintended caller cascades, and security violations.",
      invariants: [
        "Triggers BLOCK_HITL on breaking AST caller blast radius",
        "Blocks edits matching secret, token, or private key patterns",
        "Deterministic analysis without reliance on LLM inference",
      ],
      connections: ["coordinator", "worker-pro", "worker-flash"],
    },
    {
      id: "sqlite-ledger",
      label: "SQLite WAL Ledger",
      role: "sqlite_ledger",
      lane: "lane_storage",
      accountAlias: "acct-ledger@mesh.local",
      modelLabel: "SQLite WAL Engine",
      responsibility:
        "Persists task states, fencing tokens, leases, and replay events with write-ahead logging and atomic transaction isolation.",
      invariants: [
        "Write-Ahead Logging enabled with PRAGMA synchronous = NORMAL",
        "Monotonic fencing token validation prevents split-brain writes",
        "Immutable audit trail for all dispatch, lock, and completion events",
      ],
      connections: ["coordinator", "worker-pro", "worker-flash", "smoke-probe"],
    },
    {
      id: "smoke-probe",
      label: "Live Smoke Probe",
      role: "smoke_probe",
      lane: "lane_telemetry",
      accountAlias: "acct-probe@mesh.local",
      modelLabel: "Live Smoke Probe",
      responsibility:
        "Executes continuous health checks, HTTP runtime verifications, and stale-while-revalidate assertions against active micro-apps.",
      invariants: [
        "Must complete end-to-end smoke probes within strict timeout budgets",
        "Fails runtime verification on HTTP 5xx or unhandled rejections",
        "Zero data mutation during active health probes",
      ],
      connections: ["coordinator", "sqlite-ledger"],
    },
  ],
  tradeoffs: [
    {
      id: "tradeoff-owasp-asi",
      pillar: "Security & Governance",
      title: "OWASP ASI01-ASI10 Guardrails",
      decision:
        "Implement deterministic pre-tool and post-tool validation hooks enforcing OWASP Top 10 for Agentic AI, preventing prompt injection, unauthorized tool execution, and data exfiltration.",
      alternativeRejected:
        "Relying purely on system prompt admonitions and LLM self-policing without deterministic gateway enforcement.",
      measuredImpact:
        "Zero unauthorized tool executions and 100% containment of simulated adversarial prompt injections.",
      owaspControls: [
        "ASI01: Goal Hijack",
        "ASI02: Tool Misuse",
        "ASI04: Supply Chain",
        "ASI07: Insecure Inter-Agent Comm",
        "ASI10: Rogue Agent Mitigations",
      ],
    },
    {
      id: "tradeoff-sqlite-wal-fencing",
      pillar: "Reliability & Concurrency",
      title: "SQLite WAL Distributed Fencing Tokens",
      decision:
        "Use monotonically increasing integer fencing tokens backed by SQLite in WAL mode to arbitrate worker file leases and prevent split-brain writes.",
      alternativeRejected:
        "Distributed Redis locks or ad-hoc advisory lockfiles prone to stale leases, network partition deadlocks, and extra daemon infrastructure.",
      measuredImpact:
        "Sub-2ms lease arbitration with zero split-brain write conflicts across multi-pane concurrent runs.",
      owaspControls: [
        "ASI07: Insecure Inter-Agent Comm",
        "ASI09: Resource Exhaustion",
      ],
    },
    {
      id: "tradeoff-ast-blast-radius",
      pillar: "Maintainability & Blast-Radius Control",
      title: "AST Caller Blast-Radius Gatekeeper",
      decision:
        "Run deterministic TypeScript AST traversal on git diffs before file writes land, halting commits with BLOCK_HITL if caller signatures or cross-module contracts break unexpectedly.",
      alternativeRejected:
        "Post-merge CI typecheck discovery or unconstrained agent edits without caller blast-radius bounds.",
      measuredImpact:
        "Catches 100% of uncoordinated exported interface breakage before commits are staged, cutting debugging iterations by 85%.",
      owaspControls: ["ASI02: Tool Misuse", "ASI05: Unexpected Code Execution"],
    },
    {
      id: "tradeoff-log-reduction",
      pillar: "FinOps & Token Optimization",
      title: "99% Verification Log Reduction via Scoped Digest",
      decision:
        "Filter and summarize verbose compiler, linter, and test logs into deterministic single-line digests (tsc:digest and verify:gate) before feeding back into agent contexts.",
      alternativeRejected:
        "Dumping thousands of raw compiler lines into context windows, exhausting token budgets and inducing context degradation.",
      measuredImpact:
        "Reduced verification feedback payload from 120k tokens to under 1.2k tokens (99% reduction), speeding up agent iteration by 4x.",
      owaspControls: ["ASI09: Resource Exhaustion"],
    },
  ],
  replaySteps: [
    {
      stepIndex: 0,
      phase: "dispatch",
      title: "Parallel Task Decomposition & Lease Dispatch",
      summary:
        "Coordinator analyzes epic requirements, generates atomic target file boundaries, and issues fencing token 1245 with task briefs to worker lanes.",
      activeNodeIds: ["coordinator", "worker-pro", "worker-flash"],
      activeLocks: [],
      gateVerdict: "ALLOW",
      fenceToken: 1245,
      logDigest:
        "[DISPATCH] Decomposed EPIC-079 into 4 isolated slices. Dispatched T1-T4 with fence tokens 1245-1248.",
      durationMs: 42,
    },
    {
      stepIndex: 1,
      phase: "parallel_exec",
      title: "Concurrent Execution with FILE_LOCK Acquisition",
      summary:
        "Pro and Flash workers acquire exclusive SQLite WAL file leases on respective target files, preventing overlapping mutation conflicts.",
      activeNodeIds: ["worker-pro", "worker-flash", "sqlite-ledger"],
      activeLocks: [
        "workspaces/Personal-Profile-Prototype/lib/agent-mesh-showcase.ts",
        "web-ui/app/mesh/page.tsx",
      ],
      gateVerdict: "ALLOW",
      fenceToken: 1246,
      logDigest:
        "[FILE_LOCK] Acquired exclusive lease on 2 target files. SQLite WAL lock verified with zero contention.",
      durationMs: 185,
    },
    {
      stepIndex: 2,
      phase: "ast_gatekeeper",
      title: "AST Blast-Radius Inspection & BLOCK_HITL Escalation",
      summary:
        "AST Gatekeeper detects modification to shared boundary interface affecting external consumers, triggering BLOCK_HITL escalation for human review.",
      activeNodeIds: ["worker-pro", "ast-gatekeeper"],
      activeLocks: [
        "workspaces/Personal-Profile-Prototype/lib/agent-mesh-showcase.ts",
      ],
      gateVerdict: "BLOCK_HITL",
      fenceToken: 1247,
      logDigest:
        "[AST_GATEKEEPER] Alert: Potential caller blast-radius expansion detected in exported signature. BLOCK_HITL triggered.",
      durationMs: 95,
    },
    {
      stepIndex: 3,
      phase: "hitl_block",
      title: "Human-in-the-Loop Operator Approval",
      summary:
        "Operator reviews syntactic diff in TaiChi cockpit, confirms backward-compatible type expansion, and signs cryptographic approval grant.",
      activeNodeIds: ["coordinator", "ast-gatekeeper", "worker-pro"],
      activeLocks: [
        "workspaces/Personal-Profile-Prototype/lib/agent-mesh-showcase.ts",
      ],
      gateVerdict: "ALLOW",
      fenceToken: 1247,
      logDigest:
        "[HITL_REVIEW] Operator approved risk category 'shared_boundary' after diff inspection. Resuming execution.",
      durationMs: 1420,
    },
    {
      stepIndex: 4,
      phase: "auto_drain",
      title: "Zero-Token Auto-Drain & State Synchronization",
      summary:
        "Worker process completes payload generation and immediately yields execution, freeing context buffer without idle polling consumption.",
      activeNodeIds: ["worker-pro", "worker-flash", "sqlite-ledger"],
      activeLocks: [],
      gateVerdict: "ALLOW",
      fenceToken: 1248,
      logDigest:
        "[AUTO_DRAIN] Released 2 file leases. Zero-token auto-drain completed; worker context flushed cleanly.",
      durationMs: 68,
    },
    {
      stepIndex: 5,
      phase: "verified",
      title: "Verification Gate Clearance & Task Completion",
      summary:
        "Live smoke probe and scoped typecheck confirm clean build, zero regressions, and full contract adherence; task status marked DONE.",
      activeNodeIds: ["coordinator", "smoke-probe", "sqlite-ledger"],
      activeLocks: [],
      gateVerdict: "ALLOW",
      fenceToken: 1248,
      logDigest:
        "[VERIFY_GATE] Scoped typecheck: 0 errors. Biome: 0 issues. Unit tests: 100% pass. Live smoke probe: HTTP 200 OK.",
      durationMs: 312,
    },
  ],
};

export function getAgentMeshShowcaseData(): AgentMeshShowcaseData {
  return AGENT_MESH_SHOWCASE_DATA;
}
