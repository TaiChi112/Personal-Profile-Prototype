import {
  buildAuditEvent,
  getOrCreateTelemetryRecord,
} from "@/app/lib/ai/circuitBreaker";
import { getBridgeStateStore } from "@/app/lib/ai/stateStore";

const PII_BEARER_TOKEN_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}\b/gi;
const PII_PROVIDER_API_KEY_PATTERN =
  /\b(?:sk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|gh[pous]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{10,})\b/g;
const PII_KEY_VALUE_SECRET_PATTERN =
  /\b(?:api[_-]?key|access[_-]?token|secret[_-]?key)\s*[:=]\s*["']?[A-Za-z0-9._-]{12,}["']?/gi;
const PII_THAI_ID_FORMATTED_PATTERN = /\b\d-\d{4}-\d{5}-\d{2}-\d\b/g;
const PII_THAI_ID_CONTINUOUS_PATTERN = /(?<!\d)\d{13}(?!\d)/g;
const PII_EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PII_THAI_PHONE_PATTERN = /(?:\+66|0)[689]\d{1}[-\s]?\d{3}[-\s]?\d{4}/g;
const PII_THAI_HONORIFIC_NAME_PATTERN =
  /(?:นาย|นางสาว|นาง)\s*[\u0E01-\u0E4EA-Za-z]{2,}(?:[ \t]+[\u0E01-\u0E4EA-Za-z]{2,})?/g;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function recordBridgePiiRedactions(
  routeKey: string,
  redactionCount: number,
): void {
  if (redactionCount <= 0) return;
  const record = getOrCreateTelemetryRecord(routeKey);
  record.piiRedactedCount += redactionCount;
  record.lastUpdatedAt = new Date().toISOString();
  void getBridgeStateStore().appendAuditEvent(
    buildAuditEvent({
      routeKey,
      eventType: "PII_REDACTED",
      piiRedactedCount: redactionCount,
      detail: `Scrubbed ${redactionCount} sensitive token(s) pre-egress`,
    }),
  );
}

/**
 * Strips API/bearer tokens, emails, phone numbers, Thai 13-digit national IDs,
 * Thai honorific names, and explicit sensitive tokens before data crosses an
 * external LLM boundary.
 */
export function redactPiiString(
  input: string,
  extraSensitiveTokens: string[] = [],
  options?: { routeKey?: string },
): { sanitized: string; redactions: number } {
  let sanitized = input;
  let redactions = 0;

  const replaceWithCount = (pattern: RegExp, token: string) => {
    sanitized = sanitized.replace(pattern, () => {
      redactions += 1;
      return token;
    });
  };

  // 1. Bearer tokens & provider API keys / secret assignments
  replaceWithCount(PII_BEARER_TOKEN_PATTERN, "[REDACTED_TOKEN]");
  replaceWithCount(PII_PROVIDER_API_KEY_PATTERN, "[REDACTED_TOKEN]");
  replaceWithCount(PII_KEY_VALUE_SECRET_PATTERN, "[REDACTED_TOKEN]");

  // 2. Formatted Thai ID (1-2345-67890-12-3) & continuous 13-digit numeric ID
  replaceWithCount(PII_THAI_ID_FORMATTED_PATTERN, "[REDACTED_THAI_ID]");
  replaceWithCount(PII_THAI_ID_CONTINUOUS_PATTERN, "[REDACTED_THAI_ID]");

  // 3. Email addresses
  replaceWithCount(PII_EMAIL_PATTERN, "[REDACTED_EMAIL]");

  // 4. Thai / International mobile & office phone numbers
  replaceWithCount(PII_THAI_PHONE_PATTERN, "[REDACTED_PHONE]");

  // 5. Explicit sensitive tokens (e.g., raw employee full names, nicknames)
  const cleanTokens = Array.from(
    new Set(
      extraSensitiveTokens.map((t) => t.trim()).filter((t) => t.length >= 2),
    ),
  ).sort((a, b) => b.length - a.length);

  for (const token of cleanTokens) {
    const pattern = new RegExp(escapeRegExp(token), "gi");
    replaceWithCount(pattern, "[REDACTED_NAME]");
  }

  // 6. Common Thai honorific prefix + personal name patterns
  replaceWithCount(PII_THAI_HONORIFIC_NAME_PATTERN, "[REDACTED_NAME]");

  if (options?.routeKey && redactions > 0) {
    recordBridgePiiRedactions(options.routeKey, redactions);
  }

  return { sanitized, redactions };
}

/**
 * Recursively redacts PII fields inside any structured payload before LLM serialization.
 */
export function redactPiiPayload<T>(
  value: T,
  extraSensitiveTokens: string[] = [],
  options?: { routeKey?: string },
): { sanitized: T; redactionCount: number } {
  let total = 0;

  const walk = (node: unknown): unknown => {
    if (typeof node === "string") {
      const { sanitized, redactions } = redactPiiString(
        node,
        extraSensitiveTokens,
      );
      total += redactions;
      return sanitized;
    }
    if (Array.isArray(node)) {
      return node.map((item) => walk(item));
    }
    if (node !== null && typeof node === "object") {
      const result: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(node)) {
        result[key] = walk(val);
      }
      return result;
    }
    return node;
  };

  const sanitizedPayload = walk(value) as T;
  if (options?.routeKey && total > 0) {
    recordBridgePiiRedactions(options.routeKey, total);
  }

  return {
    sanitized: sanitizedPayload,
    redactionCount: total,
  };
}
