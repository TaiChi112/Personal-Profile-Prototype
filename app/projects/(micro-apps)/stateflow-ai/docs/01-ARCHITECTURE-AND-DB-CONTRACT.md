# StateFlow AI: Technical Architecture, JSON AST & Shared Global DB Contract

> **Micro-App Bounded Context:** `app/projects/(micro-apps)/stateflow-ai`
> **Database Strategy:** Shared Global PostgreSQL (`workspaces/Personal-Profile-Prototype/prisma/schema.prisma`) Isolated by Dedicated `stateflow_*` Tables + Mock-First Fail-Open Fallback

---

## 1. ความสัมพันธ์ระหว่าง Micro-App กับ Global Workspace (`Personal-Profile-Prototype`)

1. **แยก Docs และ UI ตามขอบเขต Micro-App (Bounded Context):**
   - โค้ด UI, Engine, Store และเอกสารของโปรเจกต์นี้อยู่ภายใต้ `app/projects/(micro-apps)/stateflow-ai/` (เหมือนกับ Micro-App อื่นๆ เช่น `kanban`, `architecture-diagram`, `agentic-testing`)
2. **ใช้ Global Database เดียวกัน แต่แยกตารางชัดเจน (Table Isolation):**
   - ใช้การเชื่อมต่อ Prisma/PostgreSQL กลางของ `workspaces/Personal-Profile-Prototype` (`app/lib/prisma.ts`)
   - แยกตารางเฉพาะของ StateFlow AI คือ `stateflow_workflows` และ `stateflow_workflow_revisions` โดยไม่ปะปนกับตารางของโปรเจกต์อื่น
3. **Mock-First When DB or AI Key Is Absent (DDIA Fail-Open):**
   - หากยังไม่ได้เปิด PostgreSQL (`DATABASE_URL` ไม่มีหรือ Connect Fail) ระบบจะใช้ `MemoryStateFlowWorkflowRepository` + `localStorage` แทนอัตโนมัติ
   - หากยังไม่ได้ใส่ `GEMINI_API_KEY` ระบบจะใช้ `localDeterministicIntentAdapter` แทนอัตโนมัติ

---

## 2. Canonical JSON AST Structure (`StateFlowBundleV2`)

เบื้องหลังของ State Diagram ทุกโปรเจกต์คือ JSON 100% ซึ่งประกอบด้วย 3 ส่วนหลัก:
1. **`project` Metadata:** `id`, `name`, `subtitle`, `workflowSlug`, `quotaLimit`, `baseCost`, `basePoints`
2. **`businessRequirements[]`:**
   - `id` / `code` (`BR-01`, `BR-02`, ...)
   - `title`, `summary`, `priority` (`MUST` | `SHOULD` | `OPTIONAL`)
   - `acceptanceCriteria`: รายการเงื่อนไขตรวจรับงานสำหรับ QA และ AI Agent
   - `nodeIds`: รายการ State IDs ที่เกี่ยวข้องกับ Requirement ข้อนี้
   - `edgeIds`: รายการ Transition IDs ที่เกี่ยวข้องกับ Requirement ข้อนี้
3. **`graph` (`nodes[]` & `edges[]`):**
   - `StateNode`: `id`, `label`, `sub`, `x`, `y`, `traffic`, `isAddon`, และ `agentSpec` (`apiPath`, `httpMethod`, `requestSchema`, `responseSchema`)
   - `StateEdge`: `id`, `from`, `to`, `label`, `type` (`forward` | `loop` | `fallback` | `leapfrog`), `prob`, `guardCondition`

---

## 3. Shared Global DB Table Schema (Prepared for `prisma/schema.prisma`)

```prisma
model StateFlowWorkflow {
  id                   String   @id @default(cuid())
  slug                 String   @unique
  title                String
  description          String   @default("")
  presetId             String   @default("custom")
  tags                 String[]
  activeAddons         String[]
  requirementsJson     Json     // BusinessRequirementItem[]
  nodesJson            Json     // StateNode[]
  edgesJson            Json     // StateEdge[]
  metricsJson          Json     // ComplexityMetrics snapshot
  visibility           String   @default("PUBLIC") // PUBLIC | PRIVATE
  version              Int      @default(1)
  idempotencyKey       String?  @unique
  userId               String?
  createdAt            DateTime @default(now())
  updatedAt            DateTime @updatedAt
  revisions            StateFlowWorkflowRevision[]

  @@index([presetId, updatedAt(sort: Desc)])
  @@map("stateflow_workflows")
}

model StateFlowWorkflowRevision {
  id               String            @id @default(cuid())
  workflowId       String
  version          Int
  changeSummary    String            @default("Snapshot saved")
  requirementsJson Json
  nodesJson        Json
  edgesJson        Json
  metricsJson      Json
  createdAt        DateTime          @default(now())
  workflow         StateFlowWorkflow @relation(fields: [workflowId], references: [id], onDelete: Cascade)

  @@unique([workflowId, version])
  @@map("stateflow_workflow_revisions")
}
```

---

## 4. DDIA Failure Handling & UX Notification Rules
- **DB Connect Fail / Timeout (`> 2500ms`):** ห้ามคืน HTTP 500 ให้สลับลง `MemoryStateFlowWorkflowRepository` และแนบ `persistenceMode: "memory_fallback"` พร้อมแสดงแบนเนอร์แจ้งผู้ใช้บน UI
- **Concurrent Update (`409 Conflict`):** ตรวจสอบ `expectedVersion` ก่อนทับข้อมูลเดิม
- **Clipboard Blocked:** หาก `navigator.clipboard.writeText` ล้มเหลว ให้เปิดช่องข้อความ JSON/URL เพื่อให้ผู้ใช้คัดลอกด้วยตนเองทันที

---

## 6. EPIC-039 Resilient Repository & Progressive Studio Upgrades
- **Timeout-Guarded Primary (`ResilientStateFlowWorkflowRepository`):** ครอบ `PrismaStateFlowWorkflowRepository` ด้วย timeout guard `2500ms` และสลับกลับ `MemoryStateFlowWorkflowRepository` อัตโนมัติ พร้อมส่ง HTTP Header `X-StateFlow-Storage` (`prisma_postgres` หรือ `memory_fallback`)
- **Business Requirements Snapshot Round-Trip:** `CreateWorkflowSchema`, `UpdateWorkflowSchema` และ `SavedWorkflowRecord` รองรับฟิลด์ `businessRequirements` เพื่อบันทึกรวมกับ Nodes/Edges ใน Snapshot เดียว
- **Auth Dev Reliability (`auth.ts`):** กำหนด fallback secret เฉพาะโหมด non-production เพื่อป้องกัน `/api/auth/session` คืน HTTP 500 `[auth][error] MissingSecret` ในสภาพแวดล้อม local ที่ยังไม่มี `.env`

---

## 7. EPIC-048 Live PostgreSQL Cutover, Health Probe & Strict Mode

- **Readiness Endpoint (`GET /api/stateflow/health`):** Probing connectivity (`SELECT 1`), bounded `2500ms` timeout via `withTimeoutGuard`, schema presence across all 12 `stateflow_*` tables (`information_schema.tables`), and table row counts (`workflows`, `workspaces`, `members`, `reviews`, `auditEvents`). Never exposes DB credentials in `degradedReason`.
- **Toggleable Strict Enforcement (`STATEFLOW_STRICT_DB`):** Default `"false"` keeps fail-open behavior (`200 OK`, `X-StateFlow-Storage: memory_fallback`). Setting `STATEFLOW_STRICT_DB=true` switches `withDbFallback`, `ResilientStateFlowWorkflowRepository`, `ResilientStateFlowGovernanceRepository`, and `PrismaDurableReviewRepository` to fail-closed (`503 Service Unavailable` RFC 7807 `https://stateflow.local/errors/database-unavailable`).
- **Bootstrap & Doctor CLI:** Run `bun run db:stateflow:doctor` for read-only preflight verification and `bun run db:stateflow:bootstrap` (`prisma db push --skip-generate` + idempotent workflow presets and `seedDefaultStateFlowWorkspaces`) after starting PostgreSQL via `bun run db:up`.

---

## 8. EPIC-049 Enterprise Quota Metering & Tier Upgrade Controls

- **Metered Operation Costs (`METERED_OPERATION_COSTS`):** Workflow snapshot save = `15` pts (`0` on `Idempotency-Key` replay), live Gemini AI intent synthesis = `25` pts (`0` on local fallback), compliance evidence export = `20` pts, client review package creation = `10` pts, and MCP Gateway tool invocation = dynamic `costPoints`.
- **Soft Warnings & Toggleable 429 Hard Ceiling:** Every metered endpoint injects `X-StateFlow-Quota-Limit`, `X-StateFlow-Quota-Used`, `X-StateFlow-Quota-Remaining`, `X-StateFlow-Quota-Percent`, and `X-StateFlow-Quota-Status` (`ok` | `soft_warning` at >= 80% | `exceeded` at > 100%). When `STATEFLOW_QUOTA_HARD_LIMIT=true` (default), exhausting 100% quota returns RFC 7807 `429` (`https://stateflow.local/errors/workspace-quota-exceeded`); setting `STATEFLOW_QUOTA_HARD_LIMIT=false` switches to advisory warning mode.
- **Tier Upgrades & Usage Reset (`PATCH /api/stateflow/workspaces`):** Supports `ADMIN`-gated tier transitions (`COMMUNITY: 1,000`, `PRO: 5,000`, `ENTERPRISE: 25,000`) and billing-cycle `resetUsage: true` alongside a bounded recent usage ledger returned by `GET /api/stateflow/workspaces`.

---

## 9. EPIC-050 Production Billing Webhooks & Checkout Flow

- **HMAC-SHA256 Webhook Verification (`POST /api/stateflow/webhooks/billing`):** Uses constant-time `timingSafeEqual` verification of Stripe-compatible `Stripe-Signature: t=...,v1=...` or `X-StateFlow-Billing-Signature` headers with a `300s` timestamp tolerance guard when `STATEFLOW_BILLING_WEBHOOK_SECRET` is configured.
- **Hybrid Fail-Open Sandbox Mode:** When `STATEFLOW_BILLING_WEBHOOK_SECRET` is unset, `STATEFLOW_BILLING_STRICT_WEBHOOK=true` fails closed with RFC 7807 `503`; otherwise, requests must explicitly carry `X-StateFlow-Billing-Mode: simulation` and `simulated: true` (`sandbox_simulation`), rejecting unauthenticated arbitrary JSON with `401`.
- **Idempotent Fulfillment & Self-Serve Checkout (`POST /api/stateflow/billing/checkout`):** Deduplicates webhook deliveries by `eventId` (returning `{ ok: true, idempotentReplay: true }` on repeat events), applies atomic workspace tier/quota updates (`checkout.session.completed`, `invoice.paid`, `customer.subscription.updated`, `customer.subscription.deleted`), clears `usageLedger` on cycle resets, and integrates live Stripe Checkout (`STRIPE_SECRET_KEY`) or interactive Admin sandbox fulfillment in `GovernanceBillingPanel`.

---

## 10. EPIC-051 Outbound Signed Workspace Event Webhooks

- **SSRF Protection (`validateWebhookTargetUrl`):** Rejects non-HTTP(S) schemes, URL credentials, and cloud link-local metadata targets (`169.254.0.0/16`, `metadata.google.internal`, `fe80::/10`) in all environments; requires `https://` and blocks loopback/RFC 1918 hosts in production unless `STATEFLOW_WEBHOOK_ALLOW_PRIVATE_NET=true`.
- **Signed Envelope & Delivery Guard (`outboundWebhooks.ts`):** Signs serialized payloads with `X-StateFlow-Signature: t=<unix>,v1=<hex>` (HMAC-SHA256 using masked per-endpoint `whsec_out_*` secrets), dispatches via `Promise.allSettled` with `2000ms` bounded timeouts (`STATEFLOW_OUTBOUND_WEBHOOK_TIMEOUT_MS`), deduplicates quota alerts (`60s` cooldown), and logs up to `40` deliveries per workspace without breaking primary mutations on receiver failures.
- **Lifecycle Hooks & Control Plane (`GovernanceWebhooksPanel`):** Emits `workflow.saved`, `review.decided`, `billing.fulfilled`, `quota.soft_warning`, and `quota.exceeded`, alongside `ADMIN`-gated CRUD + `TEST_PING` on `/api/stateflow/webhooks/outbound`.

---

## 11. EPIC-052 Durable Prisma Billing/Webhook Persistence & Async Retries

- **Prisma Schema & Fail-Open Repositories (`prisma/schema.prisma`, `billingUsageRepository.ts`, `webhookRepository.ts`):** Persists `StateFlowBillingEvent` (`stateflow_billing_events`), `StateFlowUsageLedgerEntry` (`stateflow_usage_ledger_entries`), `StateFlowWebhookEndpoint` (`stateflow_webhook_endpoints`), and `StateFlowWebhookDelivery` (`stateflow_webhook_deliveries`) via `ResilientStateFlowBillingUsageRepository` and `ResilientStateFlowWebhookRepository` (`withDbFallback`, `2500ms` timeout, `STATEFLOW_STRICT_DB` parity).
- **Encrypted Signing Secrets (`encryptWebhookSecret` / `decryptWebhookSecret`):** Stores outbound webhook signing secrets using AES-256-GCM ciphertexts (`STATEFLOW_WEBHOOK_ENCRYPTION_KEY`) alongside SHA-256 `secretHash` and masked `secretPreview` so HMAC-SHA256 signing survives restarts without plaintext secrets in PostgreSQL.
- **Exponential-Backoff Retries & ADMIN DLQ Replay (`POST /api/stateflow/webhooks/outbound/replay`):** Retries transient `5xx`/`429`/network failures using capped exponential backoff (`STATEFLOW_WEBHOOK_MAX_ATTEMPTS`, `STATEFLOW_WEBHOOK_RETRY_BASE_MS`), dead-letters non-retryable `4xx` or exhausted attempts with full persisted `payloadJson` envelopes, and exposes `REPLAY_ONE` / `REPLAY_ALL_DLQ` actions in `GovernanceWebhooksPanel`.
