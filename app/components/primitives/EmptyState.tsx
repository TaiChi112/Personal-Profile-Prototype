import type * as React from "react";
import { Card } from "./Card";
import { cn } from "./cn";

export interface EmptyStateProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

/** Standardized empty / placeholder state block for tables, lists, and idle views. */
export function EmptyState({
  title,
  description,
  icon,
  action,
  className,
}: EmptyStateProps) {
  return (
    <Card
      tone="subtle"
      className={cn(
        "p-6 flex flex-col items-center justify-center text-center gap-2",
        className,
      )}
    >
      {icon ? (
        <div className="text-slate-400 dark:text-slate-500">{icon}</div>
      ) : null}
      <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
        {title}
      </p>
      {description ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </Card>
  );
}
