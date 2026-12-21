import type { LocaleLabels, ThemeLocaleEntry } from './types';

const TH_LABELS: LocaleLabels = {
  nav: { home: 'หน้าหลัก', feed: 'ฟีดรวม', projects: 'โปรเจกต์', library: 'คลังความรู้', articles: 'บทความ', blog: 'บทความ', docs: 'เอกสาร', resume: 'เรซูเม่', dashboard: 'สถิติ', podcast: 'พอดแคสต์', contact: 'ติดต่อ' },
  hero: { titlePrefix: 'สวัสดีครับ ผมอโณทัย (TaiChi)', titleHighlight: 'Software Engineer & AI Agentic Orchestrator.', description: 'พัฒนาระบบ B2B, MCP Server และเวิร์กโฟลว์ AI Agent แบบ Human-in-the-Loop ที่เชื่อถือได้', btnProjects: 'ดูกรณีศึกษา', btnArticles: 'อ่านบทความ' },
  sections: {
    feed: 'ฟีดรวมเนื้อหา', feedDesc: 'รวมอัปเดตงานวิศวกรรมทั้งหมดไว้ที่เดียว',
    projects: 'กรณีศึกษา', projectsDesc: 'ระบบจริง เซิร์ฟเวอร์ MCP และกรณีศึกษาด้านวิศวกรรมซอฟต์แวร์',
    articles: 'บทความวิศวกรรม', articlesDesc: 'บันทึก Post-mortem สถาปัตยกรรมระบบ และการออกแบบ MCP',
    blog: 'บทความวิศวกรรม', blogDesc: 'บันทึก Post-mortem สถาปัตยกรรมระบบ และการออกแบบ MCP',
    docs: 'เอกสารคู่มือ', docsDesc: 'คู่มือและอ้างอิงในรูปแบบโครงสร้าง',
    resume: 'ประวัติย่อ', experience: 'ประสบการณ์ทำงาน', skills: 'ทักษะ', education: 'การศึกษา', summary: 'สรุปข้อมูล',
    dashboard: 'สถิติเนื้อหา', dashboardDesc: 'ข้อมูลเชิงลึกที่สร้างขึ้นจากการวิเคราะห์โครงสร้าง Tree ด้วย Visitor Pattern',
    podcast: 'รายการพอดแคสต์', podcastDesc: 'ฟังความคิดเห็นล่าสุดเกี่ยวกับเทคโนโลยีและอาชีพ',
    contact: 'ติดต่อ', contactDesc: 'ติดต่อสอบถามด้านวิศวกรรมซอฟต์แวร์และความร่วมมือทางเทคนิค',
  },
  actions: { readMore: 'อ่านต่อ', downloadPdf: 'ดาวน์โหลด PDF', view: 'ดู', expand: 'ดูที่เกี่ยวข้อง', collapse: 'ซ่อน', related: 'เนื้อหาที่เกี่ยวข้อง', search: 'ค้นหาเนื้อหา...', filterBy: 'กรองตาม', undo: 'ยกเลิกคำสั่งล่าสุด', locked: 'เนื้อหาพรีเมียม', unlock: 'ปลดล็อก', sortBy: 'เรียงตาม', tour: 'เริ่มการนำชม', tourNext: 'ถัดไป', tourPrev: 'ย้อนกลับ', tourEnd: 'จบการนำชม', tourPause: 'หยุดชั่วคราว', tourPlay: 'เล่นต่อ', tourSpeed: 'ความเร็ว', snapshotSave: 'บันทึกมุมมอง', snapshotLoad: 'โหลดมุมมอง', snapshotPlaceholder: 'ตั้งชื่อ...', listen: 'รับฟัง', playing: 'กำลังเล่น', submit: 'ส่งข้อความ', exportMd: 'ส่งออก MD', exportJson: 'ส่งออก JSON', adminActions: 'เมนูผู้ดูแลระบบ', cloneTemplate: 'โคลน', switchChannel: 'เปลี่ยนโหมดแจ้งเตือน' },
};

export const TH_LOCALE: ThemeLocaleEntry = {
  code: 'TH',
  labels: TH_LABELS,
};
