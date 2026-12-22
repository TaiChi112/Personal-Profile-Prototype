import { describe, expect, it, mock } from "bun:test";
import { mergeBaselineWithDbArticles } from "../../lib/writing/repository";
import type { BaselineArticleInput, WritingArticleDTO } from "../../lib/writing/schema";

describe("mergeBaselineWithDbArticles", () => {
  const baseline: BaselineArticleInput[] = [
    {
      slug: "existing-article",
      title: "Baseline Title",
      excerpt: "Baseline excerpt",
      content: "Baseline body",
      publishedAt: "2026-12-20",
      readTime: "5 min",
      tags: ["Architecture"],
    },
    {
      slug: "untouched-article",
      title: "Untouched Title",
      excerpt: "Untouched excerpt",
      content: "Untouched body",
      publishedAt: "2026-12-19",
      readTime: "4 min",
      tags: ["MCP"],
    },
  ];

  const dbRows: WritingArticleDTO[] = [
    {
      id: "db-1",
      slug: "existing-article",
      title: "DB Override Title",
      excerpt: "Updated excerpt",
      contentMarkdown: "Updated body",
      publishedAt: "2026-12-21",
      readingTime: "6 min",
      tags: ["Architecture", "Updated"],
      status: "PUBLISHED",
      source: "DB",
      createdAt: "2026-12-21T00:00:00.000Z",
      updatedAt: "2026-12-21T00:00:00.000Z",
    },
    {
      id: "db-2",
      slug: "hidden-draft",
      title: "Secret Draft",
      excerpt: "Draft excerpt",
      contentMarkdown: "Draft body",
      publishedAt: "2026-12-22",
      readingTime: "3 min",
      tags: ["Draft"],
      status: "DRAFT",
      source: "DB",
      createdAt: "2026-12-22T00:00:00.000Z",
      updatedAt: "2026-12-22T00:00:00.000Z",
    },
    {
      id: "db-3",
      slug: "private-note",
      title: "Private Note",
      excerpt: "Private excerpt",
      contentMarkdown: "Private body",
      publishedAt: "2026-12-22",
      readingTime: "2 min",
      tags: ["Private"],
      status: "PRIVATE",
      source: "DB",
      createdAt: "2026-12-22T00:00:00.000Z",
      updatedAt: "2026-12-22T00:00:00.000Z",
    },
  ];

  it("overrides baseline articles by slug and hides DRAFT/PRIVATE from public", () => {
    const publicList = mergeBaselineWithDbArticles(baseline, dbRows, {
      includeNonPublic: false,
    });
    expect(publicList.length).toBe(2);
    expect(publicList[0]?.slug).toBe("existing-article");
    expect(publicList[0]?.title).toBe("DB Override Title");
    expect(publicList.some((a) => a.slug === "hidden-draft")).toBe(false);
    expect(publicList.some((a) => a.slug === "private-note")).toBe(false);
  });

  it("includes DRAFT and PRIVATE articles for owner admin view", () => {
    const adminList = mergeBaselineWithDbArticles(baseline, dbRows, {
      includeNonPublic: true,
    });
    expect(adminList.length).toBe(4);
    expect(adminList.some((a) => a.slug === "hidden-draft")).toBe(true);
    expect(adminList.some((a) => a.slug === "private-note")).toBe(true);
  });
});

describe("/api/admin/writing auth guard", () => {
  it("returns 401 when unauthenticated and 403 when non-admin", async () => {
    let mockSession: { user: { role: string; email: string } } | null = null;

    mock.module("@/lib/auth-session", () => ({
      getServerSession: async () => mockSession,
    }));

    const { GET, POST } = await import("../../app/api/admin/writing/route");

    const resUnauthGet = await GET();
    expect(resUnauthGet.status).toBe(401);

    const resUnauthPost = await POST(
      new Request("http://localhost/api/admin/writing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Unauthorized" }),
      }),
    );
    expect(resUnauthPost.status).toBe(401);

    mockSession = { user: { role: "viewer", email: "guest@example.com" } };
    const resForbiddenGet = await GET();
    expect(resForbiddenGet.status).toBe(403);
  });
});
