import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  MemoryStateFlowReviewRepository,
  PrismaOpportunisticStateFlowReviewRepository,
  type PrismaReviewClientLike,
  getStateFlowReviewRepository,
  setStateFlowReviewRepository,
} from "../../app/lib/stateflow/reviewRepository";
import {
  computeAuditEventHash,
  createSowBaselineSnapshot,
  buildChangeOrderDelta,
  sha256Hex,
  type ApprovalAuditEvent,
  type ClientReviewPackage,
} from "../../app/projects/(micro-apps)/stateflow-ai/engine/sowDiffEngine";
import { calculateComplexityMetrics } from "../../app/projects/(micro-apps)/stateflow-ai/engine/complexityEngine";
import { WORKFLOW_PRESETS } from "../../app/projects/(micro-apps)/stateflow-ai/store/presets";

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

function createTestReviewInput(options?: {
  pin?: string;
  workflowId?: string;
}) {
  const preset = WORKFLOW_PRESETS.ecommerce;
  const baseline = createSowBaselineSnapshot({
    workflowId: options?.workflowId ?? "wf_m2_r2_verify",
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
      id: "addon_node_1",
      label: "Security Audit Node",
      sub: "Audit check",
      x: 600,
      y: 350,
      traffic: "10%",
      isAddon: true,
    },
  ];

  const proposedEdges = [
    ...preset.baseEdges,
    {
      id: "e_addon_1",
      from: "payment",
      to: "addon_node_1",
      label: "Audit Route",
      type: "forward" as const,
      prob: "10%",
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
      addedNodeIds: ["addon_node_1"],
      removedNodeIds: [],
      modifiedNodeIds: [],
      addedEdgeIds: ["e_addon_1"],
      removedEdgeIds: [],
      modifiedEdgeIds: [],
      deltaNodes: 1,
      deltaEdges: 1,
      deltaPoints: 15,
      deltaCostThb: 8000,
      cyclomaticDelta: 1,
      testPathsDelta: 1,
      hasDrift: true,
      removedNodes: [],
      removedEdges: [],
    },
    businessJustification:
      "Security audit node addition for M2 R2 verification.",
  });

  return {
    workflowId: options?.workflowId ?? "wf_m2_r2_verify",
    presetId: "ecommerce" as const,
    workspaceId: "test-workspace-m2-r2",
    baseline,
    changeOrder,
    proposedNodes,
    proposedEdges,
    proposedMetrics: metrics,
    accessPin: options?.pin,
    pin: options?.pin,
    creatorName: "Lead Architect",
    authorUserId: "usr_arch_verify",
    authorRole: "ARCHITECT" as const,
  };
}

describe("Milestone 2 Iteration 2 Challenger Deep Empirical Verification", () => {
  const SECRET_PIN = "9482";
  const SECRET_PIN_HASH = sha256Hex(SECRET_PIN);

  beforeEach(() => {
    setStateFlowReviewRepository(new MemoryStateFlowReviewRepository());
  });

  afterEach(() => {
    setStateFlowReviewRepository(null);
  });

  // =========================================================================
  // TASK 1: bundleJson Saved to Database Revision Verification
  // =========================================================================
  describe("Task 1: Database Revision bundleJson Content Inspection", () => {
    it("empirically inspects bundleJson saved on createReviewPackage, addComment, and submitDecision", async () => {
      const persistedBundles: Array<{
        operation: string;
        bundleJson: any;
      }> = [];

      const capturingPrismaMock: PrismaReviewClientLike = {
        stateFlowWorkflow: {
          findUnique: async () => ({ id: "wf_m2_r2_verify" }),
          create: async () => ({ id: "wf_m2_r2_verify" }),
        },
        stateFlowWorkflowRevision: {
          findFirst: async () => ({
            id: "rev_0",
            workflowId: "wf_m2_r2_verify",
            version: 1,
            bundleJson: {},
            changeNote: "STATEFLOW_REVIEW_PACKAGE:init",
            createdAt: new Date().toISOString(),
          }),
          create: async (args: any) => {
            persistedBundles.push({
              operation: args.data.changeNote,
              bundleJson: args.data.bundleJson,
            });
            return {
              id: `rev_${persistedBundles.length}`,
              ...args.data,
              createdAt: new Date().toISOString(),
            };
          },
        },
      };

      const repo = new PrismaOpportunisticStateFlowReviewRepository({
        prismaClient: capturingPrismaMock,
        timeoutMs: 2000,
        hasDatabaseConnection: () => true,
      });

      // 1. Create Review Package with PIN
      const createInput = createTestReviewInput({ pin: SECRET_PIN });
      const { package: createdPkg } = await repo.createReviewPackage(
        createInput as any,
      );

      // Verify createReviewPackage saved bundle
      expect(persistedBundles.length).toBe(1);
      const createBundle = persistedBundles[0].bundleJson;
      const createBundleStr = JSON.stringify(createBundle);

      // CRITICAL ASSERTION: Plaintext PIN must NEVER appear in bundleJson
      expect(createBundleStr.includes(SECRET_PIN)).toBe(false);
      expect(createBundle.pin).toBeUndefined();
      expect(createBundle.accessPin).toBeUndefined();

      // Check pinHash and hashedPin in bundleJson
      // Note: bundleJson is the raw in-database representation used to recover state on cold restart
      expect(createBundle.pinHash).toBe(SECRET_PIN_HASH);
      expect(createBundle.hashedPin).toBe(SECRET_PIN_HASH);

      // 2. Add Comment with PIN
      await repo.addComment(
        createdPkg.reviewToken,
        {
          targetType: "WORKFLOW",
          authorName: "Client Reviewer",
          authorRole: "CLIENT",
          message: "Looks good, ready to sign.",
        },
        SECRET_PIN,
      );

      // Wait a tick for async opportunistic DB write to resolve
      await new Promise((r) => setTimeout(r, 50));

      expect(persistedBundles.length).toBe(2);
      const commentBundle = persistedBundles[1].bundleJson;
      const commentBundleStr = JSON.stringify(commentBundle);

      // CRITICAL ASSERTION: Plaintext PIN must NEVER appear in comment bundleJson
      expect(commentBundleStr.includes(SECRET_PIN)).toBe(false);
      expect(commentBundle.comments).toHaveLength(1);

      // 3. Submit Decision with PIN
      await repo.submitDecision(createdPkg.reviewToken, {
        decision: "APPROVED",
        signerName: "Executive Client Signer",
        note: "Approved formally.",
        pin: SECRET_PIN,
      });

      // Wait a tick for async opportunistic DB write to resolve
      await new Promise((r) => setTimeout(r, 50));

      expect(persistedBundles.length).toBe(3);
      const decisionBundle = persistedBundles[2].bundleJson;
      const decisionBundleStr = JSON.stringify(decisionBundle);

      // CRITICAL ASSERTION: Plaintext PIN must NEVER appear anywhere in decision bundleJson
      expect(decisionBundleStr.includes(SECRET_PIN)).toBe(false);
      expect(decisionBundle.decision).toBeDefined();
      expect(decisionBundle.decision.pin).toBeUndefined();
      expect(decisionBundle.decision.decision).toBe("APPROVED");
      expect(decisionBundle.decision.signerName).toBe(
        "Executive Client Signer",
      );
      expect(decisionBundle.status).toBe("APPROVED");
    });
  });

  // =========================================================================
  // TASK 2: Unauthenticated getByToken Challenge Package Inspection
  // =========================================================================
  describe("Task 2: Unauthenticated getByToken Challenge Package Inspection", () => {
    it("returns challenge package with zero plaintext PIN, zero pinHash, and zero sensitive graph payload on unauthenticated getByToken", async () => {
      const repo = new MemoryStateFlowReviewRepository();
      const input = createTestReviewInput({ pin: SECRET_PIN });
      const { package: createdPkg } = await repo.createReviewPackage(
        input as any,
      );

      // Query without PIN (unauthenticated)
      const challengePkg = await repo.getByToken(createdPkg.reviewToken);
      expect(challengePkg).not.toBeNull();

      const challengeJson = JSON.stringify(challengePkg);

      // 1. Plaintext PIN must not exist anywhere in the object or JSON string
      expect(challengeJson.includes(SECRET_PIN)).toBe(false);
      expect((challengePkg as any).pin).toBeUndefined();
      expect((challengePkg as any).accessPin).toBeUndefined();

      // 2. pinHash and hashedPin must be undefined in challenge package
      expect((challengePkg as any).hashedPin).toBeUndefined();
      expect((challengePkg as any).pinHash).toBeUndefined();

      // 3. Challenge package must hide internal proposed graph from unauthenticated caller
      expect(challengePkg!.requiresPin).toBe(true);
      expect(challengePkg!.hasPin).toBe(true);
      expect(challengePkg!.proposedNodes).toEqual([]);
      expect(challengePkg!.proposedEdges).toEqual([]);
      expect(challengePkg!.diff).toBeUndefined();
      expect(challengePkg!.comments).toEqual([]);
      expect(challengePkg!.auditEvents).toEqual([]);
      expect(challengePkg!.auditLog).toEqual([]);
    });

    it("returns challenge package after decision finalization with zero plaintext PIN in decision", async () => {
      const repo = new MemoryStateFlowReviewRepository();
      const input = createTestReviewInput({ pin: SECRET_PIN });
      const { package: createdPkg } = await repo.createReviewPackage(
        input as any,
      );

      // Submit decision
      await repo.submitDecision(createdPkg.reviewToken, {
        decision: "APPROVED",
        signerName: "Signer Alice",
        note: "Approved with passcode.",
        pin: SECRET_PIN,
      });

      // Query unauthenticated
      const challengePkg = await repo.getByToken(createdPkg.reviewToken);
      expect(challengePkg).not.toBeNull();

      const challengeJson = JSON.stringify(challengePkg);

      // Must not leak secret PIN
      expect(challengeJson.includes(SECRET_PIN)).toBe(false);
      expect(challengePkg!.decision).toBeDefined();
      expect(challengePkg!.decision!.decision).toBe("APPROVED");
      expect(challengePkg!.decision!.signerName).toBe("Signer Alice");
      expect((challengePkg!.decision as any).pin).toBeUndefined();
      expect((challengePkg as any).hashedPin).toBeUndefined();
      expect((challengePkg as any).pinHash).toBeUndefined();
    });
  });

  // =========================================================================
  // TASK 3: submitDecision Return Package Inspection
  // =========================================================================
  describe("Task 3: submitDecision Return Package Inspection", () => {
    it("returns sanitized package from submitDecision with zero plaintext PIN and zero pinHash", async () => {
      const repo = new MemoryStateFlowReviewRepository();
      const input = createTestReviewInput({ pin: SECRET_PIN });
      const { package: createdPkg } = await repo.createReviewPackage(
        input as any,
      );

      const approvedPkg = await repo.submitDecision(createdPkg.reviewToken, {
        decision: "APPROVED",
        signerName: "Chief Architect",
        decisionNote: "Formal approval note.",
        pin: SECRET_PIN,
      });

      const approvedJson = JSON.stringify(approvedPkg);

      // 1. Plaintext PIN must be stripped completely
      expect(approvedJson.includes(SECRET_PIN)).toBe(false);
      expect((approvedPkg as any).pin).toBeUndefined();
      expect(approvedPkg.decision).toBeDefined();
      expect((approvedPkg.decision as any).pin).toBeUndefined();
      expect(approvedPkg.decision!.decision).toBe("APPROVED");
      expect(approvedPkg.decision!.signerName).toBe("Chief Architect");

      // 2. pinHash and hashedPin must be deleted by sanitizeReviewPackage
      expect((approvedPkg as any).hashedPin).toBeUndefined();
      expect((approvedPkg as any).pinHash).toBeUndefined();

      // 3. Flags preserved
      expect(approvedPkg.requiresPin).toBe(true);
      expect(approvedPkg.hasPin).toBe(true);
      expect(approvedPkg.status).toBe("APPROVED");
      expect(approvedPkg.clientSignatureName).toBe("Chief Architect");
    });
  });

  // =========================================================================
  // TASK 4: SHA-256 Hash Chaining Validity After Decision Sanitization
  // =========================================================================
  describe("Task 4: SHA-256 Hash Chaining Integrity", () => {
    it("validates that SHA-256 cryptographic chain is completely valid before and after decision sanitization", async () => {
      const repo = new MemoryStateFlowReviewRepository();
      const input = createTestReviewInput({ pin: SECRET_PIN });
      const { package: createdPkg } = await repo.createReviewPackage(
        input as any,
      );

      // Initial state: Genesis event
      expect(createdPkg.auditEvents).toHaveLength(1);
      const genesisIntegrity = validateAuditChainIntegrity(
        createdPkg.auditEvents,
      );
      expect(genesisIntegrity.valid).toBe(true);

      // Add comment 1
      await repo.addComment(
        createdPkg.reviewToken,
        {
          targetType: "WORKFLOW",
          authorName: "Auditor 1",
          authorRole: "CLIENT",
          message: "Audit comment 1",
        },
        SECRET_PIN,
      );

      // Add comment 2
      await repo.addComment(
        createdPkg.reviewToken,
        {
          targetType: "NODE",
          targetId: "addon_node_1",
          targetLabel: "Security Audit Node",
          authorName: "Auditor 2",
          authorRole: "ARCHITECT",
          message: "Architecture confirmation",
        },
        SECRET_PIN,
      );

      // Submit decision
      const finalPkg = await repo.submitDecision(createdPkg.reviewToken, {
        decision: "APPROVED",
        signerName: "Final Signer",
        note: "All checks passed.",
        pin: SECRET_PIN,
      });

      // Final package audit events: Genesis + Comment 1 + Comment 2 + Decision = 4 events
      expect(finalPkg.auditEvents).toHaveLength(4);

      // Verify cryptographic continuity of the chain
      const chainIntegrity = validateAuditChainIntegrity(finalPkg.auditEvents);
      expect(chainIntegrity.valid).toBe(true);
      expect(chainIntegrity.brokenIndex).toBeUndefined();

      // Step-by-step verification of each link in the chain
      const events = finalPkg.auditEvents;

      // Event 0: Genesis
      expect(events[0].previousHash).toBe("0".repeat(64));
      expect(events[0].eventType).toBe("CHANGE_ORDER_SUBMITTED");
      const genesisHash = computeAuditEventHash(events[0], "0".repeat(64));
      expect(events[0].currentHash).toBe(genesisHash);
      expect(events[0].eventHash).toBe(genesisHash);

      // Event 1: Comment 1
      expect(events[1].previousHash).toBe(genesisHash);
      expect(events[1].eventType).toBe("REVIEW_COMMENT_ADDED");
      const c1Hash = computeAuditEventHash(events[1], genesisHash);
      expect(events[1].currentHash).toBe(c1Hash);
      expect(events[1].eventHash).toBe(c1Hash);

      // Event 2: Comment 2
      expect(events[2].previousHash).toBe(c1Hash);
      expect(events[2].eventType).toBe("REVIEW_COMMENT_ADDED");
      const c2Hash = computeAuditEventHash(events[2], c1Hash);
      expect(events[2].currentHash).toBe(c2Hash);
      expect(events[2].eventHash).toBe(c2Hash);

      // Event 3: Decision
      expect(events[3].previousHash).toBe(c2Hash);
      expect(events[3].eventType).toBe("CHANGE_ORDER_APPROVED");
      const decisionHash = computeAuditEventHash(events[3], c2Hash);
      expect(events[3].currentHash).toBe(decisionHash);
      expect(events[3].eventHash).toBe(decisionHash);

      // Verify that audit event payloads themselves contain ZERO credentials
      for (const ev of events) {
        const evStr = JSON.stringify(ev);
        expect(evStr.includes(SECRET_PIN)).toBe(false);
        expect((ev as any).pin).toBeUndefined();
      }
    });

    it("validates hash chain tampering detection", async () => {
      const repo = new MemoryStateFlowReviewRepository();
      const input = createTestReviewInput();
      const { package: createdPkg } = await repo.createReviewPackage(
        input as any,
      );

      await repo.addComment(createdPkg.reviewToken, {
        targetType: "WORKFLOW",
        authorName: "Tester",
        authorRole: "CLIENT",
        message: "A test comment",
      });

      const approved = await repo.submitDecision(createdPkg.reviewToken, {
        decision: "APPROVED",
        signerName: "Tester Signer",
      });

      expect(approved.auditEvents).toHaveLength(3);
      expect(validateAuditChainIntegrity(approved.auditEvents).valid).toBe(
        true,
      );

      // Tamper with decision event actor
      const tamperedEvents: ApprovalAuditEvent[] = JSON.parse(
        JSON.stringify(approved.auditEvents),
      );
      tamperedEvents[2].actorUserId = "Impostor Signer";

      const tamperedResult = validateAuditChainIntegrity(tamperedEvents);
      expect(tamperedResult.valid).toBe(false);
      expect(tamperedResult.brokenIndex).toBe(2);
    });
  });
});
