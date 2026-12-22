import type { PrismaClient, WritingArticle } from "@prisma/client";
import prisma from "@/lib/prisma";
import {
  type BaselineArticleInput,
  type CreateWritingArticleInput,
  type UpdateWritingArticleInput,
  type WritingArticleDTO,
  type WritingStatus,
  estimateReadingTime,
  slugifyWritingTitle,
} from "./schema";

let tableEnsured = false;

export async function ensureWritingArticlesTable(client: PrismaClient = prisma): Promise<void> {
  if (tableEnsured) return;
  await client.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "writing_articles" (
      "id" TEXT NOT NULL,
      "slug" TEXT NOT NULL,
      "title" TEXT NOT NULL,
      "excerpt" TEXT NOT NULL DEFAULT '',
      "content_markdown" TEXT NOT NULL DEFAULT '',
      "published_at" TEXT NOT NULL,
      "reading_time" TEXT NOT NULL DEFAULT '5 min',
      "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
      "status" TEXT NOT NULL DEFAULT 'DRAFT',
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "writing_articles_pkey" PRIMARY KEY ("id")
    );
  `);
  await client.$executeRawUnsafe(
    `CREATE UNIQUE INDEX IF NOT EXISTS "writing_articles_slug_key" ON "writing_articles"("slug");`,
  );
  await client.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "writing_articles_status_published_at_idx" ON "writing_articles"("status", "published_at" DESC);`,
  );
  tableEnsured = true;
}

function toDTO(row: WritingArticle): WritingArticleDTO {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    contentMarkdown: row.contentMarkdown,
    publishedAt: row.publishedAt,
    readingTime: row.readingTime,
    tags: row.tags,
    status: (row.status === "PUBLISHED" || row.status === "PRIVATE"
      ? row.status
      : "DRAFT") as WritingStatus,
    source: "DB",
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function baselineToDTO(item: BaselineArticleInput): WritingArticleDTO {
  return {
    id: `baseline:${item.slug}`,
    slug: item.slug,
    title: item.title,
    excerpt: item.excerpt,
    contentMarkdown: item.content,
    publishedAt: item.publishedAt,
    readingTime: item.readTime || estimateReadingTime(item.content),
    tags: [...item.tags],
    status: "PUBLISHED",
    source: "BASELINE",
    createdAt: null,
    updatedAt: null,
  };
}

export interface MergedPublicArticle {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  publishedAt: string;
  tags: string[];
  readTime: string;
  content: string;
  author: {
    name: string;
    avatar: string;
  };
}

/**
 * Merges static baseline MDX articles with Neon Postgres rows.
 * - A DB record with the same slug overrides the static baseline.
 * - When `includeNonPublic` is false (default for public routes), DRAFT and PRIVATE rows are excluded.
 */
export function mergeBaselineWithDbArticles(
  baseline: readonly BaselineArticleInput[],
  dbRows: readonly WritingArticleDTO[],
  options?: { readonly includeNonPublic?: boolean },
): WritingArticleDTO[] {
  const includeNonPublic = options?.includeNonPublic ?? false;
  const bySlug = new Map<string, WritingArticleDTO>();

  for (const item of baseline) {
    bySlug.set(item.slug, baselineToDTO(item));
  }

  for (const row of dbRows) {
    bySlug.set(row.slug, row);
  }

  const merged = Array.from(bySlug.values()).filter((article) =>
    includeNonPublic ? true : article.status === "PUBLISHED",
  );

  return merged.sort((a, b) => (b.publishedAt || "").localeCompare(a.publishedAt || ""));
}

export function toPublicArticleShape(
  article: WritingArticleDTO,
  baselineAuthorMap?: ReadonlyMap<string, { name: string; avatar: string }>,
): MergedPublicArticle {
  const author = baselineAuthorMap?.get(article.slug) ?? {
    name: "Anothai Vichapaiboon",
    avatar: "",
  };
  return {
    id: article.slug,
    slug: article.slug,
    title: article.title,
    excerpt: article.excerpt,
    publishedAt: article.publishedAt,
    tags: [...article.tags],
    readTime: article.readingTime,
    content: article.contentMarkdown,
    author,
  };
}

export async function listWritingArticles(
  client: PrismaClient = prisma,
): Promise<WritingArticleDTO[]> {
  await ensureWritingArticlesTable(client);
  const rows = await client.writingArticle.findMany({
    orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
  });
  return rows.map(toDTO);
}

export async function listWritingArticlesSafe(
  client: PrismaClient = prisma,
): Promise<WritingArticleDTO[]> {
  if (!process.env.DATABASE_URL) {
    return [];
  }
  try {
    return await listWritingArticles(client);
  } catch {
    return [];
  }
}

export async function getWritingArticleById(
  id: string,
  client: PrismaClient = prisma,
): Promise<WritingArticleDTO | null> {
  await ensureWritingArticlesTable(client);
  const row = await client.writingArticle.findUnique({ where: { id } });
  return row ? toDTO(row) : null;
}

export async function createWritingArticle(
  input: CreateWritingArticleInput,
  client: PrismaClient = prisma,
): Promise<WritingArticleDTO> {
  await ensureWritingArticlesTable(client);
  const slug = input.slug?.trim() || slugifyWritingTitle(input.title);
  const contentMarkdown = input.contentMarkdown ?? "";
  const publishedAt = input.publishedAt?.trim() || new Date().toISOString().slice(0, 10);
  const readingTime = input.readingTime?.trim() || estimateReadingTime(contentMarkdown);

  const row = await client.writingArticle.create({
    data: {
      slug,
      title: input.title,
      excerpt: input.excerpt ?? "",
      contentMarkdown,
      publishedAt,
      readingTime,
      tags: input.tags ?? [],
      status: input.status ?? "DRAFT",
    },
  });
  return toDTO(row);
}

export async function updateWritingArticle(
  id: string,
  input: UpdateWritingArticleInput,
  client: PrismaClient = prisma,
): Promise<WritingArticleDTO> {
  await ensureWritingArticlesTable(client);
  const data: Record<string, unknown> = {};
  if (input.slug !== undefined) data.slug = input.slug;
  if (input.title !== undefined) data.title = input.title;
  if (input.excerpt !== undefined) data.excerpt = input.excerpt;
  if (input.contentMarkdown !== undefined) {
    data.contentMarkdown = input.contentMarkdown;
    if (input.readingTime === undefined) {
      data.readingTime = estimateReadingTime(input.contentMarkdown);
    }
  }
  if (input.publishedAt !== undefined) data.publishedAt = input.publishedAt;
  if (input.readingTime !== undefined) data.readingTime = input.readingTime;
  if (input.tags !== undefined) data.tags = input.tags;
  if (input.status !== undefined) data.status = input.status;

  const row = await client.writingArticle.update({
    where: { id },
    data,
  });
  return toDTO(row);
}

export async function deleteWritingArticle(
  id: string,
  client: PrismaClient = prisma,
): Promise<void> {
  await ensureWritingArticlesTable(client);
  await client.writingArticle.delete({ where: { id } });
}

export async function syncBaselineArticlesToDb(
  baseline: readonly BaselineArticleInput[],
  client: PrismaClient = prisma,
): Promise<{ createdCount: number; totalBaseline: number }> {
  await ensureWritingArticlesTable(client);
  const data = baseline.map((item) => ({
    slug: item.slug,
    title: item.title,
    excerpt: item.excerpt,
    contentMarkdown: item.content,
    publishedAt: item.publishedAt || new Date().toISOString().slice(0, 10),
    readingTime: item.readTime || estimateReadingTime(item.content),
    tags: [...item.tags],
    status: "PUBLISHED",
  }));

  const result = await client.writingArticle.createMany({
    data,
    skipDuplicates: true,
  });

  return {
    createdCount: result.count,
    totalBaseline: data.length,
  };
}
