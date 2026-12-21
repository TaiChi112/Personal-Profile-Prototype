import type { Prisma } from "@prisma/client";
import { INTERNSHIP_RESUME_EN, INTERNSHIP_RESUME_TH } from "@/app/data/resume";
import prisma from "@/lib/prisma";
import {
  ResumeBundleSchema,
  type CreateResumeVersionInput,
  type ResumeBundle,
  type ResumeVersionRecord,
  type ResumeVersionSummary,
} from "./schema";
import { INITIAL_RESUME_SEEDS } from "./seed-history";

export const STATIC_FALLBACK_RESUME: ResumeBundle = {
  en: INTERNSHIP_RESUME_EN,
  th: INTERNSHIP_RESUME_TH,
};

function toSummary(row: {
  id: string;
  versionNumber: number;
  track: string;
  label: string;
  changeNote: string;
  dataJson: unknown;
  isPublished: boolean;
  sourceCommit: string | null;
  createdByEmail: string | null;
  createdAt: Date;
}): ResumeVersionSummary {
  const parsed = ResumeBundleSchema.safeParse(row.dataJson);
  const en = parsed.success ? parsed.data.en : STATIC_FALLBACK_RESUME.en;
  return {
    id: row.id,
    versionNumber: row.versionNumber,
    track: row.track,
    label: row.label,
    changeNote: row.changeNote,
    isPublished: row.isPublished,
    sourceCommit: row.sourceCommit,
    createdByEmail: row.createdByEmail,
    createdAt: row.createdAt.toISOString(),
    stats: {
      experienceCount: en.experience?.length ?? 0,
      projectCount: en.keyProjects.length,
      skillGroupCount: en.skillGroups.length,
      educationCount: en.education.length,
    },
  };
}

function toRecord(row: {
  id: string;
  versionNumber: number;
  track: string;
  label: string;
  changeNote: string;
  dataJson: unknown;
  isPublished: boolean;
  sourceCommit: string | null;
  createdByEmail: string | null;
  createdAt: Date;
}): ResumeVersionRecord {
  const parsed = ResumeBundleSchema.safeParse(row.dataJson);
  const data: ResumeBundle = parsed.success ? parsed.data : STATIC_FALLBACK_RESUME;
  return {
    ...toSummary(row),
    data,
  };
}

export async function getPublishedResume(): Promise<{
  bundle: ResumeBundle;
  source: "database" | "static-fallback";
  versionNumber: number | null;
  label: string | null;
  versionId: string | null;
}> {
  if (!process.env.DATABASE_URL) {
    return {
      bundle: STATIC_FALLBACK_RESUME,
      source: "static-fallback",
      versionNumber: null,
      label: null,
      versionId: null,
    };
  }

  try {
    const published = await prisma.resumeVersion.findFirst({
      where: { isPublished: true },
      orderBy: { versionNumber: "desc" },
    });
    if (!published) {
      return {
        bundle: STATIC_FALLBACK_RESUME,
        source: "static-fallback",
        versionNumber: null,
        label: null,
        versionId: null,
      };
    }

    const parsed = ResumeBundleSchema.safeParse(published.dataJson);
    if (!parsed.success) {
      console.warn("[resume-repo] Published snapshot failed Zod validation, using static fallback.");
      return {
        bundle: STATIC_FALLBACK_RESUME,
        source: "static-fallback",
        versionNumber: null,
        label: null,
        versionId: null,
      };
    }

    return {
      bundle: parsed.data,
      source: "database",
      versionNumber: published.versionNumber,
      label: published.label,
      versionId: published.id,
    };
  } catch (error) {
    console.warn("[resume-repo] DB unreachable, failing open to static resume:", error);
    return {
      bundle: STATIC_FALLBACK_RESUME,
      source: "static-fallback",
      versionNumber: null,
      label: null,
      versionId: null,
    };
  }
}

export async function listResumeVersions(): Promise<ResumeVersionSummary[]> {
  const rows = await prisma.resumeVersion.findMany({
    orderBy: { versionNumber: "desc" },
  });
  return rows.map(toSummary);
}

export async function getResumeVersionById(id: string): Promise<ResumeVersionRecord | null> {
  const row = await prisma.resumeVersion.findUnique({ where: { id } });
  if (!row) {
    return null;
  }
  return toRecord(row);
}

export async function createResumeVersion(
  input: CreateResumeVersionInput,
  createdByEmail: string | null,
): Promise<ResumeVersionRecord> {
  const created = await prisma.$transaction(async (tx) => {
    const latest = await tx.resumeVersion.findFirst({
      orderBy: { versionNumber: "desc" },
      select: { versionNumber: true },
    });
    const nextVersion = (latest?.versionNumber ?? 0) + 1;

    if (input.publishNow) {
      await tx.resumeVersion.updateMany({
        where: { isPublished: true },
        data: { isPublished: false },
      });
    }

    return tx.resumeVersion.create({
      data: {
        versionNumber: nextVersion,
        track: input.track,
        label: input.label,
        changeNote: input.changeNote,
        dataJson: input.data as unknown as Prisma.InputJsonValue,
        isPublished: input.publishNow,
        sourceCommit: input.sourceCommit ?? null,
        createdByEmail,
      },
    });
  });

  return toRecord(created);
}

export async function publishResumeVersion(id: string): Promise<ResumeVersionRecord | null> {
  const existing = await prisma.resumeVersion.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) {
    return null;
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.resumeVersion.updateMany({
      where: { isPublished: true },
      data: { isPublished: false },
    });
    return tx.resumeVersion.update({
      where: { id },
      data: { isPublished: true },
    });
  });

  return toRecord(updated);
}

export async function deleteResumeVersion(
  id: string,
): Promise<{ ok: true } | { ok: false; reason: "not_found" | "cannot_delete_live" }> {
  const existing = await prisma.resumeVersion.findUnique({
    where: { id },
    select: { id: true, isPublished: true },
  });
  if (!existing) {
    return { ok: false, reason: "not_found" };
  }
  if (existing.isPublished) {
    return { ok: false, reason: "cannot_delete_live" };
  }
  await prisma.resumeVersion.delete({ where: { id } });
  return { ok: true };
}

export async function seedInitialResumeVersionsIfEmpty(
  createdByEmail: string | null = "system-seed",
): Promise<{ seeded: boolean; count: number }> {
  const count = await prisma.resumeVersion.count();
  if (count > 0) {
    return { seeded: false, count };
  }

  for (const seed of INITIAL_RESUME_SEEDS) {
    await prisma.resumeVersion.create({
      data: {
        versionNumber: seed.versionNumber,
        track: seed.track,
        label: seed.label,
        changeNote: seed.changeNote,
        isPublished: seed.isPublished,
        sourceCommit: seed.sourceCommit,
        createdByEmail,
        dataJson: seed.data as unknown as Prisma.InputJsonValue,
      },
    });
  }

  return { seeded: true, count: INITIAL_RESUME_SEEDS.length };
}
