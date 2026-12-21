import { INTERNSHIP_RESUME_EN, INTERNSHIP_RESUME_TH } from "@/app/data/resume";
import type { ResumeBundle } from "./schema";

export interface ResumeSeedEntry {
  versionNumber: number;
  track: string;
  label: string;
  changeNote: string;
  isPublished: boolean;
  sourceCommit: string;
  data: ResumeBundle;
}

const V1_PRE_RAWINLAB_SNAPSHOT: ResumeBundle = {
  en: {
    name: "Anothai Vichapaiboon",
    title: "Software Engineer Intern / Agentic Software Engineer Intern",
    summary:
      "Computer Science student focused on software engineering and agentic software systems. Strongest in TypeScript and Python, with hands-on experience building structured applications, APIs, database-driven systems, AI-assisted workflows, and human-in-the-loop software products.",
    skillGroups: [
      { id: "languages", title: "Languages", items: ["TypeScript (Primary)", "Python", "C++"] },
      { id: "frameworks-tools", title: "Frameworks & Tools", items: ["React", "Next.js", "Express.js", "Elysia", "FastAPI", "Docker"] },
      { id: "databases", title: "Databases", items: ["PostgreSQL", "MySQL", "MongoDB", "Prisma"] },
      { id: "other", title: "Other", items: ["Model Context Protocol (MCP)", "Git", "GitHub", "GitHub Actions", "GCP", "Azure", "Cloudflare", "GoF Design Patterns", "SOLID", "SDLC"] },
    ],
    sectionVisibility: {
      summary: true,
      education: true,
      projects: true,
      skills: true,
      additionalInformation: true,
      experience: false,
    },
    atsExportProfile: {
      summaryMaxWords: 70,
      maxProjects: 5,
      maxBulletsPerProject: 2,
      includeExperience: false,
    },
    experience: [],
    education: [
      {
        id: "ru-cs",
        degree: "Computer Science",
        institution: "Ramkhamhaeng University, Faculty of Science",
        year: "Expected Graduation: 2027",
        details: [
          "Relevant Coursework: Software Engineering, Algorithm Design and Analysis, System Analysis and Design, Data Mining, Database, Design Pattern",
        ],
      },
    ],
    keyProjects: [
      {
        id: "calendar-agent",
        title: "Google Calendar AI Agent (MCP)",
        repoUrl: "https://github.com/TaiChi112/SDLC_HUB_PROTOTYPE",
        description: [
          "Developed a Python-based AI agent using the Model Context Protocol (MCP) to interpret natural language commands for scheduling.",
          "Integrated Google Calendar API for real-time overlap detection.",
        ],
        timeline: { start: "2026-01", status: "refactor" },
      },
      {
        id: "uaps",
        title: "Universal Academic Portfolio System (UAPs)",
        repoUrl: "https://github.com/TaiChi112/UAPs",
        description: [
          "Designed a normalized relational PostgreSQL database to manage skills for a dynamic resume generator.",
          "Architected a backend with Express.js and Prisma for structured candidate-job matching.",
        ],
        timeline: { start: "2026-03", status: "refactor" },
      },
      {
        id: "ocr-pipeline",
        title: "AI-Powered OCR and Translation Pipeline (HITL)",
        repoUrl: "https://github.com/TaiChi112/Converter-Mange-OCR",
        description: [
          "Engineered an end-to-end Python pipeline using OpenCV and Tesseract OCR for text extraction.",
          "Implemented a Human-in-the-Loop (HITL) CLI workflow for English-to-Thai translation QA.",
        ],
        timeline: { start: "2026-02", status: "scale" },
      },
      {
        id: "scaffolding-cli",
        title: "Project Scaffolding CLI Tool (MVP)",
        repoUrl: "https://github.com/TaiChi112/Project-Scaffolding-CLI-Tool",
        description: [
          "Built a TypeScript and Bun CLI tool to automate project bootstrapping.",
          "Designed modular architecture ready for LLM-assisted scaffolding.",
        ],
        timeline: { start: "2026-04", status: "refactor" },
      },
      {
        id: "personal-website",
        title: "Software Architecture & Design Pattern Playground",
        repoUrl: "https://github.com/TaiChi112/Personal-Profile-Prototype",
        description: [
          "Developed a Next.js portfolio website applying GoF patterns (Factory, Builder, Visitor).",
          "Engineered a maintainable codebase demonstrating clean frontend architecture.",
        ],
        timeline: { start: "2026-01", status: "refactor" },
      },
    ],
    additionalInformation: ["Language Proficiency: Thai (Native), English"],
    contact: {
      phone: "+66 96 910 7926",
      email: "contact.anothai.v@gmail.com",
      location: "Bangkok, Thailand",
      linkedin: "linkedin.com/in/anothai-vichapaiboon-a88790260",
      github: "github.com/TaiChi112",
      portfolio: "taichi112.works",
    },
  },
  th: {
    name: "อโณทัย วิชาไพบูลย์",
    title: "นักศึกษาฝึกงาน Software Engineer / Agentic Software Engineer",
    summary:
      "นักศึกษาวิทยาการคอมพิวเตอร์ที่สนใจการนำ AI มาประยุกต์กับการพัฒนาซอฟต์แวร์อย่างเป็นระบบ ถนัด TypeScript และ Python โดยมีจุดแข็งด้านการออกแบบระบบและสถาปัตยกรรมซอฟต์แวร์",
    skillGroups: [
      { id: "languages", title: "ภาษาโปรแกรม", items: ["TypeScript (Primary)", "Python", "C++"] },
      { id: "frameworks-tools", title: "เฟรมเวิร์กและเครื่องมือ", items: ["Next.js", "Express.js", "Elysia", "Prisma", "FastAPI", "Docker"] },
      { id: "databases", title: "ฐานข้อมูล", items: ["PostgreSQL", "MySQL", "MongoDB"] },
      { id: "other", title: "อื่นๆ", items: ["Model Context Protocol (MCP)", "Git", "GitHub", "GoF Design Patterns", "SOLID", "SDLC"] },
    ],
    sectionVisibility: {
      summary: true,
      education: true,
      projects: true,
      skills: true,
      additionalInformation: true,
      experience: false,
    },
    atsExportProfile: {
      summaryMaxWords: 70,
      maxProjects: 5,
      maxBulletsPerProject: 2,
      includeExperience: false,
    },
    experience: [],
    education: [
      {
        id: "ru-cs",
        degree: "วิทยาการคอมพิวเตอร์",
        institution: "มหาวิทยาลัยรามคำแหง คณะวิทยาศาสตร์",
        year: "คาดว่าจะสำเร็จการศึกษา: 2027",
        details: [
          "รายวิชาที่เกี่ยวข้อง: Software Engineering, Algorithm Design and Analysis, System Analysis and Design, Data Mining, Database, Design Pattern",
        ],
      },
    ],
    keyProjects: [
      {
        id: "uaps",
        title: "Universal Academic Portfolio System (UAPs)",
        repoUrl: "https://github.com/TaiChi112/UAPs",
        description: [
          "ออกแบบและพัฒนาระบบสร้างเรซูเม่แบบไดนามิกด้วยฐานข้อมูลเชิงสัมพันธ์ PostgreSQL",
          "วางโครงสร้างสถาปัตยกรรมเพื่อรองรับการจับคู่งานด้วย LLM ในอนาคต",
        ],
        timeline: { start: "2026-03", status: "refactor" },
      },
      {
        id: "calendar-agent",
        title: "Google Calendar AI Agent (MCP)",
        repoUrl: "https://github.com/TaiChi112/SDLC_HUB_PROTOTYPE",
        description: [
          "พัฒนา AI Agent ด้วย Python และ Model Context Protocol (MCP) สำหรับจัดตารางนัดหมาย",
          "เชื่อมต่อ Google Calendar API เพื่อตรวจสอบเวลาซ้อนทับแบบเรียลไทม์",
        ],
        timeline: { start: "2026-01", status: "refactor" },
      },
      {
        id: "ocr-pipeline",
        title: "AI-Powered OCR and Translation Pipeline (HITL)",
        repoUrl: "https://github.com/TaiChi112/Converter-Mange-OCR",
        description: [
          "พัฒนาระบบ OCR และแปลภาษาด้วย Python, OpenCV และ Tesseract OCR",
          "ใช้กระบวนการ Human-in-the-Loop (HITL) เพื่อควบคุมคุณภาพคำแปล",
        ],
        timeline: { start: "2026-02", status: "scale" },
      },
      {
        id: "personal-website",
        title: "Personal Website (Design Pattern Playground)",
        repoUrl: "https://github.com/TaiChi112/Personal-Profile-Prototype",
        description: [
          "พัฒนาเว็บไซต์พอร์ตโฟลิโอด้วย TypeScript และ Next.js ประยุกต์ใช้ GoF Patterns",
          "ออกแบบโครงสร้างโค้ดให้ดูแลรักษาและขยายต่อได้ง่าย",
        ],
        timeline: { start: "2026-01", status: "refactor" },
      },
    ],
    additionalInformation: ["ความสามารถด้านภาษา: Thai (Native), English"],
    contact: {
      phone: "+66 96 910 7926",
      email: "contact.anothai.v@gmail.com",
      location: "กรุงเทพมหานคร, ประเทศไทย",
      linkedin: "linkedin.com/in/anothai-vichapaiboon-a88790260",
      github: "github.com/TaiChi112",
      portfolio: "taichi112.works",
    },
  },
};

export const INITIAL_RESUME_SEEDS: ResumeSeedEntry[] = [
  {
    versionNumber: 1,
    track: "internship-baseline",
    label: "v1 — Pre-RawinLab Internship Baseline (Early 2026)",
    changeNote: "Archived pre-PR #489 internship baseline snapshot (scrubbed email & domain).",
    isPublished: false,
    sourceCommit: "3f8272f",
    data: V1_PRE_RAWINLAB_SNAPSHOT,
  },
  {
    versionNumber: 2,
    track: "default",
    label: "v2 — Post-RawinLab Production Baseline (Late 2026)",
    changeNote: "Initial live published resume synced from app/data/resume.ts.",
    isPublished: true,
    sourceCommit: "ead8984",
    data: {
      en: INTERNSHIP_RESUME_EN,
      th: INTERNSHIP_RESUME_TH,
    },
  },
];
