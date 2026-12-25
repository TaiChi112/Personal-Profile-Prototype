import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export const LINE_USER_ID_SCHEMA = z
  .string()
  .trim()
  .min(3, "Invalid LINE user ID")
  .max(128, "LINE user ID exceeds maximum length")
  .regex(/^[A-Za-z0-9_-]+$/, "LINE user ID contains invalid characters");

export const LINE_LINK_STATE_TTL_MS = 5 * 60 * 1000;

const LineLinkPayloadSchema = z.object({
  uid: z.string().min(1),
  lid: LINE_USER_ID_SCHEMA,
  exp: z.number().int().positive(),
  nonce: z.string().min(16),
});

function getLineLinkSigningSecret(secretOverride?: string): string {
  const secret =
    secretOverride?.trim() ||
    process.env.BETTER_AUTH_SECRET?.trim() ||
    process.env.AUTH_SECRET?.trim();

  if (secret && secret.length > 0) {
    return secret;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Missing signing secret: BETTER_AUTH_SECRET or AUTH_SECRET must be set in production.",
    );
  }

  return "dev-only-line-link-state-secret";
}

function timingSafeHexEquals(a: string, b: string): boolean {
  const hashA = createHash("sha256").update(a, "utf8").digest();
  const hashB = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(hashA, hashB);
}

/**
 * Issues a short-lived HMAC-SHA256 signed state token bound to both the
 * authenticated admin user ID and the target LINE user ID.
 */
export function createLineLinkState(params: {
  userId: string;
  lineUserId: string;
  ttlMs?: number;
  nowMs?: number;
  secretOverride?: string;
}): { state: string; expiresAt: string } {
  const secret = getLineLinkSigningSecret(params.secretOverride);
  const nowMs = params.nowMs ?? Date.now();
  const ttlMs = params.ttlMs ?? LINE_LINK_STATE_TTL_MS;
  const exp = nowMs + ttlMs;

  const payload = {
    uid: params.userId,
    lid: params.lineUserId,
    exp,
    nonce: randomBytes(16).toString("hex"),
  };

  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const signature = createHmac("sha256", secret)
    .update(`line-link:${payloadB64}`)
    .digest("hex");

  return {
    state: `${payloadB64}.${signature}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

/**
 * Verifies a signed LINE account-link state token in constant time and checks
 * that it is unexpired and bound to the exact session user and LINE user ID.
 */
export function verifyLineLinkState(params: {
  state: string;
  expectedUserId: string;
  expectedLineUserId: string;
  nowMs?: number;
  secretOverride?: string;
}): boolean {
  const parts = params.state.split(".");
  if (parts.length !== 2) {
    return false;
  }

  const [payloadB64, providedSignature] = parts;
  if (!payloadB64 || !providedSignature) {
    return false;
  }

  try {
    const secret = getLineLinkSigningSecret(params.secretOverride);
    const expectedSignature = createHmac("sha256", secret)
      .update(`line-link:${payloadB64}`)
      .digest("hex");

    if (!timingSafeHexEquals(providedSignature, expectedSignature)) {
      return false;
    }

    const decodedJson = Buffer.from(payloadB64, "base64url").toString("utf8");
    const parsed = LineLinkPayloadSchema.safeParse(JSON.parse(decodedJson));
    if (!parsed.success) {
      return false;
    }

    const nowMs = params.nowMs ?? Date.now();
    return (
      parsed.data.uid === params.expectedUserId &&
      parsed.data.lid === params.expectedLineUserId &&
      parsed.data.exp > nowMs
    );
  } catch {
    return false;
  }
}
