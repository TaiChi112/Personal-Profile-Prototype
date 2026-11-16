import { describe, expect, it } from "bun:test";
import path from "node:path";
import {
  isStrictTarget,
  runUiAudit,
  scanFileContent,
} from "../../../../scripts/testing/ui-audit";

describe("UI Audit Anti-Drift Guardrail", () => {
  it("flags raw button, raw modal, inline hex style, and deprecated layout in strict targets", () => {
    const target = "app/projects/(micro-apps)/pms-agent/Sample.tsx";
    expect(isStrictTarget(target)).toBe(true);

    const deprecatedName = ["MicroProject", "Layout"].join("");

    const sample = [
      `import { ${deprecatedName} } from "@/app/components/layout/${deprecatedName}";`,
      "export function Demo() {",
      "  return (",
      '    <div className="fixed inset-0" style={{ backgroundColor: "#111827" }}>',
      '      <button type="button">Raw Action</button>',
      "    </div>",
      "  );",
      "}",
    ].join("\n");

    const violations = scanFileContent(target, sample);
    const rules = violations.map((v) => v.rule);
    expect(rules).toContain("deprecated-layout");
    expect(rules).toContain("raw-modal");
    expect(rules).toContain("inline-hex-style");
    expect(rules).toContain("raw-button");
  });

  it("allows primitive internals and ReactFlow SVG color attributes", () => {
    const buttonViolations = scanFileContent(
      "app/components/primitives/Button.tsx",
      '<button type="button">{children}</button>',
    );
    expect(buttonViolations).toEqual([]);

    const svgPropViolations = scanFileContent(
      "app/projects/(micro-apps)/agentic-testing/page.tsx",
      '<Background color="#cbd5e1" gap={16} />',
    );
    expect(svgPropViolations).toEqual([]);
  });

  it("passes with zero violations on live migrated workspace files", () => {
    const workspaceRoot = path.resolve(__dirname, "../../../..");
    const report = runUiAudit(workspaceRoot);
    expect(report.strictFilesScanned).toBeGreaterThanOrEqual(20);
    expect(report.violations).toEqual([]);
  });
});
