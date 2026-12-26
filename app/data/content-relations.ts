export const FLAGSHIP_PROJECT_SLUGS = [
  "stateflow-ai",
  "pr-gatekeeper-saas",
] as const;

export type FlagshipProjectSlug = (typeof FLAGSHIP_PROJECT_SLUGS)[number];

const FLAGSHIP_SET = new Set<string>(FLAGSHIP_PROJECT_SLUGS);

export function isFlagshipProject(slug: string): boolean {
  return FLAGSHIP_SET.has(slug.trim().toLowerCase());
}

export const PROJECT_PROOF_HIGHLIGHTS: Readonly<Record<string, string>> = {
  "stateflow-ai":
    "95/100 avg workflow health · Zero-leakage client portal · OAuth 2.1 Remote MCP",
  "pr-gatekeeper-saas":
    "GitHub App webhook policy gate · Deterministic AST blast-radius checks",
  "personal-data-center":
    "Multi-transport stdio + HTTP/SSE MCP · SQLite WAL + FTS5 · Approval queue",
  "rawinlab-enterprise-suite":
    "4 internal production systems · HRM, PMS, Helpdesk & Odoo ERP Slack AI Agent",
  "sme-ops-mcp":
    "Shared domain core · OAuth 2.1 PKCE MCP · 2-phase HMAC confirm-gates",
  "ping-to-me":
    "Unified links, QR & bio-pages · OAuth 2.0 scoped MCP automation",
  "google-drive-ssot-mcp":
    "Cloud Run OAuth 2.1 MCP · Shared Docs/Drive SSOT for browser & CLI agents",
};

export type RelatedArticleRef = {
  readonly slug: string;
  readonly title: string;
  readonly readTime: string;
  readonly excerpt: string;
};

export type RelatedProjectRef = {
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly liveUrl?: string;
};

const ARTICLE_CATALOG: Readonly<Record<string, RelatedArticleRef>> = {
  "deterministic-ast-blast-radius-pr-gatekeeper": {
    slug: "deterministic-ast-blast-radius-pr-gatekeeper",
    title: "Building a Zero-LLM AST Blast-Radius Engine for Pull Requests",
    readTime: "6 min",
    excerpt:
      "Designing a bounded repo_scoped graph fetcher, reverse BFS impact traversal, 3-tier edge provenance, and deterministic ALLOW/BLOCK_HITL PR gates in under 100ms.",
  },
  "multi-tenant-security-postmortem-github-apps": {
    slug: "multi-tenant-security-postmortem-github-apps",
    title:
      "Multi-Tenant Isolation Post-Mortem: Fixing Cross-Account Leaks Before Public Beta",
    readTime: "6 min",
    excerpt:
      "How a pre-beta security audit caught an App-JWT installation listing leak, hardened owner allowlists, and enforced IDOR guards across every organization route.",
  },
  "multi-transport-mcp-local-first-control-plane": {
    slug: "multi-transport-mcp-local-first-control-plane",
    title: "Multi-Transport MCP in a Local-First Control Plane",
    readTime: "6 min",
    excerpt:
      "Designing stdio and Streamable HTTP/SSE transports, buildSafeChildEnv secret isolation, SQLite WAL with FTS5 search, and graceful connector degradation.",
  },
  "multi-agent-ssot-and-mcp-secret-isolation": {
    slug: "multi-agent-ssot-and-mcp-secret-isolation",
    title:
      "Multi-Agent Engineering Workflows with JSON SSOT Contracts and MCP Secret Isolation",
    readTime: "6 min",
    excerpt:
      "Lessons from building ai-factory-mcp-workspace with JSON/Drive SSOT contracts, context budget discipline, and deterministic CI gates over blind autonomy.",
  },
};

const PROJECT_CATALOG: Readonly<Record<string, RelatedProjectRef>> = {
  "stateflow-ai": {
    slug: "stateflow-ai",
    title: "StateFlow AI",
    summary:
      "Deterministic SOW-to-State-Machine platform with Dual-Lens Business/Dev workflows, Live Change-Order Firewall, zero-leakage client sign-off portals, and OAuth 2.1 Remote MCP.",
    liveUrl:
      "https://stateflow.taichi112.works/playground?utm_source=taichi112_works&utm_medium=portfolio&utm_campaign=epic118_activation_w1&utm_content=flagship1",
  },
  "pr-gatekeeper-saas": {
    slug: "pr-gatekeeper-saas",
    title: "PR Gatekeeper SaaS",
    summary:
      "Deterministic pull request policy engine and compliance gatekeeper automating code review checks via GitHub App webhooks.",
    liveUrl: "https://gatekeeper.taichi112.works",
  },
  "personal-data-center": {
    slug: "personal-data-center",
    title: "Personal Data Center",
    summary:
      "Local-first personal AI control plane unifying multi-transport MCP clients, SQLite WAL + FTS5 indexing, and approval-gated transactions.",
  },
  "google-drive-ssot-mcp": {
    slug: "google-drive-ssot-mcp",
    title: "Google Drive SSOT MCP",
    summary:
      "Single-Source-of-Truth Google Drive and Docs MCP server bridging browser AI research with local CLI coding agents.",
  },
};

export const PROJECT_ARTICLE_RELATIONS: Readonly<
  Record<string, readonly string[]>
> = {
  "pr-gatekeeper-saas": [
    "deterministic-ast-blast-radius-pr-gatekeeper",
    "multi-tenant-security-postmortem-github-apps",
  ],
  "personal-data-center": ["multi-transport-mcp-local-first-control-plane"],
  "google-drive-ssot-mcp": ["multi-agent-ssot-and-mcp-secret-isolation"],
};

const ARTICLE_TO_PROJECT_SLUG: Readonly<Record<string, string>> =
  Object.entries(PROJECT_ARTICLE_RELATIONS).reduce<Record<string, string>>(
    (acc, [projectSlug, articleSlugs]) => {
      for (const articleSlug of articleSlugs) {
        if (!acc[articleSlug]) {
          acc[articleSlug] = projectSlug;
        }
      }
      return acc;
    },
    {},
  );

export function getProjectProofHighlight(slug: string): string | null {
  const normalized = slug.trim().toLowerCase();
  return PROJECT_PROOF_HIGHLIGHTS[normalized] ?? null;
}

export function getRelatedArticlesForProject(
  projectSlug: string,
): readonly RelatedArticleRef[] {
  const normalized = projectSlug.trim().toLowerCase();
  const slugs = PROJECT_ARTICLE_RELATIONS[normalized] ?? [];
  return slugs
    .map((slug) => ARTICLE_CATALOG[slug])
    .filter((item): item is RelatedArticleRef => Boolean(item));
}

export function getRelatedProjectForArticle(
  articleSlug: string,
): RelatedProjectRef | null {
  const normalized = articleSlug.trim().toLowerCase();
  const projectSlug = ARTICLE_TO_PROJECT_SLUG[normalized];
  if (!projectSlug) {
    return null;
  }
  return PROJECT_CATALOG[projectSlug] ?? null;
}
