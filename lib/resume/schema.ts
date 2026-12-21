import { z } from "zod";
import type { InternshipResumeData } from "@/app/data/resume";

export const TimelineStatusSchema = z.enum([
  "present",
  "scale",
  "refactor",
  "maintenance",
  "archive",
]);

export const ResumeProjectSchema = z.object({
  id: z.string().min(1).max(120),
  title: z.string().min(1).max(200),
  repoUrl: z.string().max(500).optional(),
  description: z.array(z.string().max(2000)).max(20),
  timeline: z
    .object({
      start: z.string().min(1).max(40),
      status: TimelineStatusSchema.optional(),
    })
    .optional(),
});

export const ResumeWorkExperienceSchema = z.object({
  id: z.string().min(1).max(120),
  role: z.string().min(1).max(200),
  company: z.string().min(1).max(200),
  period: z.string().min(1).max(100),
  description: z.array(z.string().max(2000)).max(20),
});

export const ResumeEducationSchema = z.object({
  id: z.string().min(1).max(120),
  degree: z.string().min(1).max(200),
  institution: z.string().min(1).max(200),
  year: z.string().min(1).max(100),
  details: z.array(z.string().max(1000)).max(10),
});

export const ResumeSkillGroupSchema = z.object({
  id: z.string().min(1).max(120),
  title: z.string().min(1).max(120),
  items: z.array(z.string().min(1).max(160)).max(40),
});

export const ResumeSectionVisibilitySchema = z.object({
  summary: z.boolean().optional(),
  experience: z.boolean().optional(),
  education: z.boolean().optional(),
  projects: z.boolean().optional(),
  skills: z.boolean().optional(),
  additionalInformation: z.boolean().optional(),
});

export const AtsExportProfileSchema = z.object({
  summaryMaxWords: z.number().int().min(10).max(500),
  maxProjects: z.number().int().min(1).max(20),
  maxBulletsPerProject: z.number().int().min(1).max(10),
  includeExperience: z.boolean(),
});

export const ResumeContactSchema = z.object({
  phone: z.string().max(60),
  email: z.string().min(3).max(200),
  location: z.string().max(160),
  linkedin: z.string().max(300),
  github: z.string().max(300),
  portfolio: z.string().max(300),
});

export const InternshipResumeDataSchema = z.object({
  name: z.string().min(1).max(160),
  title: z.string().min(1).max(200),
  summary: z.string().max(3000),
  contact: ResumeContactSchema,
  education: z.array(ResumeEducationSchema).max(10),
  skillGroups: z.array(ResumeSkillGroupSchema).max(20),
  experience: z.array(ResumeWorkExperienceSchema).max(20).optional(),
  sectionVisibility: ResumeSectionVisibilitySchema.optional(),
  atsExportProfile: AtsExportProfileSchema,
  keyProjects: z.array(ResumeProjectSchema).max(25),
  additionalInformation: z.array(z.string().max(500)).max(20),
});

export const ResumeBundleSchema = z.object({
  en: InternshipResumeDataSchema,
  th: InternshipResumeDataSchema,
});

export type ResumeBundle = {
  en: InternshipResumeData;
  th: InternshipResumeData;
};

export const ResumeTrackSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9-]+$/, "Track must be lowercase alphanumeric with hyphens");

export const CreateResumeVersionInputSchema = z.object({
  track: ResumeTrackSchema.default("default"),
  label: z.string().min(1).max(120),
  changeNote: z.string().max(1000).default(""),
  data: ResumeBundleSchema,
  publishNow: z.boolean().default(false),
  sourceCommit: z.string().max(64).optional(),
});

export type CreateResumeVersionInput = z.infer<typeof CreateResumeVersionInputSchema>;

export interface ResumeVersionSummary {
  id: string;
  versionNumber: number;
  track: string;
  label: string;
  changeNote: string;
  isPublished: boolean;
  sourceCommit: string | null;
  createdByEmail: string | null;
  createdAt: string;
  stats: {
    experienceCount: number;
    projectCount: number;
    skillGroupCount: number;
    educationCount: number;
  };
}

export interface ResumeVersionRecord extends ResumeVersionSummary {
  data: ResumeBundle;
}
