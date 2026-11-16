"use client";

import { cn } from "./cn";

export interface TabOption<T extends string = string> {
  id: T;
  label: string;
  testId?: string;
}

export interface TabsProps<T extends string = string> {
  options: ReadonlyArray<TabOption<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  className?: string;
}

/** Accessible tablist strip with ARIA selected state and theme alignment. */
export function Tabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel = "View tabs",
  className,
}: TabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "flex items-center gap-1 bg-slate-100 dark:bg-slate-950 p-1 rounded-lg border border-slate-200 dark:border-slate-800",
        className,
      )}
    >
      {options.map((tab) => {
        const active = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            data-testid={tab.testId}
            onClick={() => onChange(tab.id)}
            className={cn(
              "flex-1 py-1 px-1.5 rounded text-[10px] font-medium cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400",
              active
                ? "bg-indigo-600 text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200",
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
