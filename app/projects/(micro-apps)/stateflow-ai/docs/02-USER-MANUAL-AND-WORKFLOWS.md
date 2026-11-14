# StateFlow AI: User Manual & Operational Workflows

> **Target Users:** System Architects, Product Managers, QA Engineers, Developers, and AI Coding Agents
> **Supported Viewports:** Desktop Browser (`>= 1024px` 3-Column / Focus Mode) & Mobile (`390x844` Sticky Cost + Bottom Tabs)

---

## 1. การเริ่มต้นใช้งานผ่าน Project Grid Hub (`/projects/stateflow-ai`)
1. เปิดไปที่ `/projects/stateflow-ai` ระบบจะแสดง **Project Grid Hub** แยกตามหัวข้อโปรเจกต์:
   - **E-Commerce Mega Checkout Workflow** (`/projects/stateflow-ai/ecommerce`)
   - **Enterprise PMS Performance Cycle** (`/projects/stateflow-ai/pms`)
   - **FinTech Loan & e-KYC Underwriting** (`/projects/stateflow-ai/fintech`)
   - **Saved Custom Workflows** (รายการที่คุณบันทึกหรือแก้ไขไว้)
2. บนหน้า Grid Hub คุณสามารถกด:
   - **คลิกที่การ์ดโปรเจกต์:** เพื่อเปิดดู Business Requirements และ State Diagram ของโปรเจกต์นั้น
   - **ปุ่ม "+ New Blank Canvas":** เพื่อเปิดหน้ากระดานเปล่า (`/projects/stateflow-ai/custom`) สำหรับวาดใหม่หรือ Import JSON
   - **ปุ่ม "Import JSON":** เพื่ออัปโหลดหรือวางไฟล์ `.stateflow.json` ที่เคย Export ไว้

---

## 2. การดู Business Requirements คู่กับ State Diagram
1. เมื่อเข้ามาในโปรเจกต์ ค่าเริ่มต้น (**Default**) ระบบจะเลือก **`All Requirements (Full Workflow Overview)`** เพื่อให้เห็นภาพรวม State Diagram ทั้งระบบก่อน
2. เมื่อคลิกเลือก **Business Requirement รายข้อ** (เช่น `BR-01`, `BR-02`):
   - แผนภาพ State Diagram จะเปลี่ยนตามข้อที่เลือกทันที
   - สามารถสลับโหมดการกรองกราฟได้ 2 แบบ:
     - **Context Dim (`20%`):** แสดงโครงสร้างทั้งระบบแต่หรี่แสงโหนดที่ไม่เกี่ยวกับข้อนี้ลง เพื่อให้เห็นบริบทเชื่อมต่อ
     - **Isolate Sub-graph:** ซ่อนโหนดอื่นทั้งหมด เหลือเฉพาะโหนดและเส้นเชื่อมของ Requirement ข้อนี้
   - แถบราคาจะแสดง **Points และงบประมาณ (THB) เฉพาะของ Requirement ข้อที่เลือก** เทียบกับทั้งโปรเจกต์

---

## 3. การเปิด-ปิด Panels บน Canvas (Focus Canvas Mode)
บนแถบควบคุมมุมบนของพื้นที่วาดกราฟ (Canvas Toolbar) มีปุ่มสำหรับซ่อน/แสดงแต่ละส่วนได้อย่างอิสระ:
- **Toggle Left Panel:** ซ่อน/แสดงแถบ Business Requirements & AI Orchestrator ด้านซ้าย
- **Toggle Requirement Bar:** ซ่อน/แสดงการ์ดสรุป Business Requirement ด้านบนของกราฟ
- **Toggle Right Panel:** ซ่อน/แสดงแถบ Inspector 4 มุมมองด้านขวา
- **Focus Fullscreen Canvas:** ปิดแผงข้างทั้งหมดในคลิกเดียวเพื่อดูและลากจัด State Diagram เต็มหน้าจอ

---

## 4. การ Export และ Import JSON (ทั้งระบบ & เฉพาะส่วน)
1. **การ Export JSON:**
   - **Export Full Project JSON:** ส่งออกทั้งโปรเจกต์ (รวมทุก Business Requirements, Nodes, Edges และ AI Agent Implementation Spec)
   - **Export Current Requirement Slice JSON:** ส่งออกเฉพาะ Business Requirement ข้อที่กำลังเลือกอยู่และโหนดที่เกี่ยวข้อง
2. **การ Import JSON ลง New Blank Canvas หรือกราฟที่มีอยู่:**
   - เลือกโหมด **Replace Canvas:** ใช้สร้างกราฟใหม่ทั้งหมดจากไฟล์ JSON ที่เคย Export ไว้ (เช่น เปิด Blank Canvas แล้ว Import เข้าไป จะได้กราฟเดิมกลับมา 100%)
   - เลือกโหมด **Smart Merge:** นำไฟล์ JSON เฉพาะส่วน (`Requirement Slice`) เข้ามาเติมรวมกับกราฟปัจจุบันโดยไม่เสียโหนดเดิม

---

## 5. EPIC-039 Progressive 2-Step Layout & Floating Drawers
1. **Page 1 (`/projects/stateflow-ai` — Dedicated Project Hub):** แสดงเฉพาะ Directory ของโปรเจกต์, Saved Snapshots, `+ New Blank Canvas`, และปุ่ม `Import .stateflow.json` เพื่อความโปร่งโล่ง
2. **Page 2 (`/projects/stateflow-ai/[presetId]` — Clean Studio Canvas):**
   - เมื่อเข้าโปรเจกต์ ระบบเปิด **Canvas ขนาดใหญ่ (`>= 70%` viewport)** คู่กับ **Requirement Filter Strip** ด้านบน
   - แผง **Orchestrator Control Plane** (ซ้าย) และ **Inspector** (ขวา) เปิด-ปิดแบบ Floating Slide-Over Drawer ได้โดยไม่บีบหรือทำให้กราฟขยับ
   - สถานะการเชื่อมต่อ Storage และ AI Bridge (`Engine Status`) อยู่ใน Popover มุมบนขวาของแถบควบคุม
