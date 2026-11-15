# EPIC-042: Phase 2 Client Approval Portal & Signed Change-Order Workflow

**Status:** DONE
**Bounded Context:** `workspaces/Personal-Profile-Prototype/app/projects/(micro-apps)/stateflow-ai/` & `app/api/stateflow/reviews/`
**Architecture:** Contract-First Zod Schemas, Stateless Route Handlers & DDIA Fail-Open Repository Seam (Zero Schema Migration)

## 1. Delivered Scope

- **Contracts & Audit Chain (`engine/sowDiffEngine.ts`, `app/lib/stateflow/contracts.ts`, `engine/codegenEngine.ts`):**
  - Zod schemas for `ReviewComment`, `ApprovalAuditEvent`, `ClientDecisionRequest`, and `ClientReviewPackage`.
  - Deterministic SHA-256 chained digests (`computeAuditEventHash`) across lifecycle transitions.
  - Signed Change-Order Markdown quotation metadata (`generateChangeOrderQuotationMarkdown`).
- **Fail-Open Repository & API Handlers (`app/lib/stateflow/reviewRepository.ts`, `app/api/stateflow/reviews/`):**
  - `ResilientStateFlowReviewRepository` backed by `MemoryStateFlowReviewRepository` + opportunistic Prisma storage in `StateFlowWorkflowRevision` (`STATEFLOW_DB_TIMEOUT_MS = 2500`).
  - Optional 4-to-8 character PIN gate (`VERIFY_PIN`), inline comments (`ADD_COMMENT`), and immutable sign-off guard returning RFC 7807 `409 Conflict` on duplicate decisions.
- **Shared Renderer & Studio Synchronization (`components/StateDiagramRenderer.tsx`, `components/StateCanvasSvg.tsx`, `store/useStateFlowStore.ts`, `components/RightInspectorSidebar.tsx`):**
  - Extracted stateless `<StateDiagramRenderer />` shared identically across the Studio canvas and Client Portal Diff views.
  - Added `publishChangeOrderForReview`, `syncChangeOrderStatus`, and 1-click `promoteApprovedChangeOrderToBaseline` actions.
- **Client Approval Portal (`review/[reviewToken]/page.tsx`, `components/ClientApprovalPortal.tsx`, `components/ClientPortalSections.tsx`):**
  - Optional Client PIN unlock gate without leaking sensitive scope or PIN secrets.
  - Executive KPI summary, toggleable `Side-by-Side Diff` (`Baseline vN` vs `Proposed Scope`) and `Unified Overlay Diff`, interactive node/edge comment anchoring, irreversible digital sign-off, SHA-256 audit log, and printable/exportable receipt.

## 2. Verification Summary

- Unit & API tests: `stateflow-client-portal.test.ts` + full StateFlow test suite via `bun run verify:gate`.
- End-to-End Playwright journey: full Studio -> Client Portal -> Inline Comment -> Sign-Off -> Studio Sync -> Baseline v2 promotion verified with zero console/page/5xx errors.
