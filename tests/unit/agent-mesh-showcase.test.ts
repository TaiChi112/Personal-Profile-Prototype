import { describe, expect, it } from "bun:test";
import {
  AGENT_MESH_SHOWCASE_DATA,
  getAgentMeshShowcaseData,
  type ReplayStepEvent,
  type ShowcaseNodeRole,
} from "../../lib/agent-mesh-showcase";

describe("Agent Mesh Showcase Dataset", () => {
  const data = getAgentMeshShowcaseData();

  describe("Dataset Completeness", () => {
    it("returns consistent singleton showcase data", () => {
      expect(data).toBe(AGENT_MESH_SHOWCASE_DATA);
      expect(data.projectTitle).toBe("TaiChi Multi-Agent Mesh Architecture");
      expect(data.subtitle.length).toBeGreaterThan(20);
    });

    it("includes all 4 high-level architecture metrics", () => {
      expect(data.metrics.workersSupported).toBe("4+ Concurrent Panes");
      expect(data.metrics.verifyLogReductionPct).toBeGreaterThanOrEqual(90);
      expect(data.metrics.hitlSecurityControls).toBe("OWASP ASI01-ASI10");
      expect(data.metrics.lockFencingMode).toBe("SQLite WAL Tokens");
    });

    it("includes exactly 6 sanitized architecture nodes", () => {
      expect(data.nodes.length).toBe(6);

      const expectedRoles: ShowcaseNodeRole[] = [
        "coordinator",
        "worker_pro",
        "worker_flash",
        "gatekeeper",
        "sqlite_ledger",
        "smoke_probe",
      ];

      const roles = data.nodes.map((node) => node.role);
      for (const expectedRole of expectedRoles) {
        expect(roles).toContain(expectedRole);
      }
    });

    it("ensures each node has non-empty responsibility, invariants, and connections", () => {
      for (const node of data.nodes) {
        expect(node.id.length).toBeGreaterThan(0);
        expect(node.label.length).toBeGreaterThan(0);
        expect(node.lane.length).toBeGreaterThan(0);
        expect(node.modelLabel.length).toBeGreaterThan(0);
        expect(node.responsibility.length).toBeGreaterThan(15);
        expect(node.invariants.length).toBeGreaterThanOrEqual(2);
        expect(node.connections.length).toBeGreaterThanOrEqual(1);
      }
    });

    it("includes 4 or more engineering tradeoffs covering required pillars", () => {
      expect(data.tradeoffs.length).toBeGreaterThanOrEqual(4);

      const tradeoffIds = data.tradeoffs.map((t) => t.id);
      expect(tradeoffIds).toContain("tradeoff-owasp-asi");
      expect(tradeoffIds).toContain("tradeoff-sqlite-wal-fencing");
      expect(tradeoffIds).toContain("tradeoff-ast-blast-radius");
      expect(tradeoffIds).toContain("tradeoff-log-reduction");

      for (const tradeoff of data.tradeoffs) {
        expect(tradeoff.title.length).toBeGreaterThan(5);
        expect(tradeoff.decision.length).toBeGreaterThan(20);
        expect(tradeoff.alternativeRejected.length).toBeGreaterThan(20);
        expect(tradeoff.measuredImpact.length).toBeGreaterThan(10);
        expect(tradeoff.owaspControls.length).toBeGreaterThanOrEqual(1);
      }
    });

    it("includes exactly 6 replay steps covering complete lifecycle", () => {
      expect(data.replaySteps.length).toBe(6);

      const expectedPhases: ReplayStepEvent["phase"][] = [
        "dispatch",
        "parallel_exec",
        "ast_gatekeeper",
        "hitl_block",
        "auto_drain",
        "verified",
      ];

      const actualPhases = data.replaySteps.map((s) => s.phase);
      expect(actualPhases).toEqual(expectedPhases);
    });
  });

  describe("Monotonic Replay Steps", () => {
    it("ensures strictly monotonic step indices starting at 0", () => {
      data.replaySteps.forEach((step, idx) => {
        expect(step.stepIndex).toBe(idx);
      });
    });

    it("ensures strictly positive durations and non-decreasing fence tokens", () => {
      let previousFence = 0;
      for (const step of data.replaySteps) {
        expect(step.durationMs).toBeGreaterThan(0);
        expect(step.fenceToken).toBeGreaterThan(0);
        expect(step.fenceToken).toBeGreaterThanOrEqual(previousFence);
        previousFence = step.fenceToken;
      }
    });

    it("ensures active nodes reference valid architecture node ids", () => {
      const validNodeIds = new Set(data.nodes.map((n) => n.id));
      for (const step of data.replaySteps) {
        expect(step.activeNodeIds.length).toBeGreaterThan(0);
        for (const nodeId of step.activeNodeIds) {
          expect(validNodeIds.has(nodeId)).toBe(true);
        }
      }
    });

    it("records expected gate verdicts and log digests across phases", () => {
      const gatekeeperStep = data.replaySteps.find(
        (s) => s.phase === "ast_gatekeeper",
      );
      expect(gatekeeperStep?.gateVerdict).toBe("BLOCK_HITL");

      const dispatchStep = data.replaySteps.find((s) => s.phase === "dispatch");
      expect(dispatchStep?.gateVerdict).toBe("ALLOW");

      const hitlStep = data.replaySteps.find((s) => s.phase === "hitl_block");
      expect(hitlStep?.gateVerdict).toBe("ALLOW");

      for (const step of data.replaySteps) {
        expect(step.logDigest.length).toBeGreaterThan(15);
      }
    });
  });

  describe("Sanitization and Zero-Leak Security", () => {
    const serialized = JSON.stringify(data);

    it("rejects personal email domains and enforces sanitized mesh aliases", () => {
      const personalEmailRegex =
        /@(gmail|yahoo|hotmail|outlook|google|proton|icloud)\.com/i;
      expect(personalEmailRegex.test(serialized)).toBe(false);

      const emailMatches = serialized.match(
        /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
      );
      expect(emailMatches).not.toBeNull();
      if (emailMatches) {
        for (const email of emailMatches) {
          expect(email.endsWith("@mesh.local")).toBe(true);
        }
      }
    });

    it("rejects API tokens, bearer headers, and credential patterns", () => {
      expect(/bearer\s+[a-zA-Z0-9_\-.]{8,}/i.test(serialized)).toBe(false);
      expect(/ghp_[a-zA-Z0-9]{20,}/i.test(serialized)).toBe(false);
      expect(/sk-[a-zA-Z0-9]{20,}/i.test(serialized)).toBe(false);
      expect(/AIza[0-9A-Za-z\-_]{35}/i.test(serialized)).toBe(false);
      expect(/password\s*[:=]\s*["'][^"']+["']/i.test(serialized)).toBe(false);
      expect(/BEGIN (RSA|OPENSSH|EC|DSA)? PRIVATE KEY/i.test(serialized)).toBe(
        false,
      );
    });

    it("rejects host-specific absolute user paths", () => {
      expect(/\/Users\/[a-zA-Z0-9_.-]+/i.test(serialized)).toBe(false);
      expect(/\/home\/[a-zA-Z0-9_.-]+/i.test(serialized)).toBe(false);
      expect(/[A-Z]:\\Users\\/i.test(serialized)).toBe(false);
    });

    it("enforces strict zero-emoji policy across all strings", () => {
      const emojiRegex =
        /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}]/u;
      expect(emojiRegex.test(serialized)).toBe(false);
    });
  });
});
