"use client";

import { useEffect, useId, useState } from "react";
import { useTheme } from "next-themes";

type MermaidBlockProps = {
  readonly code: string;
};

export function MermaidBlock({ code }: MermaidBlockProps) {
  const { resolvedTheme } = useTheme();
  const reactId = useId();
  const safeId = `mermaid-${reactId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const trimmed = code.trim();
    if (!trimmed) {
      setError("Empty Mermaid diagram definition.");
      setSvg(null);
      return;
    }

    const renderDiagram = async () => {
      try {
        const mermaidModule = await import("mermaid");
        const mermaid = mermaidModule.default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: resolvedTheme === "dark" ? "dark" : "neutral",
        });

        const uniqueRenderId = `${safeId}-${Math.random().toString(36).slice(2, 8)}`;
        const { svg: renderedSvg } = await mermaid.render(uniqueRenderId, trimmed);
        if (!active) return;
        setSvg(renderedSvg);
        setError(null);
      } catch (err) {
        if (!active) return;
        const message = err instanceof Error ? err.message : "Failed to render Mermaid diagram.";
        setError(message);
        setSvg(null);
      }
    };

    void renderDiagram();
    return () => {
      active = false;
    };
  }, [code, resolvedTheme, safeId]);

  if (error) {
    return (
      <div className="my-5 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/30 p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300 mb-2">
          Mermaid diagram fallback
        </p>
        <p className="text-xs text-amber-700 dark:text-amber-200/90 mb-3">{error}</p>
        <pre className="overflow-x-auto rounded-lg bg-slate-900 text-slate-100 p-3 text-xs font-mono leading-5">
          <code>{code.trim()}</code>
        </pre>
      </div>
    );
  }

  if (!svg) {
    return (
      <div className="my-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
        Rendering diagram...
      </div>
    );
  }

  return (
    <figure className="my-5 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 p-4">
      <div
        className="flex justify-center [&_svg]:max-w-full [&_svg]:h-auto"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    </figure>
  );
}
