export const profileData = {
  status: 'Building B2B SME & Enterprise AI Agent Systems',
  titlePrefix: "Hi, I'm Anothai (TaiChi)",
  titleHighlight: 'Software Engineer & AI Agentic Orchestrator.',
  description:
    '4th-year Computer Science student at Ramkhamhaeng University (Bangkok). Building reliable multi-agent workflows, MCP servers, and production B2B software systems with human-in-the-loop control.',

  avatar: {
    type: 'image' as 'text' | 'image',
    text: 'AV',
    imageUrl: '/taichi-avatar.webp',
    position: 'AI Agentic Orchestrator',
    description: 'Connecting LLMs with enterprise tools, APIs, and reviewable workflows.',
  },

  buttons: [
    {
      id: 'resume-btn',
      label: 'View Resume',
      target: 'resume',
      variant: 'primary' as const,
      iconName: 'layout',
    },
    {
      id: 'docs-btn',
      label: 'Read Docs',
      target: '/en/docs',
      variant: 'secondary' as const,
      iconName: 'fileText',
    },
  ],

  skills: {
    title: 'Core Stack',
    data: [
      { name: 'TypeScript / Bun', iconName: 'terminal', colorClass: 'text-blue-400' },
      { name: 'Next.js / Elysia', iconName: 'layout', colorClass: 'text-cyan-400' },
      { name: 'PostgreSQL / SQLite', iconName: 'database', colorClass: 'text-emerald-400' },
      { name: 'MCP / Docker', iconName: 'server', colorClass: 'text-indigo-400' },
    ],
    secondaryNote: 'Python used specifically for AI, OCR, and Data Pipelines.',
  },

  currentProject: {
    title: 'PR Gatekeeper SaaS',
    description:
      'Automated pull request quality gate platform built with TypeScript, Bun, Neon Postgres, Stripe, GCP, and Playwright.',
    link: 'https://gatekeeper.taichi112.works',
    status: 'Production SaaS',
  },

  selectedSystems: [
    {
      id: 'pr-gatekeeper',
      title: 'PR Gatekeeper SaaS',
      tag: 'Production SaaS',
      description:
        'Automated PR quality gate platform with Stripe billing, Neon Postgres, Playwright E2E testing, and GCP deployment.',
      stack: 'TypeScript / Bun / PostgreSQL / Docker',
      href: 'https://gatekeeper.taichi112.works',
    },
    {
      id: 'rawinlab-enterprise',
      title: 'Enterprise Agentic Systems',
      tag: 'RawinLab Co-op',
      description:
        'Internal production systems: Agentic HRM, PMS, Helpdesk/Ticket System, Slack AI Agent with Odoo ERP, and PingToMe.',
      stack: 'TypeScript / Elysia / MCP / Python',
      href: null,
    },
    {
      id: 'uaps',
      title: 'Universal Academic Portfolio System',
      tag: 'Open Source',
      description:
        'Structured profile platform for generating role-specific resumes and portfolios from one master dataset.',
      stack: 'TypeScript / Next.js / PostgreSQL',
      href: 'https://github.com/TaiChi112/UAPs',
    },
  ],

  experienceSnapshot: [
    {
      id: 'rawinlab',
      role: 'Software Engineer (Cooperative Internship)',
      organization: 'RawinLab',
      period: 'Jun 2026 - Oct 2026',
      summary:
        'Delivered Agentic HRM, PMS, Helpdesk/Ticket System, Slack AI Agent with Odoo ERP integration, and PingToMe.',
    },
    {
      id: 'junior-se',
      role: 'Junior Software Engineer',
      organization: 'Production Web Systems',
      period: 'Jun 2025',
      summary:
        'Built and maintained TypeScript web services, relational database workflows, and maintainable API contracts.',
    },
    {
      id: 'education',
      role: 'B.S. in Computer Science (4th Year)',
      organization: 'Ramkhamhaeng University, Bangkok',
      period: 'ETHGlobal Tokyo 2026 Participant',
      summary:
        'Focusing on software engineering standards, database architecture, and human-in-the-loop agentic systems.',
    },
  ],
};
