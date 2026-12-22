"use client";

import type { ReactNode } from "react";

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
          const inner = segment.slice(3, -3).replace(/^[a-zA-Z0-9_-]*\n/, "");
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
