CREATE TABLE IF NOT EXISTS "content_view_counters" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "unique_readers" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_view_counters_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "content_view_receipts" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "visitor_hash" TEXT NOT NULL,
    "window_key" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_view_receipts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "content_view_counters_kind_slug_key" ON "content_view_counters"("kind", "slug");
CREATE UNIQUE INDEX IF NOT EXISTS "content_view_receipts_kind_slug_window_key_visitor_hash_key" ON "content_view_receipts"("kind", "slug", "window_key", "visitor_hash");
CREATE INDEX IF NOT EXISTS "content_view_receipts_window_key_idx" ON "content_view_receipts"("window_key");
