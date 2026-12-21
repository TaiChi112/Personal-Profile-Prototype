import type { VaultVisibility } from "./schema";

export type VaultAccessDecision = "ALLOW" | "REQUIRE_PASSCODE" | "NOT_FOUND";

export interface VaultAccessInput {
  visibility: VaultVisibility;
  isOwner: boolean;
  hasValidUnlockCookie: boolean;
}

/**
 * Evaluates whether a requester may view a vault item.
 * - `PRIVATE`: strictly owner-only; non-owners receive `NOT_FOUND` (zero existence leak).
 * - `PROTECTED`: owner or valid unlock cookie allowed; others see passcode form.
 * - `PUBLIC`: readable by everyone.
 */
export function evaluateVaultAccess(input: VaultAccessInput): VaultAccessDecision {
  if (input.isOwner) {
    return "ALLOW";
  }

  if (input.visibility === "PUBLIC") {
    return "ALLOW";
  }

  if (input.visibility === "PROTECTED") {
    return input.hasValidUnlockCookie ? "ALLOW" : "REQUIRE_PASSCODE";
  }

  return "NOT_FOUND";
}
