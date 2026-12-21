CREATE TABLE IF NOT EXISTS "idea_vault_items" (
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
);

CREATE UNIQUE INDEX IF NOT EXISTS "idea_vault_items_slug_key" ON "idea_vault_items"("slug");
CREATE INDEX IF NOT EXISTS "idea_vault_items_visibility_updated_at_idx" ON "idea_vault_items"("visibility", "updated_at" DESC);
CREATE INDEX IF NOT EXISTS "idea_vault_items_stage_priority_idx" ON "idea_vault_items"("stage", "priority");
CREATE INDEX IF NOT EXISTS "idea_vault_items_category_idx" ON "idea_vault_items"("category");
