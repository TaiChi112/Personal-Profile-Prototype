import { z } from "zod";

export const WritingStatusSchema = z.enum(["DRAFT", "PUBLISHED", "PRIVATE"]);
export type WritingStatus = z.infer<typeof WritingStatusSchema>;

export const CreateWritingArticleSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1)
    .max(160)
    .regex(/^[a-z0-9-]+$/, "Slug must contain lowercase letters, numbers, and hyphens only.")
    .optional(),
  title: z.string().trim().min(1, "Title is required").max(200),
  excerpt: z.string().trim().max(500).optional(),
  contentMarkdown: z.string().optional(),
  publishedAt: z.string().trim().min(4).max(32).optional(),
  readingTime: z.string().trim().min(1).max(32).optional(),
  tags: z.array(z.string().trim().min(1).max(48)).max(12).optional(),
  status: WritingStatusSchema.optional(),
});

export const UpdateWritingArticleSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1)
    .max(160)
    .regex(/^[a-z0-9-]+$/, "Slug must contain lowercase letters, numbers, and hyphens only.")
    .optional(),
  title: z.string().trim().min(1).max(200).optional(),
  excerpt: z.string().trim().max(500).optional(),
  contentMarkdown: z.string().optional(),
  publishedAt: z.string().trim().min(4).max(32).optional(),
  readingTime: z.string().trim().min(1).max(32).optional(),
  tags: z.array(z.string().trim().min(1).max(48)).max(12).optional(),
  status: WritingStatusSchema.optional(),
});

export type CreateWritingArticleInput = z.infer<typeof CreateWritingArticleSchema>;
export type UpdateWritingArticleInput = z.infer<typeof UpdateWritingArticleSchema>;

export interface WritingArticleDTO {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  contentMarkdown: string;
  publishedAt: string;
  readingTime: string;
  tags: string[];
  status: WritingStatus;
  source: "DB" | "BASELINE";
  createdAt: string | null;
  updatedAt: string | null;
}

export interface BaselineArticleInput {
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  publishedAt: string;
  readTime: string;
  tags: string[];
  author?: {
    name: string;
    avatar: string;
  };
}

export function slugifyWritingTitle(title: string): string {
  const normalized = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || `article-${Date.now()}`;
}

export function estimateReadingTime(markdown: string): string {
  const words = markdown.trim().split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.ceil(words / 220));
  return `${minutes} min`;
}
