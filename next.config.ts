import path from "node:path";
import type { NextConfig } from "next";
import { createMDX } from "fumadocs-mdx/next";
import withPWA from "@ducanh2912/next-pwa";

const withMDX = createMDX();

const nextConfig: NextConfig = {
  output: process.env.VERCEL ? undefined : "standalone",
  outputFileTracingRoot: path.resolve(__dirname, "../../"),
  outputFileTracingIncludes: {
    "/**": ["./content/**/*"],
  },
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
    qualities: [75, 90, 95],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
    ],
  },
  compiler: {
    removeConsole:
      process.env.NODE_ENV === "production" ? { exclude: ["error"] } : false,
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "framer-motion", "recharts"],
  },
  async redirects() {
    return [
      { source: "/blogs", destination: "/articles", permanent: true },
      { source: "/blogs/:slug*", destination: "/articles", permanent: true },
    ];
  },
};

export default withMDX(
  withPWA({ dest: "public", disable: process.env.NODE_ENV === "development" })(
    nextConfig,
  ),
);
