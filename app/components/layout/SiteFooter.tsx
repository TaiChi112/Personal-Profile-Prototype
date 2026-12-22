"use client";

import Link from "next/link";
import { useSessionStore } from "@/app/store/useSessionStore";

export function SiteFooter() {
  const isAdmin = useSessionStore((s) => s.isAdmin);

  return (
    <footer className="print:hidden border-t border-slate-200 dark:border-slate-800/80 bg-white/40 dark:bg-slate-950/60 mt-16">
      <div className="max-w-6xl mx-auto px-4 pt-8 pb-20 sm:py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-600 dark:text-slate-400">
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-2">
          <a
            href="mailto:contact.anothai.v@gmail.com"
            className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
          >
            contact.anothai.v@gmail.com
          </a>
          <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">
            /
          </span>
          <a
            href="https://github.com/TaiChi112"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
          >
            GitHub
          </a>
          <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">
            /
          </span>
          <a
            href="https://www.linkedin.com/in/anothai-vichapaiboon-a88790260/"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
          >
            LinkedIn
          </a>
        </div>

        {isAdmin && (
          <Link
            href="/admin"
            className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
          >
            Admin
          </Link>
        )}
      </div>
    </footer>
  );
}
