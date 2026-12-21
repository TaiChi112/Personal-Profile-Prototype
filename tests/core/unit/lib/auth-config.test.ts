import { describe, expect, it } from "bun:test";
import {
  auth,
  normalizeOrigin,
  resolveAuthBaseURL,
  resolveTrustedOrigins,
} from "@/lib/auth";

describe("normalizeOrigin", () => {
  it("adds https scheme when missing and strips path segments", () => {
    expect(normalizeOrigin("taichi112.vercel.app/api/auth")).toBe(
      "https://taichi112.vercel.app",
    );
    expect(normalizeOrigin("https://taichi112.works/callback?foo=bar")).toBe(
      "https://taichi112.works",
    );
  });

  it("preserves http localhost origins and returns null for empty or invalid input", () => {
    expect(normalizeOrigin("http://localhost:3000/foo")).toBe(
      "http://localhost:3000",
    );
    expect(normalizeOrigin("")).toBeNull();
    expect(normalizeOrigin("   ")).toBeNull();
    expect(normalizeOrigin(undefined)).toBeNull();
    expect(normalizeOrigin("http://")).toBeNull();
  });
});

describe("resolveAuthBaseURL", () => {
  it("follows BETTER_AUTH_URL > AUTH_URL > NEXTAUTH_URL > VERCEL_PROJECT_PRODUCTION_URL > VERCEL_URL > localhost", () => {
    expect(
      resolveAuthBaseURL({
        BETTER_AUTH_URL: "https://better.example.com",
        AUTH_URL: "https://auth.example.com",
        NEXTAUTH_URL: "https://nextauth.example.com",
        VERCEL_PROJECT_PRODUCTION_URL: "prod.vercel.app",
        VERCEL_URL: "preview.vercel.app",
      }),
    ).toBe("https://better.example.com");

    expect(
      resolveAuthBaseURL({
        AUTH_URL: "https://auth.example.com",
        NEXTAUTH_URL: "https://nextauth.example.com",
        VERCEL_PROJECT_PRODUCTION_URL: "prod.vercel.app",
        VERCEL_URL: "preview.vercel.app",
      }),
    ).toBe("https://auth.example.com");

    expect(
      resolveAuthBaseURL({
        NEXTAUTH_URL: "https://nextauth.example.com",
        VERCEL_PROJECT_PRODUCTION_URL: "prod.vercel.app",
        VERCEL_URL: "preview.vercel.app",
      }),
    ).toBe("https://nextauth.example.com");

    expect(
      resolveAuthBaseURL({
        VERCEL_PROJECT_PRODUCTION_URL: "taichi112.vercel.app",
        VERCEL_URL: "preview-123.vercel.app",
      }),
    ).toBe("https://taichi112.vercel.app");

    expect(
      resolveAuthBaseURL({
        VERCEL_URL: "preview-123.vercel.app",
      }),
    ).toBe("https://preview-123.vercel.app");

    expect(resolveAuthBaseURL({})).toBe("http://localhost:3000");
  });
});

describe("resolveTrustedOrigins", () => {
  it("always includes production domains and deduplicates matching origins", () => {
    const origins = resolveTrustedOrigins({
      NODE_ENV: "production",
      BETTER_AUTH_URL: "https://taichi112.works",
      VERCEL_PROJECT_PRODUCTION_URL: "taichi112.vercel.app",
      VERCEL_URL: "taichi112.vercel.app",
      VERCEL_BRANCH_URL: "branch-abc.vercel.app",
    });

    expect(origins).toEqual([
      "https://taichi112.works",
      "https://taichi112.vercel.app",
      "https://branch-abc.vercel.app",
      "https://www.taichi112.works",
    ]);
    expect(new Set(origins).size).toBe(origins.length);
    expect(origins).not.toContain("http://localhost:3000");
    expect(origins).not.toContain("http://127.0.0.1:3000");
  });

  it("includes localhost dev origins outside production", () => {
    const origins = resolveTrustedOrigins({
      NODE_ENV: "development",
    });

    expect(origins).toContain("http://localhost:3000");
    expect(origins).toContain("http://127.0.0.1:3000");
    expect(origins).toContain("https://taichi112.vercel.app");
    expect(origins).toContain("https://taichi112.works");
    expect(origins).toContain("https://www.taichi112.works");
    expect(new Set(origins).size).toBe(origins.length);
  });
});

describe("auth options", () => {
  it("disables emailAndPassword for OAuth-only owner access", () => {
    expect(auth.options.emailAndPassword?.enabled).toBe(false);
  });
});
