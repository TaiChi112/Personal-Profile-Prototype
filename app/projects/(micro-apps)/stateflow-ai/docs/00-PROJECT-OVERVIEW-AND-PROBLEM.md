# StateFlow AI: Project Description, Problem Statement, Idea & Solution

> **Micro-App Bounded Context:** `app/projects/(micro-apps)/stateflow-ai`
> **Workspace Host:** `Personal-Profile-Prototype` (Shared Global Prisma/PostgreSQL + AI Bridge)
> **Status:** Active Development (MVP Done -> EPIC-038 Requirement Studio Planned)

---

## 1. Project Description (คำอธิบายโปรเจกต์)
**StateFlow AI** คือระบบ **Requirement-Driven State Machine Studio & Complexity Quotation Engine** ที่เปลี่ยน Business Requirements (ความต้องการทางธุรกิจเป็นข้อๆ) ให้กลายเป็นแผนภาพ State Diagram ที่คำนวณความซับซ้อน ($N \times N$ Matrix, Cyclomatic Complexity), ประเมินราคาพัฒนาซอฟต์แวร์ (THB) แบบ Real-time และส่งออกเป็นไฟล์ **Portable JSON AST (`.stateflow.json`)** เพื่อให้ทีมพัฒนาหรือ AI Coding Agent นำไปสร้างซอฟต์แวร์ต่อได้ตรงตาม Requirement 100%

---

## 2. The Problem (ปัญหาที่พบ)
1. **ช่องว่างระหว่าง Business Requirement กับ State Diagram:** ลูกค้าและ PM มักเขียน Requirement เป็นข้อความแยกข้อๆ แต่ Developer และ QA ต้องมองเป็น State Machine เมื่อเพิ่มเงื่อนไขย่อยเพียงข้อเดียว (เช่น ข้ามขั้นสำหรับ VIP หรือวนลูปแก้เอกสาร) จำนวนเส้นทางทดสอบ ($N \times N$) และต้นทุนจะพุ่งสูงโดยไม่มีใครเห็นภาพตรงกัน
2. **กราฟใหญ่เกินไปจนดูเฉพาะเรื่องยาก:** เมื่อดู Workflow ทั้งระบบพร้อมกัน ผู้ใช้แยกไม่ออกว่า Business Requirement ข้อที่ 1 หรือข้อที่ 2 กระทบกับ State ไหนบ้าง และแต่ละข้อคิดเป็นงบประมาณเท่าไร
3. **การนำ Diagram ไปใช้งานต่อและให้ AI เขียนโค้ดทำได้ยาก:** เครื่องมือวาดผังทั่วไปส่งออกได้แค่รูปภาพ แต่ไม่สามารถ Export/Import เฉพาะส่วน (Partial Requirement Slice) หรือนำไปวางบน Blank Canvas ใหม่เพื่อประกอบร่างและสั่ง AI Agent เขียนโค้ดตามสเปกได้

---

## 3. The Idea (แนวคิดหลัก)
1. **Project Grid Hub -> Business Requirement -> Dynamic State Diagram:**
   - เมื่อเข้า `/projects/stateflow-ai` ให้เห็นเป็น **Grid ของแต่ละโปรเจกต์** แยกเป็นเรื่องๆ
   - เมื่อคลิกเข้าโปรเจกต์ จะเห็น **Business Requirements** ก่อน คู่กับ **State Diagram ภาพรวมของระบบ (`Default = All`)**
   - เมื่อคลิกเลือก Business Requirement รายข้อ (`BR-01`, `BR-02`, ...) ตัว State Diagram จะเปลี่ยนตามข้อนั้นทันที (เลือกซ่อนโหนดอื่น `Isolate` หรือหรี่โหนดอื่น `Dim 20%`)
2. **Focus Canvas Mode (Collapsible Panels):**
   - เปิด-ปิด (Show/Hide) แผงซ้าย, แผงขวา และแถบด้านบนบน Canvas ได้อิสระ เพื่อขยายพื้นที่แก้ไข State Diagram เต็มจอ
3. **Ultra-Flexible JSON Export/Import & Blank Canvas:**
   - เบื้องหลังทั้งหมดเก็บเป็น **Canonical JSON AST**
   - สามารถสร้าง **New Blank Canvas** แล้วกด **Import JSON** ที่เคย Export ไว้ (ทั้งโปรเจกต์ หรือเฉพาะ Requirement ย่อย) เพื่อได้กราฟกลับมาแก้ไขต่อแบบขั้นสุด หรือ Merge หลาย Requirement เข้าด้วยกัน

---

## 4. The Solution & Core Capabilities (ทางออกและความสามารถหลัก)
- **4-Role Single Source of Truth:** ดูข้อมูลชุดเดียวกันได้ 4 มุมมอง (`Client ROI`, `QA Tests`, `Dev JSON AST`, `MCP Tools`)
- **Requirement-to-State Mapping:** ผูก `BR-xx` เข้ากับ `nodeIds` และ `edgeIds` พร้อมคำนวณ Points และ THB แยกตามข้อ
- **AI-Agent Implementation Bundle (`.stateflow.json`):** ฝัง `acceptanceCriteria`, `apiContract`, และ `guardCondition` ลงใน JSON เพื่อให้ AI Agent นำไป Implement โค้ดต่อได้ทันที
- **DDIA Mock-First & Fail-Open Architecture:** ทำงานได้ครบ 100% ด้วย Mock Data แม้ยังไม่มี Database หรือ AI API Key และสลับใช้ Global PostgreSQL + Gemini API อัตโนมัติเมื่อพร้อม

---

## 5. Documentation Map (High-Priority 100% Essential Docs)
- [00-PROJECT-OVERVIEW-AND-PROBLEM.md](./00-PROJECT-OVERVIEW-AND-PROBLEM.md) — Problem, Idea, Solution & Description (ไฟล์นี้)
- [01-ARCHITECTURE-AND-DB-CONTRACT.md](./01-ARCHITECTURE-AND-DB-CONTRACT.md) — JSON AST Structure, Global DB Table Design & Mock-First DDIA Adapters
- [02-USER-MANUAL-AND-WORKFLOWS.md](./02-USER-MANUAL-AND-WORKFLOWS.md) — User Manual (Desktop & Mobile Workflows, Blank Canvas, Export/Import)
- [plans/EPIC-038-stateflow-requirement-studio/00-MASTER-PLAN.md](./plans/EPIC-038-stateflow-requirement-studio/00-MASTER-PLAN.md) — Master-Sub Execution Plan & Anti-Hallucination Checklist

---

## 6. Additive Documentation Evolution Rule (กฎการต่อเติมเอกสารห้ามลบของเดิม)
- **Strict Append / Additive Only:** เมื่อมีไอเดียใหม่หรือการ Implement เพิ่มเติมในอนาคต **ห้ามลบเอกสารเดิมหรือลบประวัติแนวคิดเดิมทิ้งเด็ดขาด**
- **Format-Aligned Extension:**
  1. หากเป็นแนวคิดหรือขอบเขตใหม่ของโปรเจกต์ ให้ต่อเติมหัวข้อใหม่ลงใน `00-PROJECT-OVERVIEW-AND-PROBLEM.md` ตามหมวด (`Problem`, `Idea`, `Solution`, `Description`)
  2. หากเป็นการขยายโครงสร้าง JSON AST, API หรือตาราง Database ให้ต่อเติมลงใน `01-ARCHITECTURE-AND-DB-CONTRACT.md`
  3. หากเป็นวิธีใช้งานฟีเจอร์ใหม่ ให้ต่อเติมขั้นตอนลงใน `02-USER-MANUAL-AND-WORKFLOWS.md`
  4. หากเป็นแผนงาน Epic/Phase ใหม่ ให้สร้างโฟลเดอร์ `docs/plans/EPIC-xxx-.../` หรือไฟล์ `0x-phase-...md` เพิ่มต่อท้ายโดยคงสถานะไฟล์เดิมไว้เป็นประวัติความจำระยะยาว (Long-Term Memory) ของ AI Agent

---

## 7. Related Commercial Strategy & Roadmap Cross-Reference (EPIC-040 Additive Extension)
- [03-PRODUCT-STRATEGY-AND-WINNING-POSITION.md](./03-PRODUCT-STRATEGY-AND-WINNING-POSITION.md) — Red Ocean Non-Goals, 4 Winning Wedges, ICP Prioritization & Commercial Monetization
- [04-ROADMAP-AND-SCALE-BACKLOG.md](./04-ROADMAP-AND-SCALE-BACKLOG.md) — Delivered EPICs History (033-040), Commercial Scale Backlog & Future DB Readiness Blueprint
