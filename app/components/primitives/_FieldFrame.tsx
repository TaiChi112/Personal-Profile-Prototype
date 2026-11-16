"use client";

import type * as React from "react";
import { cn } from "./cn";

export type FieldControlSize = "sm" | "md";

const CONTROL_SIZE_CLASSES: Record<FieldControlSize, string> = {
  sm: "px-2.5 py-1.5 text-xs rounded-lg",
  md: "px-3 py-2 text-sm rounded-xl",
};

/** Build unified border, surface, focus, and validation styles for form controls. */
export function buildFieldControlClassName({
  hasError,
  controlSize = "md",
  className,
}: {
  hasError?: boolean;
  controlSize?: FieldControlSize;
  className?: string;
}): string {
  return cn(
    "w-full border bg-white text-slate-900 placeholder:text-slate-400 transition",
    "dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400",
    "disabled:opacity-50 disabled:cursor-not-allowed",
    hasError
      ? "border-rose-400 dark:border-rose-500/70"
      : "border-slate-300 dark:border-slate-700",
    CONTROL_SIZE_CLASSES[controlSize],
    className,
  );
}

export interface FieldFrameProps {
  id: string;
  label?: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  className?: string;
  children: (describedBy: string | undefined) => React.ReactNode;
}

/** Shared accessible label, hint, and validation error layout wrapper for form controls. */
export function FieldFrame({
  id,
  label,
  hint,
  error,
  className,
  children,
}: FieldFrameProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("space-y-1.5", className)}>
      {label ? (
        <label
          htmlFor={id}
          className="block text-xs font-medium text-slate-700 dark:text-slate-300"
        >
          {label}
        </label>
      ) : null}
      {children(describedBy)}
      {error ? (
        <p
          id={errorId}
          role="alert"
          className="text-[11px] text-rose-600 dark:text-rose-400"
        >
          {error}
        </p>
      ) : null}
      {hint && !error ? (
        <p
          id={hintId}
          className="text-[11px] text-slate-500 dark:text-slate-400"
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
}
