import fs from "node:fs";
import path from "node:path";

export type AuditRuleId =
  | "raw-button"
  | "raw-modal"
  | "inline-hex-style"
  | "deprecated-layout";

export interface UiAuditViolation {
  file: string;
  line: number;
  rule: AuditRuleId;
  detail: string;
}

export interface UiAuditReport {
  strictFilesScanned: number;
  allAppFilesScanned: number;
  violations: UiAuditViolation[];
  advisoryCounts: {
    rawButtonsOutsideStrict: number;
    rawInputsOutsideStrict: number;
    rawSelectsOutsideStrict: number;
    rawTextareasOutsideStrict: number;
    rawModalsOutsideStrict: number;
  };
}

export const STRICT_MIGRATED_PREFIXES = [
  "app/components/primitives/",
  "app/components/ui/WasmFallbackAlert.tsx",
  "app/components/dashboard/MetricCard.tsx",
  "app/projects/(micro-apps)/ai-bridge-health/",
  "app/projects/(micro-apps)/agentic-testing/",
  "app/projects/(micro-apps)/pms-agent/",
  "app/projects/(micro-apps)/stateflow-ai/components/JsonBundleAndCrudModal.tsx",
  "app/projects/(micro-apps)/stateflow-ai/components/LeftOrchestratorSidebar.tsx",
  "app/projects/(micro-apps)/stateflow-ai/components/ProjectGridHubAndRequirements.tsx",
] as const;

const RAW_BUTTON_ALLOWED = new Set([
  "app/components/primitives/Button.tsx",
  "app/components/primitives/Tabs.tsx",
  "app/components/primitives/DialogModal.tsx",
]);

const RAW_MODAL_ALLOWED = new Set([
  "app/components/primitives/DialogModal.tsx",
]);

export function toPosixRelative(rootDir: string, absPath: string): string {
  return path.relative(rootDir, absPath).split(path.sep).join("/");
}

export function isStrictTarget(relPath: string): boolean {
  return STRICT_MIGRATED_PREFIXES.some((prefix) =>
    prefix.endsWith("/") ? relPath.startsWith(prefix) : relPath === prefix,
  );
}

/** Scan a single TSX/TS file against strict UI reuse and deprecation rules. */
export function scanFileContent(
  relPath: string,
  content: string,
): UiAuditViolation[] {
  const violations: UiAuditViolation[] = [];
  const lines = content.split("\n");
  const strict = isStrictTarget(relPath);

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx] ?? "";
    const lineNum = idx + 1;

    if (/\bMicroProjectLayout\b/.test(line)) {
      violations.push({
        file: relPath,
        line: lineNum,
        rule: "deprecated-layout",
        detail: "Deprecated MicroProjectLayout reference; use MicroAppShell.",
      });
    }

    if (!strict) continue;

    if (!RAW_BUTTON_ALLOWED.has(relPath) && /<button\b/.test(line)) {
      violations.push({
        file: relPath,
        line: lineNum,
        rule: "raw-button",
        detail:
          "Raw <button> in strict target; use @/app/components/primitives Button.",
      });
    }

    if (!RAW_MODAL_ALLOWED.has(relPath) && /\bfixed\s+inset-0\b/.test(line)) {
      violations.push({
        file: relPath,
        line: lineNum,
        rule: "raw-modal",
        detail:
          "Raw fixed inset-0 overlay; use @/app/components/primitives DialogModal.",
      });
    }

    if (/style=\{\{[^}]*#[0-9a-fA-F]{3,8}/.test(line)) {
      violations.push({
        file: relPath,
        line: lineNum,
        rule: "inline-hex-style",
        detail:
          "Inline style={{...#hex}} found; use adaptive Tailwind dark/light tokens.",
      });
    }
  }

  return violations;
}

function walkSourceFiles(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkSourceFiles(full, out);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

/** Run the UI primitive reuse & token hygiene audit across the workspace. */
export function runUiAudit(workspaceRoot: string): UiAuditReport {
  const appFiles = walkSourceFiles(path.join(workspaceRoot, "app"));
  const testFiles = walkSourceFiles(path.join(workspaceRoot, "tests"));
  const violations: UiAuditViolation[] = [];

  let strictFilesScanned = 0;
  const advisoryCounts = {
    rawButtonsOutsideStrict: 0,
    rawInputsOutsideStrict: 0,
    rawSelectsOutsideStrict: 0,
    rawTextareasOutsideStrict: 0,
    rawModalsOutsideStrict: 0,
  };

  for (const abs of appFiles) {
    const rel = toPosixRelative(workspaceRoot, abs);
    const content = fs.readFileSync(abs, "utf8");
    const fileViolations = scanFileContent(rel, content);
    violations.push(...fileViolations);

    if (isStrictTarget(rel)) {
      strictFilesScanned++;
    } else if (rel.endsWith(".tsx")) {
      advisoryCounts.rawButtonsOutsideStrict += (
        content.match(/<button\b/g) ?? []
      ).length;
      advisoryCounts.rawInputsOutsideStrict += (
        content.match(/<input\b/g) ?? []
      ).length;
      advisoryCounts.rawSelectsOutsideStrict += (
        content.match(/<select\b/g) ?? []
      ).length;
      advisoryCounts.rawTextareasOutsideStrict += (
        content.match(/<textarea\b/g) ?? []
      ).length;
      advisoryCounts.rawModalsOutsideStrict += (
        content.match(/\bfixed\s+inset-0\b/g) ?? []
      ).length;
    }
  }

  for (const abs of testFiles) {
    const rel = toPosixRelative(workspaceRoot, abs);
    const content = fs.readFileSync(abs, "utf8");
    const lines = content.split("\n");
    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx] ?? "";
      if (/\bMicroProjectLayout\b/.test(line)) {
        violations.push({
          file: rel,
          line: idx + 1,
          rule: "deprecated-layout",
          detail: "Deprecated MicroProjectLayout reference in test.",
        });
      }
    }
  }

  return {
    strictFilesScanned,
    allAppFilesScanned: appFiles.length,
    violations,
    advisoryCounts,
  };
}

if (import.meta.main) {
  const workspaceRoot = path.resolve(__dirname, "../..");
  const report = runUiAudit(workspaceRoot);
  const { advisoryCounts } = report;

  if (report.violations.length === 0) {
    console.log(
      `[UI-AUDIT PASS] strict=${report.strictFilesScanned} files | violations=0 | appTotal=${report.allAppFilesScanned}`,
    );
    console.log(
      `[UI-AUDIT INFO] outside-strict raw counts: button=${advisoryCounts.rawButtonsOutsideStrict}, input=${advisoryCounts.rawInputsOutsideStrict}, select=${advisoryCounts.rawSelectsOutsideStrict}, textarea=${advisoryCounts.rawTextareasOutsideStrict}, modal=${advisoryCounts.rawModalsOutsideStrict}`,
    );
    process.exit(0);
  }

  console.error(
    `[UI-AUDIT FAIL] strict=${report.strictFilesScanned} files | violations=${report.violations.length}`,
  );
  for (const v of report.violations.slice(0, 20)) {
    console.error(`- ${v.file}:${v.line} [${v.rule}] ${v.detail}`);
  }
  process.exit(1);
}
