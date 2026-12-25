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
    title: 'StateFlow AI',
    description:
      'Deterministic SOW-to-State-Machine platform with Dual-Lens Business/Dev workflows, Live Change-Order Firewall, zero-leakage client portals, and OAuth 2.1 Remote MCP.',
    link: 'https://stateflow.taichi112.works/playground?utm_source=taichi112_works&utm_medium=portfolio&utm_campaign=epic118_activation_w1&utm_content=flagship1',
    status: 'Flagship Live',
  },

  selectedSystems: [
    {
      id: 'stateflow-ai',
      title: 'StateFlow AI',
      tag: 'Flagship SaaS',
      description:
        'Deterministic SOW-to-State-Machine platform with Dual-Lens workflows, Live Change-Order Firewall, zero-leakage /share/ portals, and OAuth 2.1 Remote MCP.',
      stack: 'TypeScript / Bun / Next.js 16 / Remote MCP',
      href: 'https://stateflow.taichi112.works/share/grsSItsmvWmVYRVb5mFb01okB-OQJXsu',
    },
    {
      id: 'pr-gatekeeper',
      title: 'PR Gatekeeper SaaS',
      tag: 'Production SaaS',
      description:
        'Automated PR quality gate platform with Blast-Radius Engine v2, Neon Postgres, GitHub App webhooks, and GCP deployment.',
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
