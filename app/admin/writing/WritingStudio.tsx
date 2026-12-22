"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  Download,
  FilePlus2,
  GitBranch,
  RefreshCw,
  Save,
  Table2,
  Trash2,
} from "lucide-react";
import { MarkdownProse } from "@/app/components/content/MarkdownProse";
import type { WritingArticleDTO, WritingStatus } from "@/lib/writing/schema";

const SNIPPET_TABLE = `\n| Metric | Baseline | Optimized |\n| --- | --- | --- |\n| Latency (ms) | 240 | 42 |\n| Error Rate (%) | 1.8 | 0.1 |\n`;

const SNIPPET_MERMAID = `\n\`\`\`mermaid\nflowchart LR\n  Client["Client Request"] --> Api["Route Handler"]\n  Api --> Cache["Cache Layer"]\n  Api --> Db["Neon Postgres"]\n\`\`\`\n`;

const SNIPPET_CHART = `\n\`\`\`chart\n{\n  "type": "bar",\n  "title": "Latency Comparison (ms)",\n  "subtitle": "Before vs after optimization",\n  "xKey": "stage",\n  "yLabel": "ms",\n  "series": [\n    { "key": "before", "label": "Before", "color": "#94a3b8" },\n    { "key": "after", "label": "After", "color": "#6366f1" }\n  ],\n  "data": [\n    { "stage": "Read", "before": 180, "after": 24 },\n    { "stage": "Write", "before": 260, "after": 55 }\n  ]\n}\n\`\`\`\n`;

type WritingStudioProps = {
  readonly ownerEmail: string;
};

type EditorState = {
  id: string | null;
  source: "DB" | "BASELINE" | "NEW";
  title: string;
  slug: string;
  excerpt: string;
  tagsInput: string;
  status: WritingStatus;
  publishedAt: string;
  readingTime: string;
  contentMarkdown: string;
};

function createEmptyEditor(): EditorState {
  return {
    id: null,
    source: "NEW",
    title: "",
    slug: "",
    excerpt: "",
    tagsInput: "",
    status: "DRAFT",
    publishedAt: new Date().toISOString().slice(0, 10),
    readingTime: "5 min",
    contentMarkdown: "## 1. Context & Problem Statement\n\nWrite your article here.\n",
  };
}

function fromDTO(article: WritingArticleDTO): EditorState {
  return {
    id: article.source === "DB" ? article.id : null,
    source: article.source,
    title: article.title,
    slug: article.slug,
    excerpt: article.excerpt,
    tagsInput: article.tags.join(", "),
    status: article.status,
    publishedAt: article.publishedAt,
    readingTime: article.readingTime,
    contentMarkdown: article.contentMarkdown,
  };
}

export function WritingStudio({ ownerEmail }: WritingStudioProps) {
  const [articles, setArticles] = useState<WritingArticleDTO[]>([]);
  const [editor, setEditor] = useState<EditorState>(createEmptyEditor);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadArticles = useCallback(async (selectSlug?: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const response = await fetch("/api/admin/writing", { cache: "no-store" });
      if (!response.ok) {
        const err = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error ?? `HTTP ${response.status}`);
      }
      const data = (await response.json()) as { articles: WritingArticleDTO[] };
      setArticles(data.articles);

      if (selectSlug) {
        const found = data.articles.find((a) => a.slug === selectSlug);
        if (found) {
          setEditor(fromDTO(found));
        }
      } else if (data.articles.length > 0) {
        setEditor((prev) => (prev.title || prev.id ? prev : fromDTO(data.articles[0]!)));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load articles");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadArticles();
  }, [loadArticles]);

  const parsedTags = useMemo(
    () =>
      editor.tagsInput
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    [editor.tagsInput],
  );

  const handleInsertSnippet = (snippet: string) => {
    setEditor((prev) => ({
      ...prev,
      contentMarkdown: `${prev.contentMarkdown.trimEnd()}\n${snippet}`,
    }));
  };

  const handleExportMdx = () => {
    const tagLines = parsedTags.map((tag) => `  - ${tag}`).join("\n");
    const frontmatter = [
      "---",
      `title: ${editor.title || "Untitled Article"}`,
      `excerpt: ${editor.excerpt || ""}`,
      `publishedAt: '${editor.publishedAt}'`,
      "tags:",
      tagLines || "  - Engineering",
      `readTime: ${editor.readingTime || "5 min"}`,
      "authorName: Anothai Vichapaiboon",
      "---",
      "",
      editor.contentMarkdown,
    ].join("\n");

    const blob = new Blob([frontmatter], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${editor.slug || "article"}.mdx`;
    link.click();
    URL.revokeObjectURL(url);
    setNotice("Exported .mdx file.");
  };

  const handleSave = async () => {
    if (!editor.title.trim()) {
      setErrorMsg("Title is required.");
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    setNotice(null);

    const payload = {
      title: editor.title.trim(),
      slug: editor.slug.trim() || undefined,
      excerpt: editor.excerpt.trim(),
      tags: parsedTags,
      status: editor.status,
      publishedAt: editor.publishedAt.trim(),
      readingTime: editor.readingTime.trim() || undefined,
      contentMarkdown: editor.contentMarkdown,
    };

    try {
      const isUpdate = editor.source === "DB" && Boolean(editor.id);
      const response = await fetch(
        isUpdate ? `/api/admin/writing/${editor.id}` : "/api/admin/writing",
        {
          method: isUpdate ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = (await response.json().catch(() => ({}))) as {
        article?: WritingArticleDTO;
        error?: string;
      };
      if (!response.ok || !data.article) {
        throw new Error(data.error ?? `Save failed (HTTP ${response.status})`);
      }

      setNotice(isUpdate ? "Article updated in Neon Postgres." : "Article saved to Neon Postgres.");
      await loadArticles(data.article.slug);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save article");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editor.id || editor.source !== "DB") return;
    setSaving(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/writing/${editor.id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const err = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error ?? `Delete failed (HTTP ${response.status})`);
      }
      setNotice("Deleted DB record. Baseline MDX (if any) will show again.");
      setEditor(createEmptyEditor());
      await loadArticles();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete article");
    } finally {
      setSaving(false);
    }
  };

  const handleSyncBaseline = async () => {
    setSyncing(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/writing/sync-baseline", {
        method: "POST",
      });
      const data = (await response.json().catch(() => ({}))) as {
        createdCount?: number;
        totalBaseline?: number;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error ?? `Sync failed (HTTP ${response.status})`);
      }
      setNotice(
        `Synced baseline MDX: ${data.createdCount ?? 0} new record(s) imported of ${data.totalBaseline ?? 0}.`,
      );
      await loadArticles(editor.slug || undefined);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to sync baseline articles");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <header className="sticky top-0 z-20 bg-white/90 dark:bg-slate-950/90 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 py-3">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/admin"
              className="text-xs font-mono text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
            >
              /admin
            </Link>
            <span className="text-slate-300 dark:text-slate-700">/</span>
            <h1 className="text-sm sm:text-base font-bold truncate">Writing Studio</h1>
            <span className="hidden md:inline text-xs text-slate-500 dark:text-slate-400 truncate">
              {ownerEmail}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSyncBaseline}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw size={13} className={syncing ? "animate-spin" : ""} />
              Sync Baseline
            </button>
            <button
              type="button"
              onClick={() => {
                setEditor(createEmptyEditor());
                setNotice(null);
                setErrorMsg(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <FilePlus2 size={13} />
              New
            </button>
            <button
              type="button"
              onClick={handleExportMdx}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Download size={13} />
              Export .mdx
            </button>
            {editor.source === "DB" && editor.id ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-60 cursor-pointer"
              >
                <Trash2 size={13} />
                Delete
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-60 cursor-pointer"
            >
              <Save size={13} />
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-[1600px] mx-auto px-4 py-4">
        {notice ? (
          <div className="mb-3 rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200">
            {notice}
          </div>
        ) : null}
        {errorMsg ? (
          <div className="mb-3 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
            {errorMsg}
          </div>
        ) : null}

        <div className="mb-4 flex flex-wrap items-center gap-2">
          <label htmlFor="writing-select" className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Article:
          </label>
          <select
            id="writing-select"
            value={editor.slug}
            onChange={(e) => {
              const found = articles.find((a) => a.slug === e.target.value);
              if (found) {
                setEditor(fromDTO(found));
                setNotice(null);
                setErrorMsg(null);
              }
            }}
            className="min-w-[260px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
          >
            {editor.source === "NEW" ? (
              <option value="">(New unsaved article)</option>
            ) : null}
            {articles.map((article) => (
              <option key={article.id} value={article.slug}>
                [{article.status}] [{article.source}] {article.title}
              </option>
            ))}
          </select>
          {loading ? (
            <span className="text-xs text-slate-500 dark:text-slate-400">Loading...</span>
          ) : (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {articles.length} total
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Title
                </label>
                <input
                  type="text"
                  value={editor.title}
                  onChange={(e) => setEditor((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Article title"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Slug
                </label>
                <input
                  type="text"
                  value={editor.slug}
                  onChange={(e) => setEditor((p) => ({ ...p, slug: e.target.value }))}
                  placeholder="auto-generated-from-title"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Excerpt
              </label>
              <input
                type="text"
                value={editor.excerpt}
                onChange={(e) => setEditor((p) => ({ ...p, excerpt: e.target.value }))}
                placeholder="Short summary for cards and SEO metadata"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Status
                </label>
                <select
                  value={editor.status}
                  onChange={(e) =>
                    setEditor((p) => ({ ...p, status: e.target.value as WritingStatus }))
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-sm"
                >
                  <option value="DRAFT">DRAFT</option>
                  <option value="PUBLISHED">PUBLISHED</option>
                  <option value="PRIVATE">PRIVATE</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Published Date
                </label>
                <input
                  type="text"
                  value={editor.publishedAt}
                  onChange={(e) => setEditor((p) => ({ ...p, publishedAt: e.target.value }))}
                  placeholder="YYYY-MM-DD"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Tags (comma-separated)
                </label>
                <input
                  type="text"
                  value={editor.tagsInput}
                  onChange={(e) => setEditor((p) => ({ ...p, tagsInput: e.target.value }))}
                  placeholder="Architecture, TypeScript"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200 dark:border-slate-800">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
                Quick Insert:
              </span>
              <button
                type="button"
                onClick={() => handleInsertSnippet(SNIPPET_TABLE)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Table2 size={12} />
                Insert Table
              </button>
              <button
                type="button"
                onClick={() => handleInsertSnippet(SNIPPET_MERMAID)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <GitBranch size={12} />
                Insert Mermaid
              </button>
              <button
                type="button"
                onClick={() => handleInsertSnippet(SNIPPET_CHART)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <BarChart3 size={12} />
                Insert Chart
              </button>
            </div>

            <textarea
              value={editor.contentMarkdown}
              onChange={(e) => setEditor((p) => ({ ...p, contentMarkdown: e.target.value }))}
              rows={24}
              spellCheck={false}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-xs leading-6 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              placeholder="Write Markdown, ```mermaid diagrams, or ```chart JSON blocks..."
            />
          </section>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 min-h-[600px]">
            <div className="mb-4 pb-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
                Live Preview
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {editor.status} | {editor.source}
              </span>
            </div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">
              {editor.title || "Untitled Article"}
            </h2>
            {editor.excerpt ? (
              <p className="text-sm text-slate-600 dark:text-slate-400 mb-5">{editor.excerpt}</p>
            ) : null}
            <MarkdownProse content={editor.contentMarkdown} />
          </section>
        </div>
      </div>
    </div>
  );
}
