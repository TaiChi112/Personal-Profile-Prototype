import type * as React from "react";
import { cn } from "./cn";

export type BadgeVariant =
  | "neutral"
  | "accent"
  | "info"
  | "success"
  | "warning"
  | "danger";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  neutral: "bg-slate-900 text-slate-300 border-slate-700",
  accent: "bg-indigo-950/60 text-indigo-300 border-indigo-500/40",
  info: "bg-cyan-950/60 text-cyan-300 border-cyan-500/40",
  success: "bg-emerald-950/60 text-emerald-300 border-emerald-500/35",
  warning: "bg-amber-950/60 text-amber-300 border-amber-500/40",
  danger: "bg-rose-950/60 text-rose-300 border-rose-500/40",
};

/** Semantic status pill aligned with platform surface and contrast tokens. */
export function Badge({
  variant = "neutral",
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-mono font-semibold",
        BADGE_CLASSES[variant],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}
