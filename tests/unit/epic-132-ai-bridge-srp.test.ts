import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import * as bridgeRuntime from "@/app/lib/ai/bridgeRuntime";
import * as circuitBreakerModule from "@/app/lib/ai/circuitBreaker";
import { AiBridgeHealthResponseSchema } from "@/app/lib/ai/healthContract";
import * as healthSnapshotModule from "@/app/lib/ai/healthSnapshot";
import * as piiFirewallModule from "@/app/lib/ai/piiFirewall";

describe("EPIC-132 AI Bridge SRP Modules", () => {
  beforeEach(() => {
    circuitBreakerModule.resetAllBridgeCircuits();
  });

  afterEach(() => {
    circuitBreakerModule.resetAllBridgeCircuits();
  });

  describe("circuitBreaker.ts", () => {
    it("transitions BridgeCircuitBreaker CLOSED -> OPEN on threshold -> half-open after cooldown -> CLOSED on reset", () => {
      const startMs = 1_700_000_000_000;
      const breaker = new circuitBreakerModule.BridgeCircuitBreaker({
        failureThreshold: 3,
        cooldownMs: 30_000,
      });

      expect(breaker.getState(startMs)).toBe("CLOSED");
      expect(breaker.canAttempt(startMs)).toBe(true);

      expect(breaker.recordFailure(startMs)).toBe("CLOSED");
      expect(breaker.recordFailure(startMs + 100)).toBe("CLOSED");
      expect(breaker.recordFailure(startMs + 200)).toBe("OPEN");

      expect(breaker.getState(startMs + 200)).toBe("OPEN");
      expect(breaker.canAttempt(startMs + 5_000)).toBe(false);

      const openStats = breaker.getStats(startMs + 10_200);
      expect(openStats.state).toBe("OPEN");
      expect(openStats.failures).toBe(3);
      expect(openStats.failureThreshold).toBe(3);
      expect(openStats.remainingCooldownMs).toBe(20_000);

      // Half-open recovery after cooldown expires
      expect(breaker.canAttempt(startMs + 30_200)).toBe(true);
      breaker.recordSuccess();
      expect(breaker.getState(startMs + 30_200)).toBe("CLOSED");
      expect(breaker.getStats(startMs + 30_200).failures).toBe(0);

      // Re-open and verify explicit reset()
      breaker.recordFailure(startMs + 40_000);
      breaker.recordFailure(startMs + 40_100);
      breaker.recordFailure(startMs + 40_200);
      expect(breaker.getState(startMs + 40_200)).toBe("OPEN");

      breaker.reset();
      expect(breaker.getState(startMs + 40_200)).toBe("CLOSED");
      expect(breaker.getStats(startMs + 40_200).failures).toBe(0);
      expect(breaker.canAttempt(startMs + 40_200)).toBe(true);
    });
  });

  describe("piiFirewall.ts", () => {
    it("redacts email, Thai phone number, Thai national ID, and API/bearer tokens while leaving clean text untouched", () => {
      const sensitiveInput = [
        "Email: engineer.test@example.com",
        "Mobile: 081-234-5678 and +66912345678",
        "Thai ID: 1-2345-67890-12-3 and 1234567890123",
        "Auth: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.payload.sig",
        "OpenAI: sk-proj-abc123DEF456ghi789JKL012",
        "Gemini: AIzaSyDummyKeyValue1234567890abcd",
        "Config: api_key=superSecretTokenValue9876",
        "Staff: นายสมชาย ใจดี",
      ].join("\n");

      const { sanitized, redactions } = piiFirewallModule.redactPiiString(
        sensitiveInput,
        [],
        { routeKey: "chat:assistant" },
      );

      expect(redactions).toBeGreaterThanOrEqual(8);
      expect(sanitized).not.toContain("engineer.test@example.com");
      expect(sanitized).not.toContain("081-234-5678");
      expect(sanitized).not.toContain("+66912345678");
      expect(sanitized).not.toContain("1-2345-67890-12-3");
      expect(sanitized).not.toContain("1234567890123");
      expect(sanitized).not.toContain("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9");
      expect(sanitized).not.toContain("sk-proj-abc123DEF456ghi789JKL012");
      expect(sanitized).not.toContain("AIzaSyDummyKeyValue1234567890abcd");
      expect(sanitized).not.toContain("superSecretTokenValue9876");
      expect(sanitized).not.toContain("นายสมชาย ใจดี");

      expect(sanitized).toContain("[REDACTED_EMAIL]");
      expect(sanitized).toContain("[REDACTED_PHONE]");
      expect(sanitized).toContain("[REDACTED_THAI_ID]");
      expect(sanitized).toContain("[REDACTED_TOKEN]");
      expect(sanitized).toContain("[REDACTED_NAME]");

      const cleanText =
        "Next.js 16 architecture overview with Bun runtime and 42 latency ms.";
      const cleanResult = piiFirewallModule.redactPiiString(cleanText);
      expect(cleanResult.sanitized).toBe(cleanText);
      expect(cleanResult.redactions).toBe(0);
    });

    it("recursively redacts structured payloads via redactPiiPayload while preserving clean values", () => {
      const payload = {
        user: {
          email: "alice@example.org",
          phone: "089-555-1212",
          nationalId: "1-1007-00123-45-6",
          note: "Clean architecture summary for Q4",
        },
        headers: ["Bearer secretTokenValue123456", "Accept: application/json"],
        retries: 3,
      };

      const { sanitized, redactionCount } = piiFirewallModule.redactPiiPayload(
        payload,
        [],
        { routeKey: "terminal:stream" },
      );

      expect(redactionCount).toBe(4);
      expect(sanitized.user.email).toBe("[REDACTED_EMAIL]");
      expect(sanitized.user.phone).toBe("[REDACTED_PHONE]");
      expect(sanitized.user.nationalId).toBe("[REDACTED_THAI_ID]");
      expect(sanitized.user.note).toBe("Clean architecture summary for Q4");
      expect(sanitized.headers[0]).toBe("[REDACTED_TOKEN]");
      expect(sanitized.headers[1]).toBe("Accept: application/json");
      expect(sanitized.retries).toBe(3);
    });
  });

  describe("healthSnapshot.ts", () => {
    it("returns a schema-valid FinOps and route health snapshot", () => {
      piiFirewallModule.redactPiiString("contact@example.com", [], {
        routeKey: "chat:assistant",
      });

      const snapshot = healthSnapshotModule.getAiBridgeHealthSnapshot();
      const parsed = AiBridgeHealthResponseSchema.safeParse(snapshot);

      expect(parsed.success).toBe(true);
      expect(snapshot.version).toBe("1.0");
      expect(snapshot.finops.dateKey).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(snapshot.finops.dailyTokenLimit).toBeGreaterThanOrEqual(0);
      expect(snapshot.finops.budgetUtilizationPct).toBeGreaterThanOrEqual(0);
      expect(snapshot.routes.length).toBeGreaterThanOrEqual(2);
      expect(snapshot.summary.totalRoutes).toBe(snapshot.routes.length);
      expect(snapshot.summary.totalPiiRedacted).toBe(1);
    });
  });

  describe("bridgeRuntime.ts backward-compatible barrel exports", () => {
    it("re-exports identical references to all extracted SRP module symbols", () => {
      expect(bridgeRuntime.BridgeCircuitBreaker).toBe(
        circuitBreakerModule.BridgeCircuitBreaker,
      );
      expect(bridgeRuntime.getRouteCircuitBreaker).toBe(
        circuitBreakerModule.getRouteCircuitBreaker,
      );
      expect(bridgeRuntime.resetAllBridgeCircuits).toBe(
        circuitBreakerModule.resetAllBridgeCircuits,
      );
      expect(bridgeRuntime.resetRouteBridgeCircuit).toBe(
        circuitBreakerModule.resetRouteBridgeCircuit,
      );
      expect(bridgeRuntime.resetRouteBridgeCircuitAsync).toBe(
        circuitBreakerModule.resetRouteBridgeCircuitAsync,
      );
      expect(bridgeRuntime.resetBridgeTelemetry).toBe(
        circuitBreakerModule.resetBridgeTelemetry,
      );
      expect(bridgeRuntime.resetBridgeTelemetryAsync).toBe(
        circuitBreakerModule.resetBridgeTelemetryAsync,
      );

      expect(bridgeRuntime.redactPiiString).toBe(
        piiFirewallModule.redactPiiString,
      );
      expect(bridgeRuntime.redactPiiPayload).toBe(
        piiFirewallModule.redactPiiPayload,
      );
      expect(bridgeRuntime.recordBridgePiiRedactions).toBe(
        piiFirewallModule.recordBridgePiiRedactions,
      );

      expect(bridgeRuntime.hasGoogleGeminiKey).toBe(
        healthSnapshotModule.hasGoogleGeminiKey,
      );
      expect(bridgeRuntime.hasGlmLineKey).toBe(
        healthSnapshotModule.hasGlmLineKey,
      );
      expect(bridgeRuntime.buildFinOpsSummary).toBe(
        healthSnapshotModule.buildFinOpsSummary,
      );
      expect(bridgeRuntime.buildAiBridgeSnapshotCore).toBe(
        healthSnapshotModule.buildAiBridgeSnapshotCore,
      );
      expect(bridgeRuntime.getAiBridgeHealthSnapshot).toBe(
        healthSnapshotModule.getAiBridgeHealthSnapshot,
      );
      expect(bridgeRuntime.getAiBridgeHealthSnapshotAsync).toBe(
        healthSnapshotModule.getAiBridgeHealthSnapshotAsync,
      );

      expect(typeof bridgeRuntime.runWithCircuitGuard).toBe("function");
      expect(typeof bridgeRuntime.executeGeminiBridge).toBe("function");
      expect(typeof bridgeRuntime.waitForPendingBridgeAlertsAsync).toBe(
        "function",
      );
      expect(typeof bridgeRuntime.flushBridgeAuditArchiveAsync).toBe(
        "function",
      );
      expect(typeof bridgeRuntime.resetBridgeDailyBudgetAsync).toBe("function");
      expect(typeof bridgeRuntime.pruneBridgeAuditArchiveAsync).toBe(
        "function",
      );
      expect(typeof bridgeRuntime.dispatchTestBridgeAlertAsync).toBe(
        "function",
      );
    });
  });
});
