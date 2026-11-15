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

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-indigo-600 hover:bg-indigo-500 text-white border border-indigo-500/40 shadow-sm",
  secondary:
    "bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700",
  outline:
    "bg-transparent hover:bg-slate-800/70 text-slate-200 border border-slate-700",
  ghost:
    "bg-transparent hover:bg-slate-800/60 text-slate-300 border border-transparent",
  danger:
    "bg-rose-600/90 hover:bg-rose-500 text-white border border-rose-500/40",
  subtle:
    "bg-slate-900/90 hover:bg-slate-800 text-slate-300 border border-slate-800",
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
  type = "button",
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 font-semibold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400",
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
