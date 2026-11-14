# EPIC-038: StateFlow Requirement-Driven Studio (Micro-App Bounded Context Plan)

> **Bounded Context:** `workspaces/Personal-Profile-Prototype/app/projects/(micro-apps)/stateflow-ai`
> **Root Monorepo Mirror:** `docs/plans/EPIC-038-stateflow-requirement-studio/00-MASTER-PLAN.md`
> **Project Overview:** [00-PROJECT-OVERVIEW-AND-PROBLEM.md](../../00-PROJECT-OVERVIEW-AND-PROBLEM.md)
> **Architecture & DB Contract:** [01-ARCHITECTURE-AND-DB-CONTRACT.md](../../01-ARCHITECTURE-AND-DB-CONTRACT.md)
> **User Manual:** [02-USER-MANUAL-AND-WORKFLOWS.md](../../02-USER-MANUAL-AND-WORKFLOWS.md)

---

## 1. Why This Folder Exists (Decentralized Planning Standard)
ตามมาตรฐานของ `Personal-Profile-Prototype` ที่ทุก Micro-App ใน `app/projects/(micro-apps)/*` ต้องมีโฟลเดอร์ `docs/` ของตัวเอง โฟลเดอร์นี้จึงทำหน้าที่เป็น **Single Source of Truth ประจำโปรเจกต์ StateFlow AI** เพื่อให้ AI Agent อ่านบริบทของโปรเจกต์นี้ได้ครบจบในที่เดียวโดยไม่ปะปนกับโปรเจกต์อื่น

---

## 2. Priority Matrix: What Is 100% Essential (High Priority First)

| Priority | Document / Deliverable | Reason Why It Is 100% Essential | Status |
| :--- | :--- | :--- | :--- |
| **P0 (Docs)** | `00-PROJECT-OVERVIEW-AND-PROBLEM.md`, `01-ARCHITECTURE-AND-DB-CONTRACT.md`, `02-USER-MANUAL-AND-WORKFLOWS.md` | ให้ AI Agent รู้ Problem, Idea, Solution, โครงสร้าง JSON AST และวิธีต่อ Global DB / Mock Fallback ก่อนแตะโค้ด | DONE |
| **P1 (Code)** | **Phase 1: Project Grid Hub + Business Requirement Filter (`Default = All` / `BR-xx`) + Canvas Panel Toggles** | ตอบโจทย์ Flow หลักของผู้ใช้ตั้งแต่คลิกเข้า `/projects/stateflow-ai` จนถึงการเลือกดูกราฟรายข้อและการขยายพื้นที่ Canvas | DONE |
| **P1 (Code)** | **Phase 2: Portable JSON Export/Import (Full & Partial) + Blank Canvas + Interactive Graph CRUD** | ทำให้สร้าง Blank Canvas แล้ว Import JSON ที่เคย Export ไว้กลับมาแก้ไขและสั่ง AI Agent เขียนโค้ดต่อได้จริง | DONE |
| **P2 (Code)** | **Phase 3: DDIA Fail-Open DB/AI Adapter Seam + Resilient Toast/Clipboard Fallback** | ป้องกันระบบพังเมื่อยังไม่มี `DATABASE_URL` หรือ `GEMINI_API_KEY` และพร้อมรับ DB/Key จริงทันที | DONE |
| **P2 (Test)** | **Phase 4: Unit Tests + Playwright E2E (Desktop & Mobile `390x844`)** | ยืนยันว่าทุกฟีเจอร์ทำงานได้จริงและไม่ทำลายของเดิม | DONE |
