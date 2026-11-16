import type * as React from "react";
import { Card, type CardProps } from "./Card";
import { cn } from "./cn";

export interface StatCardProps {
  label: React.ReactNode;
  value: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: CardProps["tone"];
  align?: "left" | "center";
  className?: string;
  valueClassName?: string;
  labelClassName?: string;
  testId?: string;
  valueTestId?: string;
}

/** Standardized KPI / metric summary tile built on top of Card primitive. */
export function StatCard({
  label,
  value,
  subtitle,
  icon,
  tone = "panel",
  align = "left",
  className,
  valueClassName,
  labelClassName,
  testId,
  valueTestId,
}: StatCardProps) {
  return (
    <Card
      tone={tone}
      data-testid={testId}
      className={cn(
        "p-4",
        align === "center" ? "text-center" : undefined,
        className,
      )}
    >
      <div
        className={cn(
          "flex items-center gap-2 text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400",
          align === "center" ? "justify-center" : "justify-between",
        )}
      >
        <span className={cn("text-xs", labelClassName)}>{label}</span>
        {icon ? <span className="shrink-0">{icon}</span> : null}
      </div>
      <div
        data-testid={valueTestId}
        className={cn(
          "mt-1 text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white",
          valueClassName,
        )}
      >
        {value}
      </div>
      {subtitle ? (
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {subtitle}
        </p>
      ) : null}
    </Card>
  );
}
