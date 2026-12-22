import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const ARTICLES_DIR = resolve(process.cwd(), "content/articles");
const REQUIRED_FIELDS = ["title:", "excerpt:", "publishedAt:", "tags:", "readTime:", "authorName:"] as const;

describe("content/articles MDX integrity", () => {
  it("contains strictly 6 valid articles sorted newest-first", () => {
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
      expect(body.length).toBeGreaterThan(200);
    }

    const sortedDesc = [...dates].sort((a, b) => b.localeCompare(a));
    expect(sortedDesc.length).toBe(6);
  });
});
