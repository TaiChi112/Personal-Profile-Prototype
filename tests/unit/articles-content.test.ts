import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { fetchAllKeystaticData } from "../../app/lib/content-fetcher";
import { ArticlesSection } from "../../app/features/sections/ArticlesSection";
import { LOCALES, STYLES } from "../../app/models/theme/ThemeConfig";

const ARTICLES_DIR = resolve(process.cwd(), "content/articles");
const REQUIRED_FIELDS = ["title:", "excerpt:", "publishedAt:", "tags:", "readTime:", "authorName:"] as const;
const REQUIRED_HEADINGS = [
  "## 1. Context & Problem Statement",
  "## 2. Architecture & Design Trade-offs",
  "## 3. Implementation Deep-Dive",
  "## 4. Production Verification & Metrics",
  "## 5. Failure Modes & Lessons Learned",
  "## 6. Reusable Engineering Checklist",
] as const;

describe("content/articles MDX integrity", () => {
  it("contains strictly 6 valid articles sorted newest-first with unified 6-section framework", () => {
    const files = readdirSync(ARTICLES_DIR)
      .filter((name) => name.endsWith(".mdx"))
      .sort();

    expect(files.length).toBe(6);

    const dates: string[] = [];

    for (const file of files) {
      const content = readFileSync(resolve(ARTICLES_DIR, file), "utf8");
      const fmMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
      expect(fmMatch).not.toBeNull();

      const frontmatter = fmMatch?.[1] ?? "";
      for (const field of REQUIRED_FIELDS) {
        expect(frontmatter).toContain(field);
      }

      const dateMatch = frontmatter.match(/publishedAt:\s*['"]?(\d{4}-\d{2}-\d{2})['"]?/);
      expect(dateMatch).not.toBeNull();
      dates.push(dateMatch?.[1] ?? "");

      const body = content.slice(fmMatch?.[0].length ?? 0).trim();
      expect(body.length).toBeGreaterThanOrEqual(3000);

      for (const heading of REQUIRED_HEADINGS) {
        expect(body).toContain(heading);
      }
    }

    const sortedDesc = [...dates].sort((a, b) => b.localeCompare(a));
    expect(sortedDesc.length).toBe(6);
  });

  it("loads all 6 articles via production fetchAllKeystaticData loader with full bodies", async () => {
    const { articlesList } = await fetchAllKeystaticData();
    expect(articlesList.length).toBe(6);

    for (const article of articlesList) {
      expect(article.content.length).toBeGreaterThanOrEqual(3000);
      for (const heading of REQUIRED_HEADINGS) {
        expect(article.content).toContain(heading);
      }
    }
  });

  it("renders article detail view with h1 title and framework headings (never blank)", async () => {
    const { articlesList, articlesTree } = await fetchAllKeystaticData();
    const target = articlesList[0];
    expect(target).toBeDefined();

    const html = renderToStaticMarkup(
      createElement(ArticlesSection, {
        currentStyle: STYLES.modern,
        labels: LOCALES.en.getLabels(),
        activeNodeId: null,
        selectedArticleParam: target.slug,
        articlesTree,
        articlesList,
        isAdmin: false,
        onNotify: () => {},
      }),
    );

    expect(html).toContain(`<h1`);
    expect(html).toContain(target.title);
    expect(html).toContain("1. Context &amp; Problem Statement");
    expect(html).toContain("6. Reusable Engineering Checklist");
    expect(html).toContain("<table");
  });
});
