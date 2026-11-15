# StateFlow AI: Engineering Roadmap, Delivered EPICs & Scale Backlog

> **Micro-App Bounded Context:** `app/projects/(micro-apps)/stateflow-ai`  
> **Workspace Host:** `Personal-Profile-Prototype` (Next.js 15 App Router, TypeScript 5.8, Tailwind CSS, Prisma)  
> **Strategic Classification:** Engineering Track Record, Scale Backlog & Contract-First Data Architecture  
> **Current Version:** v2.0 (Schema Version 2.0 / EPIC-040 Commercial Foundation)  

---

## 1. Executive Roadmap Overview & Architectural Continuity

StateFlow AI has evolved across five rigorous engineering iterations (EPIC-033 through EPIC-040). The design philosophy adheres strictly to the architectural principles outlined in *Designing Data-Intensive Applications (DDIA)*:
- **Reliability:** Mock-first fail-open persistence protecting uptime even if database or AI bridge connectivity is degraded.
- **Maintainability & Simplicity:** Deep modules, explicit seam boundaries, contract-first Zod validation, and strictly additive documentation evolution.
- **Evolvability:** Decoupled storage adapters (`StateFlowWorkflowRepository`), schema version tagging (`schemaVersion: "2.0"`), and clear migration boundaries without premature schema bloat.

This document serves two authoritative purposes:
1. Provide a verifiable historical ledger of capabilities already delivered across past EPICs.
2. Outline the forward-looking commercial scale backlog and future data contract blueprints for multi-tenant enterprise adoption.

---

## 2. Verified Summary of Delivered EPICs (033 -> 040 Baseline)

### 2.1 EPIC-033: Executable SSOT & Complexity Quotation Engine (Delivered)
- **Primary Milestone:** Core mathematical engine and multi-role visual studio prototype.
- **Key Modules Implemented:**
  - `engine/complexityEngine.ts`: Deterministic calculation of Cyclomatic Complexity ($M = E - V + 2$), combinatorial test paths ($N \times N$), complexity quota points, and Thai Baht estimation formula (`ARCHITECTURAL_BASE_FEE_THB = 29000`, `COST_PER_POINT_THB = 300`, `COMPLEXITY_WEIGHTS`: node=30, forward=10, loop=30, fallback=35, leapfrog=60).
  - `engine/codegenEngine.ts`: Synthesis of Mermaid state diagrams (`stateDiagram-v2`), executable Playwright end-to-end Model-Based Testing (MBT) test suites (`.spec.ts`), and executive Markdown quotation reports (`${slug}-quotation.md`).
  - `components/StateCanvasSvg.tsx`: Pure SVG graph visualizer with coordinate clamping, drag-and-drop node placement, and zoom/pan controls.
  - Multi-Workflow Presets: 3 production-grade baseline presets (`ecommerce`, `pms`, `fintech`) in `store/presets.ts`.
  - 4 Role Perspectives: `Client ROI`, `QA Tests`, `Dev JSON AST`, and `MCP Tools`.
  - Model Context Protocol (MCP) Runner: 5 live interactive browser MCP tools (`read_ssot_graph`, `mutate_state_graph`, `evaluate_nxn_matrix`, `generate_qa_playwright`, `optimize_topology`).

### 2.2 EPIC-037: URL Routing, Contract-First REST API & Responsive Mobile UX (Delivered)
- **Primary Milestone:** Production URL structure, RFC 7807 problem+json REST endpoints, and mobile responsiveness.
- **Key Modules Implemented:**
  - Clean URL Structure: `/projects/stateflow-ai/[presetId]` with direct bookmarking and slug validation (`isPresetSlug`).
  - Contract-First REST API: Implemented in `app/api/stateflow/workflows/route.ts` and `app/api/stateflow/evaluate/route.ts` using strict Zod schemas (`app/lib/stateflow/contracts.ts`).
  - Idempotency & Replay: Full support for `Idempotency-Key` headers on POST/PATCH requests preventing duplicate workflow records.
  - Mobile UX Workbench: Responsive layout validated on 390x844 viewports with mobile sticky cost bar, bottom navigation workbench, and accessible touch targets (minimum 44x44px).

### 2.3 EPIC-038: Requirement Studio, Portable JSON Bundle & DDIA Fail-Open Persistence (Delivered)
- **Primary Milestone:** Business requirement decomposition, portable `.stateflow.json` bundle interchange, and relational persistence with failover.
- **Key Modules Implemented:**
  - Business Requirements Studio: First-class mapping of `BusinessRequirementItem` (`BR-01`, `BR-02`, ...) linked directly to `nodeIds` and `edgeIds`.
  - Slice Metrics Engine: `calculateRequirementSliceMetrics` and `filterGraphByRequirement` enabling instant sub-graph filtering (Dim 20% vs Isolate Mode).
  - Portable JSON AST Bundle (`engine/bundleEngine.ts`): Formalized `.stateflow.json` bundle interchange format (Schema Version 2.0) supporting full project and requirement slice export/import.
  - Relational Database Schema: Added `model StateFlowWorkflow` and `model StateFlowWorkflowRevision` to `prisma/schema.prisma`.
  - DDIA Fail-Open Adapter: `ResilientStateFlowWorkflowRepository` in `app/lib/stateflow/workflowRepository.ts` wrapping `PrismaStateFlowWorkflowRepository` with a 2500ms timeout guard (`STATEFLOW_DB_TIMEOUT_MS`) and automatic fallback to `MemoryStateFlowWorkflowRepository`.

### 2.4 EPIC-039: Progressive 2-Step UX, Floating Drawers & Resilient Persistence (Delivered)
- **Primary Milestone:** Two-step project navigation, zero-layout-shift slide-over drawers, and neutral domain framing.
- **Key Modules Implemented:**
  - Two-Step Navigation Architecture: Dedicated Project Directory Hub on Page 1 (`/projects/stateflow-ai`) cleanly separated from the Full Studio Canvas on Page 2 (`/projects/stateflow-ai/[presetId]`).
  - Floating Slide-Over Drawers: Re-architected `LeftOrchestratorSidebar` and `RightInspectorSidebar` as overlay slide-overs ensuring the SVG canvas retains at least 70% viewport width without layout shifts.
  - Neutral Framing Alignment: Neutralized preset naming to "HR Goal & Calibration Workflow", removing all hardcoded prototype references.
  - Automated WCAG Accessibility: 100% clean automated axe-core audit with full ARIA dialog attributes and Escape key dismissal across all modal dialogs.
  - Database Round-Trip: Seamless persistence of `businessRequirements` JSON arrays across workflow save/fetch cycles.

### 2.5 EPIC-040: Commercial Strategy & Additive Documentation (Delivered)
- **Primary Milestone:** B2B commercial positioning, 4 Winning Wedges, scale roadmap, and Change-Order Impact Summary alignment.
- **Key Modules Implemented:**
  - Product Strategy & Winning Position (`docs/03-PRODUCT-STRATEGY-AND-WINNING-POSITION.md`).
  - Engineering Roadmap & Scale BackLOG (`docs/04-ROADMAP-AND-SCALE-BACKLOG.md`).

### 2.6 EPIC-041..045: Commercial Phases 1-4 & Design Spine (Delivered)
- **EPIC-041 (Phase 1 - SOW Baseline & Visual Diff):** `engine/sowDiffEngine.ts` with immutable baseline locking, `+NEW`/`MOD`/`ghost REMOVED` visual diff badges, and CO-0001 quotation ledger.
- **EPIC-042 (Phase 2 - Client Approval Portal):** `app/projects/stateflow-ai/review/[reviewToken]/page.tsx`, `app/lib/stateflow/reviewRepository.ts`, optional PIN hashing, and SHA-256 tamper-evident approval chain.
- **EPIC-043 (Phase 3 - Compliance Evidence Pack):** `engine/complianceEngine.ts` and `/api/stateflow/compliance` producing BR-to-transition traceability matrices, HITL classifications, and `.compliance.json`/`.md`/`.csv` exports.
- **EPIC-044 (Design System + DDIA Platform Spine):** `app/components/primitives/`, `app/components/shell/MicroAppShell.tsx`, `app/lib/platform/`, and `/projects` registry sync enforcement.
- **EPIC-045 (Phase 4 - Multi-Tenant RBAC & Enterprise Control Plane):** `engine/rbacEngine.ts` (5 roles x 8 permissions), `app/lib/stateflow/governanceRepository.ts` (tenants, quotas, SSO profiles, SHA-256 hashed MCP Gateway keys), `/api/stateflow/workspaces`, `/api/stateflow/mcp-gateway`, tenant-isolated `/api/stateflow/workflows*`, and `components/GovernanceControlPlaneModal.tsx`.
- **EPIC-046 (Production PostgreSQL & Fail-Open Prisma Adapters):** Added `workspaceId` on `StateFlowWorkflow` plus 6 normalized Prisma models (`StateFlowWorkspace`, `StateFlowWorkspaceMember`, `StateFlowMcpToken`, `StateFlowReviewPackage`, `StateFlowReviewComment`, `StateFlowApprovalAuditEvent`) in `prisma/schema.prisma`, durable Prisma adapters (`prismaGovernanceAdapter.ts`, `prismaReviewAdapter.ts`), and 2500ms DDIA fail-open failover parity.
- **EPIC-047 (Auth.js v5 Session & Zero-Trust RBAC Binding):** Implemented `app/lib/stateflow/sessionAuth.ts` binding NextAuth v5 `auth()` sessions and `StateFlowWorkspaceMember` lookup authoritatively over `x-actor-*` headers across 6 StateFlow REST routes with Hybrid Fail-Open guest demo preview, `STATEFLOW_ENFORCE_AUTH` strict 401 gating, and Studio Governance session indicators.
  - Additive cross-reference update in `docs/00-PROJECT-OVERVIEW-AND-PROBLEM.md`.
  - UI Copy & Quotation Alignment: Added `Change-Order Impact Summary` (`Baseline vs. Scope Impact`) cards to `RightInspectorSidebar.tsx` and quotation markdown generation in `engine/codegenEngine.ts`.
  - Verification Gates: 100% pass across documentation validator, unit tests, and scoped TypeScript checks.

### 2.6 EPIC-041 Phase 1: SOW Baseline Diff & Change-Order Quotation Engine (Delivered)
- **Primary Milestone:** 1-Click SOW Baseline locking, SVG visual delta highlighting (+NEW, MOD, ghost REMOVED), real-time Scope Drift alerting, sequential CO-XXXX drafting, and formal Change-Order quotation markdown export.
- **Key Modules Implemented:**
  - `engine/sowDiffEngine.ts`: Contract-first Zod schemas (`SowBaselineSchema`, `ChangeOrderDeltaSchema`), `computeSowDiff` with layout position invariance, and `buildChangeOrderDelta`.
  - `engine/codegenEngine.ts`: `generateChangeOrderQuotationMarkdown` with SOW variance comparison, blast radius delta, and formal client sign-off table.
  - `store/useStateFlowStore.ts`: Additive slices (`activeSowBaseline`, `changeOrders`, `isDiffHighlightEnabled`) with backward-compatible `migrate`.
  - `components/StateCanvasSvg.tsx`: Emerald `+NEW`, Amber `MOD`, faint ghost `REMOVED` overlays, and floating Scope Drift alert pill.
  - `components/RightInspectorSidebar.tsx`: Baseline lock controls, live diff-backed Impact Summary, Business Justification input, CO-XXXX drafting, and markdown export.

### 2.7 Delivered Capability Ledger Table

| EPIC | Focus Area | Key Delivered Capabilities | Primary Production Artifacts |
| :--- | :--- | :--- | :--- |
| **EPIC-033** | Core Engine & Quota | $M = E - V + 2$, $N \times N$ paths, THB costing, Playwright/Mermaid codegen, 5 MCP tools | `complexityEngine.ts`, `codegenEngine.ts`, `presets.ts` |
| **EPIC-037** | REST API & Mobile UX | Clean URLs, RFC 7807 errors, Idempotency-Key replay, 390x844 responsive tabs | `/api/stateflow/*`, `contracts.ts`, `StateFlowWorkbench.tsx` |
| **EPIC-038** | Requirement Studio & DB | `BR-xx` mapping, Dim/Isolate slicing, `.stateflow.json` v2 bundle, Resilient Repo failover | `bundleEngine.ts`, `workflowRepository.ts`, `schema.prisma` |
| **EPIC-039** | Progressive 2-Step UX | Dedicated Project Hub, floating drawers (>=70% canvas), WCAG axe audit, neutral naming | `ProjectGridHubAndRequirements.tsx`, `CustomStateModal.tsx` |
| **EPIC-040** | Commercial Strategy & Docs | 4 Winning Wedges, ICP tiers, Change-Order Impact Summary framing, Future DB Blueprint | `docs/03-*`, `docs/04-*`, `RightInspectorSidebar.tsx` |
| **EPIC-041 Phase 1** | Baseline Diff & Change-Order | 1-Click SOW lock, SVG diff (+NEW/MOD/REMOVED), Scope Drift alert, CO-0001 drafting, quotation .md | `sowDiffEngine.ts`, `StateCanvasSvg.tsx`, `RightInspectorSidebar.tsx` |
| **EPIC-042 Phase 2** | Client Approval Portal | Shareable review URL + optional PIN, Side-by-Side/Overlay SVG diff, inline node/edge comments, immutable SHA-256 sign-off, Baseline v2 promotion | `review/[reviewToken]/page.tsx`, `ClientApprovalPortal.tsx`, `reviewRepository.ts` |
| **EPIC-043 Phase 3** | Compliance Evidence Pack | Full BR-to-transition traceability matrix, HITL checkpoint matrix, SHA-256 chain verifier, MBT regression attestation, .compliance.json/.md/.csv exports | `complianceEngine.ts`, `/api/stateflow/compliance`, `ComplianceEvidencePanel.tsx` |

---

## 3. Commercial Scale Backlog Phases

To scale StateFlow AI from a single-user studio into an enterprise-grade multi-tenant B2B platform, the commercial scale backlog is sequenced into four distinct implementation phases.

### 3.1 Phase 1: SOW Baseline Diff & Change-Order Quotation Engine
- **Objective:** Empower software houses and technical presales teams to lock SOW Baseline v1 and generate legally defensible Change-Order quotes in seconds.
- **Core Capabilities:**
  - **1-Click Baseline Locking:** Button in Client ROI view to stamp the active graph as `Baseline v1 (Locked)`.
  - **Visual Graph Delta Highlighter:** When nodes or edges are added or modified, the SVG canvas visually highlights new states (Emerald border) and deleted/rerouted transitions (Amber dashed strokes).
  - **Automated Scope Creep Alerting:** Real-time banner displaying cost variance: `Scope Exceeds Baseline by +2 States, +4 Transitions (+34,500 THB)`.
  - **Commercial SOW Change-Order PDF Export:** Formatted client-ready quotation document with agency branding, scope breakdown table, and signature line for client sign-off.
- **Delivery Status Checklist:**
  - [x] Contract-First Zod schemas for SowBaseline and ChangeOrderDelta (`engine/sowDiffEngine.ts`).
  - [x] Pure set-diff calculation ignoring pure X/Y coordinate drag (`computeSowDiff`).
  - [x] SVG visual diff badges (+NEW, MOD, ghost REMOVED) and floating Scope Drift alert (`StateCanvasSvg.tsx`).
  - [x] Client ROI Baseline lock, CO-XXXX drafting, and markdown quotation export (`RightInspectorSidebar.tsx`).
  - [x] Full unit and Playwright E2E test verification with zero emojis and zero DB migration.

### 3.2 Phase 2: Client Approval Portal & Signed Change-Order Workflow (Delivered - EPIC-042)
- **Objective:** Provide clients and project sponsors with a dedicated, zero-friction review portal to approve or reject proposed scope changes.
- **Core Capabilities:**
  - **Shareable Client Review Link:** Public or PIN-protected read-only URL (`/projects/stateflow-ai/review/[reviewToken]`).
  - **Side-by-Side Visual Diff:** Client-facing comparative view displaying *Original Scope* vs. *Proposed Change-Order* with Side-by-Side and Unified Overlay toggles.
  - **Inline Commenting & Revision Requests:** Stakeholders can click any state or transition to leave feedback (e.g., "Can we remove the SMS fallback to stay within original budget?").
  - **Digital Approval Sign-Off:** Client authorization workflow capturing timestamp and stakeholder name, generating an immutable approval event with SHA-256 hash chaining and Baseline v(N+1) promotion.
- **Delivery Status Checklist:**
  - [x] Contract-First Zod schemas and SHA-256 hash chain helpers (`engine/sowDiffEngine.ts`, `app/lib/stateflow/contracts.ts`).
  - [x] Fail-open `StateFlowReviewRepository` seam and stateless `/api/stateflow/reviews` REST routes (`app/lib/stateflow/reviewRepository.ts`).
  - [x] Shared stateless `<StateDiagramRenderer />` and Studio Sync + Baseline v2 Promotion (`StateDiagramRenderer.tsx`, `RightInspectorSidebar.tsx`).
  - [x] Client Approval Portal with optional PIN gate, Side-by-Side / Overlay SVG diff, inline comments, and immutable sign-off (`review/[reviewToken]/page.tsx`, `ClientApprovalPortal.tsx`).
  - [x] Unit, API integration, and full Playwright E2E lifecycle verification with zero DB migration.

### 3.3 Phase 3: Compliance Evidence Pack & Immutable Audit Export (Delivered - EPIC-043)
- **Objective:** Enable regulated enterprise clients (FinTech, InsurTech, HR Tech) to generate one-click compliance verification packages for internal and external auditors.
- **Core Capabilities:**
  - **Complete Transition Traceability Report:** Comprehensive matrix showing every state transition, associated business requirement (`BR-xx`), acceptance criteria, explicit/inferred guard conditions, and orphan detection (`UNMAPPED_TO_BR`, `MISSING_GUARD_CONDITION`).
  - **Human-in-the-Loop (HITL) Checkpoint Matrix:** Dedicated compliance summary classifying `HITL_APPROVAL`, `HYBRID_GUARD`, and `AUTOMATED` transitions (`StateEdge.controlMode`).
  - **Cryptographic Audit Log Verification:** Tamper-evident verification report (`verifyApprovalAuditChain`) demonstrating that no workflow revisions or `ApprovalAuditEvent` digests were modified out of sequence.
  - **Automated Regression Verification Artifact:** Deterministic MBT spec hash (`mbtSpecSha256`) + CI Playwright receipt ingestion (`bun run stateflow:compliance:pack`) with signed `.compliance.json`, `.md`, and `.csv` downloads.
- **Delivery Status Checklist:**
  - [x] Contract-First Zod schemas and `TransitionControlMode` annotations (`engine/types.ts`, `app/lib/stateflow/contracts.ts`, `store/presets.ts`).
  - [x] Pure BR traceability, HITL matrix, SHA-256 chain verifier, and Markdown/CSV formatters (`engine/complianceEngine.ts`).
  - [x] Stateless API `/api/stateflow/compliance` + `COMPLIANCE_PACK_EXPORTED` audit append (`app/lib/stateflow/reviewRepository.ts`).
  - [x] Studio Compliance sub-tab (`ComplianceEvidencePanel.tsx`, `RightInspectorSidebar.tsx`), Portal export button (`ClientApprovalPortal.tsx`), and CLI bundler (`scripts/stateflow/export-compliance-pack.ts`).
  - [x] Unit, API integration, and full Playwright E2E verification with zero DB migration.

### 3.4 Phase 4: Multi-Tenant Workspace RBAC & Enterprise Control Plane
- **Objective:** Provide large enterprise architecture and platform teams with centralized governance across all distributed business workflows.
- **Core Capabilities:**
  - **Workspace Tenant Isolation:** Strict `workspaceId` partition ensuring complete data and quota isolation across different teams or corporate clients.
  - **Role-Based Access Control (RBAC):** Granular permission tiers:
    - `Workspace Admin`: Manage team members, billing, and global rate cards.
    - `Lead Architect`: Author and modify state machine topologies; approve pull requests.
    - `Presales / PM`: Lock baselines, adjust quotation parameters, export client SOWs.
    - `Compliance Auditor`: Read-only access to audit logs and compliance evidence packs.
    - `Client Reviewer`: Access restricted exclusively to assigned review tokens.
  - **Enterprise Model Context Protocol Gateway:** Secure, authenticated MCP proxy allowing enterprise AI coding agents (Claude Code, Cursor) to interact with authorized workflows through strict zero-trust API tokens.
  - **SSO & Directory Sync:** SAML 2.0 / OIDC enterprise authentication with Okta, Azure AD, and Google Workspace.

---

## 4. Dedicated Section: Future Data Contract & DB Readiness Blueprint (Contract-First + Pluggable Repository)

### 4.1 Contract-First Architecture Principle & Zero-Premature Migration Rule
A fundamental tenet of *Designing Data-Intensive Applications (DDIA)* is that premature database migrations during early product discovery lead to schema calcification, high refactoring friction, and operational fragility.

StateFlow AI enforces the **Zero-Premature Migration Rule**:
1. All new entities for Phase 1 and Phase 2 (`SowBaseline`, `ChangeOrderDelta`, `ApprovalAuditEvent`, `TenantQuota`) must first be designed as strict **TypeScript interfaces and Zod runtime schemas**.
2. Feature UX and client feedback are validated using in-memory state, local storage, and the existing `StateFlowWorkflowRevision` generic JSON payload (`bundleJson`).
3. Only when user interaction patterns, query access patterns, and indexing requirements are fully validated will formal Prisma database migrations (`ALTER TABLE`, `CREATE TABLE`) be executed.

### 4.2 Phase 2 & 3 Entity Schemas (Zod & TypeScript Contracts)
Below are the production-ready Zod contracts designed for Phase 2 and Phase 3:

```typescript
import { z } from "zod";

/**
 * Formal Statement of Work Baseline snapshot representing an agreed project scope.
 */
export const SowBaselineSchema = z.object({
  id: z.string().uuid(),
  workflowId: z.string().uuid(),
  workspaceId: z.string().min(1),
  baselineVersion: z.number().int().positive(),
  name: z.string().min(1).max(120),
  lockedAt: z.string().datetime(),
  lockedByUserId: z.string().min(1),
  lockedByUserName: z.string().min(1),
  basePoints: z.number().int().nonnegative(),
  baseCostThb: z.number().int().nonnegative(),
  baseNodeCount: z.number().int().nonnegative(),
  baseEdgeCount: z.number().int().nonnegative(),
  cyclomaticComplexity: z.number().int().nonnegative(),
  possiblePaths: z.number().int().nonnegative(),
  snapshotBundleJson: z.string().min(2), // Serialized StateFlowBundleV2
  clientSignatureName: z.string().optional(),
  clientSignedAt: z.string().datetime().optional(),
});
export type SowBaseline = z.infer<typeof SowBaselineSchema>;

/**
 * Calculated scope delta between an agreed Baseline and a proposed revision.
 */
export const ChangeOrderDeltaSchema = z.object({
  id: z.string().uuid(),
  baselineId: z.string().uuid(),
  workflowId: z.string().uuid(),
  workspaceId: z.string().min(1),
  changeOrderNumber: z.string().regex(/^CO-\d{4}$/), // e.g. CO-0001
  status: z.enum(["DRAFT", "PENDING_CLIENT_APPROVAL", "APPROVED", "REJECTED"]),
  requestedAt: z.string().datetime(),
  requestedBy: z.string().min(1),
  addedNodeIds: z.array(z.string()),
  removedNodeIds: z.array(z.string()),
  addedEdgeIds: z.array(z.string()),
  removedEdgeIds: z.array(z.string()),
  deltaPoints: z.number().int(),
  deltaCostThb: z.number().int(),
  cyclomaticDelta: z.number().int(),
  testPathsDelta: z.number().int(),
  businessJustification: z.string().min(5).max(1000),
  clientReviewToken: z.string().uuid().optional(),
});
export type ChangeOrderDelta = z.infer<typeof ChangeOrderDeltaSchema>;

/**
 * Immutable audit event capturing state machine governance decisions.
 */
export const ApprovalAuditEventSchema = z.object({
  id: z.string().uuid(),
  workflowId: z.string().uuid(),
  workspaceId: z.string().min(1),
  eventType: z.enum([
    "BASELINE_LOCKED",
    "CHANGE_ORDER_CREATED",
    "CHANGE_ORDER_SUBMITTED",
    "CHANGE_ORDER_APPROVED",
    "CHANGE_ORDER_REJECTED",
    "COMPLIANCE_PACK_EXPORTED",
  ]),
  actorUserId: z.string().min(1),
  actorRole: z.enum(["ADMIN", "ARCHITECT", "PRESALES", "CLIENT", "AUDITOR"]),
  ipAddress: z.string().ip().optional(),
  userAgent: z.string().optional(),
  metadataJson: z.record(z.unknown()),
  previousHash: z.string().length(64).optional(), // SHA-256 blockchain-style chaining
  currentHash: z.string().length(64),
  createdAt: z.string().datetime(),
});
export type ApprovalAuditEvent = z.infer<typeof ApprovalAuditEventSchema>;
```

### 4.3 Relational PostgreSQL Mapping & Prisma Extension Blueprint
When the product transitions to Phase 3/4, the entities above map cleanly onto the relational PostgreSQL schema. Notice how this extends the existing `StateFlowWorkflow` and `StateFlowWorkflowRevision` models without breaking backwards compatibility:

```prisma
// Future Prisma Extension Blueprint (Zero Migration Today)

model StateFlowWorkspace {
  id          String   @id @default(uuid())
  slug        String   @unique
  name        String
  tier        String   @default("PRO") // COMMUNITY, PRO, ENTERPRISE
  quotaPoints Int      @default(5000)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  workflows   StateFlowWorkflow[]
  baselines   StateFlowSowBaseline[]
  changeOrders StateFlowChangeOrder[]
  auditEvents StateFlowApprovalAuditEvent[]

  @@map("stateflow_workspaces")
}

// Extends existing StateFlowWorkflow model additively:
// workspaceId String @default("default-workspace")
// workspace   StateFlowWorkspace @relation(fields: [workspaceId], references: [id])

model StateFlowSowBaseline {
  id                   String   @id @default(uuid())
  workflowId           String
  workspaceId          String
  baselineVersion      Int
  name                 String
  lockedAt             DateTime @default(now())
  lockedByUserId       String
  lockedByUserName     String
  basePoints           Int
  baseCostThb          Int
  baseNodeCount        Int
  baseEdgeCount        Int
  cyclomaticComplexity Int
  possiblePaths        Int
  snapshotBundleJson   String   @db.Text
  clientSignatureName  String?
  clientSignedAt       DateTime?

  workflow             StateFlowWorkflow   @relation(fields: [workflowId], references: [id], onDelete: Cascade)
  workspace            StateFlowWorkspace  @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  changeOrders         StateFlowChangeOrder[]

  @@index([workflowId, baselineVersion])
  @@index([workspaceId])
  @@map("stateflow_sow_baselines")
}

model StateFlowChangeOrder {
  id                    String   @id @default(uuid())
  baselineId            String
  workflowId            String
  workspaceId           String
  changeOrderNumber     String
  status                String   @default("DRAFT")
  requestedAt           DateTime @default(now())
  requestedBy           String
  addedNodeIdsJson      String   @db.Text
  removedNodeIdsJson    String   @db.Text
  addedEdgeIdsJson      String   @db.Text
  removedEdgeIdsJson    String   @db.Text
  deltaPoints           Int
  deltaCostThb          Int
  cyclomaticDelta       Int
  testPathsDelta        Int
  businessJustification String   @db.Text
  clientReviewToken     String?  @unique

  baseline              StateFlowSowBaseline @relation(fields: [baselineId], references: [id], onDelete: Cascade)
  workflow              StateFlowWorkflow    @relation(fields: [workflowId], references: [id], onDelete: Cascade)
  workspace             StateFlowWorkspace   @relation(fields: [workspaceId], references: [id], onDelete: Cascade)

  @@index([workflowId, status])
  @@index([workspaceId])
  @@map("stateflow_change_orders")
}

model StateFlowApprovalAuditEvent {
  id           String   @id @default(uuid())
  workflowId   String
  workspaceId  String
  eventType    String
  actorUserId  String
  actorRole    String
  ipAddress    String?
  userAgent    String?
  metadataJson String   @db.Text
  previousHash String?
  currentHash  String
  createdAt    DateTime @default(now())

  workflow     StateFlowWorkflow  @relation(fields: [workflowId], references: [id], onDelete: Cascade)
  workspace    StateFlowWorkspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)

  @@index([workflowId, createdAt])
  @@index([workspaceId])
  @@map("stateflow_approval_audit_events")
}
```

### 4.4 Multi-Tenant Workspace Isolation (`workspaceId` Strategy)
To ensure complete enterprise data isolation:
- **Logical Row-Level Partitioning:** Every query executed through `StateFlowWorkflowRepository` automatically injects `where: { workspaceId }`.
- **Cross-Tenant Leakage Prevention:** Foreign key relations enforce that a Change-Order or SOW Baseline cannot be associated with a workflow belonging to another workspace.
- **Fail-Open Memory Repository Parity:** The `MemoryStateFlowWorkflowRepository` already implements `workspaceId` indexing in-memory, ensuring that developer testing mirrors PostgreSQL multi-tenancy without database infrastructure dependencies.

### 4.5 Append-Only Immutable Audit Log Extension
Expanding on `StateFlowWorkflowRevision`:
- Every mutation to an approved baseline creates a new revision record with `version = previousVersion + 1`.
- Old revisions are never updated or deleted (`ON DELETE RESTRICT` for audited production workflows).
- Audit events contain a cryptographic `currentHash` generated via:
  ```
  SHA-256(previousHash + eventType + actorUserId + workflowId + timestamp + payload)
  ```
- This ensures full non-repudiation for financial audits and statutory inspections.

### 4.6 JSON Schema Evolution Strategy (v2.0 -> v3.0 Compatibility)
StateFlow AI employs forward-compatible schema evolution:
- **Current Canonical AST (v2.0):** Defined by `StateFlowBundleV2` in `engine/bundleEngine.ts`, embedding `metadata`, `nodes`, `edges`, `businessRequirements`, and `metrics`.
- **Next Generation AST (v3.0):** Additively introduces:
  - `sowBaseline`: Optional baseline reference and locked points.
  - `activeChangeOrder`: Optional delta tracking metadata.
  - `governancePolicy`: Guard condition validation rules.
- **Backwards Compatibility Adapter:** When a v2.0 bundle is imported into a v3.0-aware engine, the importer automatically polyfills missing commercial fields with default baseline values (`deltaCostThb = 0`, `status = "BASELINE"`). No breaking data migrations or corrupted project exports.

---

## 5. Implementation Sequence & Quality Gates

The commercial scale backlog will be executed according to the following phased milestones:

```
[Phase 1: SOW Baseline Diff & Change-Order Engine]
       │
       ▼ (Contract-First Validation in Memory/Local Storage)
[Phase 2: Client Approval Portal & Signed Workflows]
       │
       ▼ (Enterprise Compliance & Audit Verification)
[Phase 3: Compliance Evidence Pack & Immutable Audit Export]
       │
       ▼ (Prisma Schema Migration & Production Deployment)
[Phase 4: Multi-Tenant Workspace RBAC & Enterprise Control Plane]
```

### Mandatory Quality Gates for Every Backlog Phase
1. **Zero-Emoji Compliance:** Continuous enforcement via `scripts/docs/validate-docs.ts` and git commit hooks.
2. **DDIA Resilience Mandate:** All new API endpoints must support fail-open operation through `ResilientStateFlowWorkflowRepository` with a 2500ms timeout guard.
3. **Model-Based Testing Coverage:** Every new workflow capability must generate matching Playwright regression tests before production release.
4. **WCAG 2.1 AA Accessibility:** Zero automated axe-core accessibility violations across all modal dialogs, drawers, and mobile viewports.

---

## 6. Document Cross-References

- [00-PROJECT-OVERVIEW-AND-PROBLEM.md](./00-PROJECT-OVERVIEW-AND-PROBLEM.md) — Problem Statement & High-Level System Architecture
- [01-ARCHITECTURE-AND-DB-CONTRACT.md](./01-ARCHITECTURE-AND-DB-CONTRACT.md) — Canonical AST Schema & DDIA Fail-Open Persistence
- [02-USER-MANUAL-AND-WORKFLOWS.md](./02-USER-MANUAL-AND-WORKFLOWS.md) — Studio Operations & Progressive Two-Step UX
- [03-PRODUCT-STRATEGY-AND-WINNING-POSITION.md](./03-PRODUCT-STRATEGY-AND-WINNING-POSITION.md) — Red Ocean Non-Goals & The 4 Winning Wedges

---

## 7. Delivery Log Updates

- **EPIC-048 (Live PostgreSQL Cutover & Health Diagnostics):** Added `/api/stateflow/health` 8-table schema & latency readiness probe, `STATEFLOW_STRICT_DB` RFC 7807 `503` toggleable guard across Workflow/Governance/Review repositories, idempotent `seedStateFlowPresetsAndWorkspaces` + `db:stateflow:bootstrap` / `db:stateflow:doctor` CLI scripts, and live DB probe diagnostics inside Studio Engine & Hub popovers.
- **EPIC-049 (Enterprise Quota Metering & Tier Upgrades):** Unified workspace quota accounting (`quotaMetering.ts`), 80% `soft_warning` headers + toggleable `STATEFLOW_QUOTA_HARD_LIMIT` (`429`) across workflows, AI intent, compliance exports, client reviews, and MCP Gateway, plus tier upgrade cards, utilization bar, billing reset, and recent metered ledger inside `GovernanceControlPlaneModal`.
- **EPIC-050 (Production Billing Webhooks & Checkout Flow):** Added Stripe-compatible HMAC-SHA256 webhook verification (`billingWebhook.ts`, `/api/stateflow/webhooks/billing`) with `300s` replay guard, `eventId` idempotent deduplication, Hybrid Fail-Open / `STATEFLOW_BILLING_STRICT_WEBHOOK` gating, self-serve Checkout + Sandbox simulator (`billingCheckout.ts`, `/api/stateflow/billing/checkout`), and live billing receipts inside `GovernanceBillingPanel`.
- **EPIC-051 (Outbound Signed Workspace Event Webhooks):** Added per-workspace webhook subscriptions with SSRF URL validation, masked one-time signing secrets (`whsec_out_*`), HMAC-SHA256 `X-StateFlow-Signature` bounded dispatch (`2000ms` fail-open + 60s quota dedup), 5 lifecycle triggers (`workflow.saved`, `review.decided`, `billing.fulfilled`, `quota.soft_warning`, `quota.exceeded`), `/api/stateflow/webhooks/outbound` REST route, and `GovernanceWebhooksPanel` audit UI.
- **EPIC-052 (Durable Prisma Billing/Webhook Persistence & Async Retries):** Added 4 additive StateFlow Prisma models (`stateflow_billing_events`, `stateflow_usage_ledger_entries`, `stateflow_webhook_endpoints`, `stateflow_webhook_deliveries`), expanded `/api/stateflow/health` to 12 required tables, implemented AES-256-GCM at-rest webhook secret encryption (`STATEFLOW_WEBHOOK_ENCRYPTION_KEY`), fail-open `withDbFallback` repositories, bounded exponential-backoff retries (`STATEFLOW_WEBHOOK_MAX_ATTEMPTS`, `STATEFLOW_WEBHOOK_RETRY_BASE_MS`), and `ADMIN`-gated DLQ replay (`/api/stateflow/webhooks/outbound/replay` + `GovernanceWebhooksPanel` controls).
