import { describe, it, expect } from "bun:test";
import {
  CreateReviewPackageSchema,
  ReviewDecisionSchema,
  AddReviewCommentSchema,
  VerifyPinSchema,
  ReviewTokenActionSchema,
} from "../../app/lib/stateflow/contracts";
import {
  ApprovalAuditEventSchema,
  ClientReviewPackageSchema,
  computeAuditEventHash,
  sha256Hex,
  canonicalizeJson,
} from "../../app/projects/(micro-apps)/stateflow-ai/engine/sowDiffEngine";
import { generateChangeOrderQuotationMarkdown } from "../../app/projects/(micro-apps)/stateflow-ai/engine/codegenEngine";
import { WORKFLOW_PRESETS } from "../../app/projects/(micro-apps)/stateflow-ai/store/presets";
import {
  createSowBaselineSnapshot,
  buildChangeOrderDelta,
} from "../../app/projects/(micro-apps)/stateflow-ai/engine/sowDiffEngine";
import { calculateComplexityMetrics } from "../../app/projects/(micro-apps)/stateflow-ai/engine/complexityEngine";
import crypto from "node:crypto";

describe("Milestone 1 Challenger Adversarial Harness", () => {
  describe("1. VerifyPinSchema Boundary & Stress Testing", () => {
    it("accepts valid PIN boundaries (4 to 8 characters)", () => {
      const validPins = [
        "1234",
        "12345",
        "123456",
        "1234567",
        "12345678",
        "ABCD",
        "PIN_CODE",
      ];
      for (const pin of validPins) {
        const res = VerifyPinSchema.safeParse({ pin });
        expect(res.success).toBe(true);
      }
    });

    it("handles whitespace trimming on PIN input", () => {
      // 4 chars with surrounding whitespace trims to 4
      const res1 = VerifyPinSchema.safeParse({ pin: "  1234  " });
      expect(res1.success).toBe(true);
      if (res1.success) {
        expect(res1.data.pin).toBe("1234");
      }

      // 3 chars with whitespace: trimmed length is 3 (< 4), should fail
      const res2 = VerifyPinSchema.safeParse({ pin: " 123 " });
      expect(res2.success).toBe(false);
    });

    it("rejects invalid PIN lengths (< 4 characters)", () => {
      const tooShort = ["", "1", "12", "123"];
      for (const pin of tooShort) {
        const res = VerifyPinSchema.safeParse({ pin });
        expect(res.success).toBe(false);
      }
    });

    it("rejects invalid PIN lengths (> 8 characters)", () => {
      const tooLong = ["123456789", "1234567890", "supersecretpin"];
      for (const pin of tooLong) {
        const res = VerifyPinSchema.safeParse({ pin });
        expect(res.success).toBe(false);
      }
    });

    it("rejects non-string or missing PIN", () => {
      expect(VerifyPinSchema.safeParse({}).success).toBe(false);
      expect(VerifyPinSchema.safeParse({ pin: 1234 }).success).toBe(false);
      expect(VerifyPinSchema.safeParse({ pin: null }).success).toBe(false);
      expect(VerifyPinSchema.safeParse({ pin: undefined }).success).toBe(false);
      expect(VerifyPinSchema.safeParse({ pin: ["1234"] }).success).toBe(false);
    });
  });

  describe("2. ReviewDecisionSchema Boundary & Stress Testing", () => {
    it("accepts valid decisions (APPROVED, REJECTED) with minimal valid payload", () => {
      const approved = ReviewDecisionSchema.safeParse({
        decision: "APPROVED",
        signerName: "Dr. Jane Doe",
      });
      expect(approved.success).toBe(true);

      const rejected = ReviewDecisionSchema.safeParse({
        decision: "REJECTED",
        signerName: "John Smith",
      });
      expect(rejected.success).toBe(true);
    });

    it("rejects invalid decision enum values", () => {
      const invalid = [
        "approved",
        "rejected",
        "PENDING",
        "DRAFT",
        "MAYBE",
        "CANCELLED",
        "",
        123,
      ];
      for (const decision of invalid) {
        const res = ReviewDecisionSchema.safeParse({
          decision,
          signerName: "Jane Doe",
        });
        expect(res.success).toBe(false);
      }
    });

    it("validates signerName boundary lengths (min 2, max 80)", () => {
      // < 2 characters
      expect(
        ReviewDecisionSchema.safeParse({ decision: "APPROVED", signerName: "" })
          .success,
      ).toBe(false);
      expect(
        ReviewDecisionSchema.safeParse({
          decision: "APPROVED",
          signerName: "A",
        }).success,
      ).toBe(false);
      expect(
        ReviewDecisionSchema.safeParse({
          decision: "APPROVED",
          signerName: "   ",
        }).success,
      ).toBe(false);
      expect(
        ReviewDecisionSchema.safeParse({
          decision: "APPROVED",
          signerName: " A ",
        }).success,
      ).toBe(false);

      // 2 characters (valid after trim)
      const res2 = ReviewDecisionSchema.safeParse({
        decision: "APPROVED",
        signerName: " Bo ",
      });
      expect(res2.success).toBe(true);
      if (res2.success) expect(res2.data.signerName).toBe("Bo");

      // 80 characters (valid)
      const exact80 = "A".repeat(80);
      expect(
        ReviewDecisionSchema.safeParse({
          decision: "APPROVED",
          signerName: exact80,
        }).success,
      ).toBe(true);

      // 81 characters (too long)
      const exact81 = "A".repeat(81);
      expect(
        ReviewDecisionSchema.safeParse({
          decision: "APPROVED",
          signerName: exact81,
        }).success,
      ).toBe(false);
    });

    it("validates note and decisionNote length constraints (max 1000)", () => {
      const exact1000 = "N".repeat(1000);
      const res1000 = ReviewDecisionSchema.safeParse({
        decision: "APPROVED",
        signerName: "Jane Doe",
        note: exact1000,
        decisionNote: exact1000,
      });
      expect(res1000.success).toBe(true);

      const tooLong1001 = "N".repeat(1001);
      expect(
        ReviewDecisionSchema.safeParse({
          decision: "APPROVED",
          signerName: "Jane Doe",
          note: tooLong1001,
        }).success,
      ).toBe(false);
      expect(
        ReviewDecisionSchema.safeParse({
          decision: "APPROVED",
          signerName: "Jane Doe",
          decisionNote: tooLong1001,
        }).success,
      ).toBe(false);
    });

    it("enforces PIN boundary rules when optional PIN is provided on decision", () => {
      // valid optional PIN
      expect(
        ReviewDecisionSchema.safeParse({
          decision: "APPROVED",
          signerName: "Jane Doe",
          pin: "1234",
        }).success,
      ).toBe(true);

      // invalid optional PIN (< 4 chars)
      expect(
        ReviewDecisionSchema.safeParse({
          decision: "APPROVED",
          signerName: "Jane Doe",
          pin: "123",
        }).success,
      ).toBe(false);

      // invalid optional PIN (> 8 chars)
      expect(
        ReviewDecisionSchema.safeParse({
          decision: "APPROVED",
          signerName: "Jane Doe",
          pin: "123456789",
        }).success,
      ).toBe(false);
    });

    it("handles malicious strings safely without throwing", () => {
      const maliciousStrings = [
        "<script>alert('xss')</script>",
        "Robert'); DROP TABLE Students;--",
        "\u0000\u0001\u0002",
        "{{7*7}}",
        "../../../etc/passwd",
      ];
      for (const str of maliciousStrings) {
        const res = ReviewDecisionSchema.safeParse({
          decision: "APPROVED",
          signerName: "Valid Name",
          note: str,
        });
        expect(res.success).toBe(true);
      }
    });
  });

  describe("3. AddReviewCommentSchema Boundary & Stress Testing", () => {
    it("accepts valid comments with default role and targetType", () => {
      const res = AddReviewCommentSchema.safeParse({
        authorName: "Sarah Connor",
        message: "Please double check the payment gateway fallback timeout.",
      });
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data.targetType).toBe("WORKFLOW");
        expect(res.data.authorRole).toBe("CLIENT");
      }
    });

    it("accepts all valid targetTypes (WORKFLOW, NODE, EDGE)", () => {
      for (const targetType of ["WORKFLOW", "NODE", "EDGE"] as const) {
        const res = AddReviewCommentSchema.safeParse({
          targetType,
          targetId: "node_1",
          authorName: "Architect Bob",
          authorRole: "ARCHITECT",
          message: "Valid comment message.",
        });
        expect(res.success).toBe(true);
      }
    });

    it("rejects invalid targetType values", () => {
      for (const badType of [
        "STATE",
        "TRANSITION",
        "workflow",
        "node",
        "edge",
        "general",
      ]) {
        const res = AddReviewCommentSchema.safeParse({
          targetType: badType,
          authorName: "Architect Bob",
          message: "Valid comment message.",
        });
        expect(res.success).toBe(false);
      }
    });

    it("rejects message below min(2) and above max(1000)", () => {
      expect(
        AddReviewCommentSchema.safeParse({
          authorName: "Valid Author",
          message: "",
        }).success,
      ).toBe(false);

      expect(
        AddReviewCommentSchema.safeParse({
          authorName: "Valid Author",
          message: "M",
        }).success,
      ).toBe(false);

      expect(
        AddReviewCommentSchema.safeParse({
          authorName: "Valid Author",
          message: "   M   ",
        }).success,
      ).toBe(false);

      const exact1000 = "M".repeat(1000);
      expect(
        AddReviewCommentSchema.safeParse({
          authorName: "Valid Author",
          message: exact1000,
        }).success,
      ).toBe(true);

      const tooLong1001 = "M".repeat(1001);
      expect(
        AddReviewCommentSchema.safeParse({
          authorName: "Valid Author",
          message: tooLong1001,
        }).success,
      ).toBe(false);
    });

    it("enforces optional PIN length boundary on AddReviewCommentSchema", () => {
      expect(
        AddReviewCommentSchema.safeParse({
          authorName: "Valid Author",
          message: "Hello world",
          pin: "99",
        }).success,
      ).toBe(false);

      expect(
        AddReviewCommentSchema.safeParse({
          authorName: "Valid Author",
          message: "Hello world",
          pin: "123456789",
        }).success,
      ).toBe(false);

      expect(
        AddReviewCommentSchema.safeParse({
          authorName: "Valid Author",
          message: "Hello world",
          pin: "9999",
        }).success,
      ).toBe(true);
    });
  });

  describe("4. ReviewTokenActionSchema Discriminated Union Stress Testing", () => {
    it("correctly routes action SUBMIT_DECISION", () => {
      const res = ReviewTokenActionSchema.safeParse({
        action: "SUBMIT_DECISION",
        decision: "APPROVED",
        signerName: "John Doe",
      });
      expect(res.success).toBe(true);
    });

    it("correctly routes action ADD_COMMENT", () => {
      const res = ReviewTokenActionSchema.safeParse({
        action: "ADD_COMMENT",
        authorName: "Jane Doe",
        message: "A quick review remark",
      });
      expect(res.success).toBe(true);
    });

    it("correctly routes action VERIFY_PIN", () => {
      const res = ReviewTokenActionSchema.safeParse({
        action: "VERIFY_PIN",
        pin: "5678",
      });
      expect(res.success).toBe(true);
    });

    it("rejects unknown action discriminator", () => {
      const res = ReviewTokenActionSchema.safeParse({
        action: "DELETE_REVIEW",
        pin: "5678",
      });
      expect(res.success).toBe(false);
    });

    it("rejects payload when action discriminator is missing", () => {
      const res = ReviewTokenActionSchema.safeParse({
        decision: "APPROVED",
        signerName: "John Doe",
      });
      expect(res.success).toBe(false);
    });

    it("rejects payload when action is valid but fields for that action fail schema", () => {
      const res = ReviewTokenActionSchema.safeParse({
        action: "SUBMIT_DECISION",
        decision: "UNKNOWN_DECISION",
        signerName: "John Doe",
      });
      expect(res.success).toBe(false);
    });
  });

  describe("5. CreateReviewPackageSchema Boundary & Edge Testing", () => {
    const preset = WORKFLOW_PRESETS.ecommerce;
    const baseline = createSowBaselineSnapshot({
      workflowId: preset.workflowSlug,
      nodes: preset.baseNodes,
      edges: preset.baseEdges,
      metrics: calculateComplexityMetrics(
        preset.baseNodes,
        preset.baseEdges,
        preset.quotaLimit,
        preset.baseCost,
      ),
    });
    const co = buildChangeOrderDelta({
      baseline,
      currentNodes: preset.baseNodes,
      currentEdges: preset.baseEdges,
      currentMetrics: calculateComplexityMetrics(
        preset.baseNodes,
        preset.baseEdges,
        preset.quotaLimit,
        preset.baseCost,
      ),
      diff: {
        addedNodeIds: ["new_state"],
        removedNodeIds: [],
        modifiedNodeIds: [],
        addedEdgeIds: [],
        removedEdgeIds: [],
        modifiedEdgeIds: [],
        deltaNodes: 1,
        deltaEdges: 0,
        deltaPoints: 20,
        deltaCostThb: 5000,
        cyclomaticDelta: 0,
        testPathsDelta: 1,
        hasDrift: true,
        removedNodes: [],
        removedEdges: [],
      },
      businessJustification: "Adding new state.",
    });

    it("accepts valid CreateReviewPackage input", () => {
      const res = CreateReviewPackageSchema.safeParse({
        workflowId: "wf_ecommerce",
        presetId: "ecommerce",
        baseline,
        changeOrder: co,
        proposedNodes: preset.baseNodes,
        proposedEdges: preset.baseEdges,
      });
      expect(res.success).toBe(true);
    });

    it("rejects empty proposedNodes array", () => {
      const res = CreateReviewPackageSchema.safeParse({
        workflowId: "wf_ecommerce",
        baseline,
        changeOrder: co,
        proposedNodes: [], // min(1) violation
        proposedEdges: preset.baseEdges,
      });
      expect(res.success).toBe(false);
    });

    it("rejects invalid baseline or changeOrder (null, primitive, undefined)", () => {
      expect(
        CreateReviewPackageSchema.safeParse({
          workflowId: "wf_ecommerce",
          baseline: null,
          changeOrder: co,
          proposedNodes: preset.baseNodes,
          proposedEdges: preset.baseEdges,
        }).success,
      ).toBe(false);

      expect(
        CreateReviewPackageSchema.safeParse({
          workflowId: "wf_ecommerce",
          baseline,
          changeOrder: "not-an-object",
          proposedNodes: preset.baseNodes,
          proposedEdges: preset.baseEdges,
        }).success,
      ).toBe(false);
    });

    it("validates accessPin and pin bounds if provided", () => {
      expect(
        CreateReviewPackageSchema.safeParse({
          workflowId: "wf_ecommerce",
          baseline,
          changeOrder: co,
          proposedNodes: preset.baseNodes,
          proposedEdges: preset.baseEdges,
          accessPin: "123", // too short
        }).success,
      ).toBe(false);

      expect(
        CreateReviewPackageSchema.safeParse({
          workflowId: "wf_ecommerce",
          baseline,
          changeOrder: co,
          proposedNodes: preset.baseNodes,
          proposedEdges: preset.baseEdges,
          accessPin: "123456789", // too long
        }).success,
      ).toBe(false);

      expect(
        CreateReviewPackageSchema.safeParse({
          workflowId: "wf_ecommerce",
          baseline,
          changeOrder: co,
          proposedNodes: preset.baseNodes,
          proposedEdges: preset.baseEdges,
          accessPin: "1234", // valid
        }).success,
      ).toBe(true);
    });
  });

  describe("6. ApprovalAuditEventSchema & Cryptographic Hash Chaining", () => {
    it("validates ApprovalAuditEventSchema field bounds", () => {
      const validHash = "0".repeat(64);
      const validEvent = {
        id: "evt_1",
        workflowId: "wf_1",
        workspaceId: "ws_default",
        eventType: "CHANGE_ORDER_APPROVED",
        actorUserId: "usr_client_1",
        actorRole: "CLIENT",
        previousHash: validHash,
        eventHash: validHash,
        createdAt: "2026-11-14T18:00:00.000Z",
      };

      const res = ApprovalAuditEventSchema.safeParse(validEvent);
      expect(res.success).toBe(true);
    });

    it("rejects eventHash with invalid length (not 64 characters)", () => {
      const shortHash = "0".repeat(63);
      const longHash = "0".repeat(65);
      const base = {
        id: "evt_1",
        workflowId: "wf_1",
        eventType: "CHANGE_ORDER_APPROVED",
        actorUserId: "usr_1",
        actorRole: "CLIENT",
        createdAt: "2026-11-14T18:00:00.000Z",
      };

      expect(
        ApprovalAuditEventSchema.safeParse({ ...base, eventHash: shortHash })
          .success,
      ).toBe(false);
      expect(
        ApprovalAuditEventSchema.safeParse({ ...base, eventHash: longHash })
          .success,
      ).toBe(false);
      expect(
        ApprovalAuditEventSchema.safeParse({
          ...base,
          eventHash: "0".repeat(64),
        }).success,
      ).toBe(true);
    });

    it("rejects previousHash with invalid length if provided", () => {
      const base = {
        id: "evt_1",
        workflowId: "wf_1",
        eventType: "CHANGE_ORDER_APPROVED",
        actorUserId: "usr_1",
        actorRole: "CLIENT",
        eventHash: "0".repeat(64),
        createdAt: "2026-11-14T18:00:00.000Z",
      };

      expect(
        ApprovalAuditEventSchema.safeParse({ ...base, previousHash: "abc" })
          .success,
      ).toBe(false);
      expect(
        ApprovalAuditEventSchema.safeParse({
          ...base,
          previousHash: "0".repeat(64),
        }).success,
      ).toBe(true);
    });

    it("rejects invalid ISO datetime strings in createdAt", () => {
      const base = {
        id: "evt_1",
        workflowId: "wf_1",
        eventType: "CHANGE_ORDER_APPROVED",
        actorUserId: "usr_1",
        actorRole: "CLIENT",
        eventHash: "0".repeat(64),
      };

      expect(
        ApprovalAuditEventSchema.safeParse({
          ...base,
          createdAt: "invalid-date",
        }).success,
      ).toBe(false);
      expect(
        ApprovalAuditEventSchema.safeParse({ ...base, createdAt: "2026-11-14" })
          .success,
      ).toBe(false);
      expect(
        ApprovalAuditEventSchema.safeParse({
          ...base,
          createdAt: "2026-11-14T18:00:00.000Z",
        }).success,
      ).toBe(true);
    });

    it("verifies computeAuditEventHash is exactly consistent with node:crypto sha256", () => {
      const event = {
        id: "evt_test_001",
        workflowId: "wf_ecom",
        workspaceId: "default-workspace",
        eventType: "CHANGE_ORDER_APPROVED" as const,
        actorUserId: "usr_client_42",
        actorRole: "CLIENT" as const,
        ipAddress: "192.168.1.1",
        userAgent: "Mozilla/5.0 Challenger Agent",
        metadataJson: {
          clientName: "Jane Doe",
          decision: "APPROVED",
          notes: "Approved Q4 budget expansion",
        },
        createdAt: "2026-11-14T18:00:00.000Z",
      };

      const genesisHash = "0".repeat(64);
      const computed = computeAuditEventHash(event, genesisHash);

      // Verify canonical key ordering matching node:crypto sha256
      const canonical = canonicalizeJson({
        previousHash: genesisHash,
        id: event.id,
        workflowId: event.workflowId,
        workspaceId: event.workspaceId,
        eventType: event.eventType,
        actorUserId: event.actorUserId,
        actorRole: event.actorRole,
        ipAddress: event.ipAddress,
        userAgent: event.userAgent,
        metadataJson: event.metadataJson,
        createdAt: event.createdAt,
      });
      const expectedNodeSha256 = crypto
        .createHash("sha256")
        .update(JSON.stringify(canonical))
        .digest("hex");

      expect(computed).toBe(expectedNodeSha256);
      expect(computed).toHaveLength(64);
    });

    it("verifies canonicalizeJson handles deeply nested unordered keys and arrays", () => {
      const objA = {
        z: 10,
        a: {
          beta: [1, 2, { y: "second", x: "first" }],
          alpha: 1,
        },
        m: "middle",
      };
      const objB = {
        a: {
          alpha: 1,
          beta: [1, 2, { x: "first", y: "second" }],
        },
        m: "middle",
        z: 10,
      };

      const canonA = canonicalizeJson(objA);
      const canonB = canonicalizeJson(objB);

      expect(JSON.stringify(canonA)).toBe(JSON.stringify(canonB));
      expect(sha256Hex(JSON.stringify(canonA))).toBe(
        sha256Hex(JSON.stringify(canonB)),
      );
    });

    it("verifies sha256Hex across varying string lengths (empty, 55 bytes, 56 bytes, 64 bytes, 1000 bytes)", () => {
      const testStrings = [
        "",
        "a",
        "abc",
        "message digest",
        "A".repeat(55),
        "B".repeat(56),
        "C".repeat(64),
        "D".repeat(128),
        "E".repeat(1000),
      ];
      for (const str of testStrings) {
        const pureTsHash = sha256Hex(str);
        const nodeHash = crypto.createHash("sha256").update(str).digest("hex");
        expect(pureTsHash).toBe(nodeHash);
      }
    });
  });

  describe("7. ClientReviewPackageSchema Structural Stress Testing", () => {
    it("validates full ClientReviewPackage structure with both legacy and new field names", () => {
      const preset = WORKFLOW_PRESETS.ecommerce;
      const baseline = createSowBaselineSnapshot({
        workflowId: preset.workflowSlug,
        nodes: preset.baseNodes,
        edges: preset.baseEdges,
        metrics: calculateComplexityMetrics(
          preset.baseNodes,
          preset.baseEdges,
          preset.quotaLimit,
          preset.baseCost,
        ),
      });
      const co = buildChangeOrderDelta({
        baseline,
        currentNodes: preset.baseNodes,
        currentEdges: preset.baseEdges,
        currentMetrics: calculateComplexityMetrics(
          preset.baseNodes,
          preset.baseEdges,
          preset.quotaLimit,
          preset.baseCost,
        ),
        diff: {
          addedNodeIds: ["fraud"],
          removedNodeIds: [],
          modifiedNodeIds: [],
          addedEdgeIds: [],
          removedEdgeIds: [],
          modifiedEdgeIds: [],
          deltaNodes: 1,
          deltaEdges: 0,
          deltaPoints: 20,
          deltaCostThb: 5000,
          cyclomaticDelta: 0,
          testPathsDelta: 1,
          hasDrift: true,
          removedNodes: [],
          removedEdges: [],
        },
        businessJustification: "Adding fraud gate.",
      });

      const pkg = {
        reviewToken: "rev_uuid_12345",
        workflowId: "wf_ecommerce",
        presetId: "ecommerce" as const,
        workspaceId: "default-workspace",
        baseline,
        changeOrder: co,
        proposedNodes: preset.baseNodes,
        proposedEdges: preset.baseEdges,
        status: "APPROVED" as const,
        comments: [
          {
            id: "cmt_1",
            reviewToken: "rev_uuid_12345",
            targetType: "WORKFLOW" as const,
            authorName: "Jane Client",
            authorRole: "CLIENT" as const,
            message: "Looks great to approve.",
            createdAt: "2026-11-14T18:10:00.000Z",
          },
        ],
        auditEvents: [
          {
            id: "evt_1",
            workflowId: "wf_ecommerce",
            workspaceId: "default-workspace",
            eventType: "CHANGE_ORDER_APPROVED" as const,
            actorUserId: "usr_client",
            actorRole: "CLIENT" as const,
            eventHash: "a".repeat(64),
            createdAt: "2026-11-14T18:10:00.000Z",
          },
        ],
        hasPin: true,
        hashedPin: "hashed_value",
        clientSignatureName: "Jane Client",
        clientDecisionNote: "Formally approved.",
        clientSignedAt: "2026-11-14T18:10:00.000Z",
        createdAt: "2026-11-14T18:00:00.000Z",
        updatedAt: "2026-11-14T18:10:00.000Z",
      };

      const res = ClientReviewPackageSchema.safeParse(pkg);
      expect(res.success).toBe(true);
    });

    it("rejects ClientReviewPackage with invalid reviewToken or dates", () => {
      const invalidPkg = {
        reviewToken: "", // min(1) violation
        workflowId: "wf_1",
        createdAt: "not-a-date",
        updatedAt: "2026-11-14T18:00:00.000Z",
      };
      expect(ClientReviewPackageSchema.safeParse(invalidPkg).success).toBe(
        false,
      );
    });
  });

  describe("8. generateChangeOrderQuotationMarkdown Edge Case Stress Testing", () => {
    const preset = WORKFLOW_PRESETS.ecommerce;
    const baseline = createSowBaselineSnapshot({
      workflowId: preset.workflowSlug,
      nodes: preset.baseNodes,
      edges: preset.baseEdges,
      metrics: calculateComplexityMetrics(
        preset.baseNodes,
        preset.baseEdges,
        preset.quotaLimit,
        preset.baseCost,
      ),
    });
    const co = buildChangeOrderDelta({
      baseline,
      currentNodes: preset.baseNodes,
      currentEdges: preset.baseEdges,
      currentMetrics: calculateComplexityMetrics(
        preset.baseNodes,
        preset.baseEdges,
        preset.quotaLimit,
        preset.baseCost,
      ),
      diff: {
        addedNodeIds: ["state_new_1", "state_new_2"],
        removedNodeIds: ["draft"],
        modifiedNodeIds: ["payment"],
        addedEdgeIds: ["edge_1"],
        removedEdgeIds: ["e2"],
        modifiedEdgeIds: ["e1"],
        deltaNodes: 1,
        deltaEdges: 0,
        deltaPoints: 25,
        deltaCostThb: -5000, // test negative budget adjustment
        cyclomaticDelta: -1,
        testPathsDelta: 3,
        hasDrift: true,
        removedNodes: [],
        removedEdges: [],
      },
      businessJustification:
        "Streamline checkout flow with negative cost adjustment.",
    });

    it("handles undefined options parameter cleanly", () => {
      const md = generateChangeOrderQuotationMarkdown(
        preset,
        co,
        baseline,
        undefined,
      );
      expect(typeof md).toBe("string");
      expect(md).toContain(
        `# StateFlow AI Statement of Work Change-Order: ${co.changeOrderNumber}`,
      );
      expect(md).toContain("- **Status:** DRAFT");
      expect(md).toContain("- **Signature:** ___________________________");
    });

    it("handles options with undefined signOff and undefined reviewPackage", () => {
      const md = generateChangeOrderQuotationMarkdown(preset, co, baseline, {
        signOff: undefined,
        reviewPackage: undefined,
      });
      expect(md).toContain("- **Status:** DRAFT");
      expect(md).toContain("- **Signature:** ___________________________");
    });

    it("handles negative cost delta formatting correctly (-5,000 THB)", () => {
      const md = generateChangeOrderQuotationMarkdown(preset, co, baseline);
      expect(md).toContain("-5,000 THB");
    });

    it("handles empty string signerName without crashing", () => {
      const md = generateChangeOrderQuotationMarkdown(preset, co, baseline, {
        status: "APPROVED",
        signerName: "",
        signedAt: "2026-11-14T18:00:00.000Z",
      });
      expect(md).toContain("### Authorized Client Representative: [APPROVED]");
      expect(md).toContain("- **Status:** [APPROVED]");
      // When signerName is empty string, verify it outputs cleanly
      expect(typeof md).toBe("string");
    });

    it("handles long notes and multiline decision notes without crashing", () => {
      const multilineNote =
        "Line 1: High priority scope adjustment.\nLine 2: Budget approved by finance committee.\nLine 3: Delivery expected by Q4.";
      const md = generateChangeOrderQuotationMarkdown(preset, co, baseline, {
        status: "APPROVED",
        signerName: "Chief Technology Officer",
        decisionNote: multilineNote,
        signedAt: "2026-11-14T18:00:00.000Z",
      });
      expect(md).toContain(multilineNote);
      expect(md).toContain(
        "- **Client Signer Name:** Chief Technology Officer",
      );
    });

    it("handles very long decision note (10,000 characters) without error", () => {
      const longNote = "A".repeat(10_000);
      const md = generateChangeOrderQuotationMarkdown(preset, co, baseline, {
        status: "APPROVED",
        signerName: "Enterprise Architect",
        decisionNote: longNote,
        signedAt: "2026-11-14T18:00:00.000Z",
      });
      expect(md).toContain(longNote);
    });

    it("handles reviewPackage with empty auditEvents array", () => {
      const md = generateChangeOrderQuotationMarkdown(preset, co, baseline, {
        status: "APPROVED",
        reviewPackage: {
          auditEvents: [],
        },
      });
      expect(md).toContain(
        "- **Cryptographic Audit Digest:** `SHA256-VERIFIED`",
      );
    });

    it("handles reviewPackage with auditEvents and derives 16-character snippet", () => {
      const fullHash =
        "abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789";
      const md = generateChangeOrderQuotationMarkdown(preset, co, baseline, {
        status: "APPROVED",
        reviewPackage: {
          auditEvents: [
            {
              eventType: "CHANGE_ORDER_APPROVED",
              eventHash: fullHash,
              createdAt: "2026-11-14T18:00:00.000Z",
            },
          ],
        },
      });
      expect(md).toContain(
        "- **Cryptographic Audit Digest:** `abcdef0123456789`",
      );
    });

    it("handles custom auditDigestSnippet passed explicitly", () => {
      const customSnippet = "CUSTOM-DIGEST-99";
      const md = generateChangeOrderQuotationMarkdown(preset, co, baseline, {
        status: "APPROVED",
        auditDigestSnippet: customSnippet,
      });
      expect(md).toContain(
        `- **Cryptographic Audit Digest:** \`${customSnippet}\``,
      );
    });
  });

  describe("9. Deep Adversarial Security, Prototype Safety & Unicode Vectors", () => {
    it("safely handles multi-byte UTF-8 Unicode characters through pure TS sha256Hex without deviation", () => {
      const unicodeStrings = [
        "ระบบตรวจสอบ StateFlow AI ภาษาไทย",
        "مرحبا بالعالم - اختبار التشفير",
        "日本語のテキスト検証テスト",
        "Special symbols: (c) (r) TM THB EUR GBP JPY epsilon nabla aleph",
        "Multiline\r\nwith\ttabs\tand\0null\0bytes",
      ];

      for (const text of unicodeStrings) {
        const pureTs = sha256Hex(text);
        const nodeCrypto = crypto
          .createHash("sha256")
          .update(text)
          .digest("hex");
        expect(pureTs).toBe(nodeCrypto);
      }
    });

    it("prevents prototype pollution vectors in canonicalizeJson", () => {
      const maliciousJson = JSON.parse(
        '{"__proto__":{"polluted":true},"normal":"value"}',
      );
      const sanitized = canonicalizeJson(maliciousJson);

      expect(
        ({} as unknown as { polluted?: boolean }).polluted,
      ).toBeUndefined();
      expect(sanitized).toHaveProperty("normal", "value");
    });

    it("detects single-bit tamper across any audit event field in computeAuditEventHash", () => {
      const baseEvent = {
        id: "evt_baseline_001",
        workflowId: "wf_ecommerce",
        workspaceId: "default-workspace",
        eventType: "CHANGE_ORDER_SUBMITTED" as const,
        actorUserId: "usr_alice",
        actorRole: "ARCHITECT" as const,
        ipAddress: "10.0.0.1",
        userAgent: "StateFlow Client 1.0",
        metadataJson: { deltaPoints: 50, justification: "Urgent fix" },
        createdAt: "2026-11-14T18:00:00.000Z",
      };

      const originalHash = computeAuditEventHash(baseEvent, "0".repeat(64));

      // 1. Alter id
      expect(
        computeAuditEventHash(
          { ...baseEvent, id: "evt_baseline_002" },
          "0".repeat(64),
        ),
      ).not.toBe(originalHash);

      // 2. Alter workflowId
      expect(
        computeAuditEventHash(
          { ...baseEvent, workflowId: "wf_pms" },
          "0".repeat(64),
        ),
      ).not.toBe(originalHash);

      // 3. Alter eventType
      expect(
        computeAuditEventHash(
          { ...baseEvent, eventType: "CHANGE_ORDER_APPROVED" },
          "0".repeat(64),
        ),
      ).not.toBe(originalHash);

      // 4. Alter actorUserId
      expect(
        computeAuditEventHash(
          { ...baseEvent, actorUserId: "usr_bob" },
          "0".repeat(64),
        ),
      ).not.toBe(originalHash);

      // 5. Alter actorRole
      expect(
        computeAuditEventHash(
          { ...baseEvent, actorRole: "CLIENT" },
          "0".repeat(64),
        ),
      ).not.toBe(originalHash);

      // 6. Alter ipAddress
      expect(
        computeAuditEventHash(
          { ...baseEvent, ipAddress: "10.0.0.2" },
          "0".repeat(64),
        ),
      ).not.toBe(originalHash);

      // 7. Alter metadataJson
      expect(
        computeAuditEventHash(
          {
            ...baseEvent,
            metadataJson: { deltaPoints: 51, justification: "Urgent fix" },
          },
          "0".repeat(64),
        ),
      ).not.toBe(originalHash);

      // 8. Alter createdAt timestamp
      expect(
        computeAuditEventHash(
          { ...baseEvent, createdAt: "2026-11-14T18:00:00.001Z" },
          "0".repeat(64),
        ),
      ).not.toBe(originalHash);

      // 9. Alter previousHash
      expect(computeAuditEventHash(baseEvent, "1" + "0".repeat(63))).not.toBe(
        originalHash,
      );
    });

    it("handles quotation markdown generator under unfinalized statuses (UNKNOWN, PENDING_REVIEW, DRAFT)", () => {
      const preset = WORKFLOW_PRESETS.ecommerce;
      const baseline = createSowBaselineSnapshot({
        workflowId: preset.workflowSlug,
        nodes: preset.baseNodes,
        edges: preset.baseEdges,
        metrics: calculateComplexityMetrics(
          preset.baseNodes,
          preset.baseEdges,
          preset.quotaLimit,
          preset.baseCost,
        ),
      });
      const co = buildChangeOrderDelta({
        baseline,
        currentNodes: preset.baseNodes,
        currentEdges: preset.baseEdges,
        currentMetrics: calculateComplexityMetrics(
          preset.baseNodes,
          preset.baseEdges,
          preset.quotaLimit,
          preset.baseCost,
        ),
        diff: {
          addedNodeIds: [],
          removedNodeIds: [],
          modifiedNodeIds: [],
          addedEdgeIds: [],
          removedEdgeIds: [],
          modifiedEdgeIds: [],
          deltaNodes: 0,
          deltaEdges: 0,
          deltaPoints: 0,
          deltaCostThb: 0,
          cyclomaticDelta: 0,
          testPathsDelta: 0,
          hasDrift: false,
          removedNodes: [],
          removedEdges: [],
        },
        businessJustification: "No changes.",
      });

      const mdPending = generateChangeOrderQuotationMarkdown(
        preset,
        co,
        baseline,
        {
          status: "PENDING_REVIEW",
        },
      );
      expect(mdPending).toContain("- **Status:** [PENDING_REVIEW]");
      expect(mdPending).toContain(
        "- **Signature:** ___________________________",
      );

      const mdUnknown = generateChangeOrderQuotationMarkdown(
        preset,
        co,
        baseline,
        {
          status: "UNKNOWN_STATUS" as unknown as "DRAFT",
        },
      );
      expect(mdUnknown).toContain("- **Status:** [UNKNOWN_STATUS]");
      expect(mdUnknown).toContain(
        "- **Signature:** ___________________________",
      );
    });
  });
});
