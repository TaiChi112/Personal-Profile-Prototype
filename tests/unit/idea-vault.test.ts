import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { evaluateVaultAccess } from "@/lib/vault/access";
import { parseMicroAppsCatalog } from "@/lib/vault/catalog-parser";
import {
  hashPasscode,
  signUnlockToken,
  verifyPasscode,
  verifyUnlockToken,
} from "@/lib/vault/crypto";

describe("Idea Vault passcode hashing and unlock tokens", () => {
  test("hashes passcode with scrypt salt and verifies in constant time", () => {
    const hashA = hashPasscode("blue-ocean-2026");
    const hashB = hashPasscode("blue-ocean-2026");

    expect(hashA.startsWith("scrypt$")).toBe(true);
    expect(hashA).not.toBe(hashB);
    expect(verifyPasscode("blue-ocean-2026", hashA)).toBe(true);
    expect(verifyPasscode("wrong-passcode", hashA)).toBe(false);
    expect(verifyPasscode("", hashA)).toBe(false);
    expect(verifyPasscode("blue-ocean-2026", null)).toBe(false);
    expect(verifyPasscode("blue-ocean-2026", "malformed")).toBe(false);
  });

  test("signs and verifies HMAC unlock token bound to slug and passcode hash", () => {
    const secret = "unit-test-secret-value";
    const hash = hashPasscode("secret-1234");
    const token = signUnlockToken("my-idea", hash, secret);

    expect(verifyUnlockToken("my-idea", hash, token, secret)).toBe(true);
    expect(verifyUnlockToken("other-idea", hash, token, secret)).toBe(false);
    expect(verifyUnlockToken("my-idea", hashPasscode("rotated"), token, secret)).toBe(false);
    expect(verifyUnlockToken("my-idea", hash, "deadbeef", secret)).toBe(false);
    expect(verifyUnlockToken("my-idea", hash, undefined, secret)).toBe(false);
  });
});

describe("Idea Vault visibility access control", () => {
  test("PRIVATE returns NOT_FOUND to non-owner and ALLOW to owner", () => {
    expect(
      evaluateVaultAccess({ visibility: "PRIVATE", isOwner: false, hasValidUnlockCookie: false }),
    ).toBe("NOT_FOUND");
    expect(
      evaluateVaultAccess({ visibility: "PRIVATE", isOwner: false, hasValidUnlockCookie: true }),
    ).toBe("NOT_FOUND");
    expect(
      evaluateVaultAccess({ visibility: "PRIVATE", isOwner: true, hasValidUnlockCookie: false }),
    ).toBe("ALLOW");
  });

  test("PROTECTED requires unlock cookie for non-owner and allows owner directly", () => {
    expect(
      evaluateVaultAccess({ visibility: "PROTECTED", isOwner: false, hasValidUnlockCookie: false }),
    ).toBe("REQUIRE_PASSCODE");
    expect(
      evaluateVaultAccess({ visibility: "PROTECTED", isOwner: false, hasValidUnlockCookie: true }),
    ).toBe("ALLOW");
    expect(
      evaluateVaultAccess({ visibility: "PROTECTED", isOwner: true, hasValidUnlockCookie: false }),
    ).toBe("ALLOW");
  });

  test("PUBLIC is readable by everyone", () => {
    expect(
      evaluateVaultAccess({ visibility: "PUBLIC", isOwner: false, hasValidUnlockCookie: false }),
    ).toBe("ALLOW");
  });
});

describe("Micro-Apps Ideas Catalog parser", () => {
  test("parses all 62 archived prototypes with PRIVATE visibility and archive-micro-apps-v1 URLs", () => {
    const catalogPath = resolve(process.cwd(), "docs/MICRO_APPS_IDEAS_CATALOG.md");
    const markdown = readFileSync(catalogPath, "utf8");
    const items = parseMicroAppsCatalog(markdown);

    expect(items.length).toBe(62);
    const slugs = new Set(items.map((item) => item.slug));
    expect(slugs.size).toBe(62);

    const mesh = items.find((item) => item.slug === "agent-mesh-orchestrator");
    expect(mesh).toBeDefined();
    expect(mesh?.archivePath).toBe("app/projects/agent-mesh-orchestrator");
    expect(mesh?.repoUrl).toBe(
      "https://github.com/TaiChi112/Personal-Profile-Prototype/tree/archive-micro-apps-v1/app/projects/agent-mesh-orchestrator",
    );

    for (const item of items) {
      expect(item.visibility).toBe("PRIVATE");
      expect(item.stage).toBe("PROTOTYPE");
      expect(item.archiveTag).toBe("archive-micro-apps-v1");
      expect(item.repoUrl.startsWith("https://github.com/TaiChi112/Personal-Profile-Prototype/tree/archive-micro-apps-v1/")).toBe(true);
    }
  });
});
