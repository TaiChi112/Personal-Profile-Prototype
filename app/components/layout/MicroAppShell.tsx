"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type * as React from "react";
import { Badge, type BadgeVariant } from "@/app/components/primitives";

export interface MicroAppShellProps {
  title: string;
  subtitle?: string;
  statusLabel?: string;
  statusVariant?: BadgeVariant;
  backHref?: string;
  backLabel?: string;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}

/** Shared client-safe shell header and container for standalone micro-applications. */
export function MicroAppShell({
  title,
  subtitle,
  statusLabel,
  statusVariant = "accent",
  backHref = "/projects",
  backLabel = "Projects",
  headerActions,
  children,
}: MicroAppShellProps) {
  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-40 border-b border-slate-800 bg-slate-950/90 backdrop-blur px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{backLabel}</span>
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-bold text-white truncate">
                {title}
              </h1>
              {statusLabel ? (
                <Badge variant={statusVariant}>{statusLabel}</Badge>
              ) : null}
            </div>
            {subtitle ? (
              <p className="text-[11px] text-slate-400 truncate">{subtitle}</p>
            ) : null}
          </div>
        </div>
        {headerActions ? (
          <div className="flex items-center gap-2">{headerActions}</div>
        ) : null}
      </header>
      <main className="flex-1">{children}</main>
    </div>
  );
}
