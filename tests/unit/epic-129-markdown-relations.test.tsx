import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  MarkdownProse,
  extractMarkdownHeadings,
  sanitizeMarkdownHref,
  slugifyHeading,
} from "../../app/components/content/MarkdownProse";
import { TableOfContents } from "../../app/components/content/TableOfContents";
import {
  FLAGSHIP_PROJECT_SLUGS,
  getProjectProofHighlight,
  getRelatedArticlesForProject,
  getRelatedProjectForArticle,
  isFlagshipProject,
} from "../../app/data/content-relations";
import {
  CURATED_CASE_STUDY_SLUGS,
  MOCK_PROJECTS,
} from "../../app/data/content";
import { ProjectsSection } from "../../app/features/sections/ProjectsSection";
import { ArticlesSection } from "../../app/features/sections/ArticlesSection";
import { LOCALES, STYLES } from "../../app/models/theme/ThemeConfig";
import { fetchAllKeystaticData } from "../../app/lib/content-fetcher";
import sitemap from "../../app/sitemap";
import { GET as getFeedXml } from "../../app/feed.xml/route";

describe("MarkdownProse links, code copy, and heading anchors", () => {
  it("sanitizes Markdown hrefs and blocks unsafe schemes", () => {
    expect(sanitizeMarkdownHref("https://stateflow.taichi112.works/demo")).toEqual({
      href: "https://stateflow.taichi112.works/demo",
      external: true,
    });
    expect(sanitizeMarkdownHref("/contact")).toEqual({
      href: "/contact",
      external: false,
    });
    expect(sanitizeMarkdownHref("#section-1")).toEqual({
      href: "#section-1",
      external: false,
    });
    expect(sanitizeMarkdownHref("javascript:alert(1)")).toBeNull();
    expect(sanitizeMarkdownHref("data:text/html,<script>1</script>")).toBeNull();
    expect(sanitizeMarkdownHref("//evil.example.com")).toBeNull();
  });

  it("renders clickable external/internal links, rejects javascript:, adds Copy button, and deterministic heading IDs", () => {
    const md = [
      "## 1. Overview",
      "",
      "Try [StateFlow Playground](https://stateflow.taichi112.works/playground) or [Contact](/contact) or [Bad](javascript:alert(1)).",
      "",
      "```ts",
      "## Not a Heading",
      "const ok = true;",
      "```",
      "",
      "## 1. Overview",
    ].join("\n");

    const headings = extractMarkdownHeadings(md);
    expect(headings).toEqual([
      { id: "1-overview", text: "1. Overview" },
      { id: "1-overview-2", text: "1. Overview" },
    ]);
    expect(slugifyHeading("2. Architecture & Design Trade-offs")).toBe(
      "2-architecture-design-trade-offs",
    );

    const html = renderToStaticMarkup(
      createElement(MarkdownProse, { content: md }),
    );
    expect(html).toContain('href="https://stateflow.taichi112.works/playground"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('href="/contact"');
    expect(html).not.toContain("javascript:alert");
    expect(html).toContain(">Bad<");
    expect(html).toContain('aria-label="Copy code"');
    expect(html).toContain('id="1-overview"');
    expect(html).toContain('id="1-overview-2"');
    expect(html).toContain("scroll-mt-24");
  });
});

describe("TableOfContents & content-relations", () => {
  it("renders mobile and desktop ToC when >= 2 headings exist and hides when < 2", () => {
    const singleHtml = renderToStaticMarkup(
      createElement(TableOfContents, {
        headings: [{ id: "only-one", text: "Only One" }],
        variant: "mobile",
      }),
    );
    expect(singleHtml).toBe("");

    const headings = [
      { id: "context", text: "1. Context" },
      { id: "architecture", text: "2. Architecture" },
    ];
    const mobileHtml = renderToStaticMarkup(
      createElement(TableOfContents, { headings, variant: "mobile" }),
    );
    const desktopHtml = renderToStaticMarkup(
      createElement(TableOfContents, { headings, variant: "desktop" }),
    );

    expect(mobileHtml).toContain("<details");
    expect(mobileHtml).toContain('href="#context"');
    expect(desktopHtml).toContain("<aside");
    expect(desktopHtml).toContain('href="#architecture"');
  });

  it("maps flagship projects, proof highlights, and project-article relations", () => {
    expect([...FLAGSHIP_PROJECT_SLUGS]).toEqual([
      "stateflow-ai",
      "pr-gatekeeper-saas",
    ]);
    expect(isFlagshipProject("stateflow-ai")).toBe(true);
    expect(isFlagshipProject("ping-to-me")).toBe(false);

    for (const slug of CURATED_CASE_STUDY_SLUGS) {
      expect(getProjectProofHighlight(slug)).not.toBeNull();
    }

    const prArticles = getRelatedArticlesForProject("pr-gatekeeper-saas");
    expect(prArticles.length).toBe(2);

    const relatedProject = getRelatedProjectForArticle(
      "deterministic-ast-blast-radius-pr-gatekeeper",
    );
    expect(relatedProject?.slug).toBe("pr-gatekeeper-saas");
    expect(getRelatedProjectForArticle("nonexistent-article")).toBeNull();
  });
});

describe("Dual-Funnel Sections, Sitemap, and RSS Feed", () => {
  it("renders ProjectsSection with 2-Tier Flagship Spotlight and zero Tier 2 duplication", () => {
    const html = renderToStaticMarkup(
      createElement(ProjectsSection, {
        currentStyle: STYLES.modern,
        labels: LOCALES.en.getLabels(),
        projectsList: MOCK_PROJECTS,
        activeNodeId: null,
        isAdmin: false,
        onNotify: () => {},
      }),
    );

    expect(html).toContain("FLAGSHIP LIVE SYSTEMS");
    expect(html).toContain("Try Live");
    expect(html).toContain("All (7)");
    // StateFlow AI heading should appear once (in Tier 1 spotlight, not duplicated in Tier 2)
    const stateflowMatches = html.match(/>StateFlow AI</g) ?? [];
    expect(stateflowMatches.length).toBe(1);
  });

  it("renders ArticlesSection list with RSS link, tag filters, and detail Funnel Bridge", async () => {
    const { articlesList, articlesTree } = await fetchAllKeystaticData();

    const listHtml = renderToStaticMarkup(
      createElement(ArticlesSection, {
        currentStyle: STYLES.modern,
        labels: LOCALES.en.getLabels(),
        activeNodeId: null,
        articlesTree,
        articlesList,
        isAdmin: false,
        onNotify: () => {},
      }),
    );
    expect(listHtml).toContain('href="/feed.xml"');
    expect(listHtml).toContain("Related: PR Gatekeeper SaaS");

    const prArticle = articlesList.find(
      (item) => item.slug === "deterministic-ast-blast-radius-pr-gatekeeper",
    );
    expect(prArticle).toBeDefined();

    const detailHtml = renderToStaticMarkup(
      createElement(ArticlesSection, {
        currentStyle: STYLES.modern,
        labels: LOCALES.en.getLabels(),
        activeNodeId: null,
        selectedArticleParam: prArticle?.slug,
        articlesTree,
        articlesList,
        isAdmin: false,
        onNotify: () => {},
      }),
    );
    expect(detailHtml).toContain("On This Page");
    expect(detailHtml).toContain("Related System");
    expect(detailHtml).toContain("PR Gatekeeper SaaS");
    expect(detailHtml).toContain("Next Article");
    expect(detailHtml).toContain('href="/resume"');
    expect(detailHtml).toContain('href="/contact"');
  });

  it("generates dynamic sitemap and real RSS feed without myportfolio.com placeholders", async () => {
    const entries = await sitemap();
    const urls = entries.map((entry) => entry.url);
    expect(urls.some((url) => url.endsWith("/projects/stateflow-ai"))).toBe(true);
    expect(urls.some((url) => url.endsWith("/projects/pr-gatekeeper-saas"))).toBe(true);
    expect(
      urls.some((url) =>
        url.endsWith("/articles/migrating-authjs-to-better-auth-neon-vercel"),
      ),
    ).toBe(true);

    const feedRes = await getFeedXml();
    expect(feedRes.status).toBe(200);
    const xml = await feedRes.text();
    expect(xml).toContain("<rss version=\"2.0\"");
    expect(xml).toContain("https://taichi112.works/articles/");
    expect(xml).not.toContain("myportfolio.com");
  });
});
