"use client";

import { useEffect, useState } from "react";
import type {
  ContentKind,
  PublicViewCountEntry,
} from "@/lib/metrics/content-views";

export interface ContentViewCountsState {
  readonly counts: Readonly<Record<string, PublicViewCountEntry>>;
  readonly isOwner: boolean;
  readonly threshold: number;
  readonly loading: boolean;
}

const DEFAULT_THRESHOLD = 50;
const DWELL_MS = 5_000;

export function useContentViewCounts(kind: ContentKind): ContentViewCountsState {
  const [state, setState] = useState<ContentViewCountsState>({
    counts: {},
    isOwner: false,
    threshold: DEFAULT_THRESHOLD,
    loading: true,
  });

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function load() {
      try {
        const res = await fetch(`/api/metrics/views?kind=${encodeURIComponent(kind)}`, {
          method: "GET",
          credentials: "same-origin",
          signal: controller.signal,
        });

        if (!res.ok) {
          if (active) {
            setState((prev) => ({ ...prev, loading: false }));
          }
          return;
        }

        const data = (await res.json()) as {
          threshold?: unknown;
          isOwner?: unknown;
          counts?: unknown;
        };

        if (!active) {
          return;
        }

        const parsedCounts =
          typeof data.counts === "object" && data.counts !== null
            ? (data.counts as Record<string, PublicViewCountEntry>)
            : {};

        setState({
          counts: parsedCounts,
          isOwner: data.isOwner === true,
          threshold:
            typeof data.threshold === "number"
              ? data.threshold
              : DEFAULT_THRESHOLD,
          loading: false,
        });
      } catch {
        if (active) {
          setState((prev) => ({ ...prev, loading: false }));
        }
      }
    }

    void load();

    return () => {
      active = false;
      controller.abort();
    };
  }, [kind]);

  return state;
}

export function useTrackContentView(
  kind: ContentKind,
  slug: string | null,
): void {
  useEffect(() => {
    if (!slug || typeof window === "undefined" || typeof document === "undefined") {
      return;
    }

    const normalizedSlug = slug.trim().toLowerCase();
    if (!normalizedSlug) {
      return;
    }

    const storageKey = `viewed:${kind}:${normalizedSlug}`;
    try {
      if (window.sessionStorage.getItem(storageKey) === "1") {
        return;
      }
    } catch {
      // sessionStorage may be blocked in strict privacy modes; proceed safely.
    }

    let elapsedMs = 0;
    let visibleSince: number | null = null;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let sent = false;

    const clearTimer = () => {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
    };

    const sendBeaconView = () => {
      if (sent) {
        return;
      }
      sent = true;
      clearTimer();

      try {
        window.sessionStorage.setItem(storageKey, "1");
      } catch {
        // Ignore storage quota / privacy mode errors.
      }

      void fetch("/api/metrics/views", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        keepalive: true,
        body: JSON.stringify({ kind, slug: normalizedSlug }),
      }).catch(() => {
        // Fail silently; reader metrics are non-blocking.
      });
    };

    const startOrResume = () => {
      if (sent || document.visibilityState !== "visible") {
        return;
      }
      const remaining = Math.max(0, DWELL_MS - elapsedMs);
      visibleSince = Date.now();
      clearTimer();
      timerId = setTimeout(sendBeaconView, remaining);
    };

    const pause = () => {
      if (visibleSince !== null) {
        elapsedMs += Date.now() - visibleSince;
        visibleSince = null;
      }
      clearTimer();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        startOrResume();
      } else {
        pause();
      }
    };

    if (document.visibilityState === "visible") {
      startOrResume();
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearTimer();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [kind, slug]);
}
