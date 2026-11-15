# EPIC-041 Phase 1: SOW Baseline Diff and Change-Order Quotation Engine Execution Plan

**Status:** DONE  
**Bounded Context:** `workspaces/Personal-Profile-Prototype/app/projects/(micro-apps)/stateflow-ai/`  
**Target Phase:** Phase 1 of [04-ROADMAP-AND-SCALE-BACKLOG.md](../../04-ROADMAP-AND-SCALE-BACKLOG.md)  
**Architectural Principle:** Contract-First and Zero-Premature Migration Rule (DDIA Reliability and Evolvability)  
**Strict Exclusions:** Do NOT modify `pms-agent` or `rsxyz`. Do NOT alter `prisma/schema.prisma`.  
**Strict Quality Rule:** Zero emojis across all files, comments, and documentation.  

---

## 1. Goal Description

Implement Phase 1 of StateFlow AI commercial scale roadmap:
1. 1-Click SOW Baseline v1 locking in Client ROI inspector.
2. Pure mathematical graph set-diff engine (`computeSowDiff`) comparing semantic properties while ignoring layout coordinate drag.
3. SVG canvas visual diff highlighting (Emerald `+NEW`, Amber `MOD`, faint ghost `REMOVED` elements at 35% opacity) and compact floating Scope Drift alert pill (`Inspect Delta`).
4. Sequential Change-Order drafting (`CO-0001`, `CO-0002`) with business justification validation (`min 5 chars`).
5. Formal Change-Order quotation markdown export (`generateChangeOrderQuotationMarkdown`) with SOW delta table, regression blast radius, and client sign-off block.
6. Portable JSON bundle (`StateFlowBundleV2`) round-trip preserving `sowGovernance`.

---

## 2. Deliverables Checklist

- [x] `engine/sowDiffEngine.ts`: Zod schemas, `computeSowDiff`, `createSowBaselineSnapshot`, `buildChangeOrderDelta`.
- [x] `engine/types.ts`: TypeScript interfaces for `SowBaselineSnapshot`, `ChangeOrderDraftItem`, `SowGraphDiffResult`.
- [x] `engine/codegenEngine.ts`: `generateChangeOrderQuotationMarkdown` implementation and backward-compatible report preservation.
- [x] `engine/bundleEngine.ts`: Add optional `sowGovernance` to `StateFlowBundleV2` export and import routines.
- [x] `store/useStateFlowStore.ts`: Add state slices (`activeSowBaseline`, `changeOrders`, `isDiffHighlightEnabled`), actions (`lockSowBaseline`, `unlockSowBaseline`, `toggleDiffHighlight`, `createChangeOrderDraft`), and safe migration defaults.
- [x] `components/StateCanvasSvg.tsx`: Visual diff badges, ghost removed elements, diff toggle pill, and top Scope Drift alert pill.
- [x] `components/RightInspectorSidebar.tsx`: Lock baseline action, diff-backed Impact Summary, justification input, CO-XXXX drafting, and markdown export.
- [x] `tests/mini-apps/stateflow-api-and-ux.test.ts`: Expanded unit and integration test suite.
- [x] `tests/e2e/stateflow-ai.spec.ts`: Full Playwright E2E browser scenario.
- [x] Documentation updates: `04-ROADMAP-AND-SCALE-BACKLOG.md` status checklist and ledger update.

---

## 3. Verification Matrix

| Verification Step | Command | Success Criteria |
| :--- | :--- | :--- |
| Unit and Integration Tests | `cd workspaces/Personal-Profile-Prototype && bun test tests/mini-apps/stateflow-api-and-ux.test.ts` | 44+ pass, 0 fail |
| Scoped TypeCheck | `cd workspaces/Personal-Profile-Prototype && bunx tsc --noEmit` | 0 errors in StateFlow modules |
| Playwright E2E Tests | `cd workspaces/Personal-Profile-Prototype && bunx playwright test tests/e2e/stateflow-ai.spec.ts --reporter=line` | All pass, 0 fail, 0 console/server errors |
| Documentation Audit | `bun run docs:validate` | All documents pass, 0 errors, 0 warnings |
| Zero-Emoji Hygiene | Perl Unicode regex scan | Exactly 0 matches |
