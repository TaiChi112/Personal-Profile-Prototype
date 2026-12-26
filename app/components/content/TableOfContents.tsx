"use client";

import { useEffect, useState } from "react";
import { List } from "lucide-react";
import type { MarkdownHeading } from "./MarkdownProse";

type TableOfContentsProps = {
  readonly headings: readonly MarkdownHeading[];
  readonly variant: "mobile" | "desktop";
};

export function TableOfContents({ headings, variant }: TableOfContentsProps) {
  const [activeId, setActiveId] = useState<string>(headings[0]?.id ?? "");

  useEffect(() => {
    if (variant !== "desktop" || headings.length < 2) {
      return;
    }
    if (typeof window === "undefined" || typeof IntersectionObserver === "undefined") {
      return;
    }

    const elements = headings
      .map((heading) => document.getElementById(heading.id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const visibleEntries = entries
          .filter((entry) => entry.isIntersecting)
          .sort(
            (a, b) =>
              a.boundingClientRect.top - b.boundingClientRect.top,
          );

        if (visibleEntries[0]?.target.id) {
          setActiveId(visibleEntries[0].target.id);
        }
      },
      {
        rootMargin: "-96px 0px -65% 0px",
        threshold: [0, 1],
      },
    );

    for (const element of elements) {
      observer.observe(element);
    }

    return () => {
      observer.disconnect();
    };
  }, [headings, variant]);

  if (headings.length < 2) {
    return null;
  }

  if (variant === "mobile") {
    return (
      <details className="xl:hidden mb-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 px-4 py-3">
        <summary className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-600 dark:text-slate-300 cursor-pointer select-none">
          <List size={14} className="text-indigo-600 dark:text-indigo-400" />
          On This Page ({headings.length})
        </summary>
        <nav aria-label="Table of contents" className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800">
          <ul className="space-y-2 text-sm">
            {headings.map((heading) => (
              <li key={heading.id}>
                <a
                  href={`#${heading.id}`}
                  className="block text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                >
                  {heading.text}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </details>
    );
  }

  return (
    <aside
      aria-label="Table of contents"
      className="hidden xl:block sticky top-24 self-start max-h-[calc(100vh-8rem)] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-4"
    >
      <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
        <List size={13} className="text-indigo-600 dark:text-indigo-400" />
        On This Page
      </div>
      <nav>
        <ul className="space-y-1.5 border-l border-slate-200 dark:border-slate-800">
          {headings.map((heading) => {
            const isActive = activeId === heading.id;
            return (
              <li key={heading.id}>
                <a
                  href={`#${heading.id}`}
                  onClick={() => setActiveId(heading.id)}
                  className={`block pl-3 py-1 -ml-px border-l-2 text-xs leading-5 transition-colors ${
                    isActive
                      ? "border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400 font-semibold"
                      : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:border-slate-400 dark:hover:border-slate-600"
                  }`}
                >
                  {heading.text}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}
