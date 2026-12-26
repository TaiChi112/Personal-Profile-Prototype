"use client";

import { useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { Check, Copy } from "lucide-react";

const MermaidBlock = dynamic(
  () => import("./MermaidBlock").then((mod) => mod.MermaidBlock),
  {
    ssr: false,
    loading: () => (
      <div className="my-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
        Loading diagram...
      </div>
    ),
  },
);

const ChartBlock = dynamic(
  () => import("./ChartBlock").then((mod) => mod.ChartBlock),
  {
    ssr: false,
    loading: () => (
      <div className="my-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
        Loading chart...
      </div>
    ),
  },
);

export type MarkdownHeading = {
  readonly id: string;
  readonly text: string;
};

export type SafeMarkdownHref = {
  readonly href: string;
  readonly external: boolean;
};

type MarkdownProseProps = {
  readonly content: string;
};

/**
 * Produces a deterministic URL-safe anchor id for a Markdown heading.
 */
export function slugifyHeading(text: string): string {
  const slug = text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return slug || "section";
}

function nextUniqueHeadingId(text: string, seen: Map<string, number>): string {
  const base = slugifyHeading(text);
  const count = (seen.get(base) ?? 0) + 1;
  seen.set(base, count);
  return count === 1 ? base : `${base}-${count}`;
}

/**
 * Extracts all level-2 Markdown headings (`## `) outside fenced code blocks
 * with deterministic deduplicated anchor IDs matching rendered output.
 */
export function extractMarkdownHeadings(content: string): MarkdownHeading[] {
  const headings: MarkdownHeading[] = [];
  const seen = new Map<string, number>();
  const segments = content.split(/(```[\s\S]*?```)/g);

  for (const segment of segments) {
    if (segment.startsWith("```") && segment.endsWith("```")) {
      continue;
    }
    const blocks = segment
      .split(/\n{2,}/)
      .map((block) => block.trim())
      .filter(Boolean);

    for (const block of blocks) {
      if (block.startsWith("## ") && !block.startsWith("### ")) {
        const text = block.slice(3).trim();
        if (text) {
          headings.push({
            id: nextUniqueHeadingId(text, seen),
            text,
          });
        }
      }
    }
  }

  return headings;
}

/**
 * Validates Markdown link targets, blocking dangerous schemes (e.g. `javascript:`).
 */
export function sanitizeMarkdownHref(rawUrl: string): SafeMarkdownHref | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }

  if (
    trimmed.startsWith("/") &&
    !trimmed.startsWith("//")
  ) {
    return { href: trimmed, external: false };
  }

  if (
    trimmed.startsWith("#") ||
    trimmed.startsWith("./") ||
    trimmed.startsWith("../")
  ) {
    return { href: trimmed, external: false };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return { href: parsed.toString(), external: true };
    }
    if (parsed.protocol === "mailto:") {
      return { href: parsed.toString(), external: false };
    }
    return null;
  } catch {
    return null;
  }
}

function CodeBlock({
  code,
  language,
}: {
  readonly code: string;
  readonly language: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="my-5 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-900 dark:bg-slate-950">
      <div className="flex items-center justify-between gap-2 px-4 py-2 border-b border-slate-800 bg-slate-950/70 text-xs font-mono text-slate-400">
        <span className="uppercase tracking-wider">{language || "text"}</span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copy code"
          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-slate-300 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check size={13} className="text-emerald-400" />
              <span className="text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy size={13} />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 text-xs leading-6 font-mono text-slate-100">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderInlineFormatting(text: string): ReactNode[] {
  const parts = text.split(/(\[[^\]]+\]\([^)\s]+\)|\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, index) => {
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
    if (linkMatch) {
      const label = linkMatch[1] ?? "";
      const rawUrl = linkMatch[2] ?? "";
      const safeHref = sanitizeMarkdownHref(rawUrl);

      if (!safeHref) {
        return <span key={`l-plain-${index}`}>{label}</span>;
      }

      if (safeHref.external) {
        return (
          <a
            key={`l-ext-${index}`}
            href={safeHref.href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-indigo-600 dark:text-indigo-400 underline underline-offset-2 hover:text-indigo-700 dark:hover:text-indigo-300 font-medium transition-colors"
          >
            {label}
          </a>
        );
      }

      return (
        <a
          key={`l-int-${index}`}
          href={safeHref.href}
          className="text-indigo-600 dark:text-indigo-400 underline underline-offset-2 hover:text-indigo-700 dark:hover:text-indigo-300 font-medium transition-colors"
        >
          {label}
        </a>
      );
    }

    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong
          key={`b-${index}`}
          className="font-semibold text-slate-900 dark:text-slate-100"
        >
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={`c-${index}`}
          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800/90 text-indigo-700 dark:text-indigo-300 font-mono text-[0.875em] border border-slate-200 dark:border-slate-700/80"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={`t-${index}`}>{part}</span>;
  });
}

export function MarkdownProse({ content }: MarkdownProseProps) {
  const segments = content.split(/(```[\s\S]*?```)/g);
  const seenHeadingIds = new Map<string, number>();

  return (
    <div className="space-y-4 text-[15px] leading-7 text-slate-700 dark:text-slate-300">
      {segments.map((segment, segIndex) => {
        if (segment.startsWith("```") && segment.endsWith("```")) {
          const rawFence = segment.slice(3, -3);
          const langMatch = rawFence.match(/^([a-zA-Z0-9_-]*)\r?\n/);
          const language = (langMatch?.[1] ?? "").trim().toLowerCase();
          const inner = langMatch ? rawFence.slice(langMatch[0].length) : rawFence;

          if (language === "mermaid") {
            return <MermaidBlock key={`mermaid-${segIndex}`} code={inner.trimEnd()} />;
          }

          if (language === "chart") {
            return <ChartBlock key={`chart-${segIndex}`} raw={inner.trimEnd()} />;
          }

          return (
            <CodeBlock
              key={`code-${segIndex}`}
              code={inner.trimEnd()}
              language={language}
            />
          );
        }

        const blocks = segment
          .split(/\n{2,}/)
          .map((block) => block.trim())
          .filter(Boolean);

        return blocks.map((block, blockIndex) => {
          const key = `s-${segIndex}-b-${blockIndex}`;

          if (block.startsWith("### ")) {
            return (
              <h3
                key={key}
                className="text-base font-semibold text-slate-900 dark:text-slate-100 pt-4 pb-1"
              >
                {block.slice(4).trim()}
              </h3>
            );
          }

          if (block.startsWith("## ")) {
            const headingText = block.slice(3).trim();
            const headingId = nextUniqueHeadingId(headingText, seenHeadingIds);
            return (
              <h2
                key={key}
                id={headingId}
                className="scroll-mt-24 text-xl font-semibold text-slate-900 dark:text-white pt-6 pb-2 border-b border-slate-200 dark:border-slate-800/80"
              >
                {headingText}
              </h2>
            );
          }

          const lines = block.split("\n").map((line) => line.trim());

          const isTable =
            lines.length >= 2 &&
            lines.every((line) => line.startsWith("|")) &&
            /^\|[\s:|-]+\|?$/.test(lines[1] ?? "");

          if (isTable) {
            const parseRow = (row: string) =>
              row
                .replace(/^\|/, "")
                .replace(/\|$/, "")
                .split("|")
                .map((cell) => cell.trim());

            const headers = parseRow(lines[0] ?? "");
            const rows = lines.slice(2).map(parseRow);

            return (
              <div
                key={key}
                className="overflow-x-auto my-5 rounded-xl border border-slate-200 dark:border-slate-800"
              >
                <table className="w-full text-left text-sm border-collapse">
                  <thead className="bg-slate-50 dark:bg-slate-900/80 text-slate-900 dark:text-slate-100 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      {headers.map((header, hIndex) => (
                        <th
                          key={`${key}-h-${hIndex}`}
                          className="px-4 py-2.5 font-semibold whitespace-nowrap"
                        >
                          {renderInlineFormatting(header)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-950/40">
                    {rows.map((row, rIndex) => (
                      <tr key={`${key}-r-${rIndex}`}>
                        {row.map((cell, cIndex) => (
                          <td
                            key={`${key}-r-${rIndex}-c-${cIndex}`}
                            className="px-4 py-2.5 text-slate-700 dark:text-slate-300 align-top"
                          >
                            {renderInlineFormatting(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }

          if (lines.every((line) => line.startsWith("- ") || /^\d+\.\s/.test(line))) {
            return (
              <ul
                key={key}
                className="list-disc list-outside ml-5 space-y-2 text-slate-700 dark:text-slate-300"
              >
                {lines.map((line, lineIndex) => (
                  <li key={`${key}-l-${lineIndex}`} className="leading-7">
                    {renderInlineFormatting(line.replace(/^(-|\d+\.)\s+/, ""))}
                  </li>
                ))}
              </ul>
            );
          }

          return (
            <p key={key} className="leading-7 text-slate-700 dark:text-slate-300">
              {renderInlineFormatting(block)}
            </p>
          );
        });
      })}
    </div>
  );
}
