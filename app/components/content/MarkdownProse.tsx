"use client";

import type { ReactNode } from "react";
import dynamic from "next/dynamic";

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

type MarkdownProseProps = {
  readonly content: string;
};

function renderInlineFormatting(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={`b-${index}`} className="font-semibold text-slate-900 dark:text-slate-100">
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
            <pre
              key={`code-${segIndex}`}
              className="overflow-x-auto rounded-xl bg-slate-900 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 text-xs leading-6 font-mono text-slate-100 my-5"
            >
              <code>{inner.trimEnd()}</code>
            </pre>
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
            return (
              <h2
                key={key}
                className="text-xl font-semibold text-slate-900 dark:text-white pt-6 pb-2 border-b border-slate-200 dark:border-slate-800/80"
              >
                {block.slice(3).trim()}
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
              <ul key={key} className="list-disc list-outside ml-5 space-y-2 text-slate-700 dark:text-slate-300">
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
