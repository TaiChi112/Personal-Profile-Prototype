import { describe, expect, it } from "bun:test";
import crypto from "node:crypto";
import {
  ApprovalAuditEventSchema,
  canonicalizeJson,
  computeAuditEventHash,
  sha256Hex,
} from "../../app/projects/(micro-apps)/stateflow-ai/engine/sowDiffEngine";

describe("Adversarial Stress Test: Cryptographic Engine & Hash Chaining", () => {
  describe("Oracle Equivalence: sha256Hex vs node:crypto", () => {
    it("matches NIST standard test vectors exactly", () => {
      // Vector 1: Empty string
      expect(sha256Hex("")).toBe(
        "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      );

      // Vector 2: 'a'
      expect(sha256Hex("a")).toBe(
        "ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb",
      );

      // Vector 3: 'abc'
      expect(sha256Hex("abc")).toBe(
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
      );

      // Vector 4: 56-byte string (edge case for 1 vs 2 block padding)
      const vec56 = "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq";
      expect(sha256Hex(vec56)).toBe(
        "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1",
      );
    });

    it("matches node:crypto for all boundary lengths from 0 to 200 bytes", () => {
      const chars =
        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
      let accum = "";
      for (let len = 0; len <= 200; len++) {
        const expected = crypto
          .createHash("sha256")
          .update(accum, "utf8")
          .digest("hex");
        const actual = sha256Hex(accum);
        expect(actual).toBe(expected);
        accum += chars[len % chars.length];
      }
    });

    it("matches node:crypto for block boundary lengths (55, 56, 63, 64, 65, 119, 120, 127, 128, 129)", () => {
      const boundaryLengths = [
        54, 55, 56, 57, 63, 64, 65, 119, 120, 127, 128, 129, 255, 256, 511, 512,
      ];
      for (const len of boundaryLengths) {
        const testStr = "x".repeat(len);
        const expected = crypto
          .createHash("sha256")
          .update(testStr, "utf8")
          .digest("hex");
        const actual = sha256Hex(testStr);
        expect(actual).toBe(expected);
      }
    });

    it("matches node:crypto for large strings (100KB, 500KB, 1MB)", () => {
      const sizes = [100 * 1024, 500 * 1024, 1024 * 1024];
      for (const size of sizes) {
        const largeStr = "A".repeat(size);
        const expected = crypto
          .createHash("sha256")
          .update(largeStr, "utf8")
          .digest("hex");
        const actual = sha256Hex(largeStr);
        expect(actual).toBe(expected);
      }
    });

    it("matches node:crypto for complex Unicode, Thai characters, CJK, and symbols", () => {
      const unicodeCases = [
        "ข้อความภาษาไทย สำหรับทดสอบระบบ StateFlow AI ความถูกต้องของระบบแฮช",
        "กรุงเทพมหานคร อมรรัตนโกสินทร์ มหินทรายุธยา มหาดิลกภพ นพรัตนราชธานีบูรีรมย์",
        "你好世界，测试SHA-256纯TypeScript加密实现的跨平台一致性",
        "こんにちは世界！ステートフローAIの暗号化検証テスト",
        "Special symbols: !@#$%^&*()_+-=[]{}|;':\",./<>?`~",
        "Math: ∀x ∈ ℝ, ∃y : y > x ∧ ∑(i=1..n) i = n(n+1)/2",
        "Mixed: ภาษาไทย + English + 中文 + 日本語 + 1234567890",
        "Whitespace: \t\n\r\v\f and spaces   end",
      ];

      for (const text of unicodeCases) {
        const expected = crypto
          .createHash("sha256")
          .update(text, "utf8")
          .digest("hex");
        const actual = sha256Hex(text);
        expect(actual).toBe(expected);
      }
    });
  });

  describe("Adversarial JSON Canonicalization & Key Permutation", () => {
    it("ensures key order independence for shallow and deeply nested objects", () => {
      const obj1 = {
        deltaCostThb: 15000,
        changeOrderNumber: "CO-0001",
        approvedBy: "client_user_01",
        metadata: {
          releaseCycle: "Q4-2026",
          priority: "HIGH",
          tags: ["security", "billing", "audit"],
          config: {
            retries: 3,
            timeoutMs: 5000,
            debug: false,
          },
        },
      };

      const obj2 = {
        metadata: {
          config: {
            debug: false,
            timeoutMs: 5000,
            retries: 3,
          },
          tags: ["security", "billing", "audit"],
          priority: "HIGH",
          releaseCycle: "Q4-2026",
        },
        approvedBy: "client_user_01",
        changeOrderNumber: "CO-0001",
        deltaCostThb: 15000,
      };

      const canonical1 = JSON.stringify(canonicalizeJson(obj1));
      const canonical2 = JSON.stringify(canonicalizeJson(obj2));

      expect(canonical1).toBe(canonical2);
      expect(sha256Hex(canonical1)).toBe(sha256Hex(canonical2));
    });

    it("verifies all permutations of 4 keys produce identical canonical JSON and hash", () => {
      const keys = ["alpha", "beta", "gamma", "delta"];
      const values = [1, 2, 3, 4];

      function permute<T>(arr: T[]): T[][] {
        if (arr.length <= 1) return [arr];
        const result: T[][] = [];
        for (let i = 0; i < arr.length; i++) {
          const current = arr[i];
          const remaining = arr.slice(0, i).concat(arr.slice(i + 1));
          const subPerms = permute(remaining);
          for (const sub of subPerms) {
            result.push([current, ...sub]);
          }
        }
        return result;
      }

      const keyPermutations = permute(keys);
      expect(keyPermutations.length).toBe(24);

      let canonicalBaseline: string | null = null;
      let hashBaseline: string | null = null;

      for (const p of keyPermutations) {
        const obj: Record<string, number> = {};
        for (const k of p) {
          const idx = keys.indexOf(k);
          obj[k] = values[idx];
        }

        const canonical = JSON.stringify(canonicalizeJson(obj));
        const hash = sha256Hex(canonical);

        if (!canonicalBaseline) {
          canonicalBaseline = canonical;
          hashBaseline = hash;
        } else {
          expect(canonical).toBe(canonicalBaseline);
          expect(hash).toBe(hashBaseline!);
        }
      }
    });

    it("verifies numerical/integer keys and mixed string keys", () => {
      const obj1 = {
        "10": "ten",
        "2": "two",
        "1": "one",
        zebra: true,
        apple: false,
      };
      const obj2 = {
        apple: false,
        zebra: true,
        "1": "one",
        "10": "ten",
        "2": "two",
      };

      const c1 = JSON.stringify(canonicalizeJson(obj1));
      const c2 = JSON.stringify(canonicalizeJson(obj2));

      expect(c1).toBe(c2);
      expect(sha256Hex(c1)).toBe(sha256Hex(c2));
    });

    it("handles arrays containing nested objects with permuted keys", () => {
      const arr1 = [
        { z: 1, a: 2 },
        { y: 3, b: 4 },
      ];
      const arr2 = [
        { a: 2, z: 1 },
        { b: 4, y: 3 },
      ];

      const c1 = JSON.stringify(canonicalizeJson(arr1));
      const c2 = JSON.stringify(canonicalizeJson(arr2));

      expect(c1).toBe(c2);
      expect(sha256Hex(c1)).toBe(sha256Hex(c2));
    });
  });

  describe("computeAuditEventHash: Tamper Detection & Avalanche Effect", () => {
    const baseEvent = {
      id: "evt_base_001",
      workflowId: "ecommerce",
      workspaceId: "default-workspace",
      eventType: "CHANGE_ORDER_APPROVED" as const,
      actorUserId: "usr_client_007",
      actorRole: "CLIENT" as const,
      ipAddress: "192.168.1.100",
      userAgent: "StateFlowPortal/1.0",
      metadataJson: {
        changeOrderNumber: "CO-0001",
        deltaCostThb: 25000,
        approvedScope: ["checkout", "payment"],
      },
      createdAt: "2026-11-14T17:30:00.000Z",
    };

    const basePreviousHash = "0".repeat(64);
    const baseHash = computeAuditEventHash(baseEvent, basePreviousHash);

    it("produces deterministic 64-char lowercase hex string", () => {
      expect(baseHash).toMatch(/^[0-9a-f]{64}$/);
      expect(computeAuditEventHash(baseEvent, basePreviousHash)).toBe(baseHash);
    });

    it("detects single property tampering across every single field", () => {
      // 1. id alteration
      expect(
        computeAuditEventHash(
          { ...baseEvent, id: "evt_base_002" },
          basePreviousHash,
        ),
      ).not.toBe(baseHash);

      // 2. workflowId alteration
      expect(
        computeAuditEventHash(
          { ...baseEvent, workflowId: "fintech" },
          basePreviousHash,
        ),
      ).not.toBe(baseHash);

      // 3. workspaceId alteration
      expect(
        computeAuditEventHash(
          { ...baseEvent, workspaceId: "workspace_other" },
          basePreviousHash,
        ),
      ).not.toBe(baseHash);

      // 4. eventType alteration
      expect(
        computeAuditEventHash(
          { ...baseEvent, eventType: "CHANGE_ORDER_REJECTED" as const },
          basePreviousHash,
        ),
      ).not.toBe(baseHash);

      // 5. actorUserId alteration
      expect(
        computeAuditEventHash(
          { ...baseEvent, actorUserId: "usr_client_008" },
          basePreviousHash,
        ),
      ).not.toBe(baseHash);

      // 6. actorRole alteration
      expect(
        computeAuditEventHash(
          { ...baseEvent, actorRole: "ARCHITECT" as const },
          basePreviousHash,
        ),
      ).not.toBe(baseHash);

      // 7. ipAddress alteration
      expect(
        computeAuditEventHash(
          { ...baseEvent, ipAddress: "192.168.1.101" },
          basePreviousHash,
        ),
      ).not.toBe(baseHash);

      // 8. userAgent alteration
      expect(
        computeAuditEventHash(
          { ...baseEvent, userAgent: "StateFlowPortal/2.0" },
          basePreviousHash,
        ),
      ).not.toBe(baseHash);

      // 9. metadataJson value alteration
      expect(
        computeAuditEventHash(
          {
            ...baseEvent,
            metadataJson: { ...baseEvent.metadataJson, deltaCostThb: 25001 },
          },
          basePreviousHash,
        ),
      ).not.toBe(baseHash);

      // 10. metadataJson key addition
      expect(
        computeAuditEventHash(
          {
            ...baseEvent,
            metadataJson: { ...baseEvent.metadataJson, extraField: "tamper" },
          },
          basePreviousHash,
        ),
      ).not.toBe(baseHash);

      // 11. createdAt alteration (1 second difference)
      expect(
        computeAuditEventHash(
          { ...baseEvent, createdAt: "2026-11-14T17:30:01.000Z" },
          basePreviousHash,
        ),
      ).not.toBe(baseHash);

      // 12. previousHash alteration (single bit flip in hex)
      const alteredPrevHash = "0".repeat(63) + "1";
      expect(computeAuditEventHash(baseEvent, alteredPrevHash)).not.toBe(
        baseHash,
      );
    });

    it("confirms key permutation inside metadataJson yields identical hash", () => {
      const permutedEvent = {
        ...baseEvent,
        metadataJson: {
          approvedScope: ["checkout", "payment"],
          deltaCostThb: 25000,
          changeOrderNumber: "CO-0001",
        },
      };
      expect(computeAuditEventHash(permutedEvent, basePreviousHash)).toBe(
        baseHash,
      );
    });
  });

  describe("computeAuditEventHash: Boundary Conditions & Parameter Semantics", () => {
    const testEvent = {
      id: "evt_boundary_001",
      workflowId: "ecommerce",
      workspaceId: "default-workspace",
      eventType: "BASELINE_LOCKED" as const,
      actorUserId: "usr_lead_01",
      actorRole: "ARCHITECT" as const,
      metadataJson: {},
      createdAt: "2026-11-14T18:00:00.000Z",
    };

    it("produces identical hash when previousHash is omitted vs explicitly passed as 64 zeros", () => {
      const hashDefault = computeAuditEventHash(testEvent);
      const hashExplicit = computeAuditEventHash(testEvent, "0".repeat(64));
      expect(hashDefault).toBe(hashExplicit);
    });

    it("normalizes invalid-length previousHash to 64 zeros", () => {
      const hashDefault = computeAuditEventHash(testEvent);
      // Passing empty string as second argument falls back to default 64 zeros
      const hashEmpty = computeAuditEventHash(testEvent, "");
      expect(hashEmpty).toBe(hashDefault);

      // Passing 63 chars (not 64) falls back to default 64 zeros
      const hash63 = computeAuditEventHash(testEvent, "0".repeat(63));
      expect(hash63).toBe(hashDefault);

      // Passing 65 chars (not 64) falls back to default 64 zeros
      const hash65 = computeAuditEventHash(testEvent, "0".repeat(65));
      expect(hash65).toBe(hashDefault);
    });

    it("evaluates event.previousHash fallback behavior when previousHash parameter is empty string vs omitted", () => {
      const eventWithPrev = {
        ...testEvent,
        previousHash: "a".repeat(64),
      };

      // Case A: When second argument is explicitly passed as empty string "",
      // normPrevHash falls back to eventWithPrev.previousHash!
      const hashWithEmptyArg = computeAuditEventHash(eventWithPrev, "");
      const expectedHash = computeAuditEventHash(eventWithPrev, "a".repeat(64));
      expect(hashWithEmptyArg).toBe(expectedHash);

      // Case B: When second argument is omitted, default parameter is "0".repeat(64).
      // Because default parameter has length 64, it uses "0".repeat(64) instead of eventWithPrev.previousHash.
      const hashOmitted = computeAuditEventHash(eventWithPrev);
      const expectedGenesisHash = computeAuditEventHash(
        eventWithPrev,
        "0".repeat(64),
      );
      expect(hashOmitted).toBe(expectedGenesisHash);
    });

    it("normalizes missing workspaceId to default-workspace", () => {
      const eventWithoutWs = {
        id: "evt_ws_001",
        workflowId: "ecommerce",
        eventType: "BASELINE_LOCKED" as const,
        actorUserId: "usr_lead_01",
        actorRole: "ARCHITECT" as const,
        metadataJson: {},
        createdAt: "2026-11-14T18:00:00.000Z",
      };

      const eventWithExplicitWs = {
        ...eventWithoutWs,
        workspaceId: "default-workspace",
      };

      expect(computeAuditEventHash(eventWithoutWs as any)).toBe(
        computeAuditEventHash(eventWithExplicitWs),
      );
    });

    it("normalizes missing ipAddress and userAgent to empty strings", () => {
      const eventMissingOptionals = {
        id: "evt_opt_001",
        workflowId: "ecommerce",
        workspaceId: "default-workspace",
        eventType: "BASELINE_LOCKED" as const,
        actorUserId: "usr_lead_01",
        actorRole: "ARCHITECT" as const,
        metadataJson: {},
        createdAt: "2026-11-14T18:00:00.000Z",
      };

      const eventExplicitEmpty = {
        ...eventMissingOptionals,
        ipAddress: "",
        userAgent: "",
      };

      expect(computeAuditEventHash(eventMissingOptionals)).toBe(
        computeAuditEventHash(eventExplicitEmpty),
      );
    });
  });

  describe("Long-Chain Cryptographic Integrity & Stress Test", () => {
    it("chains 200 consecutive audit events and detects deep tamper in chain", () => {
      const chainLength = 200;
      interface StoredEvent {
        id: string;
        workflowId: string;
        workspaceId: string;
        eventType:
          | "BASELINE_LOCKED"
          | "CHANGE_ORDER_CREATED"
          | "CHANGE_ORDER_APPROVED";
        actorUserId: string;
        actorRole: "ARCHITECT" | "CLIENT";
        metadataJson: Record<string, unknown>;
        previousHash: string;
        eventHash: string;
        createdAt: string;
      }

      const chain: StoredEvent[] = [];
      let prevHash = "0".repeat(64);

      for (let i = 0; i < chainLength; i++) {
        const rawEvent = {
          id: `evt_chain_${String(i).padStart(4, "0")}`,
          workflowId: "ecommerce",
          workspaceId: "default-workspace",
          eventType: (i === 0
            ? "BASELINE_LOCKED"
            : i % 2 === 1
              ? "CHANGE_ORDER_CREATED"
              : "CHANGE_ORDER_APPROVED") as
            | "BASELINE_LOCKED"
            | "CHANGE_ORDER_CREATED"
            | "CHANGE_ORDER_APPROVED",
          actorUserId: `usr_${i % 5}`,
          actorRole: (i % 2 === 0 ? "ARCHITECT" : "CLIENT") as
            | "ARCHITECT"
            | "CLIENT",
          metadataJson: {
            step: i,
            deltaPoints: (i * 7) % 50,
            note: `Audit checkpoint event index ${i}`,
          },
          previousHash: prevHash,
          createdAt: new Date(1763139600000 + i * 60000).toISOString(),
        };

        const currentHash = computeAuditEventHash(rawEvent, prevHash);
        expect(currentHash).toMatch(/^[0-9a-f]{64}$/);

        chain.push({
          ...rawEvent,
          eventHash: currentHash,
        });

        prevHash = currentHash;
      }

      expect(chain.length).toBe(chainLength);

      // Verify chain validity from 0 to 199
      for (let i = 0; i < chain.length; i++) {
        const expectedPrev = i === 0 ? "0".repeat(64) : chain[i - 1].eventHash;
        expect(chain[i].previousHash).toBe(expectedPrev);
        const recomputed = computeAuditEventHash(
          chain[i],
          chain[i].previousHash,
        );
        expect(recomputed).toBe(chain[i].eventHash);
      }

      // Tamper with event at index 50: modify metadata
      const tamperedChain = chain.map((e) => ({ ...e }));
      tamperedChain[50] = {
        ...tamperedChain[50],
        metadataJson: { ...tamperedChain[50].metadataJson, deltaPoints: 9999 },
      };

      // Recomputing event 50 hash must detect tamper
      const tamperedHash50 = computeAuditEventHash(
        tamperedChain[50],
        tamperedChain[50].previousHash,
      );
      expect(tamperedHash50).not.toBe(tamperedChain[50].eventHash);

      // And event 51's link to event 50 is broken
      expect(tamperedChain[51].previousHash).not.toBe(tamperedHash50);
    });

    it("benchmarks throughput: computes at least 500 audit event hashes per second", () => {
      const iterations = 500;
      const sampleEvent = {
        id: "evt_bench_001",
        workflowId: "ecommerce",
        workspaceId: "default-workspace",
        eventType: "CHANGE_ORDER_SUBMITTED" as const,
        actorUserId: "usr_bench",
        actorRole: "ARCHITECT" as const,
        metadataJson: {
          test: "performance",
          nested: { a: 1, b: 2, c: [3, 4, 5] },
        },
        createdAt: "2026-11-14T18:00:00.000Z",
      };

      const start = performance.now();
      let prev = "0".repeat(64);
      for (let i = 0; i < iterations; i++) {
        prev = computeAuditEventHash(sampleEvent, prev);
      }
      const elapsedMs = performance.now() - start;
      const hashesPerSec = (iterations / elapsedMs) * 1000;

      // Expect high performance
      expect(hashesPerSec).toBeGreaterThan(500);
    });
  });
});
