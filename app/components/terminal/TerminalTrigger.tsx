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

    const handleOpenEvent = () => setIsOpen(true);

    window.addEventListener("keydown", handleGlobalKeyDown);
    window.addEventListener("taichi:open-terminal", handleOpenEvent);
    return () => {
      window.removeEventListener("keydown", handleGlobalKeyDown);
      window.removeEventListener("taichi:open-terminal", handleOpenEvent);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <TerminalModal
      isOpen={isOpen}
      onClose={() => setIsOpen(false)}
      initialTheme={initialTheme}
    />
  );
}
