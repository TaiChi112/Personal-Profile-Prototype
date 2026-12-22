import type { PrismaClient } from "@prisma/client";
import { ARCHIVED_CATALOG_ITEMS } from "./archived-catalog-data";

export const IDEA_VAULT_ADDITIVE_DDL = [
  `CREATE TABLE IF NOT EXISTS "idea_vault_items" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL DEFAULT '',
    "notes_markdown" TEXT NOT NULL DEFAULT '',
    "category" TEXT NOT NULL DEFAULT 'General',
    "stage" TEXT NOT NULL DEFAULT 'IDEA',
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "visibility" TEXT NOT NULL DEFAULT 'PRIVATE',
    "passcode_hash" TEXT,
    "archive_path" TEXT,
    "archive_tag" TEXT DEFAULT 'archive-micro-apps-v1',
    "repo_url" TEXT,
    "live_url" TEXT,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "idea_vault_items_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "idea_vault_items_slug_key" ON "idea_vault_items"("slug")`,
  `CREATE INDEX IF NOT EXISTS "idea_vault_items_visibility_updated_at_idx" ON "idea_vault_items"("visibility", "updated_at" DESC)`,
  `CREATE INDEX IF NOT EXISTS "idea_vault_items_stage_priority_idx" ON "idea_vault_items"("stage", "priority")`,
  `CREATE INDEX IF NOT EXISTS "idea_vault_items_category_idx" ON "idea_vault_items"("category")`,
] as const;

export async function ensureIdeaVaultTable(client: PrismaClient): Promise<void> {
  await client.$executeRawUnsafe(IDEA_VAULT_ADDITIVE_DDL[0]);
  await Promise.all(
    IDEA_VAULT_ADDITIVE_DDL.slice(1).map((statement) =>
      client.$executeRawUnsafe(statement),
    ),
  );
}

export interface SeedVaultResult {
  inserted: number;
  skipped: number;
  total: number;
}

export async function seedArchivedCatalogItems(client: PrismaClient): Promise<SeedVaultResult> {
  await ensureIdeaVaultTable(client);

  // Single batched idempotent insert — never overwrites user-edited rows.
  const result = await client.ideaVaultItem.createMany({
    data: ARCHIVED_CATALOG_ITEMS.map((item) => ({
      slug: item.slug,
      title: item.title,
      summary: item.summary,
      notesMarkdown: item.notesMarkdown,
      category: item.category,
      stage: item.stage,
      priority: item.priority,
      visibility: item.visibility,
      archivePath: item.archivePath,
      archiveTag: item.archiveTag,
      repoUrl: item.repoUrl,
      tags: [...item.tags],
    })),
    skipDuplicates: true,
  });

  const inserted = result.count;
  const skipped = ARCHIVED_CATALOG_ITEMS.length - inserted;
  const total = await client.ideaVaultItem.count();
  return { inserted, skipped, total };
}
