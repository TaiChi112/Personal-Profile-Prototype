import { describe, expect, it } from "bun:test";
import { isNextDynamicUsageError } from "@/lib/auth-session";

describe("isNextDynamicUsageError", () => {
  it("returns true for Next.js dynamic rendering and control-flow digests", () => {
    expect(
      isNextDynamicUsageError({ digest: "DYNAMIC_SERVER_USAGE" }),
    ).toBe(true);
    expect(
      isNextDynamicUsageError({ digest: "NEXT_PRERENDER_INTERRUPTED" }),
    ).toBe(true);
    expect(
      isNextDynamicUsageError({ digest: "NEXT_REDIRECT;replace;/login;307;" }),
    ).toBe(true);
  });

  it("returns true when a nested error cause contains a dynamic usage error", () => {
    const inner = Object.assign(new Error("Dynamic server usage"), {
      digest: "DYNAMIC_SERVER_USAGE",
    });
    const outer = new Error("Wrapper error", { cause: inner });

    expect(isNextDynamicUsageError(outer)).toBe(true);
  });

  it("returns false for ordinary errors, null, and non-Next objects", () => {
    expect(isNextDynamicUsageError(new Error("DB connection failed"))).toBe(
      false,
    );
    expect(isNextDynamicUsageError(null)).toBe(false);
    expect(isNextDynamicUsageError({ digest: "OTHER_DIGEST" })).toBe(false);
  });
});
