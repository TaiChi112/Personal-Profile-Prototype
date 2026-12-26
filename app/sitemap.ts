import type { MetadataRoute } from "next";
import { fetchAllKeystaticData } from "./lib/content-fetcher";

function toSafeDate(raw: string | undefined, fallback: Date): Date {
  if (!raw) {
    return fallback;
  }
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = (
    process.env.NEXT_PUBLIC_BASE_URL || "https://taichi112.works"
  ).replace(/\/+$/, "");
  const fallbackDate = new Date();

  const staticEntries: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, lastModified: fallbackDate },
    { url: `${baseUrl}/projects`, lastModified: fallbackDate },
    { url: `${baseUrl}/articles`, lastModified: fallbackDate },
    { url: `${baseUrl}/en/docs`, lastModified: fallbackDate },
    { url: `${baseUrl}/th/docs`, lastModified: fallbackDate },
    { url: `${baseUrl}/resume`, lastModified: fallbackDate },
    { url: `${baseUrl}/contact`, lastModified: fallbackDate },
  ];

  try {
    const { projectsList, articlesList } = await fetchAllKeystaticData({
      includeBody: false,
    });

    const projectEntries: MetadataRoute.Sitemap = projectsList.map((project) => ({
      url: `${baseUrl}/projects/${encodeURIComponent(project.slug ?? project.id)}`,
      lastModified: toSafeDate(project.date, fallbackDate),
    }));

    const articleEntries: MetadataRoute.Sitemap = articlesList.map((article) => ({
      url: `${baseUrl}/articles/${encodeURIComponent(article.slug)}`,
      lastModified: toSafeDate(article.publishedAt, fallbackDate),
    }));

    return [...staticEntries, ...projectEntries, ...articleEntries];
  } catch {
    return staticEntries;
  }
}
