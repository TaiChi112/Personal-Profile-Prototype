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

### 2.5 EPIC-040 Baseline: Commercial Strategy & Additive Documentation (In Progress / Baseline Delivered)
- **Primary Milestone:** B2B commercial positioning, 4 Winning Wedges, scale roadmap, and Change-Order Impact Summary alignment.
- **Key Modules Implemented:**
  - Product Strategy & Winning Position (`docs/03-PRODUCT-STRATEGY-AND-WINNING-POSITION.md`).
  - Engineering Roadmap & Scale Backlog (`docs/04-ROADMAP-AND-SCALE-BACKLOG.md`).
  - Additive cross-reference update in `docs/00-PROJECT-OVERVIEW-AND-PROBLEM.md`.
  - UI Copy & Quotation Alignment: Added `Change-Order Impact Summary` (`Baseline vs. Scope Impact`) cards to `RightInspectorSidebar.tsx` and quotation markdown generation in `engine/codegenEngine.ts`.
  - Verification Gates: 100% pass across documentation validator, unit tests, and scoped TypeScript checks.

### 2.6 Delivered Capability Ledger Table

| EPIC | Focus Area | Key Delivered Capabilities | Primary Production Artifacts |
| :--- | :--- | :--- | :--- |
| **EPIC-033** | Core Engine & Quota | $M = E - V + 2$, $N \times N$ paths, THB costing, Playwright/Mermaid codegen, 5 MCP tools | `complexityEngine.ts`, `codegenEngine.ts`, `presets.ts` |
| **EPIC-037** | REST API & Mobile UX | Clean URLs, RFC 7807 errors, Idempotency-Key replay, 390x844 responsive tabs | `/api/stateflow/*`, `contracts.ts`, `StateFlowWorkbench.tsx` |
| **EPIC-038** | Requirement Studio & DB | `BR-xx` mapping, Dim/Isolate slicing, `.stateflow.json` v2 bundle, Resilient Repo failover | `bundleEngine.ts`, `workflowRepository.ts`, `schema.prisma` |
| **EPIC-039** | Progressive 2-Step UX | Dedicated Project Hub, floating drawers (>=70% canvas), WCAG axe audit, neutral naming | `ProjectGridHubAndRequirements.tsx`, `CustomStateModal.tsx` |
| **EPIC-040** | Commercial Strategy & Docs | 4 Winning Wedges, ICP tiers, Change-Order Impact Summary framing, Future DB Blueprint | `docs/03-*`, `docs/04-*`, `RightInspectorSidebar.tsx` |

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

### 3.2 Phase 2: Client Approval Portal & Signed Change-Order Workflow
- **Objective:** Provide clients and project sponsors with a dedicated, zero-friction review portal to approve or reject proposed scope changes.
- **Core Capabilities:**
  - **Shareable Client Review Link:** Public or password-protected read-only URL (`/projects/stateflow-ai/review/[reviewToken]`).
  - **Side-by-Side Visual Diff:** Client-facing comparative view displaying *Original Scope* vs. *Proposed Change-Order* with animated path toggles.
  - **Inline Commenting & Revision Requests:** Stakeholders can click any state or transition to leave feedback (e.g., "Can we remove the SMS fallback to stay within original budget?").
  - **Digital Approval Sign-Off:** Client authorization workflow capturing timestamp, IP address, and stakeholder name, generating an immutable approval event.

### 3.3 Phase 3: Compliance Evidence Pack & Immutable Audit Export
- **Objective:** Enable regulated enterprise clients (FinTech, InsurTech, HR Tech) to generate one-click compliance verification packages for internal and external auditors.
- **Core Capabilities:**
  - **Complete Transition Traceability Report:** Comprehensive matrix showing every state transition, associated business requirement (`BR-xx`), acceptance criteria, and explicit guard conditions.
  - **Human-in-the-Loop (HITL) Checkpoint Matrix:** Dedicated compliance summary detailing which transitions require manual human intervention vs. automated execution.
  - **Cryptographic Audit Log Verification:** Tamper-evident verification report demonstrating that no workflow revisions were modified out of sequence.
  - **Automated Regression Verification Artifact:** Bundled Playwright test execution log proving that 100% of defined state machine paths pass automated regression testing.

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
