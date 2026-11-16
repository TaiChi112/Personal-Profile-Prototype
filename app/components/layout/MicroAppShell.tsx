"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type * as React from "react";
import { Badge, type BadgeVariant, cn } from "@/app/components/primitives";

export interface MicroAppShellProps {
  title: string;
  subtitle?: string;
  statusLabel?: string;
  statusVariant?: BadgeVariant;
  statusTestId?: string;
  backHref?: string;
  backLabel?: string;
  theme?: "adaptive" | "dark";
  contentClassName?: string;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}

/** Shared client-safe shell header and container for standalone micro-applications. */
export function MicroAppShell({
  title,
  subtitle,
  statusLabel,
  statusVariant = "accent",
  statusTestId,
  backHref = "/projects",
  backLabel = "Projects",
  theme = "adaptive",
  contentClassName,
  headerActions,
  children,
}: MicroAppShellProps) {
  return (
    <div
      className={
        theme === "dark"
          ? "dark min-h-screen flex flex-col bg-slate-950 text-slate-100"
          : "min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100"
      }
    >
      <header className="relative z-10 scroll-mt-20 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-950/90 backdrop-blur px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{backLabel}</span>
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                {title}
              </h1>
              {statusLabel ? (
                <Badge variant={statusVariant} data-testid={statusTestId}>
                  {statusLabel}
                </Badge>
              ) : null}
            </div>
            {subtitle ? (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {subtitle}
              </p>
            ) : null}
          </div>
        </div>
        {headerActions ? (
          <div className="flex items-center gap-2">{headerActions}</div>
        ) : null}
      </header>
      <main className={cn("flex-1", contentClassName)}>{children}</main>
    </div>
  );
}
