import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const SCRYPT_PREFIX = "scrypt";
const KEY_LEN = 64;
const SALT_LEN = 16;

export const VAULT_COOKIE_PREFIX = "vault_unlock_";

function getSigningSecret(): string {
  const secret =
    process.env.BETTER_AUTH_SECRET?.trim() ||
    process.env.AUTH_SECRET?.trim();
  if (secret && secret.length > 0) {
    return secret;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Missing vault signing secret: BETTER_AUTH_SECRET or AUTH_SECRET must be set in production.",
    );
  }

  return "dev-only-vault-signing-secret-change-in-production";
}

/**
 * Hashes a passcode with a random 16-byte salt using Node scrypt.
 * Format: `scrypt$<saltHex>$<derivedHex>`
 */
export function hashPasscode(passcode: string): string {
  const salt = randomBytes(SALT_LEN).toString("hex");
  const derived = scryptSync(passcode, salt, KEY_LEN).toString("hex");
  return `${SCRYPT_PREFIX}$${salt}$${derived}`;
}

/**
 * Constant-time passcode verification against a stored scrypt hash.
 */
export function verifyPasscode(passcode: string, storedHash: string | null | undefined): boolean {
  if (!passcode || !storedHash) {
    return false;
  }

  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== SCRYPT_PREFIX) {
    return false;
  }

  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) {
    return false;
  }

  try {
    const derived = scryptSync(passcode, salt, KEY_LEN);
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) {
      return false;
    }
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function getVaultCookieName(slug: string): string {
  return `${VAULT_COOKIE_PREFIX}${slug}`;
}

/**
 * Signs an HMAC-SHA256 unlock token bound to both `slug` and the current `passcodeHash`.
 * Rotating or clearing the passcode automatically invalidates existing unlock cookies.
 */
export function signUnlockToken(slug: string, passcodeHash: string, secretOverride?: string): string {
  const secret = secretOverride ?? getSigningSecret();
  return createHmac("sha256", secret)
    .update(`vault:${slug}:${passcodeHash}`)
    .digest("hex");
}

/**
 * Constant-time verification of a signed unlock cookie token.
 */
export function verifyUnlockToken(
  slug: string,
  passcodeHash: string | null | undefined,
  token: string | undefined,
  secretOverride?: string,
): boolean {
  if (!slug || !passcodeHash || !token) {
    return false;
  }

  try {
    const expectedHex = signUnlockToken(slug, passcodeHash, secretOverride);
    const actual = Buffer.from(token, "hex");
    const expected = Buffer.from(expectedHex, "hex");
    if (actual.length !== expected.length) {
      return false;
    }
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}
