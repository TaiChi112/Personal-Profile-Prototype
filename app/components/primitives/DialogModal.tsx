"use client";

import { X } from "lucide-react";
import type * as React from "react";
import { useEffect } from "react";
import { cn } from "./cn";

export interface DialogModalProps {
  open: boolean;
  onClose: () => void;
  titleId: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  closeLabel?: string;
  closeTestId?: string;
  dialogTestId?: string;
  maxWidthClass?: string;
  closeOnBackdropClick?: boolean;
  children: React.ReactNode;
}

/** Accessible modal dialog with Escape dismissal, ARIA dialog semantics, and standard header. */
export function DialogModal({
  open,
  onClose,
  titleId,
  title,
  subtitle,
  closeLabel = "Close dialog",
  closeTestId,
  dialogTestId,
  maxWidthClass = "max-w-md",
  closeOnBackdropClick = false,
  children,
}: DialogModalProps) {
  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-testid={dialogTestId}
      onClick={
        closeOnBackdropClick
          ? (event) => {
              if (event.target === event.currentTarget) onClose();
            }
          : undefined
      }
      onKeyDown={
        closeOnBackdropClick
          ? (event) => {
              if (event.key === "Escape") onClose();
            }
          : undefined
      }
      className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4"
    >
      <div
        className={cn(
          "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl w-full p-5 shadow-2xl max-h-[90vh] flex flex-col",
          maxWidthClass,
        )}
      >
        <div className="shrink-0">
          <div className="flex items-start justify-between gap-2 mb-1">
            <h3
              id={titleId}
              className="text-base font-bold text-slate-900 dark:text-white"
            >
              {title}
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label={closeLabel}
              data-testid={closeTestId}
              className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {subtitle ? (
            <div className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              {subtitle}
            </div>
          ) : null}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto pr-1">{children}</div>
      </div>
    </div>
  );
}
