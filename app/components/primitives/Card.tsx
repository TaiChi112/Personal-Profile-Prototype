import type * as React from "react";
import { cn } from "./cn";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: "panel" | "elevated" | "accent" | "subtle";
}

const CARD_CLASSES: Record<NonNullable<CardProps["tone"]>, string> = {
  panel:
    "bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl",
  elevated:
    "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl dark:shadow-2xl",
  accent:
    "bg-indigo-50/70 dark:bg-indigo-950/25 border border-indigo-200 dark:border-indigo-500/35 rounded-xl",
  subtle:
    "bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 rounded-lg",
};

/** Consistent surface card primitive backed by platform elevation tokens. */
export function Card({
  tone = "panel",
  className,
  children,
  ...props
}: CardProps) {
  return (
    <div className={cn(CARD_CLASSES[tone], className)} {...props}>
      {children}
    </div>
  );
}
