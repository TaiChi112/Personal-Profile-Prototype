"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { TerminalTheme } from "./types";

const TerminalModal = dynamic(
  () => import("./TerminalModal").then((mod) => mod.TerminalModal),
  { ssr: false },
);

export interface TerminalTriggerProps {
  initialTheme?: TerminalTheme;
  className?: string;
}

export function TerminalTrigger({
  initialTheme = "cyberpunk",
  className = "",
}: TerminalTriggerProps) {
  const [isOpen, setIsOpen] = useState<boolean>(false);

  useEffect(() => {
    const handleGlobalKeyDown = (e: globalThis.KeyboardEvent) => {
      // Toggle on Ctrl+Shift+T or Cmd+Shift+T
      if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        e.key.toLowerCase() === "t"
      ) {
        e.preventDefault();
        setIsOpen((prev) => !prev);
        return;
      }

      // Toggle on Tilde / Backquote key ` or ~
      if (e.key === "`" || e.key === "~") {
        const target = e.target as HTMLElement | null;
        const isEditing =
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.isContentEditable);

        // If user is editing in a field outside our terminal, do not hijack unless terminal is already open
        if (!isOpen && isEditing) {
          return;
        }

        e.preventDefault();
        setIsOpen((prev) => !prev);
        return;
      }

      // Close on Escape if open
      if (e.key === "Escape" && isOpen) {
        e.preventDefault();
        setIsOpen(false);
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => {
      window.removeEventListener("keydown", handleGlobalKeyDown);
    };
  }, [isOpen]);

  return (
    <>
      {/* Floating HUD Button */}
      <aside
        className={`fixed bottom-4 left-4 sm:bottom-6 sm:left-6 z-40 flex items-center print:hidden ${className}`}
        aria-label="Interactive Terminal Controls"
      >
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="group relative flex items-center gap-2 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-full font-mono text-xs font-semibold bg-white/95 dark:bg-slate-900/90 hover:bg-slate-50 dark:hover:bg-slate-900 text-indigo-700 dark:text-indigo-300 border border-slate-300 dark:border-slate-700 hover:border-indigo-500/70 shadow-lg transition-all duration-200 backdrop-blur-md cursor-pointer"
          aria-label="Open Interactive Terminal (~ or Ctrl+Shift+T)"
          title="Open Terminal (~ or Ctrl+Shift+T)"
        >
          {/* Status Dot */}
          <span
            className="w-2 h-2 rounded-full bg-indigo-500 dark:bg-indigo-400"
            aria-hidden="true"
          />

          {/* Terminal Label */}
          <span className="tracking-wide text-indigo-700 dark:text-indigo-300 group-hover:text-slate-900 dark:group-hover:text-white transition-colors">
            &gt;_ TERMINAL
          </span>

          {/* Shortcut Key Badge */}
          <span
            className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
            aria-hidden="true"
          >
            ~
          </span>
        </button>
      </aside>

      {/* Terminal Modal Component (lazy-loaded on demand) */}
      {isOpen ? (
        <TerminalModal
          isOpen={isOpen}
          onClose={() => setIsOpen(false)}
          initialTheme={initialTheme}
        />
      ) : null}
    </>
  );
}
