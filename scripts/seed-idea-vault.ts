import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PrismaClient } from "@prisma/client";
import { parseMicroAppsCatalog } from "../lib/vault/catalog-parser";

const ADDITIVE_DDL_STATEMENTS = [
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
];

async function main() {
  const catalogPath = resolve(process.cwd(), "docs/MICRO_APPS_IDEAS_CATALOG.md");
  const markdown = readFileSync(catalogPath, "utf8");
  const items = parseMicroAppsCatalog(markdown);

  if (items.length === 0) {
    throw new Error("No catalog items parsed from docs/MICRO_APPS_IDEAS_CATALOG.md");
  }

  const prisma = new PrismaClient();
  try {
    for (const statement of ADDITIVE_DDL_STATEMENTS) {
      await prisma.$executeRawUnsafe(statement);
    }

    let upserted = 0;
    for (const item of items) {
      await prisma.ideaVaultItem.upsert({
        where: { slug: item.slug },
        create: {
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
          tags: item.tags,
        },
        // Never overwrite user-edited notes, metadata, stage, priority, visibility, or passcode.
        update: {
          archivePath: item.archivePath,
          archiveTag: item.archiveTag,
          repoUrl: item.repoUrl,
        },
      });
      upserted += 1;
    }

    const total = await prisma.ideaVaultItem.count();
    console.log(`[seed-idea-vault] Parsed=${items.length} Upserted=${upserted} TotalInDb=${total}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error("[seed-idea-vault] Failed:", error instanceof Error ? error.message : String(error));
  process.exit(1);
});
