import { describe, expect, it } from "bun:test";
import { diffResumeBundles } from "@/lib/resume/diff";
import { getPublishedResume } from "@/lib/resume/repository";
import { CreateResumeVersionInputSchema, ResumeBundleSchema } from "@/lib/resume/schema";
import { INITIAL_RESUME_SEEDS } from "@/lib/resume/seed-history";

describe("resume versioning schema and seeds", () => {
  it("validates all initial seed bundles with strict Zod schema", () => {
    expect(INITIAL_RESUME_SEEDS).toHaveLength(2);
    const liveSeeds = INITIAL_RESUME_SEEDS.filter((seed) => seed.isPublished);
    expect(liveSeeds).toHaveLength(1);
    expect(liveSeeds[0].versionNumber).toBe(2);

    for (const seed of INITIAL_RESUME_SEEDS) {
      const parsed = ResumeBundleSchema.safeParse(seed.data);
      expect(parsed.success).toBe(true);
      const serialized = JSON.stringify(seed.data);
      expect(serialized).not.toContain("anothai.0978452316");
      expect(serialized).not.toContain("personal-profile-prototype.vercel.app");
    }
  });

  it("rejects invalid create payload track or missing label", () => {
    const invalid = CreateResumeVersionInputSchema.safeParse({
      track: "Invalid Track!",
      label: "",
      changeNote: "",
      data: INITIAL_RESUME_SEEDS[1].data,
    });
    expect(invalid.success).toBe(false);
  });

  it("computes structured diffs between v1 and v2", () => {
    const v1 = INITIAL_RESUME_SEEDS[0].data;
    const v2 = INITIAL_RESUME_SEEDS[1].data;
    const diff = diffResumeBundles(v1, v2);
    expect(diff.en.length).toBeGreaterThan(0);
    expect(diff.th.length).toBeGreaterThan(0);
    expect(diff.en.some((d) => d.section === "experience" && d.status === "added")).toBe(true);
  });

  it("fails open to static resume when DATABASE_URL is unset", async () => {
    const prevDbUrl = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    try {
      const result = await getPublishedResume();
      expect(result.source).toBe("static-fallback");
      expect(result.bundle.en.name).toBe("Anothai Vichapaiboon");
      expect(result.bundle.th.name.length).toBeGreaterThan(0);
    } finally {
      if (prevDbUrl !== undefined) {
        process.env.DATABASE_URL = prevDbUrl;
      }
    }
  });
});
