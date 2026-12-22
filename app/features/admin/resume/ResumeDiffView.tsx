"use client";

import type { FieldDiffItem } from "@/lib/resume/diff";

interface ResumeDiffViewProps {
  diffs: { en: FieldDiffItem[]; th: FieldDiffItem[] };
  baseLabel: string;
  targetLabel: string;
}

const BADGE_CLASS: Record<FieldDiffItem["status"], string> = {
  added: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  removed: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
  modified: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
};

function DiffList({ items }: { items: FieldDiffItem[] }) {
  if (items.length === 0) {
    return (
      <p className="text-xs text-slate-600 dark:text-slate-400 py-4 text-center border border-dashed border-slate-300 dark:border-slate-800 rounded-lg">
        No differences detected for this locale.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {items.map((item, idx) => (
        <div
          key={`${item.section}-${item.key}-${idx}`}
          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-3 text-xs space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-slate-800 dark:text-slate-200 break-all">
              {item.section}.{item.key}
            </span>
            <span className={`px-2 py-0.5 rounded border uppercase text-[10px] font-semibold shrink-0 ${BADGE_CLASS[item.status]}`}>
              {item.status}
            </span>
          </div>
          {item.before ? (
            <div className="rounded bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 px-2 py-1 text-rose-900 dark:text-rose-200/90 break-words">
              <span className="font-semibold text-rose-600 dark:text-rose-400 mr-1">-</span>
              {item.before}
            </div>
          ) : null}
          {item.after ? (
            <div className="rounded bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/40 px-2 py-1 text-emerald-900 dark:text-emerald-200/90 break-words">
              <span className="font-semibold text-emerald-600 dark:text-emerald-400 mr-1">+</span>
              {item.after}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export function ResumeDiffView({ diffs, baseLabel, targetLabel }: ResumeDiffViewProps) {
  return (
    <div className="space-y-6">
      <div className="text-xs text-slate-600 dark:text-slate-400">
        Comparing <span className="text-slate-900 dark:text-slate-200 font-medium">{baseLabel}</span> vs{" "}
        <span className="text-slate-900 dark:text-slate-200 font-medium">{targetLabel}</span>
      </div>
      <div className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
          English ({diffs.en.length} changes)
        </h3>
        <DiffList items={diffs.en} />
      </div>
      <div className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
          Thai ({diffs.th.length} changes)
        </h3>
        <DiffList items={diffs.th} />
      </div>
    </div>
  );
}
