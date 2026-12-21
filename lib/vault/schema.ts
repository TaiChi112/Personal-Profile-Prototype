import { z } from "zod";

export const VAULT_STAGES = ["IDEA", "PROTOTYPE", "MVP", "PRODUCTION", "ARCHIVED"] as const;
export type VaultStage = (typeof VAULT_STAGES)[number];

export const VAULT_PRIORITIES = ["HIGH", "MEDIUM", "LOW"] as const;
export type VaultPriority = (typeof VAULT_PRIORITIES)[number];

export const VAULT_VISIBILITIES = ["PRIVATE", "PROTECTED", "PUBLIC"] as const;
export type VaultVisibility = (typeof VAULT_VISIBILITIES)[number];

export const VaultStageSchema = z.enum(VAULT_STAGES);
export const VaultPrioritySchema = z.enum(VAULT_PRIORITIES);
export const VaultVisibilitySchema = z.enum(VAULT_VISIBILITIES);

export const VaultSlugSchema = z
  .string()
  .trim()
  .min(2)
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase kebab-case");

export const CreateVaultItemSchema = z.object({
  slug: VaultSlugSchema.optional(),
  title: z.string().trim().min(2).max(160),
  summary: z.string().trim().max(500).optional().default(""),
  notesMarkdown: z.string().max(100_000).optional().default(""),
  category: z.string().trim().min(1).max(80).optional().default("Blue Ocean"),
  stage: VaultStageSchema.optional().default("IDEA"),
  priority: VaultPrioritySchema.optional().default("MEDIUM"),
  visibility: VaultVisibilitySchema.optional().default("PRIVATE"),
  passcode: z.string().trim().min(4).max(128).optional(),
  archivePath: z.string().trim().max(260).nullable().optional(),
  archiveTag: z.string().trim().max(80).nullable().optional(),
  repoUrl: z.string().trim().url().max(500).nullable().optional().or(z.literal("")),
  liveUrl: z.string().trim().url().max(500).nullable().optional().or(z.literal("")),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional().default([]),
});

export const UpdateVaultItemSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  summary: z.string().trim().max(500).optional(),
  notesMarkdown: z.string().max(100_000).optional(),
  category: z.string().trim().min(1).max(80).optional(),
  stage: VaultStageSchema.optional(),
  priority: VaultPrioritySchema.optional(),
  visibility: VaultVisibilitySchema.optional(),
  passcode: z.string().trim().min(4).max(128).nullable().optional(),
  clearPasscode: z.boolean().optional(),
  archivePath: z.string().trim().max(260).nullable().optional(),
  archiveTag: z.string().trim().max(80).nullable().optional(),
  repoUrl: z.string().trim().url().max(500).nullable().optional().or(z.literal("")),
  liveUrl: z.string().trim().url().max(500).nullable().optional().or(z.literal("")),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
});

export const UnlockVaultSchema = z.object({
  passcode: z.string().min(1).max(128),
});

export type CreateVaultItemInput = z.infer<typeof CreateVaultItemSchema>;
export type UpdateVaultItemInput = z.infer<typeof UpdateVaultItemSchema>;

export interface VaultItemDTO {
  id: string;
  slug: string;
  title: string;
  summary: string;
  notesMarkdown: string;
  category: string;
  stage: VaultStage;
  priority: VaultPriority;
  visibility: VaultVisibility;
  hasPasscode: boolean;
  archivePath: string | null;
  archiveTag: string | null;
  repoUrl: string | null;
  liveUrl: string | null;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface VaultFilterParams {
  search?: string;
  stage?: VaultStage;
  priority?: VaultPriority;
  visibility?: VaultVisibility;
  tag?: string;
}

export function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return base || `idea-${Date.now().toString(36)}`;
}
