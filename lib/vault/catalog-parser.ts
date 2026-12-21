export const DEFAULT_ARCHIVE_TAG = "archive-micro-apps-v1";
export const ARCHIVE_REPO_BASE = "https://github.com/TaiChi112/Personal-Profile-Prototype/tree";

export interface ParsedCatalogItem {
  slug: string;
  title: string;
  summary: string;
  notesMarkdown: string;
  category: string;
  stage: "PROTOTYPE";
  priority: "MEDIUM";
  visibility: "PRIVATE";
  archivePath: string;
  archiveTag: string;
  repoUrl: string;
  tags: string[];
}

function slugToTitle(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((part) => {
      const upper = part.toUpperCase();
      if (["AI", "QA", "DB", "OS", "QR", "API", "UI", "RPG", "PMS", "HIIT"].includes(upper)) {
        return upper;
      }
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(" ");
}

function deriveArchivePath(slug: string): string {
  if (slug === "agent-mesh-orchestrator") {
    return "app/projects/agent-mesh-orchestrator";
  }
  return `app/projects/(micro-apps)/${slug}`;
}

function deriveTags(category: string, techNotes: string): string[] {
  const tags = new Set<string>(["archived-mvp"]);
  const catTag = category
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (catTag) tags.add(catTag);

  for (const part of techNotes.split(",")) {
    const cleaned = part.trim();
    if (!cleaned || cleaned === "Client-side React/TS") continue;
    const normalized = cleaned
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    if (normalized) tags.add(normalized);
  }
  return Array.from(tags);
}

export function parseMicroAppsCatalog(markdown: string): ParsedCatalogItem[] {
  const items: ParsedCatalogItem[] = [];
  const seen = new Set<string>();
  const lines = markdown.split(/\r?\n/);
  let inCatalog = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith("## Full Prototype Catalog")) {
      inCatalog = true;
      continue;
    }
    if (!inCatalog) continue;
    if (!line.startsWith("| `")) continue;

    const cols = line
      .split("|")
      .slice(1, -1)
      .map((c) => c.trim());
    if (cols.length < 5) continue;

    const slugMatch = cols[0].match(/^`([a-z0-9-]+)`$/);
    if (!slugMatch) continue;

    const slug = slugMatch[1];
    if (seen.has(slug)) continue;
    seen.add(slug);

    const summary = cols[1];
    const category = cols[2];
    const originalRoute = cols[3].replace(/`/g, "");
    const techNotes = cols[4];
    const archivePath = deriveArchivePath(slug);
    const repoUrl = `${ARCHIVE_REPO_BASE}/${DEFAULT_ARCHIVE_TAG}/${archivePath}`;

    const notesMarkdown = [
      `## Archived Prototype Brief`,
      ``,
      `- **Original Route:** \`${originalRoute}\``,
      `- **Category:** ${category}`,
      `- **Tech / Storage:** ${techNotes}`,
      `- **Archive Tag:** \`${DEFAULT_ARCHIVE_TAG}\``,
      `- **Archive Path:** \`${archivePath}\``,
      ``,
      `### Restore Command`,
      "```bash",
      `git checkout ${DEFAULT_ARCHIVE_TAG} -- "${archivePath}"`,
      "```",
    ].join("\n");

    items.push({
      slug,
      title: slugToTitle(slug),
      summary,
      notesMarkdown,
      category,
      stage: "PROTOTYPE",
      priority: "MEDIUM",
      visibility: "PRIVATE",
      archivePath,
      archiveTag: DEFAULT_ARCHIVE_TAG,
      repoUrl,
      tags: deriveTags(category, techNotes),
    });
  }

  return items;
}
