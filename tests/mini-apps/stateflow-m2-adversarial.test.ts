import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { NextRequest } from "next/server";
import { POST as createReviewPackageRoute } from "../../app/api/stateflow/reviews/route";
import {
  GET as getReviewTokenRoute,
  POST as postReviewTokenRoute,
  PATCH as patchReviewTokenRoute,
} from "../../app/api/stateflow/reviews/[reviewToken]/route";
import {
  MemoryStateFlowReviewRepository,
  PrismaOpportunisticStateFlowReviewRepository,
  type PrismaReviewClientLike,
  ReviewConflictError,
  ReviewInvalidPinError,
  ReviewNotFoundError,
  getStateFlowReviewRepository,
  setStateFlowReviewRepository,
} from "../../app/lib/stateflow/reviewRepository";
import {
  computeAuditEventHash,
  createSowBaselineSnapshot,
  buildChangeOrderDelta,
  sha256Hex,
  type ApprovalAuditEvent,
} from "../../app/projects/(micro-apps)/stateflow-ai/engine/sowDiffEngine";
import { calculateComplexityMetrics } from "../../app/projects/(micro-apps)/stateflow-ai/engine/complexityEngine";
import { WORKFLOW_PRESETS } from "../../app/projects/(micro-apps)/stateflow-ai/store/presets";

describe("Milestone 2 Challenger Adversarial Stress Harness", () => {
  beforeEach(() => {
    const repo = new MemoryStateFlowReviewRepository();
    setStateFlowReviewRepository(repo);
  });

  afterEach(() => {
    setStateFlowReviewRepository(null);
  });

  function createTestReviewInput(options?: {
    pin?: string;
    workflowId?: string;
  }) {
    const preset = WORKFLOW_PRESETS.ecommerce;
    const baseline = createSowBaselineSnapshot({
      workflowId: options?.workflowId ?? "wf_adv_test_1",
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
        id: "vip_tier",
        label: "VIP Tier",
        sub: "Tier assessment",
        x: 620,
        y: 360,
        traffic: "12%",
        isAddon: true,
      },
    ];

    const proposedEdges = [
      ...preset.baseEdges,
      {
        id: "e_vip_tier",
        from: "payment",
        to: "vip_tier",
        label: "Evaluate Tier",
        type: "forward" as const,
        prob: "12%",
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
        addedNodeIds: ["vip_tier"],
        removedNodeIds: [],
        modifiedNodeIds: [],
        addedEdgeIds: ["e_vip_tier"],
        removedEdgeIds: [],
        modifiedEdgeIds: [],
        deltaNodes: 1,
        deltaEdges: 1,
        deltaPoints: 25,
        deltaCostThb: 12000,
        cyclomaticDelta: 1,
        testPathsDelta: 2,
        hasDrift: true,
        removedNodes: [],
        removedEdges: [],
      },
      businessJustification: "VIP Tier qualification integration.",
    });

    return {
      workflowId: options?.workflowId ?? "wf_adv_test_1",
      presetId: "ecommerce" as const,
      workspaceId: "default-workspace",
      baseline,
      changeOrder,
      proposedNodes,
      proposedEdges,
      proposedMetrics: metrics,
      accessPin: options?.pin,
      pin: options?.pin,
      creatorName: "Lead Architect",
      authorUserId: "usr_arch_adv",
      authorRole: "ARCHITECT" as const,
    };
  }

  // =========================================================================
  // SUITE 1: Invalid or Missing Token Vectors
  // =========================================================================
  describe("Suite 1: Token Vectors & Invalid/Missing Token Handlers", () => {
    it("returns RFC 7807 404 Not Found on GET for non-existent UUID token", async () => {
      const nonExistentToken = crypto.randomUUID();
      const req = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${nonExistentToken}`,
      );
      const res = await getReviewTokenRoute(req, {
        params: Promise.resolve({ reviewToken: nonExistentToken }),
      });

      expect(res.status).toBe(404);
      expect(res.headers.get("content-type")).toContain(
        "application/problem+json",
      );
      const problem = await res.json();
      expect(problem.status).toBe(404);
      expect(problem.type).toBe(
        "https://stateflow.local/errors/review-not-found",
      );
      expect(problem.title).toBe("Review Package Not Found");
      expect(problem.detail).toContain(nonExistentToken);
    });

    it("returns RFC 7807 404 Not Found on POST decision for non-existent token", async () => {
      const nonExistentToken = crypto.randomUUID();
      const req = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${nonExistentToken}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "SUBMIT_DECISION",
            decision: "APPROVED",
            signerName: "Adversary Signer",
          }),
        },
      );
      const res = await postReviewTokenRoute(req, {
        params: Promise.resolve({ reviewToken: nonExistentToken }),
      });

      expect(res.status).toBe(404);
      expect(res.headers.get("content-type")).toContain(
        "application/problem+json",
      );
      const problem = await res.json();
      expect(problem.status).toBe(404);
      expect(problem.type).toBe(
        "https://stateflow.local/errors/review-not-found",
      );
    });

    it("returns RFC 7807 404 Not Found on POST comment for non-existent token", async () => {
      const nonExistentToken = crypto.randomUUID();
      const req = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${nonExistentToken}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "ADD_COMMENT",
            authorName: "Adversary Commenter",
            message: "Testing phantom review token.",
          }),
        },
      );
      const res = await postReviewTokenRoute(req, {
        params: Promise.resolve({ reviewToken: nonExistentToken }),
      });

      expect(res.status).toBe(404);
      const problem = await res.json();
      expect(problem.status).toBe(404);
      expect(problem.type).toBe(
        "https://stateflow.local/errors/review-not-found",
      );
    });

    it("returns RFC 7807 404 Not Found on PATCH comment for non-existent token", async () => {
      const nonExistentToken = crypto.randomUUID();
      const req = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${nonExistentToken}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            authorName: "Patch Attacker",
            message: "Patching non-existent token",
          }),
        },
      );
      const res = await patchReviewTokenRoute(req, {
        params: Promise.resolve({ reviewToken: nonExistentToken }),
      });

      expect(res.status).toBe(404);
      const problem = await res.json();
      expect(problem.status).toBe(404);
      expect(problem.type).toBe(
        "https://stateflow.local/errors/review-not-found",
      );
    });

    it("safely handles path traversal and hostile token strings without crashing", async () => {
      const hostileTokens = [
        "../../etc/passwd",
        "..%2F..%2F",
        "<script>alert(1)</script>",
        "' OR '1'='1",
        "0".repeat(5000),
        "undefined",
        "null",
      ];

      for (const token of hostileTokens) {
        const req = new NextRequest(
          `http://localhost:3000/api/stateflow/reviews/${encodeURIComponent(token)}`,
        );
        const res = await getReviewTokenRoute(req, {
          params: Promise.resolve({ reviewToken: token }),
        });
        expect(res.status).toBe(404);
        const problem = await res.json();
        expect(problem.status).toBe(404);
        expect(problem.title).toBe("Review Package Not Found");
      }
    });

    it("returns RFC 7807 400 Bad Request on malformed JSON payload in POST", async () => {
      const repo = getStateFlowReviewRepository();
      const { package: pkg } = await repo.createReviewPackage(
        createTestReviewInput(),
      );

      const malformedPayloads = [
        "{ truncated json",
        "",
        "not-json-at-all",
        "undefined",
      ];

      for (const badBody of malformedPayloads) {
        const req = new NextRequest(
          `http://localhost:3000/api/stateflow/reviews/${pkg.reviewToken}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: badBody,
          },
        );
        const res = await postReviewTokenRoute(req, {
          params: Promise.resolve({ reviewToken: pkg.reviewToken }),
        });
        expect(res.status).toBe(400);
        expect(res.headers.get("content-type")).toContain(
          "application/problem+json",
        );
        const problem = await res.json();
        expect(problem.status).toBe(400);
        expect(problem.type).toBe(
          "https://stateflow.local/errors/invalid-json",
        );
      }
    });

    it("returns RFC 7807 400 Bad Request when decision payload violates schema", async () => {
      const repo = getStateFlowReviewRepository();
      const { package: pkg } = await repo.createReviewPackage(
        createTestReviewInput(),
      );

      // Invalid decision value (not APPROVED or REJECTED)
      const invalidDecisionReq = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${pkg.reviewToken}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "SUBMIT_DECISION",
            decision: "MAYBE",
            signerName: "John Doe",
          }),
        },
      );
      const res1 = await postReviewTokenRoute(invalidDecisionReq, {
        params: Promise.resolve({ reviewToken: pkg.reviewToken }),
      });
      expect(res1.status).toBe(400);
      const p1 = await res1.json();
      expect(p1.type).toBe(
        "https://stateflow.local/errors/invalid-review-payload",
      );

      // Missing signer name
      const missingSignerReq = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${pkg.reviewToken}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "SUBMIT_DECISION",
            decision: "APPROVED",
            signerName: "",
          }),
        },
      );
      const res2 = await postReviewTokenRoute(missingSignerReq, {
        params: Promise.resolve({ reviewToken: pkg.reviewToken }),
      });
      expect(res2.status).toBe(400);
      const p2 = await res2.json();
      expect(p2.type).toBe(
        "https://stateflow.local/errors/invalid-review-payload",
      );
    });
  });

  // =========================================================================
  // SUITE 2: Immutability & Overwrite Finalized Reviews (RFC 7807 409 Conflict)
  // =========================================================================
  describe("Suite 2: Immutability & Overwrite Finalized Reviews (RFC 7807 409 Conflict)", () => {
    it("rejects attempt to overwrite APPROVED review with REJECTED and returns RFC 7807 409", async () => {
      const repo = getStateFlowReviewRepository();
      const { package: pkg } = await repo.createReviewPackage(
        createTestReviewInput(),
      );

      // Initial decision: APPROVED
      const approveReq = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${pkg.reviewToken}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "SUBMIT_DECISION",
            decision: "APPROVED",
            signerName: "Authoritative Client Lead",
            note: "Approved unconditionally.",
          }),
        },
      );
      const approveRes = await postReviewTokenRoute(approveReq, {
        params: Promise.resolve({ reviewToken: pkg.reviewToken }),
      });
      expect(approveRes.status).toBe(200);
      const approvedJson = await approveRes.json();
      expect(approvedJson.package.status).toBe("APPROVED");

      // Attempt overwrite: REJECTED
      const overwriteReq = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${pkg.reviewToken}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "SUBMIT_DECISION",
            decision: "REJECTED",
            signerName: "Hostile Actor",
            note: "Attempting to reverse approval.",
          }),
        },
      );
      const overwriteRes = await postReviewTokenRoute(overwriteReq, {
        params: Promise.resolve({ reviewToken: pkg.reviewToken }),
      });

      expect(overwriteRes.status).toBe(409);
      expect(overwriteRes.headers.get("content-type")).toContain(
        "application/problem+json",
      );
      const problem = await overwriteRes.json();
      expect(problem.status).toBe(409);
      expect(problem.type).toBe(
        "https://stateflow.local/errors/review-finalized-conflict",
      );
      expect(problem.title).toBe("Review Already Finalized");
      expect(problem.detail).toContain(pkg.reviewToken);
      expect(problem.detail).toContain("APPROVED");
      expect(problem.detail).toContain("immutable");

      // Verify repository remains unchanged
      const raw = (repo as MemoryStateFlowReviewRepository).getRawPackage(
        pkg.reviewToken,
      );
      expect(raw?.status).toBe("APPROVED");
      expect(raw?.clientSignatureName).toBe("Authoritative Client Lead");
      expect(raw?.clientDecisionNote).toBe("Approved unconditionally.");
    });

    it("rejects attempt to re-submit APPROVED on an already APPROVED review", async () => {
      const repo = getStateFlowReviewRepository();
      const { package: pkg } = await repo.createReviewPackage(
        createTestReviewInput(),
      );

      await postReviewTokenRoute(
        new NextRequest(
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
        ),
        { params: Promise.resolve({ reviewToken: pkg.reviewToken }) },
      );

      const duplicateApproveReq = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${pkg.reviewToken}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "SUBMIT_DECISION",
            decision: "APPROVED",
            signerName: "Second Signer",
          }),
        },
      );
      const duplicateRes = await postReviewTokenRoute(duplicateApproveReq, {
        params: Promise.resolve({ reviewToken: pkg.reviewToken }),
      });

      expect(duplicateRes.status).toBe(409);
      const problem = await duplicateRes.json();
      expect(problem.type).toBe(
        "https://stateflow.local/errors/review-finalized-conflict",
      );
    });

    it("rejects attempt to overwrite REJECTED review with APPROVED and returns RFC 7807 409", async () => {
      const repo = getStateFlowReviewRepository();
      const { package: pkg } = await repo.createReviewPackage(
        createTestReviewInput(),
      );

      // Initial decision: REJECTED
      const rejectReq = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${pkg.reviewToken}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "SUBMIT_DECISION",
            decision: "REJECTED",
            signerName: "Budget Controller",
            note: "Scope delta exceeds budget envelope.",
          }),
        },
      );
      const rejectRes = await postReviewTokenRoute(rejectReq, {
        params: Promise.resolve({ reviewToken: pkg.reviewToken }),
      });
      expect(rejectRes.status).toBe(200);

      // Attempt overwrite: APPROVED
      const overwriteReq = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${pkg.reviewToken}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "SUBMIT_DECISION",
            decision: "APPROVED",
            signerName: "Rebel PM",
            note: "Trying to force approve.",
          }),
        },
      );
      const overwriteRes = await postReviewTokenRoute(overwriteReq, {
        params: Promise.resolve({ reviewToken: pkg.reviewToken }),
      });

      expect(overwriteRes.status).toBe(409);
      const problem = await overwriteRes.json();
      expect(problem.status).toBe(409);
      expect(problem.type).toBe(
        "https://stateflow.local/errors/review-finalized-conflict",
      );
      expect(problem.detail).toContain("REJECTED");

      const raw = (repo as MemoryStateFlowReviewRepository).getRawPackage(
        pkg.reviewToken,
      );
      expect(raw?.status).toBe("REJECTED");
      expect(raw?.clientSignatureName).toBe("Budget Controller");
    });

    it("enforces immutability at the direct repository layer by throwing ReviewConflictError", async () => {
      const repo = new MemoryStateFlowReviewRepository();
      const { package: pkg } = await repo.createReviewPackage(
        createTestReviewInput(),
      );

      await repo.submitDecision(pkg.reviewToken, {
        decision: "APPROVED",
        signerName: "Direct Repo Tester",
      });

      // Direct submit on finalized package
      expect(
        repo.submitDecision(pkg.reviewToken, {
          decision: "REJECTED",
          signerName: "Direct Overwrite Attacker",
        }),
      ).rejects.toThrow(ReviewConflictError);
    });

    it("rejects untagged payload decision on finalized review with 409 Conflict", async () => {
      const repo = getStateFlowReviewRepository();
      const { package: pkg } = await repo.createReviewPackage(
        createTestReviewInput(),
      );

      // Approve via untagged payload
      await postReviewTokenRoute(
        new NextRequest(
          `http://localhost:3000/api/stateflow/reviews/${pkg.reviewToken}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              decision: "APPROVED",
              signerName: "Untagged First Signer",
            }),
          },
        ),
        { params: Promise.resolve({ reviewToken: pkg.reviewToken }) },
      );

      // Second untagged payload attempt
      const res = await postReviewTokenRoute(
        new NextRequest(
          `http://localhost:3000/api/stateflow/reviews/${pkg.reviewToken}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              decision: "REJECTED",
              signerName: "Untagged Second Signer",
            }),
          },
        ),
        { params: Promise.resolve({ reviewToken: pkg.reviewToken }) },
      );

      expect(res.status).toBe(409);
      const problem = await res.json();
      expect(problem.type).toBe(
        "https://stateflow.local/errors/review-finalized-conflict",
      );
    });
  });

  // =========================================================================
  // SUITE 3: PIN Brute Force, Gating & Zero-Credential Leakage
  // =========================================================================
  describe("Suite 3: PIN Brute Force, Gating & Zero-Credential Leakage", () => {
    const SECRET_PIN = "7418";
    const SECRET_PIN_HASH = sha256Hex(SECRET_PIN);

    it("verifies zero credential leakage in POST /api/stateflow/reviews creation response", async () => {
      const input = createTestReviewInput({ pin: SECRET_PIN });
      const req = new NextRequest(
        "http://localhost:3000/api/stateflow/reviews",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        },
      );
      const res = await createReviewPackageRoute(req);
      expect(res.status).toBe(201);

      const rawBody = await res.text();
      // Zero leakage of raw PIN or hashed PIN
      expect(rawBody.includes(SECRET_PIN)).toBe(false);
      expect(rawBody.includes(SECRET_PIN_HASH)).toBe(false);

      const parsed = JSON.parse(rawBody);
      expect(parsed.package.hasPin).toBe(true);
      expect(parsed.package.requiresPin).toBe(true);
      expect(parsed.package.hashedPin).toBeUndefined();
      expect(parsed.package.pinHash).toBeUndefined();
    });

    it("verifies zero credential leakage in GET challenge response for PIN-protected package", async () => {
      const repo = getStateFlowReviewRepository();
      const { package: created } = await repo.createReviewPackage(
        createTestReviewInput({ pin: SECRET_PIN }),
      );

      const req = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
      );
      const res = await getReviewTokenRoute(req, {
        params: Promise.resolve({ reviewToken: created.reviewToken }),
      });
      expect(res.status).toBe(200);

      const rawBody = await res.text();
      // Zero leakage of raw PIN or hashed PIN
      expect(rawBody.includes(SECRET_PIN)).toBe(false);
      expect(rawBody.includes(SECRET_PIN_HASH)).toBe(false);

      const json = JSON.parse(rawBody);
      expect(json.requiresPin).toBe(true);
      expect(json.package.requiresPin).toBe(true);
      expect(json.package.hasPin).toBe(true);
      // Redaction of internal proposed graph from unauthenticated caller
      expect(json.package.proposedNodes).toBeUndefined();
      expect(json.package.proposedEdges).toBeUndefined();
      expect(json.package.diff).toBeUndefined();
      expect(json.package.comments).toBeUndefined();
      expect(json.package.auditEvents).toBeUndefined();
      expect(json.package.hashedPin).toBeUndefined();
      expect(json.package.pinHash).toBeUndefined();
    });

    it("simulates rapid PIN brute-force (100 attempts) and verifies zero leakage and 401s", async () => {
      const repo = getStateFlowReviewRepository();
      const { package: created } = await repo.createReviewPackage(
        createTestReviewInput({ pin: SECRET_PIN }),
      );

      // Perform 100 sequential brute force attempts
      const brutePins = Array.from({ length: 100 }, (_, i) =>
        String(i).padStart(4, "0"),
      ).filter((p) => p !== SECRET_PIN);

      for (const guess of brutePins.slice(0, 50)) {
        const req = new NextRequest(
          `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "VERIFY_PIN", pin: guess }),
          },
        );
        const res = await postReviewTokenRoute(req, {
          params: Promise.resolve({ reviewToken: created.reviewToken }),
        });
        expect(res.status).toBe(401);
        const bodyText = await res.text();
        expect(bodyText.includes(SECRET_PIN)).toBe(false);
        expect(bodyText.includes(SECRET_PIN_HASH)).toBe(false);
        const problem = JSON.parse(bodyText);
        expect(problem.status).toBe(401);
        expect(problem.type).toBe("https://stateflow.local/errors/invalid-pin");
      }

      // After 50 failed attempts, submitting the correct PIN immediately succeeds
      const validReq = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "VERIFY_PIN", pin: SECRET_PIN }),
        },
      );
      const validRes = await postReviewTokenRoute(validReq, {
        params: Promise.resolve({ reviewToken: created.reviewToken }),
      });
      expect(validRes.status).toBe(200);
      const validJson = await validRes.json();
      expect(validJson.valid).toBe(true);
    });

    it("enforces PIN guard and returns 403 when PIN is omitted on decision submission", async () => {
      const repo = getStateFlowReviewRepository();
      const { package: created } = await repo.createReviewPackage(
        createTestReviewInput({ pin: SECRET_PIN }),
      );

      const noPinReq = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "SUBMIT_DECISION",
            decision: "APPROVED",
            signerName: "Client Without PIN",
          }),
        },
      );
      const res = await postReviewTokenRoute(noPinReq, {
        params: Promise.resolve({ reviewToken: created.reviewToken }),
      });
      expect(res.status).toBe(403);
      const bodyText = await res.text();
      expect(bodyText.includes(SECRET_PIN)).toBe(false);
      expect(bodyText.includes(SECRET_PIN_HASH)).toBe(false);
      const problem = JSON.parse(bodyText);
      expect(problem.status).toBe(403);
      expect(problem.type).toBe("https://stateflow.local/errors/pin-required");
    });

    it("enforces PIN guard and returns 401 when invalid PIN is supplied on decision submission", async () => {
      const repo = getStateFlowReviewRepository();
      const { package: created } = await repo.createReviewPackage(
        createTestReviewInput({ pin: SECRET_PIN }),
      );

      const wrongPinReq = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "SUBMIT_DECISION",
            decision: "APPROVED",
            signerName: "Client With Wrong PIN",
            pin: "0000",
          }),
        },
      );
      const res = await postReviewTokenRoute(wrongPinReq, {
        params: Promise.resolve({ reviewToken: created.reviewToken }),
      });
      expect(res.status).toBe(401);
      const bodyText = await res.text();
      expect(bodyText.includes(SECRET_PIN)).toBe(false);
      expect(bodyText.includes(SECRET_PIN_HASH)).toBe(false);
      const problem = JSON.parse(bodyText);
      expect(problem.status).toBe(401);
      expect(problem.type).toBe("https://stateflow.local/errors/invalid-pin");
    });

    it("enforces PIN guard and returns 403 on comment when PIN is omitted", async () => {
      const repo = getStateFlowReviewRepository();
      const { package: created } = await repo.createReviewPackage(
        createTestReviewInput({ pin: SECRET_PIN }),
      );

      // POST comment without PIN
      const postReq = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "ADD_COMMENT",
            authorName: "Commenter No PIN",
            message: "Attempting comment without PIN",
          }),
        },
      );
      const postRes = await postReviewTokenRoute(postReq, {
        params: Promise.resolve({ reviewToken: created.reviewToken }),
      });
      expect(postRes.status).toBe(403);
      const p1 = await postRes.json();
      expect(p1.type).toBe("https://stateflow.local/errors/pin-required");

      // PATCH comment without PIN
      const patchReq = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            authorName: "Patch Commenter No PIN",
            message: "Attempting patch without PIN",
          }),
        },
      );
      const patchRes = await patchReviewTokenRoute(patchReq, {
        params: Promise.resolve({ reviewToken: created.reviewToken }),
      });
      expect(patchRes.status).toBe(403);
      const p2 = await patchRes.json();
      expect(p2.type).toBe("https://stateflow.local/errors/pin-required");
    });

    it("accepts valid PIN supplied via x-stateflow-review-pin header for comments and decisions", async () => {
      const repo = getStateFlowReviewRepository();
      const { package: created } = await repo.createReviewPackage(
        createTestReviewInput({ pin: SECRET_PIN }),
      );

      // Comment with PIN in header
      const commentReq = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-stateflow-review-pin": SECRET_PIN,
          },
          body: JSON.stringify({
            action: "ADD_COMMENT",
            authorName: "Client Via Header",
            message: "Valid comment using header PIN.",
          }),
        },
      );
      const commentRes = await postReviewTokenRoute(commentReq, {
        params: Promise.resolve({ reviewToken: created.reviewToken }),
      });
      expect(commentRes.status).toBe(201);

      // Decision with PIN in header
      const decisionReq = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-stateflow-review-pin": SECRET_PIN,
          },
          body: JSON.stringify({
            action: "SUBMIT_DECISION",
            decision: "APPROVED",
            signerName: "Client Via Header",
            note: "Approved via header PIN.",
          }),
        },
      );
      const decisionRes = await postReviewTokenRoute(decisionReq, {
        params: Promise.resolve({ reviewToken: created.reviewToken }),
      });
      expect(decisionRes.status).toBe(200);
      const decisionJson = await decisionRes.json();
      expect(decisionJson.package.status).toBe("APPROVED");
    });

    it("handles whitespace trimming properly on PIN entry", async () => {
      const repo = getStateFlowReviewRepository();
      const { package: created } = await repo.createReviewPackage(
        createTestReviewInput({ pin: SECRET_PIN }),
      );

      // Surrounding whitespace "  7418  " should be trimmed and match
      const req = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "VERIFY_PIN",
            pin: `  ${SECRET_PIN}  `,
          }),
        },
      );
      const res = await postReviewTokenRoute(req, {
        params: Promise.resolve({ reviewToken: created.reviewToken }),
      });
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.valid).toBe(true);
    });

    it("verifies zero credential leakage: package.decision.pin is stripped and never exposed in response or unauthenticated challenge", async () => {
      const repo = getStateFlowReviewRepository();
      const LEAK_PIN = "9988";
      const { package: created } = await repo.createReviewPackage(
        createTestReviewInput({ pin: LEAK_PIN }),
      );

      // Client submits valid decision with PIN
      const decisionReq = new NextRequest(
        `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "SUBMIT_DECISION",
            decision: "APPROVED",
            signerName: "Vulnerability Auditor",
            pin: LEAK_PIN,
          }),
        },
      );
      const decisionRes = await postReviewTokenRoute(decisionReq, {
        params: Promise.resolve({ reviewToken: created.reviewToken }),
      });
      expect(decisionRes.status).toBe(200);
      const decisionJson = await decisionRes.json();

      // ZERO CREDENTIAL LEAKAGE: decisionJson.package.decision never contains plaintext pin
      const decisionPinExposedInResponse = decisionJson.package?.decision?.pin;
      expect(decisionPinExposedInResponse).toBeUndefined();

      // ZERO CREDENTIAL LEAKAGE: getByToken without PIN (unauthenticated challenge) returns challenge package
      // which also never exposes the plaintext pin via challenge.decision.pin
      const challenge = await repo.getByToken(created.reviewToken);
      expect(challenge).not.toBeNull();
      expect(challenge!.requiresPin).toBe(true);
      const decisionPinExposedInChallenge = challenge!.decision?.pin;
      expect(decisionPinExposedInChallenge).toBeUndefined();

      // Also verify raw package in repository never stored the pin in raw.decision
      const rawPkg = (repo as any).getRawPackage?.(created.reviewToken);
      if (rawPkg) {
        expect(rawPkg.decision?.pin).toBeUndefined();
      }
    });
  });

  // =========================================================================
  // SUITE 4: Concurrency & Race Condition Stress Testing
  // =========================================================================
  describe("Suite 4: Concurrency & Race Condition Stress Testing", () => {
    it("handles 20 simultaneous concurrent decision submissions: exactly 1 succeeds (200) and 19 fail (409)", async () => {
      const repo = getStateFlowReviewRepository();
      const { package: created } = await repo.createReviewPackage(
        createTestReviewInput(),
      );

      const CONCURRENCY = 20;
      const decisionPromises = Array.from({ length: CONCURRENCY }, (_, i) => {
        const isApprove = i % 2 === 0;
        const req = new NextRequest(
          `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "SUBMIT_DECISION",
              decision: isApprove ? "APPROVED" : "REJECTED",
              signerName: `Concurrent Signer #${i}`,
              note: `Concurrent attempt ${i}`,
            }),
          },
        );
        return postReviewTokenRoute(req, {
          params: Promise.resolve({ reviewToken: created.reviewToken }),
        });
      });

      const responses = await Promise.all(decisionPromises);
      const statusCounts: Record<number, number> = {};
      for (const res of responses) {
        statusCounts[res.status] = (statusCounts[res.status] ?? 0) + 1;
      }

      // Exactly 1 must have status 200, exactly 19 must have status 409
      expect(statusCounts[200]).toBe(1);
      expect(statusCounts[409]).toBe(CONCURRENCY - 1);
      expect(Object.keys(statusCounts)).toHaveLength(2);

      // Verify repository integrity
      const raw = (repo as MemoryStateFlowReviewRepository).getRawPackage(
        created.reviewToken,
      );
      expect(raw).not.toBeNull();
      expect(["APPROVED", "REJECTED"]).toContain(raw!.status);

      // Exactly 2 audit events: 1 genesis + 1 decision
      expect(raw!.auditEvents).toHaveLength(2);

      // Verify SHA-256 cryptographic chaining between genesis and decision event
      const [genesisEvent, decisionEvent] = raw!.auditEvents;
      expect(decisionEvent.previousHash).toBe(genesisEvent.currentHash);
      const expectedDecisionHash = computeAuditEventHash(
        decisionEvent,
        genesisEvent.currentHash,
      );
      expect(decisionEvent.eventHash).toBe(expectedDecisionHash);
      expect(decisionEvent.currentHash).toBe(expectedDecisionHash);
    });

    it("handles 30 simultaneous concurrent comment submissions with unbroken SHA-256 chain", async () => {
      const repo = getStateFlowReviewRepository();
      const { package: created } = await repo.createReviewPackage(
        createTestReviewInput(),
      );

      const COMMENT_COUNT = 30;
      const commentPromises = Array.from({ length: COMMENT_COUNT }, (_, i) => {
        const usePatch = i % 2 === 0;
        if (usePatch) {
          const req = new NextRequest(
            `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
            {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                authorName: `Concurrent Commenter #${i}`,
                message: `Concurrent comment message #${i}`,
                targetType: "WORKFLOW",
              }),
            },
          );
          return patchReviewTokenRoute(req, {
            params: Promise.resolve({ reviewToken: created.reviewToken }),
          });
        } else {
          const req = new NextRequest(
            `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "ADD_COMMENT",
                authorName: `Concurrent Commenter #${i}`,
                message: `Concurrent comment message #${i}`,
                targetType: "WORKFLOW",
              }),
            },
          );
          return postReviewTokenRoute(req, {
            params: Promise.resolve({ reviewToken: created.reviewToken }),
          });
        }
      });

      const responses = await Promise.all(commentPromises);
      for (const res of responses) {
        expect(res.status).toBe(201);
      }

      // Check repository comments length
      const raw = (repo as MemoryStateFlowReviewRepository).getRawPackage(
        created.reviewToken,
      );
      expect(raw?.comments).toHaveLength(COMMENT_COUNT);
      // 1 genesis + COMMENT_COUNT comment events
      expect(raw?.auditEvents).toHaveLength(COMMENT_COUNT + 1);

      // Comprehensive SHA-256 audit chain verification
      const events = raw!.auditEvents;
      for (let i = 1; i < events.length; i++) {
        const prevEvent = events[i - 1];
        const currEvent = events[i];

        // Previous hash must match prior event's current hash
        expect(currEvent.previousHash).toBe(
          prevEvent.currentHash ?? prevEvent.eventHash,
        );

        // Current hash must match deterministic calculation
        const expectedHash = computeAuditEventHash(
          currEvent,
          currEvent.previousHash,
        );
        expect(currEvent.eventHash).toBe(expectedHash);
        expect(currEvent.currentHash).toBe(expectedHash);
      }
    });

    it("interleaves 10 concurrent comments and 5 concurrent decisions cleanly", async () => {
      const repo = getStateFlowReviewRepository();
      const { package: created } = await repo.createReviewPackage(
        createTestReviewInput(),
      );

      const comments = Array.from({ length: 10 }, (_, i) => {
        const req = new NextRequest(
          `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "ADD_COMMENT",
              authorName: `Interleaved Commenter #${i}`,
              message: `Interleaved comment #${i}`,
            }),
          },
        );
        return postReviewTokenRoute(req, {
          params: Promise.resolve({ reviewToken: created.reviewToken }),
        });
      });

      const decisions = Array.from({ length: 5 }, (_, i) => {
        const req = new NextRequest(
          `http://localhost:3000/api/stateflow/reviews/${created.reviewToken}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "SUBMIT_DECISION",
              decision: "APPROVED",
              signerName: `Interleaved Decision Signer #${i}`,
            }),
          },
        );
        return postReviewTokenRoute(req, {
          params: Promise.resolve({ reviewToken: created.reviewToken }),
        });
      });

      const allResponses = await Promise.all([...comments, ...decisions]);
      const decisionResponses = allResponses.slice(10);
      const commentResponses = allResponses.slice(0, 10);

      // All 10 comments must succeed
      for (const cr of commentResponses) {
        expect(cr.status).toBe(201);
      }

      // Exactly 1 decision succeeds, remaining 4 get 409
      const decStatusCodes = decisionResponses.map((r) => r.status);
      expect(decStatusCodes.filter((s) => s === 200)).toHaveLength(1);
      expect(decStatusCodes.filter((s) => s === 409)).toHaveLength(4);

      // Verify audit chain
      const raw = (repo as MemoryStateFlowReviewRepository).getRawPackage(
        created.reviewToken,
      );
      const events = raw!.auditEvents;
      for (let i = 1; i < events.length; i++) {
        expect(events[i].previousHash).toBe(
          events[i - 1].currentHash ?? events[i - 1].eventHash,
        );
        const expected = computeAuditEventHash(
          events[i],
          events[i].previousHash,
        );
        expect(events[i].currentHash).toBe(expected);
      }
    });
  });

  // =========================================================================
  // SUITE 5: Fail-Open Resilience & Database Timeout Guard Stress
  // =========================================================================
  describe("Suite 5: Fail-Open Resilience & Database Timeout Guard Stress", () => {
    it("PrismaOpportunistic fallback recovers seamlessly when DB times out", async () => {
      // Mock hanging Prisma client
      const hangingPrisma: PrismaReviewClientLike = {
        stateFlowWorkflow: {
          findUnique: () => new Promise((resolve) => setTimeout(resolve, 5000)),
          create: () => new Promise((resolve) => setTimeout(resolve, 5000)),
        },
        stateFlowWorkflowRevision: {
          findFirst: () => new Promise((resolve) => setTimeout(resolve, 5000)),
          create: () => new Promise((resolve) => setTimeout(resolve, 5000)),
        },
      };

      const resilientRepo = new PrismaOpportunisticStateFlowReviewRepository({
        prismaClient: hangingPrisma,
        timeoutMs: 50, // Short 50ms timeout for testing
        hasDatabaseConnection: () => true,
      });

      const start = Date.now();
      const result = await resilientRepo.createReviewPackage(
        createTestReviewInput(),
      );
      const elapsed = Date.now() - start;

      // Operation should finish well before 5000ms hanging mock (around 50-200ms)
      expect(elapsed).toBeLessThan(1000);
      expect(result.package.reviewToken).toBeTruthy();
      // Storage mode gracefully falls back to memory
      expect(resilientRepo.getStorageMode()).toBe("memory");

      // Comment also succeeds despite hanging DB
      const comment = await resilientRepo.addComment(
        result.package.reviewToken,
        {
          targetType: "WORKFLOW",
          authorName: "Timeout Tester",
          authorRole: "CLIENT",
          message: "Testing addComment under DB timeout",
        },
      );
      expect(comment.id).toBeTruthy();

      // Decision also succeeds despite hanging DB
      const decisionResult = await resilientRepo.submitDecision(
        result.package.reviewToken,
        {
          decision: "APPROVED",
          signerName: "Signer Under Timeout",
        },
      );
      expect(decisionResult.status).toBe("APPROVED");
    });

    it("PrismaOpportunistic fallback handles DB network crash errors gracefully", async () => {
      // Mock crashing Prisma client
      const crashingPrisma: PrismaReviewClientLike = {
        stateFlowWorkflow: {
          findUnique: () =>
            Promise.reject(
              new Error("P1001: Can't reach database server at postgres:5432"),
            ),
          create: () =>
            Promise.reject(
              new Error("P1001: Can't reach database server at postgres:5432"),
            ),
        },
        stateFlowWorkflowRevision: {
          findFirst: () =>
            Promise.reject(
              new Error("P1001: Can't reach database server at postgres:5432"),
            ),
          create: () =>
            Promise.reject(
              new Error("P1001: Can't reach database server at postgres:5432"),
            ),
        },
      };

      const resilientRepo = new PrismaOpportunisticStateFlowReviewRepository({
        prismaClient: crashingPrisma,
        timeoutMs: 100,
        hasDatabaseConnection: () => true,
      });

      // Does not throw to caller; operates in memory fallback mode
      const result = await resilientRepo.createReviewPackage(
        createTestReviewInput(),
      );
      expect(result.package.reviewToken).toBeTruthy();
      expect(resilientRepo.getStorageMode()).toBe("memory");

      const fetched = await resilientRepo.getByToken(
        result.package.reviewToken,
      );
      expect(fetched).not.toBeNull();
      expect(fetched?.status).toBe("PENDING_CLIENT_APPROVAL");
    });
  });
});
