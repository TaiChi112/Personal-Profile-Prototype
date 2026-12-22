import { beforeEach, describe, expect, it, mock } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ARCHIVED_CATALOG_ITEMS } from "../../lib/vault/archived-catalog-data";
import { parseMicroAppsCatalog } from "../../lib/vault/catalog-parser";

let mockSession: { user: { id: string; role: string } } | null = null;

mock.module("@/lib/auth-session", () => ({
  getServerSession: async () => mockSession,
}));

mock.module("@/lib/prisma", () => ({
  default: {},
}));

import type { PrismaClient } from "@prisma/client";
import { POST as seedVaultPost } from "../../app/api/admin/vault/seed/route";
import { seedArchivedCatalogItems } from "../../lib/vault/seed-service";

describe("vault archived catalog bundle & seed auth guard", () => {
  beforeEach(() => {
    mockSession = null;
  });

  it("exports strictly 62 unique prototypes matching MICRO_APPS_IDEAS_CATALOG.md", () => {
    const catalogPath = resolve(process.cwd(), "docs/MICRO_APPS_IDEAS_CATALOG.md");
    const parsed = parseMicroAppsCatalog(readFileSync(catalogPath, "utf8"));

    expect(ARCHIVED_CATALOG_ITEMS.length).toBe(62);
    expect(parsed.length).toBe(62);

    const bundledSlugs = ARCHIVED_CATALOG_ITEMS.map((item) => item.slug);
    const parsedSlugs = parsed.map((item) => item.slug);
    expect(new Set(bundledSlugs).size).toBe(62);
    expect(bundledSlugs).toEqual(parsedSlugs);
  });

  it("uses a single batched createMany call with skipDuplicates for all 62 items", async () => {
    let createManyCalls = 0;
    let receivedCount = 0;
    let receivedSkipDuplicates = false;

    const mockClient = {
      $executeRawUnsafe: async () => 0,
      ideaVaultItem: {
        createMany: async (args: { data: unknown[]; skipDuplicates?: boolean }) => {
          createManyCalls += 1;
          receivedCount = args.data.length;
          receivedSkipDuplicates = Boolean(args.skipDuplicates);
          return { count: 27 };
        },
        count: async () => 62,
      },
    } as unknown as PrismaClient;

    const result = await seedArchivedCatalogItems(mockClient);

    expect(createManyCalls).toBe(1);
    expect(receivedCount).toBe(62);
    expect(receivedSkipDuplicates).toBe(true);
    expect(result).toEqual({ inserted: 27, skipped: 35, total: 62 });
  });

  it("returns 401 when POST /api/admin/vault/seed is called unauthenticated", async () => {
    mockSession = null;
    const response = await seedVaultPost();
    expect(response.status).toBe(401);
  });

  it("returns 403 when POST /api/admin/vault/seed is called by a non-admin user", async () => {
    mockSession = { user: { id: "user-1", role: "user" } };
    const response = await seedVaultPost();
    expect(response.status).toBe(403);
  });
});
