import type * as React from "react";
import { cn } from "./cn";

export type AlertTone = "info" | "success" | "warning" | "danger";

export interface AlertBannerProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: AlertTone;
  icon?: React.ReactNode;
}

const ALERT_CLASSES: Record<AlertTone, string> = {
  info: "bg-indigo-50 border-indigo-200 text-indigo-900 dark:bg-indigo-950/35 dark:border-indigo-500/40 dark:text-indigo-200",
  success:
    "bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/35 dark:border-emerald-500/40 dark:text-emerald-300",
  warning:
    "bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/35 dark:border-amber-500/40 dark:text-amber-200",
  danger:
    "bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-950/35 dark:border-rose-500/40 dark:text-rose-200",
};

/** Unified callout banner for scope drift, offline failover, and validation notices. */
export function AlertBanner({
  tone = "info",
  icon,
  className,
  children,
  ...props
}: AlertBannerProps) {
  return (
    <div
      role="status"
      className={cn(
        "flex items-center gap-2 px-3 py-2 rounded-xl border text-xs",
        ALERT_CLASSES[tone],
        className,
      )}
      {...props}
    >
      {icon ? <span className="shrink-0">{icon}</span> : null}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
