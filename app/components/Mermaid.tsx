"use client";

import dynamic from "next/dynamic";

const MermaidBlock = dynamic(
  () => import("./content/MermaidBlock").then((mod) => mod.MermaidBlock),
  {
    ssr: false,
    loading: () => (
      <div className="animate-pulse bg-gray-100 dark:bg-gray-800 h-32 w-full rounded-lg my-6" />
    ),
  },
);

export function Mermaid({ chart }: { readonly chart: string }) {
  return <MermaidBlock code={chart} />;
}