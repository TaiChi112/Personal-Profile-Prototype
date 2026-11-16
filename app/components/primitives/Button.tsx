"use client";

import type * as React from "react";
import { cn } from "./cn";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "danger"
  | "subtle";

export type ButtonSize = "xs" | "sm" | "md" | "touch" | "icon";

export type ButtonLayout = "inline" | "card";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  layout?: ButtonLayout;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-indigo-600 hover:bg-indigo-500 text-white border border-indigo-500/40 shadow-sm",
  secondary:
    "bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-100 dark:border-slate-700",
  outline:
    "bg-transparent hover:bg-slate-100 text-slate-700 border border-slate-300 dark:hover:bg-slate-800/70 dark:text-slate-200 dark:border-slate-700",
  ghost:
    "bg-transparent hover:bg-slate-100 text-slate-600 border border-transparent dark:hover:bg-slate-800/60 dark:text-slate-300",
  danger:
    "bg-rose-600/95 hover:bg-rose-500 text-white border border-rose-500/40",
  subtle:
    "bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-900/90 dark:hover:bg-slate-800 dark:text-slate-300 dark:border-slate-800",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: "px-2 py-1.5 text-[10px] rounded-lg",
  sm: "px-3 py-1.5 text-xs rounded-lg",
  md: "px-4 py-2 text-xs sm:text-sm rounded-xl",
  touch: "min-h-[44px] px-4 py-2 text-xs sm:text-sm rounded-xl",
  icon: "p-2 rounded-lg",
};

/** Standardized accessible action button sharing workspace focus and variant tokens. */
export function Button({
  variant = "primary",
  size = "sm",
  layout = "inline",
  type = "button",
  className,
  children,
  ...props
}: ButtonProps) {
  const layoutClasses =
    layout === "card"
      ? "flex flex-col items-stretch justify-between text-left w-full"
      : "inline-flex items-center justify-center gap-1.5";

  return (
    <button
      type={type}
      className={cn(
        layoutClasses,
        "font-semibold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
