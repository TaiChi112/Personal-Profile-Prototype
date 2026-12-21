import type { Metadata } from "next";

const title = "Anothai Vichapaiboon (TaiChi) | Software Engineer & AI Agentic Orchestrator";
const description =
  "Software engineer building reliable TypeScript/Bun, Next.js/Elysia, and MCP-powered enterprise AI agent workflows in Bangkok, Thailand.";

export const defaultMetadata: Metadata = {
  metadataBase: new URL("https://taichi112.works"),
  title: {
    default: title,
    template: "%s | TaiChi112",
  },
  description,
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://taichi112.works",
    title,
    description,
    siteName: "taichi112.works",
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
  },
  icons: {
    icon: "/favicon.ico",
  },
};
