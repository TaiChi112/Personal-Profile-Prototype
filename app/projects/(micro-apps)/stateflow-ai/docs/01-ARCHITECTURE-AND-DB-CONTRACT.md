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
