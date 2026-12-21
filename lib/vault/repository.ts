import type { IdeaVaultItem, Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { hashPasscode } from "./crypto";
import { ensureIdeaVaultTable } from "./seed-service";
import {
  type CreateVaultItemInput,
  type UpdateVaultItemInput,
  type VaultFilterParams,
  type VaultItemDTO,
  type VaultPriority,
  type VaultStage,
  type VaultVisibility,
  slugifyTitle,
} from "./schema";

export interface VaultItemWithHash extends VaultItemDTO {
  passcodeHash: string | null;
}

function toDTO(row: IdeaVaultItem): VaultItemDTO {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    notesMarkdown: row.notesMarkdown,
    category: row.category,
    stage: row.stage as VaultStage,
    priority: row.priority as VaultPriority,
    visibility: row.visibility as VaultVisibility,
    hasPasscode: Boolean(row.passcodeHash),
    archivePath: row.archivePath,
    archiveTag: row.archiveTag,
    repoUrl: row.repoUrl,
    liveUrl: row.liveUrl,
    tags: row.tags,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toWithHash(row: IdeaVaultItem): VaultItemWithHash {
  return {
    ...toDTO(row),
    passcodeHash: row.passcodeHash,
  };
}

function normalizeNullableUrl(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value.trim() === "") return null;
  return value.trim();
}

export async function listVaultItems(filters: VaultFilterParams = {}): Promise<VaultItemDTO[]> {
  await ensureIdeaVaultTable(prisma);
  const where: Prisma.IdeaVaultItemWhereInput = {};

  if (filters.stage) where.stage = filters.stage;
  if (filters.priority) where.priority = filters.priority;
  if (filters.visibility) where.visibility = filters.visibility;
  if (filters.tag) where.tags = { has: filters.tag };

  if (filters.search && filters.search.trim()) {
    const q = filters.search.trim();
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { slug: { contains: q, mode: "insensitive" } },
      { summary: { contains: q, mode: "insensitive" } },
      { category: { contains: q, mode: "insensitive" } },
      { notesMarkdown: { contains: q, mode: "insensitive" } },
    ];
  }

  const rows = await prisma.ideaVaultItem.findMany({
    where,
    orderBy: [{ updatedAt: "desc" }, { title: "asc" }],
  });

  return rows.map(toDTO);
}

export async function getVaultItemById(id: string): Promise<VaultItemDTO | null> {
  const row = await prisma.ideaVaultItem.findUnique({ where: { id } });
  return row ? toDTO(row) : null;
}

export async function getVaultItemBySlug(slug: string): Promise<VaultItemWithHash | null> {
  const row = await prisma.ideaVaultItem.findUnique({ where: { slug } });
  return row ? toWithHash(row) : null;
}

export async function createVaultItem(input: CreateVaultItemInput): Promise<VaultItemDTO> {
  const slug = input.slug?.trim() || slugifyTitle(input.title);
  const passcodeHash = input.passcode ? hashPasscode(input.passcode) : null;

  const row = await prisma.ideaVaultItem.create({
    data: {
      slug,
      title: input.title,
      summary: input.summary ?? "",
      notesMarkdown: input.notesMarkdown ?? "",
      category: input.category ?? "Blue Ocean",
      stage: input.stage ?? "IDEA",
      priority: input.priority ?? "MEDIUM",
      visibility: input.visibility ?? "PRIVATE",
      passcodeHash,
      archivePath: input.archivePath ?? null,
      archiveTag: input.archiveTag ?? "archive-micro-apps-v1",
      repoUrl: normalizeNullableUrl(input.repoUrl) ?? null,
      liveUrl: normalizeNullableUrl(input.liveUrl) ?? null,
      tags: input.tags ?? [],
    },
  });

  return toDTO(row);
}

export async function updateVaultItem(
  id: string,
  input: UpdateVaultItemInput,
): Promise<VaultItemDTO> {
  const data: Prisma.IdeaVaultItemUpdateInput = {};

  if (input.title !== undefined) data.title = input.title;
  if (input.summary !== undefined) data.summary = input.summary;
  if (input.notesMarkdown !== undefined) data.notesMarkdown = input.notesMarkdown;
  if (input.category !== undefined) data.category = input.category;
  if (input.stage !== undefined) data.stage = input.stage;
  if (input.priority !== undefined) data.priority = input.priority;
  if (input.visibility !== undefined) data.visibility = input.visibility;
  if (input.archivePath !== undefined) data.archivePath = input.archivePath;
  if (input.archiveTag !== undefined) data.archiveTag = input.archiveTag;
  if (input.repoUrl !== undefined) data.repoUrl = normalizeNullableUrl(input.repoUrl);
  if (input.liveUrl !== undefined) data.liveUrl = normalizeNullableUrl(input.liveUrl);
  if (input.tags !== undefined) data.tags = input.tags;

  if (input.clearPasscode === true || input.passcode === null) {
    data.passcodeHash = null;
  } else if (typeof input.passcode === "string" && input.passcode.trim().length > 0) {
    data.passcodeHash = hashPasscode(input.passcode.trim());
  }

  const row = await prisma.ideaVaultItem.update({
    where: { id },
    data,
  });

  return toDTO(row);
}

export async function deleteVaultItem(id: string): Promise<void> {
  await prisma.ideaVaultItem.delete({ where: { id } });
}
