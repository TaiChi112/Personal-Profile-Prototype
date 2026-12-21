import { describe, expect, it } from "bun:test";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  cn,
  DialogModal,
  Tabs,
} from "@/app/components/primitives";

describe("Stock UI Primitives", () => {
  it("merges CSS class tokens deterministically with cn", () => {
    expect(cn("a", false, null, ["b", "c"], "  d  ")).toBe("a b c d");
  });

  it("renders Button, Badge, Card, and AlertBanner with semantic defaults", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(
          React.createElement(
            Card,
            { tone: "accent" },
            React.createElement(Badge, { variant: "success" }, "READY"),
            React.createElement(
              Button,
              { variant: "primary", size: "touch" },
              "Execute",
            ),
            React.createElement(
              AlertBanner,
              { tone: "warning" },
              "Offline Failover",
            ),
          ),
        );
      });

      const button = container.querySelector("button");
      expect(button?.getAttribute("type")).toBe("button");
      expect(button?.className).toContain("min-h-[44px]");
      expect(container.textContent).toContain("READY");
      expect(container.textContent).toContain("Offline Failover");
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });

  it("switches Tabs and triggers onChange with proper ARIA role attributes", async () => {
    let current: "ALL" | "HITL" = "ALL";
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(
          React.createElement(Tabs<"ALL" | "HITL">, {
            value: current,
            onChange: (next) => {
              current = next;
            },
            options: [
              { id: "ALL", label: "All Rows", testId: "tab-all" },
              { id: "HITL", label: "HITL Only", testId: "tab-hitl" },
            ],
          }),
        );
      });

      const tabHitl = container.querySelector(
        '[data-testid="tab-hitl"]',
      ) as HTMLButtonElement | null;
      expect(tabHitl?.getAttribute("role")).toBe("tab");
      expect(tabHitl?.getAttribute("aria-selected")).toBe("false");

      await act(async () => {
        tabHitl?.click();
      });
      expect(current).toBe("HITL" as typeof current);
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });

  it("renders DialogModal with ARIA dialog semantics and closes on Escape", async () => {
    let closed = false;
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(
          React.createElement(DialogModal, {
            open: true,
            onClose: () => {
              closed = true;
            },
            titleId: "demo-modal-title",
            title: "Confirm Action",
            dialogTestId: "demo-dialog",
          } as Parameters<typeof DialogModal>[0],
          React.createElement("p", null, "Modal content")),
        );
      });

      const dialog = container.querySelector('[data-testid="demo-dialog"]');
      expect(dialog?.getAttribute("role")).toBe("dialog");
      expect(dialog?.getAttribute("aria-modal")).toBe("true");

      await act(async () => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      });
      expect(closed).toBe(true);
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });
});
