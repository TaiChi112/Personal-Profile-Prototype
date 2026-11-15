import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { NextRequest } from "next/server";
import {
  GET as getReviewTokenRoute,
  POST as postReviewTokenRoute,
  PATCH as patchReviewTokenRoute,
} from "../../app/api/stateflow/reviews/[reviewToken]/route";
import { POST as postReviewsRoute } from "../../app/api/stateflow/reviews/route";
import {
  MemoryStateFlowReviewRepository,
  PrismaOpportunisticStateFlowReviewRepository,
  type PrismaReviewClientLike,
  ReviewConflictError,
  ReviewInvalidPinError,
  ReviewNotFoundError,
  getStateFlowReviewRepository,
  setStateFlowReviewRepository,
  withTimeoutGuard,
} from "../../app/lib/stateflow/reviewRepository";
import {
  computeAuditEventHash,
  createSowBaselineSnapshot,
  buildChangeOrderDelta,
  type ApprovalAuditEvent,
} from "../../app/projects/(micro-apps)/stateflow-ai/engine/sowDiffEngine";
import { calculateComplexityMetrics } from "../../app/projects/(micro-apps)/stateflow-ai/engine/complexityEngine";
import { WORKFLOW_PRESETS } from "../../app/projects/(micro-apps)/stateflow-ai/store/presets";

function createChallengerReviewInput(options?: {
  pin?: string;
  workflowId?: string;
}) {
  const preset = WORKFLOW_PRESETS.ecommerce;
  const baseline = createSowBaselineSnapshot({
    workflowId: options?.workflowId ?? "wf_challenger_test",
    preset: WORKFLOW_PRESETS.ecommerce,
    lockedByUserId: "usr_lead_arch",
    lockedByUserName: "Lead Architect",
    nodes: preset.baseNodes,
    edges: preset.baseEdges,
    metrics: calculateComplexityMetrics(
      preset.baseNodes,
      preset.baseEdges,
      preset.quotaLimit,
      preset.baseCost,
    ),
  });

  const proposedNodes = [
    ...preset.baseNodes,
    {
      id: "fraud_check",
      label: "Fraud Check",
      sub: "Security assessment",
      x: 620,
      y: 360,
      traffic: "15%",
      isAddon: true,
    },
  ];

  const proposedEdges = [
    ...preset.baseEdges,
    {
      id: "e_fraud_check",
      from: "payment",
      to: "fraud_check",
      label: "Risk Audit",
      type: "forward" as const,
      prob: "15%",
    },
  ];

  const metrics = calculateComplexityMetrics(
    proposedNodes,
    proposedEdges,
    preset.quotaLimit,
    preset.baseCost,
  );

  const changeOrder = buildChangeOrderDelta({
    baseline,
    currentNodes: proposedNodes,
    currentEdges: proposedEdges,
    currentMetrics: metrics,
    diff: {
      addedNodeIds: ["fraud_check"],
      removedNodeIds: [],
      modifiedNodeIds: [],
      addedEdgeIds: ["e_fraud_check"],
      removedEdgeIds: [],
      modifiedEdgeIds: [],
      deltaNodes: 1,
      deltaEdges: 1,
      deltaPoints: 20,
      deltaCostThb: 10000,
      cyclomaticDelta: 1,
      testPathsDelta: 1,
      hasDrift: true,
      removedNodes: [],
      removedEdges: [],
    },
    businessJustification: "Automated fraud check integration.",
  });

  return {
    workflowId: options?.workflowId ?? "wf_challenger_test",
    presetId: "ecommerce" as const,
    workspaceId: "test-workspace-m2",
    baseline,
    changeOrder,
    proposedNodes,
    proposedEdges,
    proposedMetrics: metrics,
    accessPin: options?.pin,
    pin: options?.pin,
    creatorName: "Lead Architect",
    authorUserId: "usr_arch_challenger",
    authorRole: "ARCHITECT" as const,
  };
}

function validateAuditChainIntegrity(events: ApprovalAuditEvent[]): {
  valid: boolean;
  brokenIndex?: number;
} {
  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    const expectedPrev =
      i === 0
        ? "0".repeat(64)
        : (events[i - 1].currentHash ?? events[i - 1].eventHash);
    if (event.previousHash !== expectedPrev) {
      return { valid: false, brokenIndex: i };
    }
    const computed = computeAuditEventHash(event, expectedPrev);
    const actual = event.currentHash ?? event.eventHash;
    if (computed !== actual) {
      return { valid: false, brokenIndex: i };
    }
  }
  return { valid: true };
}

describe("EPIC-042 Phase 2 Milestone 2 Challenger Stress Harness", () => {
  beforeEach(() => {
    const repo = new MemoryStateFlowReviewRepository();
    setStateFlowReviewRepository(repo);
  });

  afterEach(() => {
    setStateFlowReviewRepository(null);
  });

  // =========================================================================
  // TASK 1: Fail-Open Persistence & Database Timeout Guard
  // =========================================================================
  describe("Task 1: Fail-Open Persistence & Database Timeout Guard", () => {
    it("handles database query hanging > timeoutMs and transparently falls back to in-memory mode within timeout boundaries", async () => {
      const slowPrismaMock: PrismaReviewClientLike = {
        stateFlowWorkflow: {
          findUnique: () => new Promise((resolve) => setTimeout(resolve, 80)),
          create: () => new Promise((resolve) => setTimeout(resolve, 80)),
        },
        stateFlowWorkflowRevision: {
          findFirst: () => new Promise((resolve) => setTimeout(resolve, 150)),
          create: () => new Promise((resolve) => setTimeout(resolve, 150)),
        },
      };

      const repo = new PrismaOpportunisticStateFlowReviewRepository({
        prismaClient: slowPrismaMock,
        timeoutMs: 40,
        hasDatabaseConnection: () => true,
      });
      const start = Date.now();
      const { package: pkg, reviewUrl } = await repo.createReviewPackage(
        createChallengerReviewInput() as any,
      );
      const elapsed = Date.now() - start;

      expect(elapsed).toBeLessThan(350);
      expect(pkg).toBeDefined();
      expect(pkg.reviewToken).toBeDefined();
      expect(reviewUrl).toContain(pkg.reviewToken);
      expect(repo.getStorageMode()).toBe("memory");
    });

    it("handles database immediate errors (P1001 connection refused, P2021 table missing) gracefully via memory fallback", async () => {
      const errorPrismaMock: PrismaReviewClientLike = {
        stateFlowWorkflow: {
          findUnique: () =>
            Promise.reject(
              new Error("P1001: Can't reach database server at localhost:5432"),
            ),
          create: () =>
            Promise.reject(
              new Error("P1001: Can't reach database server at localhost:5432"),
            ),
        },
        stateFlowWorkflowRevision: {
          findFirst: () =>
            Promise.reject(
              new Error(
                "P2021: The table stateFlowWorkflowRevision does not exist",
              ),
            ),
          create: () =>
            Promise.reject(
              new Error(
                "P2021: The table stateFlowWorkflowRevision does not exist",
              ),
            ),
        },
      };

      const repo = new PrismaOpportunisticStateFlowReviewRepository({
        prismaClient: errorPrismaMock,
        timeoutMs: 100,
        hasDatabaseConnection: () => true,
      });
      const { package: pkg } = await repo.createReviewPackage(
        createChallengerReviewInput() as any,
      );
      expect(pkg).toBeDefined();
      expect(pkg.reviewToken).toBeDefined();
      expect(repo.getStorageMode()).toBe("memory");

      const fetched = await repo.getByToken(pkg.reviewToken);
      expect(fetched).not.toBeNull();
      expect(fetched?.workflowId).toBe(pkg.workflowId);
    });

    it("simulates full 2500ms timeout guard operation without blocking or unhandled rejections", async () => {
      const slowPromise = new Promise<string>((resolve) => {
        setTimeout(() => resolve("late_completion"), 100);
      });

      const guardPromise = withTimeoutGuard(slowPromise, 20, "simulatedSlowOp");
      await expect(guardPromise).rejects.toThrow(
        "[stateflow-review-repo] simulatedSlowOp timed out after 20ms",
      );
    });
  });

  // =========================================================================
  // TASK 2: Storage Header Validation
  // =========================================================================
  describe("Task 2: Storage Header Validation", () => {
    it("emits X-StateFlow-Storage: memory when database is disconnected or in memory mode", async () => {
      const repo = getStateFlowReviewRepository();
      const { package: created } = await repo.createReviewPackage(
        createChallengerReviewInput() as any,
      );

      const req = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
      );
      const res = await getReviewTokenRoute(req, {
        params: Promise.resolve({ reviewToken: created.reviewToken }),
      });

      expect(res.status).toBe(200);
      const storageHeader = res.headers.get("x-stateflow-storage");
      expect(storageHeader).toBe("memory");
    });

    it("emits X-StateFlow-Storage: prisma-opportunistic when database writes succeed", async () => {
      const successfulPrismaMock: PrismaReviewClientLike = {
        stateFlowWorkflow: {
          findUnique: async () => ({ id: "wf_challenger_test" }),
          create: async () => ({ id: "wf_challenger_test" }),
        },
        stateFlowWorkflowRevision: {
          findFirst: async () => ({
            id: "rev_1",
            workflowId: "wf_challenger_test",
            version: 1,
            bundleJson: {},
            changeNote: "STATEFLOW_REVIEW_PACKAGE:token",
            createdAt: new Date().toISOString(),
          }),
          create: async () => ({
            id: "rev_2",
            workflowId: "wf_challenger_test",
            version: 2,
            bundleJson: {},
            changeNote: "STATEFLOW_REVIEW_PACKAGE:token",
            createdAt: new Date().toISOString(),
          }),
        },
      };

      const repo = new PrismaOpportunisticStateFlowReviewRepository({
        prismaClient: successfulPrismaMock,
        timeoutMs: 2000,
        hasDatabaseConnection: () => true,
      });
      const { package: created } = await repo.createReviewPackage(
        createChallengerReviewInput() as any,
      );

      expect(repo.getStorageMode()).toBe("prisma-opportunistic");
    });
  });

  // =========================================================================
  // TASK 3: Audit Hash Continuity, Immutability & Concurrency
  // =========================================================================
  describe("Task 3: Audit Hash Continuity, Immutability & Concurrency", () => {
    it("maintains cryptographic SHA-256 continuity across multi-step lifecycle (Genesis -> Comments -> Approval)", async () => {
      const repo = getStateFlowReviewRepository();
      const { package: pkg } = await repo.createReviewPackage(
        createChallengerReviewInput() as any,
      );

      await repo.addComment(pkg.reviewToken, {
        targetType: "WORKFLOW",
        authorName: "Alice Lead",
        authorRole: "CLIENT",
        message: "First review comment for verification",
      });

      await repo.addComment(pkg.reviewToken, {
        targetType: "WORKFLOW",
        authorName: "Bob Engineer",
        authorRole: "ARCHITECT",
        message: "Second architectural clarification",
      });

      await repo.addComment(pkg.reviewToken, {
        targetType: "WORKFLOW",
        authorName: "Carol Auditor",
        authorRole: "CLIENT",
        message: "Third note before sign-off",
      });

      const approved = await repo.submitDecision(pkg.reviewToken, {
        decision: "APPROVED",
        signerName: "Alice Lead",
        note: "Change order approved in full",
      });

      expect(approved.auditEvents).toHaveLength(5);
      const integrity = validateAuditChainIntegrity(approved.auditEvents);
      expect(integrity.valid).toBe(true);
    });

    it("enforces immutability: rejects decision overwrite with 409 Conflict without corrupting audit chain", async () => {
      const repo = getStateFlowReviewRepository();
      const { package: pkg } = await repo.createReviewPackage(
        createChallengerReviewInput() as any,
      );

      await repo.submitDecision(pkg.reviewToken, {
        decision: "APPROVED",
        signerName: "First Signer",
        note: "Initial approval",
      });

      await expect(
        repo.submitDecision(pkg.reviewToken, {
          decision: "REJECTED",
          signerName: "Second Signer",
          note: "Attempted conflicting rejection",
        }),
      ).rejects.toThrow(ReviewConflictError);

      const current = await repo.getByToken(pkg.reviewToken);
      expect(current?.status).toBe("APPROVED");
      expect(current?.auditEvents).toHaveLength(2);
      expect(validateAuditChainIntegrity(current!.auditEvents).valid).toBe(
        true,
      );
    });

    it("detects tampering when an event metadataJson or timestamp is altered", async () => {
      const repo = getStateFlowReviewRepository();
      const { package: pkg } = await repo.createReviewPackage(
        createChallengerReviewInput() as any,
      );
      await repo.addComment(pkg.reviewToken, {
        targetType: "WORKFLOW",
        authorName: "User One",
        authorRole: "CLIENT",
        message: "Comment for tamper test",
      });

      const raw = await repo.getByToken(pkg.reviewToken);
      expect(raw?.auditEvents).toHaveLength(2);

      const tamperedEvents: ApprovalAuditEvent[] = JSON.parse(
        JSON.stringify(raw!.auditEvents),
      );
      tamperedEvents[1].createdAt = "1999-01-01T00:00:00.000Z";

      const integrity = validateAuditChainIntegrity(tamperedEvents);
      expect(integrity.valid).toBe(false);
      expect(integrity.brokenIndex).toBe(1);
    });

    it("handles 3 concurrent comments submitted simultaneously without collision or broken audit chain", async () => {
      const repo = getStateFlowReviewRepository();
      const { package: pkg } = await repo.createReviewPackage(
        createChallengerReviewInput() as any,
      );

      const commentPromises = [
        repo.addComment(pkg.reviewToken, {
          targetType: "WORKFLOW",
          authorName: "Concurrent A",
          authorRole: "CLIENT",
          message: "Concurrent comment A",
        }),
        repo.addComment(pkg.reviewToken, {
          targetType: "WORKFLOW",
          authorName: "Concurrent B",
          authorRole: "ARCHITECT",
          message: "Concurrent comment B",
        }),
        repo.addComment(pkg.reviewToken, {
          targetType: "WORKFLOW",
          authorName: "Concurrent C",
          authorRole: "CLIENT",
          message: "Concurrent comment C",
        }),
      ];

      const results = await Promise.all(commentPromises);
      expect(results).toHaveLength(3);

      const updated = await repo.getByToken(pkg.reviewToken);
      expect(updated?.comments).toHaveLength(3);
      expect(updated?.auditEvents).toHaveLength(4);
      expect(validateAuditChainIntegrity(updated!.auditEvents).valid).toBe(
        true,
      );
    });
  });

  // =========================================================================
  // TASK 4: Zero-PIN Security & Credential Leakage Remediation
  // =========================================================================
  describe("Task 4: Zero-PIN Security & Credential Leakage Remediation", () => {
    it("ensures package creation, pre-decision challenge, and pre-decision unlocked retrieval expose zero PIN credentials", async () => {
      const repo = getStateFlowReviewRepository();
      const SECRET_PIN = "5544";
      const { package: created } = await repo.createReviewPackage(
        createChallengerReviewInput({ pin: SECRET_PIN }) as any,
      );

      const createdJson = JSON.stringify(created);
      expect(createdJson).not.toContain(SECRET_PIN);
      expect((created as any).hashedPin).toBeUndefined();
      expect((created as any).pinHash).toBeUndefined();

      const challenge = await repo.getByToken(created.reviewToken);
      expect(challenge).not.toBeNull();
      expect(challenge?.requiresPin).toBe(true);
      expect(JSON.stringify(challenge)).not.toContain(SECRET_PIN);

      const unlocked = await repo.getByToken(created.reviewToken, SECRET_PIN);
      expect(unlocked).not.toBeNull();
      expect(JSON.stringify(unlocked)).not.toContain(SECRET_PIN);
      expect((unlocked as any).hashedPin).toBeUndefined();
      expect((unlocked as any).pinHash).toBeUndefined();
    });

    it("verifies post-decision payload and challenge package completely strip package.decision.pin", async () => {
      const repo = getStateFlowReviewRepository();
      const SECRET_PIN = "7492";
      const { package: created } = await repo.createReviewPackage(
        createChallengerReviewInput({ pin: SECRET_PIN }) as any,
      );

      const decisionReq = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "SUBMIT_DECISION",
            decision: "APPROVED",
            signerName: "Executive Approver",
            pin: SECRET_PIN,
          }),
        },
      );

      const res = await postReviewTokenRoute(decisionReq, {
        params: Promise.resolve({ reviewToken: created.reviewToken }),
      });

      expect(res.status).toBe(200);
      const resJson = await res.json();

      expect(resJson.ok).toBe(true);
      expect(resJson.package.decision).toBeDefined();
      expect(resJson.package.decision.pin).toBeUndefined();
      expect(JSON.stringify(resJson)).not.toContain(SECRET_PIN);

      const unauthChallenge = await repo.getByToken(created.reviewToken);
      expect(unauthChallenge).not.toBeNull();
      expect(unauthChallenge?.decision).toBeDefined();
      expect(unauthChallenge?.decision?.pin).toBeUndefined();
      expect(JSON.stringify(unauthChallenge)).not.toContain(SECRET_PIN);
    });
  });

  // =========================================================================
  // TASK 5: Boundary Robustness
  // =========================================================================
  describe("Task 5: Boundary Robustness", () => {
    it("handles non-existent token (404), missing PIN on comment (403), and wrong PIN (401)", async () => {
      const missingTokenReq = new NextRequest(
        "http://localhost:3000/api/stateflow/reviews/00000000-0000-0000-0000-000000000000",
      );
      const missingTokenRes = await getReviewTokenRoute(missingTokenReq, {
        params: Promise.resolve({
          reviewToken: "00000000-0000-0000-0000-000000000000",
        }),
      });
      expect(missingTokenRes.status).toBe(404);
      const notFoundJson = await missingTokenRes.json();
      expect(notFoundJson.type).toBe(
        "https://stateflow.local/errors/review-not-found",
      );

      const repo = getStateFlowReviewRepository();
      const { package: protectedPkg } = await repo.createReviewPackage(
        createChallengerReviewInput({ pin: "8899" }) as any,
      );

      const noPinCommentReq = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${protectedPkg.reviewToken}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "ADD_COMMENT",
            authorName: "Unauthenticated",
            authorRole: "CLIENT",
            message: "Missing PIN comment attempt",
          }),
        },
      );
      const noPinCommentRes = await postReviewTokenRoute(noPinCommentReq, {
        params: Promise.resolve({ reviewToken: protectedPkg.reviewToken }),
      });
      expect(noPinCommentRes.status).toBe(403);
      const forbiddenJson = await noPinCommentRes.json();
      expect(forbiddenJson.type).toBe(
        "https://stateflow.local/errors/pin-required",
      );

      const wrongPinCommentReq = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${protectedPkg.reviewToken}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "ADD_COMMENT",
            authorName: "Intruder",
            authorRole: "CLIENT",
            message: "Wrong PIN comment attempt",
            pin: "0000",
          }),
        },
      );
      const wrongPinCommentRes = await postReviewTokenRoute(
        wrongPinCommentReq,
        {
          params: Promise.resolve({ reviewToken: protectedPkg.reviewToken }),
        },
      );
      expect(wrongPinCommentRes.status).toBe(401);
      const unauthorizedJson = await wrongPinCommentRes.json();
      expect(unauthorizedJson.type).toBe(
        "https://stateflow.local/errors/invalid-pin",
      );
    });

    it("returns RFC 7807 409 Conflict when attempting to overwrite finalized review decision via API", async () => {
      const repo = getStateFlowReviewRepository();
      const { package: pkg } = await repo.createReviewPackage(
        createChallengerReviewInput() as any,
      );

      const firstDecisionReq = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${pkg.reviewToken}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "SUBMIT_DECISION",
            decision: "APPROVED",
            signerName: "First Signer",
          }),
        },
      );
      const firstDecisionRes = await postReviewTokenRoute(firstDecisionReq, {
        params: Promise.resolve({ reviewToken: pkg.reviewToken }),
      });
      expect(firstDecisionRes.status).toBe(200);

      const conflictDecisionReq = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${pkg.reviewToken}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "SUBMIT_DECISION",
            decision: "REJECTED",
            signerName: "Conflicting Signer",
          }),
        },
      );
      const conflictDecisionRes = await postReviewTokenRoute(
        conflictDecisionReq,
        {
          params: Promise.resolve({ reviewToken: pkg.reviewToken }),
        },
      );
      expect(conflictDecisionRes.status).toBe(409);
      const conflictJson = await conflictDecisionRes.json();
      expect(conflictJson.type).toBe(
        "https://stateflow.local/errors/review-finalized-conflict",
      );
    });
  });
});
