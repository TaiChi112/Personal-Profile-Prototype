export interface Article {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  publishedAt: string;
  tags: string[];
  readTime: string;
  author: {
    name: string;
    avatar: string;
  };
}

export interface Blog {
  id: string;
  title: string;
  slug: string;
  summary: string;
  date: string;
  category: 'Personal' | 'Lifestyle' | 'DevLog';
  coverImage?: string;
}

export interface Doc {
  id: string;
  title: string;
  slug: string;
  section: string;
  content: string;
  lastUpdated: string;
}

export interface Project {
  id: string;
  title: string;
  slug?: string;
  category?: string;
  description: string;
  content?: string;
  techStack: string[];
  githubUrl?: string;
  repoUrl?: string;
  liveUrl?: string;
  thumbnail: string;
  featured: boolean;
  date: string;
}

export const CURATED_CASE_STUDY_SLUGS = [
  'stateflow-ai',
  'pr-gatekeeper-saas',
  'personal-data-center',
  'rawinlab-enterprise-suite',
  'sme-ops-mcp',
  'ping-to-me',
  'google-drive-ssot-mcp',
] as const;

export interface Experience {
  id: string;
  role: string;
  company: string;
  period: string;
  description: string[];
}

export interface Education {
  id: string;
  degree: string;
  institution: string;
  year: string;
}

export interface ResumeData {
  name: string;
  title: string;
  summary: string;
  skills: string[];
  experience: Experience[];
  education: Education[];
  contact: {
    email: string;
    location: string;
  };
}

export interface ExternalVideoData {
  videoId: string;
  headline: string;
  descriptionSnippet: string;
  published_timestamp: number;
  thumbnail_high: string;
  views: number;
  tags: string[];
}

export interface PodcastEpisode {
  id: string;
  title: string;
  duration: string;
  description: string;
  date: string;
  tags: string[];
}

export const MOCK_ARTICLES_FLAT: Article[] = [
  {
    id: 'migrating-authjs-to-better-auth-neon-vercel',
    title: 'Migrating from Auth.js v5 to Better Auth on Neon Postgres and Vercel',
    slug: 'migrating-authjs-to-better-auth-neon-vercel',
    excerpt: 'Post-mortem covering OAuth-only admin RBAC hardening, fail-open session caching trade-offs, and zero-downtime custom domain DNS cutover.',
    content: '',
    publishedAt: '2026-12-12',
    tags: ['Better Auth', 'Next.js', 'PostgreSQL', 'Security'],
    readTime: '6 min',
    author: { name: 'Anothai Vichapaiboon', avatar: '' },
  },
  {
    id: 'multi-transport-mcp-local-first-control-plane',
    title: 'Multi-Transport MCP in a Local-First Control Plane',
    slug: 'multi-transport-mcp-local-first-control-plane',
    excerpt: 'Architecture note covering stdio and Streamable HTTP/SSE MCP client wiring, child-process env allowlist isolation, and idempotent SQLite WAL migrations.',
    content: '',
    publishedAt: '2026-12-18',
    tags: ['MCP', 'TypeScript', 'SQLite', 'Architecture'],
    readTime: '7 min',
    author: { name: 'Anothai Vichapaiboon', avatar: '' },
  },
];

export const MOCK_BLOGS: Blog[] = [];

export const MOCK_PROJECTS: Project[] = [
  {
    id: 'stateflow-ai',
    slug: 'stateflow-ai',
    title: 'StateFlow AI',
    category: 'AI & MCP',
    description: 'Deterministic SOW-to-State-Machine platform with Dual-Lens Business/Dev workflows, Live Change-Order Firewall, zero-leakage client sign-off portals, and OAuth 2.1 Remote MCP.',
    techStack: ['TypeScript', 'Bun', 'Next.js 16', 'PostgreSQL', 'Remote MCP (OAuth 2.1)', 'Cloudflare', 'GCP Cloud Run'],
    liveUrl: 'https://stateflow.taichi112.works/playground?utm_source=taichi112_works&utm_medium=portfolio&utm_campaign=epic118_activation_w1&utm_content=flagship1',
    featured: true,
    date: '2026-12-24',
    thumbnail: '',
  },
  {
    id: 'personal-data-center',
    slug: 'personal-data-center',
    title: 'Personal Data Center',
    category: 'AI & MCP',
    description: 'Local-first personal AI control plane unifying multi-transport MCP clients, SQLite WAL + FTS5 indexing, and approval-gated transactions.',
    techStack: ['TypeScript', 'Bun', 'Next.js 16', 'SQLite (WAL + FTS5)', 'MCP'],
    featured: true,
    date: '2026-12-01',
    thumbnail: '',
  },
  {
    id: 'pr-gatekeeper-saas',
    slug: 'pr-gatekeeper-saas',
    title: 'PR Gatekeeper SaaS',
    category: 'Backend & SaaS',
    description: 'Deterministic pull request policy engine and compliance gatekeeper automating code review checks via GitHub App webhooks.',
    techStack: ['TypeScript', 'Bun', 'Next.js', 'PostgreSQL', 'GitHub App Webhooks', 'Cloudflare', 'GCP'],
    liveUrl: 'https://gatekeeper.taichi112.works',
    featured: true,
    date: '2026-11-15',
    thumbnail: '',
  },
  {
    id: 'rawinlab-enterprise-suite',
    slug: 'rawinlab-enterprise-suite',
    title: 'RawinLab Enterprise Suite',
    category: 'Enterprise',
    description: 'Internal enterprise systems built during Cooperative Education at RawinLab (Jun-Oct 2026): Agentic HRM, PMS, Helpdesk, and Slack AI Agent with Odoo ERP integration.',
    techStack: ['TypeScript', 'Next.js', 'PostgreSQL', 'Odoo ERP', 'Slack AI Agent'],
    featured: true,
    date: '2026-10-30',
    thumbnail: '',
  },
  {
    id: 'sme-ops-mcp',
    slug: 'sme-ops-mcp',
    title: 'SME Ops MCP',
    category: 'AI & MCP',
    description: 'Dual-surface B2B SME platform sharing a deterministic domain core across Web UI and stateless OAuth 2.1 PKCE Streamable HTTP MCP server with 2-phase HMAC confirm-gates.',
    techStack: ['TypeScript', 'Bun', 'MCP', 'OAuth 2.1', 'Next.js'],
    featured: true,
    date: '2026-12-10',
    thumbnail: '',
  },
  {
    id: 'ping-to-me',
    slug: 'ping-to-me',
    title: 'PingToMe',
    category: 'Backend & SaaS',
    description: 'Short-link, QR code, bio-page, and campaign management platform with built-in MCP server and OAuth 2.0 support.',
    techStack: ['TypeScript', 'Bun', 'PostgreSQL', 'MCP', 'OAuth 2.0'],
    featured: true,
    date: '2026-09-20',
    thumbnail: '',
  },
  {
    id: 'google-drive-ssot-mcp',
    slug: 'google-drive-ssot-mcp',
    title: 'Google Drive SSOT MCP',
    category: 'AI & MCP',
    description: 'Single-Source-of-Truth Google Drive and Docs MCP server bridging browser AI research with local CLI coding agents.',
    techStack: ['TypeScript', 'MCP', 'Google Drive API', 'OAuth 2.1', 'GCP Cloud Run'],
    featured: true,
    date: '2026-11-01',
    thumbnail: '',
  },
];

export const MOCK_VIDEOS: ExternalVideoData[] = [
  { videoId: 'v1', headline: 'Building SaaS', descriptionSnippet: 'Live coding...', published_timestamp: 1696118400000, thumbnail_high: '', views: 15000, tags: ['SaaS'] },
];

export const MOCK_PODCASTS: PodcastEpisode[] = [
  { id: 'p1', title: 'Ep.1: The Future of Frontend', duration: '45:20', description: 'Discussing the latest trends in frontend development.', date: '2023-11-10', tags: ['Tech', 'Frontend'] },
  { id: 'p2', title: 'Ep.2: Burnout & Mental Health', duration: '32:15', description: 'How to manage stress as a developer.', date: '2023-11-17', tags: ['Health', 'Career'] },
  { id: 'p3', title: 'Ep.3: Interview with AI', duration: '50:00', description: 'Can AI replace junior developers? We ask ChatGPT.', date: '2023-11-24', tags: ['AI', 'Career'] },
];

export const MOCK_RESUME: ResumeData = {
  name: 'Anothai Vichapaiboon',
  title: 'Software Engineer & AI Agentic Orchestrator',
  summary: '4th-year Computer Science student at Ramkhamhaeng University building TypeScript, MCP, and relational database systems.',
  skills: ['TypeScript', 'Python', 'C++', 'Bun', 'Next.js', 'React', 'Elysia', 'Docker', 'PostgreSQL', 'SQLite (WAL + FTS5)', 'Prisma'],
  experience: [
    {
      id: 'rawinlab',
      role: 'Software Engineer Intern (Cooperative Education)',
      company: 'RawinLab, Bangkok',
      period: 'Jun 2026 - Oct 2026',
      description: ['Built Agentic HRM, PMS, Helpdesk/Ticket System, Slack AI Agent integrated with Odoo ERP, and PingToMe.'],
    },
    {
      id: 'junior-se',
      role: 'Junior Software Engineer',
      company: 'Web Application Engineering',
      period: 'Jun 2025',
      description: ['Full-stack TypeScript web application and relational database development.'],
    },
  ],
  education: [{ id: '1', degree: 'B.S. Computer Science (4th Year)', institution: 'Ramkhamhaeng University', year: 'Expected 2027' }],
  contact: { email: 'contact.anothai.v@gmail.com', location: 'Bangkok, Thailand' },
};

export const MOCK_DOCS: Doc[] = [
  { id: '1', title: 'Getting Started', slug: 'start', section: 'Intro', content: 'Welcome to the documentation.', lastUpdated: '2024-01-10' },
  { id: '2', title: 'Authentication', slug: 'auth', section: 'Core Concepts', content: 'We use JWT for authentication.', lastUpdated: '2024-02-15' },
  { id: '3', title: 'Database Schema', slug: 'db', section: 'Core Concepts', content: 'The database consists of 5 main tables.', lastUpdated: '2024-03-01' },
];
