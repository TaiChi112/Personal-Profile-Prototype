export interface InternshipProject {
  id: string;
  title: string;
  repoUrl?: string;
  description: string[];
  timeline?: {
    start: string;
    status?: TimelineStatus;
  };
}

export type TimelineStatus =
  | "present"
  | "scale"
  | "refactor"
  | "maintenance"
  | "archive";

export interface ResumeWorkExperience {
  id: string;
  role: string;
  company: string;
  period: string;
  description: string[];
}

export interface ResumeEducation {
  id: string;
  degree: string;
  institution: string;
  year: string;
  details: string[];
}

export interface ResumeSkillGroup {
  id: string;
  title: string;
  items: string[];
}

export interface ResumeSectionVisibility {
  summary?: boolean;
  experience?: boolean;
  education?: boolean;
  projects?: boolean;
  skills?: boolean;
  additionalInformation?: boolean;
}

export interface AtsExportProfile {
  summaryMaxWords: number;
  maxProjects: number;
  maxBulletsPerProject: number;
  includeExperience: boolean;
}

export interface InternshipResumeData {
  name: string;
  title: string;
  summary: string;
  contact: {
    phone: string;
    email: string;
    location: string;
    linkedin: string;
    github: string;
    portfolio: string;
  };
  education: ResumeEducation[];
  skillGroups: ResumeSkillGroup[];
  experience?: ResumeWorkExperience[];
  sectionVisibility?: ResumeSectionVisibility;
  atsExportProfile: AtsExportProfile;
  keyProjects: InternshipProject[];
  additionalInformation: string[];
}

export type ResumeLanguage = "en" | "th";

export function normalizeExternalUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  try {
    if (/^(https?:|mailto:|tel:|#|\/)/i.test(trimmed)) {
      return trimmed;
    }

    return `https://${trimmed}`;
  } catch {
    return null;
  }
}

export function isValidExternalUrl(value: string): boolean {
  const normalized = normalizeExternalUrl(value);
  if (!normalized) {
    return false;
  }

  if (normalized.startsWith('#')) {
    return true;
  }

  try {
    const parsed = new URL(normalized, 'https://example.com');
    return ['http:', 'https:', 'mailto:', 'tel:'].includes(parsed.protocol);
  } catch {
    return false;
  }
}

export function validateResumeLinks(resume: InternshipResumeData): string[] {
  const warnings: string[] = [];

  const contactChecks: Array<[keyof InternshipResumeData['contact'], string]> = [
    ['email', `mailto:${resume.contact.email}`],
    ['linkedin', resume.contact.linkedin],
    ['github', resume.contact.github],
    ['portfolio', resume.contact.portfolio],
  ];

  for (const [field, value] of contactChecks) {
    if (!isValidExternalUrl(value)) {
      warnings.push(`Invalid resume contact URL: ${field}`);
    }
  }

  for (const project of resume.keyProjects) {
    if (project.repoUrl && !isValidExternalUrl(project.repoUrl)) {
      warnings.push(`Invalid project repo URL: ${project.title}`);
    }
  }

  return warnings;
}

export const INTERNSHIP_RESUME_EN: InternshipResumeData = {
  name: "Anothai Vichapaiboon",
  title: "Software Engineer & AI Agentic Orchestrator",
  summary:
    "4th-year Computer Science student at Ramkhamhaeng University focused on production TypeScript systems, Model Context Protocol (MCP) servers, and relational databases. Experienced in building B2B SaaS, enterprise internal tools, and human-in-the-loop AI workflows with deterministic approval boundaries. Uses Python specifically for AI, OCR, and data pipelines.",
  skillGroups: [
    {
      id: "languages",
      title: "Languages",
      items: ["TypeScript (Primary)", "Python (AI, OCR & Data Pipelines)", "C++"],
    },
    {
      id: "frameworks-runtime",
      title: "Frameworks & Runtime",
      items: ["Bun", "Next.js", "React", "Elysia", "Docker"],
    },
    {
      id: "databases",
      title: "Databases",
      items: ["PostgreSQL", "SQLite (WAL + FTS5)", "Prisma"],
    },
    {
      id: "ai-infrastructure",
      title: "AI & Infrastructure",
      items: [
        "Model Context Protocol (MCP)",
        "Better Auth",
        "OAuth 2.1",
        "GitHub Actions",
        "Cloudflare",
        "Vercel",
        "GCP",
      ],
    },
  ],
  sectionVisibility: {
    summary: true,
    experience: true,
    education: true,
    projects: true,
    skills: true,
    additionalInformation: true,
  },
  atsExportProfile: {
    summaryMaxWords: 70,
    maxProjects: 6,
    maxBulletsPerProject: 2,
    includeExperience: true,
  },
  experience: [
    {
      id: "rawinlab-coop",
      role: "Software Engineer Intern (Cooperative Education)",
      company: "RawinLab, Bangkok",
      period: "Jun 2026 - Oct 2026",
      description: [
        "Delivered internal enterprise systems including Agentic HRM, Performance Management System (PMS), and Helpdesk/Ticket System on TypeScript, Next.js, and PostgreSQL.",
        "Built a Slack AI Agent integrated with Odoo ERP with human-in-the-loop approval gates, and contributed to PingToMe (short-link, QR, bio-page, and campaign platform with MCP & OAuth 2.0).",
      ],
    },
    {
      id: "junior-se",
      role: "Junior Software Engineer",
      company: "Web Application Engineering",
      period: "Jun 2025",
      description: [
        "Built and maintained full-stack TypeScript web applications and relational database workflows.",
        "Focused on structured API contracts, data integrity, and maintainable component architecture.",
      ],
    },
  ],
  education: [
    {
      id: "ru-cs",
      degree: "B.S. in Computer Science (4th Year)",
      institution: "Ramkhamhaeng University, Faculty of Science",
      year: "Expected Graduation: 2027",
      details: [
        "Relevant Coursework: Software Engineering, Algorithm Design and Analysis, System Analysis and Design, Data Mining, Database, Design Patterns",
      ],
    },
  ],
  keyProjects: [
    {
      id: "stateflow-ai",
      title: "StateFlow AI",
      repoUrl: "https://stateflow.taichi112.works/playground?utm_source=taichi112_works&utm_medium=resume&utm_campaign=epic118_activation_w1&utm_content=flagship1",
      description: [
        "Built a deterministic SOW-to-State-Machine platform with Dual-Lens Business/Dev workflows, baseline snapshot hash diffing, and Live Change-Order impact calculation.",
        "Shipped a stateless OAuth 2.1 PKCE Remote MCP server and zero-leakage public /share/[token] sign-off portals on Next.js 16, Bun, Neon PostgreSQL, Cloudflare, and GCP Cloud Run.",
      ],
      timeline: {
        start: "2026-12",
        status: "present",
      },
    },
    {
      id: "personal-data-center",
      title: "Personal Data Center",
      description: [
        "Engineered a local-first personal AI control plane unifying multi-transport MCP clients (stdio + Streamable HTTP/SSE) with child-process env allowlist isolation and approval-gated transactions.",
        "Implemented SQLite (WAL + FTS5) indexing with idempotent startup migrations and graceful connector degradation.",
      ],
      timeline: {
        start: "2026-12",
        status: "present",
      },
    },
    {
      id: "pr-gatekeeper-saas",
      title: "PR Gatekeeper SaaS",
      repoUrl: "https://gatekeeper.taichi112.works",
      description: [
        "Built a deterministic pull request policy engine and compliance gatekeeper processing GitHub App webhooks on TypeScript, Bun, Next.js, and Neon PostgreSQL.",
        "Deployed behind Cloudflare and GCP with idempotent webhook delivery tracking and predictable pass/fail check runs.",
      ],
      timeline: {
        start: "2026-11",
        status: "present",
      },
    },
    {
      id: "sme-ops-mcp",
      title: "SME Ops MCP",
      description: [
        "Designed a dual-surface B2B SME platform sharing a single deterministic TypeScript domain core across a Next.js Web UI and a stateless OAuth 2.1 PKCE Streamable HTTP MCP server.",
        "Enforced 2-phase HMAC confirm-gates on mutating MCP tool calls to prevent unintended state changes or replay attacks.",
      ],
      timeline: {
        start: "2026-12",
        status: "present",
      },
    },
    {
      id: "rawinlab-enterprise-suite",
      title: "RawinLab Enterprise Suite",
      description: [
        "Delivered Agentic HRM, PMS, Helpdesk/Ticket System, and Slack AI Agent integrated with Odoo ERP during Cooperative Education at RawinLab (Jun-Oct 2026).",
        "Wrapped Odoo ERP APIs behind typed adapters with human-in-the-loop confirmation for operational writes.",
      ],
      timeline: {
        start: "2026-10",
        status: "maintenance",
      },
    },
    {
      id: "uaps",
      title: "Universal Academic Portfolio System (UAPs)",
      repoUrl: "https://github.com/TaiChi112/UAPs",
      description: [
        "Designed a normalized PostgreSQL schema with Prisma to manage structured skills and experiences for role-tailored resume generation.",
        "Built a TypeScript backend and React UI laying the foundation for structured candidate-job alignment.",
      ],
      timeline: {
        start: "2026-03",
        status: "maintenance",
      },
    },
    {
      id: "personal-website",
      title: "Personal Portfolio (taichi112.works)",
      repoUrl: "https://github.com/TaiChi112/Personal-Profile-Prototype",
      description: [
        "Built with Next.js, TypeScript, Better Auth, Neon PostgreSQL, and Keystatic MDX, applying GoF patterns (Factory, Builder, Visitor) for modular UI and content trees.",
        "Migrated authentication from Auth.js v5 to Better Auth with OAuth-only admin RBAC hardening and custom domain cutover.",
      ],
      timeline: {
        start: "2026-01",
        status: "present",
      },
    },
  ],
  additionalInformation: [
    "Language Proficiency: Thai (Native), English",
  ],
  contact: {
    phone: "+66 96 910 7926",
    email: "contact.anothai.v@gmail.com",
    location: "Bangkok, Thailand",
    linkedin: "linkedin.com/in/anothai-vichapaiboon-a88790260",
    github: "github.com/TaiChi112",
    portfolio: "taichi112.works",
  },
};

export const INTERNSHIP_RESUME_TH: InternshipResumeData = {
  name: "อโณทัย วิชาไพบูลย์",
  title: "Software Engineer & AI Agentic Orchestrator",
  summary:
    "นักศึกษาวิทยาการคอมพิวเตอร์ชั้นปีที่ 4 มหาวิทยาลัยรามคำแหง เชี่ยวชาญการพัฒนาระบบ TypeScript, เซิร์ฟเวอร์ Model Context Protocol (MCP) และฐานข้อมูลเชิงสัมพันธ์ มีประสบการณ์พัฒนาระบบ B2B SaaS, ระบบภายในองค์กร และเวิร์กโฟลว์ AI แบบ Human-in-the-Loop ที่ควบคุมการเปลี่ยนแปลงข้อมูลได้ชัดเจน ใช้ Python เฉพาะด้าน AI, OCR และ Data Pipelines",
  skillGroups: [
    {
      id: "languages",
      title: "ภาษาโปรแกรม",
      items: ["TypeScript (Primary)", "Python (AI, OCR & Data Pipelines)", "C++"],
    },
    {
      id: "frameworks-runtime",
      title: "เฟรมเวิร์กและรันไทม์",
      items: ["Bun", "Next.js", "React", "Elysia", "Docker"],
    },
    {
      id: "databases",
      title: "ฐานข้อมูล",
      items: ["PostgreSQL", "SQLite (WAL + FTS5)", "Prisma"],
    },
    {
      id: "ai-infrastructure",
      title: "AI และโครงสร้างพื้นฐาน",
      items: [
        "Model Context Protocol (MCP)",
        "Better Auth",
        "OAuth 2.1",
        "GitHub Actions",
        "Cloudflare",
        "Vercel",
        "GCP",
      ],
    },
  ],
  sectionVisibility: {
    summary: true,
    experience: true,
    education: true,
    projects: true,
    skills: true,
    additionalInformation: true,
  },
  atsExportProfile: {
    summaryMaxWords: 70,
    maxProjects: 6,
    maxBulletsPerProject: 2,
    includeExperience: true,
  },
  experience: [
    {
      id: "rawinlab-coop",
      role: "นักศึกษาฝึกงานสหกิจศึกษา Software Engineer",
      company: "RawinLab, กรุงเทพมหานคร",
      period: "มิ.ย. 2026 - ต.ค. 2026",
      description: [
        "พัฒนาระบบภายในองค์กร ได้แก่ Agentic HRM, Performance Management System (PMS) และ Helpdesk/Ticket System ด้วย TypeScript, Next.js และ PostgreSQL",
        "พัฒนา Slack AI Agent เชื่อมต่อ Odoo ERP พร้อมกลไกยืนยันแบบ Human-in-the-Loop และมีส่วนร่วมพัฒนา PingToMe (แพลตฟอร์ม Short-link, QR, Bio-page และ Campaign รองรับ MCP และ OAuth 2.0)",
      ],
    },
    {
      id: "junior-se",
      role: "Junior Software Engineer",
      company: "Web Application Engineering",
      period: "มิ.ย. 2025",
      description: [
        "พัฒนาและดูแลเว็บแอปพลิเคชัน Full-stack ด้วย TypeScript และระบบฐานข้อมูลเชิงสัมพันธ์",
        "เน้นสัญญา API ที่ชัดเจน ความถูกต้องของข้อมูล และสถาปัตยกรรมโค้ดที่ดูแลรักษาง่าย",
      ],
    },
  ],
  education: [
    {
      id: "ru-cs",
      degree: "วิทยาการคอมพิวเตอร์ (ชั้นปีที่ 4)",
      institution: "มหาวิทยาลัยรามคำแหง คณะวิทยาศาสตร์",
      year: "คาดว่าจะสำเร็จการศึกษา: 2027",
      details: [
        "รายวิชาที่เกี่ยวข้อง: Software Engineering, Algorithm Design and Analysis, System Analysis and Design, Data Mining, Database, Design Patterns",
      ],
    },
  ],
  keyProjects: [
    {
      id: "stateflow-ai",
      title: "StateFlow AI",
      repoUrl: "https://stateflow.taichi112.works/playground?utm_source=taichi112_works&utm_medium=resume&utm_campaign=epic118_activation_w1&utm_content=flagship1",
      description: [
        "พัฒนาแพลตฟอร์มแปลง SOW เป็น Deterministic State Machine แบบ Dual-Lens (มุม Business และ Dev) พร้อมระบบ Baseline Hash และคำนวณผลกระทบ Change Order อัตโนมัติ",
        "เชื่อมต่อ Remote MCP Server (OAuth 2.1 + PKCE) และระบบลิงก์ Public Share สำหรับลูกค้า Sign-Off แบบไม่หลุดข้อมูลต้นทุนภายในบน Next.js 16, Bun, Neon PostgreSQL, Cloudflare และ GCP Cloud Run",
      ],
      timeline: {
        start: "2026-12",
        status: "present",
      },
    },
    {
      id: "personal-data-center",
      title: "Personal Data Center",
      description: [
        "พัฒนา Personal AI Control Plane แบบ Local-first รวมการเชื่อมต่อ MCP แบบหลาย Transport (stdio + Streamable HTTP/SSE) พร้อมแยก Environment ด้วย allowlist และระบบ Transaction ที่ต้องผ่านการอนุมัติ",
        "ใช้ SQLite (WAL + FTS5) สำหรับการจัดดัชนีและค้นหาในเครื่อง พร้อม Idempotent Migration และ Graceful Degradation",
      ],
      timeline: {
        start: "2026-12",
        status: "present",
      },
    },
    {
      id: "pr-gatekeeper-saas",
      title: "PR Gatekeeper SaaS",
      repoUrl: "https://gatekeeper.taichi112.works",
      description: [
        "พัฒนาเอนจินตรวจสอบนโยบาย Pull Request แบบ Deterministic และรับ GitHub App Webhooks ด้วย TypeScript, Bun, Next.js และ Neon PostgreSQL",
        "Deploy ผ่าน Cloudflare และ GCP พร้อมระบบป้องกันการประมวลผล Webhook ซ้ำ",
      ],
      timeline: {
        start: "2026-11",
        status: "present",
      },
    },
    {
      id: "sme-ops-mcp",
      title: "SME Ops MCP",
      description: [
        "ออกแบบแพลตฟอร์ม B2B SME แบบ Dual-surface ใช้ Domain Core เดียวกันระหว่าง Next.js Web UI และ Stateless OAuth 2.1 PKCE Streamable HTTP MCP Server",
        "ใช้กลไก 2-phase HMAC Confirm-gate ก่อนยืนยันคำสั่งที่เปลี่ยนแปลงข้อมูล",
      ],
      timeline: {
        start: "2026-12",
        status: "present",
      },
    },
    {
      id: "rawinlab-enterprise-suite",
      title: "RawinLab Enterprise Suite",
      description: [
        "พัฒนาระบบ Agentic HRM, PMS, Helpdesk/Ticket System และ Slack AI Agent ที่เชื่อมต่อ Odoo ERP ระหว่างฝึกงานสหกิจศึกษาที่ RawinLab (มิ.ย.-ต.ค. 2026)",
        "ห่อหุ้ม Odoo ERP API ด้วย Typed Adapter พร้อม Human-in-the-Loop สำหรับการแก้ไขข้อมูลสำคัญ",
      ],
      timeline: {
        start: "2026-10",
        status: "maintenance",
      },
    },
    {
      id: "uaps",
      title: "Universal Academic Portfolio System (UAPs)",
      repoUrl: "https://github.com/TaiChi112/UAPs",
      description: [
        "ออกแบบฐานข้อมูลเชิงสัมพันธ์ PostgreSQL ร่วมกับ Prisma เพื่อจัดการทักษะและประสบการณ์สำหรับสร้างเรซูเม่ตามตำแหน่งงาน",
        "พัฒนาด้วย TypeScript และ React เพื่อรองรับการจัดโครงสร้างข้อมูลอย่างเป็นระบบ",
      ],
      timeline: {
        start: "2026-03",
        status: "maintenance",
      },
    },
    {
      id: "personal-website",
      title: "Personal Portfolio (taichi112.works)",
      repoUrl: "https://github.com/TaiChi112/Personal-Profile-Prototype",
      description: [
        "พัฒนาด้วย Next.js, TypeScript, Better Auth, Neon PostgreSQL และ Keystatic MDX โดยประยุกต์ใช้ GoF Patterns (Factory, Builder, Visitor)",
        "ย้ายระบบยืนยันตัวตนจาก Auth.js v5 เป็น Better Auth พร้อม OAuth-only Admin RBAC",
      ],
      timeline: {
        start: "2026-01",
        status: "present",
      },
    },
  ],
  additionalInformation: [
    "ความสามารถด้านภาษา: ไทย (เจ้าของภาษา), อังกฤษ",
  ],
  contact: {
    phone: "+66 96 910 7926",
    email: "contact.anothai.v@gmail.com",
    location: "กรุงเทพมหานคร, ประเทศไทย",
    linkedin: "linkedin.com/in/anothai-vichapaiboon-a88790260",
    github: "github.com/TaiChi112",
    portfolio: "taichi112.works",
  },
};

export const INTERNSHIP_RESUMES: Record<ResumeLanguage, InternshipResumeData> = {
  en: INTERNSHIP_RESUME_EN,
  th: INTERNSHIP_RESUME_TH,
};

export function getInternshipResume(
  language: ResumeLanguage,
): InternshipResumeData {
  return INTERNSHIP_RESUMES[language] ?? INTERNSHIP_RESUME_EN;
}

export const INTERNSHIP_RESUME = INTERNSHIP_RESUME_EN;
