import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://taichi112.works";
  const lastModified = new Date();

  return [
    { url: `${baseUrl}/`, lastModified },
    { url: `${baseUrl}/projects`, lastModified },
    { url: `${baseUrl}/articles`, lastModified },
    { url: `${baseUrl}/en/docs`, lastModified },
    { url: `${baseUrl}/th/docs`, lastModified },
    { url: `${baseUrl}/resume`, lastModified },
  ];
}
