import { NextResponse } from "next/server";
import { fetchAllKeystaticData } from "@/app/lib/content-fetcher";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toRssDate(raw: string | undefined): string {
  const parsed = raw ? new Date(raw) : new Date();
  return Number.isNaN(parsed.getTime())
    ? new Date().toUTCString()
    : parsed.toUTCString();
}

export async function GET() {
  const baseUrl = (
    process.env.NEXT_PUBLIC_BASE_URL || "https://taichi112.works"
  ).replace(/\/+$/, "");

  const { articlesList } = await fetchAllKeystaticData({ includeBody: false });

  const itemsXml = articlesList
    .map((article) => {
      const link = `${baseUrl}/articles/${encodeURIComponent(article.slug)}`;
      const categoriesXml = article.tags
        .map((tag) => `      <category>${escapeXml(tag)}</category>`)
        .join("\n");

      return [
        "    <item>",
        `      <title>${escapeXml(article.title)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <description>${escapeXml(article.excerpt)}</description>`,
        `      <pubDate>${escapeXml(toRssDate(article.publishedAt))}</pubDate>`,
        categoriesXml,
        "    </item>",
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n");

  const rssFeed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Anothai Vichapaiboon - Engineering Writing</title>
    <link>${escapeXml(`${baseUrl}/articles`)}</link>
    <atom:link href="${escapeXml(`${baseUrl}/feed.xml`)}" rel="self" type="application/rss+xml" />
    <description>Production architecture notes, post-mortems, and AI agentic engineering write-ups.</description>
    <language>en-us</language>
${itemsXml}
  </channel>
</rss>`;

  return new NextResponse(rssFeed, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
