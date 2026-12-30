"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ExternalLink, Rss, X } from "lucide-react";
import {
  MarkdownProse,
  extractMarkdownHeadings,
} from "../../components/content/MarkdownProse";
import { TableOfContents } from "../../components/content/TableOfContents";
import { getRelatedProjectForArticle } from "../../data/content-relations";
import { normalizeExternalUrl } from "../../data/resume";
import {
  useContentViewCounts,
  useTrackContentView,
} from "../../hooks/useContentViews";
import type { PublicViewCountEntry } from "@/lib/metrics/content-views";
import type { Article } from "../../data/content";
import type { CompositeNode } from "../../interfaces/content-tree";
import type { StyleFactory, UILabels } from "../../models/theme/ThemeConfig";
import type { EventType } from "../../services/system/notification/NotificationBridge";

type ArticlesSectionProps = {
  readonly currentStyle: StyleFactory;
  readonly labels: UILabels;
  readonly activeNodeId: string | null;
  readonly selectedArticleParam?: string;
  readonly articlesTree: CompositeNode;
  readonly articlesList?: Article[];
  readonly isAdmin: boolean;
  readonly onNotify: (message: string, level: EventType) => void;
};

function formatReaderBadge(
  entry: PublicViewCountEntry | undefined,
  isOwner: boolean,
): string | null {
  if (!entry || entry.uniqueReaders === null) {
    return null;
  }
  if (!entry.visible && !isOwner) {
    return null;
  }
  const label = `${entry.uniqueReaders.toLocaleString()} readers`;
  return !entry.visible && isOwner ? `${label} (owner)` : label;
}

export function ArticlesSection({
  labels,
  selectedArticleParam,
  articlesList = [],
  onNotify,
}: ArticlesSectionProps) {
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [showAllTags, setShowAllTags] = useState(false);
  const { counts: viewCounts, isOwner } = useContentViewCounts("article");

  const selectedArticle = useMemo(() => {
    if (!selectedArticleParam) {
      return null;
    }
    const normalized = decodeURIComponent(selectedArticleParam)
      .trim()
      .toLowerCase();
    return (
      articlesList.find(
        (article) =>
          article.slug.trim().toLowerCase() === normalized ||
          article.id.trim().toLowerCase() === normalized,
      ) ?? null
    );
  }, [articlesList, selectedArticleParam]);

  useTrackContentView("article", selectedArticle?.slug ?? null);

  const topTags = useMemo(() => {
    const freq = new Map<string, number>();
    for (const article of articlesList) {
      for (const tag of article.tags) {
        freq.set(tag, (freq.get(tag) ?? 0) + 1);
      }
    }
    return [...freq.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 8)
      .map(([tag]) => tag);
  }, [articlesList]);

  const headings = useMemo(
    () =>
      selectedArticle
        ? extractMarkdownHeadings(selectedArticle.content || "")
        : [],
    [selectedArticle],
  );

  if (selectedArticle) {
    const readerLabel = formatReaderBadge(
      viewCounts[selectedArticle.slug.trim().toLowerCase()],
      isOwner,
    );
    const relatedProject = getRelatedProjectForArticle(selectedArticle.slug);
    const safeRelatedLiveUrl = relatedProject?.liveUrl
      ? normalizeExternalUrl(relatedProject.liveUrl)
      : null;

    const currentIndex = articlesList.findIndex(
      (item) => item.slug === selectedArticle.slug,
    );
    const nextArticle =
      articlesList.length > 1 && currentIndex >= 0
        ? articlesList[(currentIndex + 1) % articlesList.length]
        : null;

    return (
      <div className="max-w-5xl mx-auto px-4 py-10 md:py-14">
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_220px] gap-10">
          <div className="max-w-3xl min-w-0">
            <Link
              href="/articles"
              className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors mb-8"
            >
              <ArrowLeft size={15} />
              Back to Writing
            </Link>

            <header className="mb-8 pb-6 border-b border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-slate-500 dark:text-slate-400 mb-3">
                <span>{selectedArticle.publishedAt}</span>
                {selectedArticle.readTime && (
                  <>
                    <span aria-hidden="true">/</span>
                    <span>{selectedArticle.readTime}</span>
                  </>
                )}
                {readerLabel && (
                  <>
                    <span aria-hidden="true">/</span>
                    <span>{readerLabel}</span>
                  </>
                )}
              </div>
              <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white mb-4">
                {selectedArticle.title}
              </h1>
              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed mb-4">
                {selectedArticle.excerpt}
              </p>
              {selectedArticle.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {selectedArticle.tags.map((tag) => (
                    <span
                      key={tag}
                      className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-400 border border-slate-200 dark:border-slate-800"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </header>

            <TableOfContents headings={headings} variant="mobile" />

            <article>
              <MarkdownProse
                content={selectedArticle.content || selectedArticle.excerpt}
              />
            </article>

            <section
              aria-label="Continue exploring"
              className="mt-12 pt-8 border-t border-slate-200 dark:border-slate-800 space-y-5"
            >
              {relatedProject && (
                <div className="rounded-xl border border-indigo-200 dark:border-indigo-500/40 bg-slate-50/80 dark:bg-slate-950/60 p-5">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-1.5">
                    Related System
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-1.5">
                    {relatedProject.title}
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-2 mb-4">
                    {relatedProject.summary}
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <Link
                      href={`/projects/${encodeURIComponent(relatedProject.slug)}`}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
                    >
                      Read Case Study
                      <ArrowRight size={14} />
                    </Link>
                    {safeRelatedLiveUrl && (
                      <a
                        href={safeRelatedLiveUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors"
                      >
                        Try Live
                        <ExternalLink size={13} />
                      </a>
                    )}
                  </div>
                </div>
              )}

              {nextArticle && (
                <Link
                  href={`/articles/${encodeURIComponent(nextArticle.slug || nextArticle.id)}`}
                  onClick={() => onNotify(`Opened: ${nextArticle.title}`, "INFO")}
                  className="group flex items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 hover:border-indigo-500/60 p-4 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      Next Article
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors truncate">
                      {nextArticle.title}
                    </div>
                  </div>
                  <ArrowRight
                    size={16}
                    className="text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 shrink-0 transition-colors"
                  />
                </Link>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                <span>
                  Evaluating engineering depth for a backend, full-stack, or AI systems role?
                </span>
                <div className="flex items-center gap-4 font-semibold shrink-0">
                  <Link
                    href="/resume"
                    className="text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    View Resume
                  </Link>
                  <Link
                    href="/contact"
                    className="text-slate-800 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400"
                  >
                    Get in Touch
                  </Link>
                </div>
              </div>
            </section>
          </div>

          <TableOfContents headings={headings} variant="desktop" />
        </div>
      </div>
    );
  }

  const filteredArticles = selectedTag
    ? articlesList.filter((article) => article.tags.includes(selectedTag))
    : articlesList;

  const toggleTag = (tag: string) => {
    setSelectedTag((prev) => (prev === tag ? null : tag));
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-10 md:py-14">
      <header className="mb-8 border-b border-slate-200 dark:border-slate-800 pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {labels.sections.articles}
          </h1>
          <p className="text-sm md:text-base text-slate-600 dark:text-slate-400 mt-2">
            {labels.sections.articlesDesc}
          </p>
        </div>
        <a
          href="/feed.xml"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-mono font-medium text-slate-700 dark:text-slate-300 hover:border-indigo-500/60 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors shrink-0 self-start sm:self-auto"
        >
          <Rss size={14} />
          RSS
        </a>
      </header>

      {topTags.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-2 mb-8"
          role="group"
          aria-label="Filter articles by tag"
        >
          <button
            type="button"
            onClick={() => setSelectedTag(null)}
            className={`px-3 py-1 text-xs font-mono rounded-md border transition-colors cursor-pointer ${
              selectedTag === null
                ? "bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-950 dark:border-slate-100"
                : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600"
            }`}
          >
            All ({articlesList.length})
          </button>
          {(showAllTags ? topTags : topTags.slice(0, 5)).map((tag) => {
            const active = selectedTag === tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => toggleTag(tag)}
                className={`px-3 py-1 text-xs font-mono rounded-md border transition-colors cursor-pointer ${
                  active
                    ? "bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-950 dark:border-slate-100"
                    : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600"
                }`}
              >
                {tag}
              </button>
            );
          })}
          {topTags.length > 5 && (
            <button
              type="button"
              onClick={() => setShowAllTags((prev) => !prev)}
              className="px-2.5 py-1 text-xs font-mono text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              {showAllTags ? "Fewer tags" : `+${topTags.length - 5} more`}
            </button>
          )}
          {selectedTag && (
            <button
              type="button"
              onClick={() => setSelectedTag(null)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-mono text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <X size={12} />
              Clear
            </button>
          )}
        </div>
      )}

      <div className="divide-y divide-slate-200 dark:divide-slate-800/80">
        {filteredArticles.map((article) => {
          const relatedProject = getRelatedProjectForArticle(article.slug);
          const readerLabel = formatReaderBadge(
            viewCounts[article.slug.trim().toLowerCase()],
            isOwner,
          );

          return (
            <article key={article.id} className="py-8 first:pt-0 group">
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-slate-500 mb-2">
                <span>{article.publishedAt}</span>
                {article.readTime && (
                  <>
                    <span aria-hidden="true">/</span>
                    <span>{article.readTime}</span>
                  </>
                )}
                {readerLabel && (
                  <>
                    <span aria-hidden="true">/</span>
                    <span>{readerLabel}</span>
                  </>
                )}
              </div>

              <h2 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors mb-2">
                <Link
                  href={`/articles/${encodeURIComponent(article.slug || article.id)}`}
                  onClick={() => onNotify(`Opened: ${article.title}`, "INFO")}
                >
                  {article.title}
                </Link>
              </h2>

              <p className="text-sm md:text-[15px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed mb-4">
                {article.excerpt}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  {article.tags.slice(0, 4).map((tag) => {
                    const active = selectedTag === tag;
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleTag(tag)}
                        className={`text-xs font-mono px-2 py-0.5 rounded border transition-colors cursor-pointer ${
                          active
                            ? "bg-indigo-600 text-white border-indigo-500"
                            : "bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-indigo-500/60"
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                  {relatedProject && (
                    <Link
                      href={`/projects/${encodeURIComponent(relatedProject.slug)}`}
                      className="text-xs font-mono px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 hover:border-indigo-500/50 transition-colors"
                    >
                      Related: {relatedProject.title}
                    </Link>
                  )}
                </div>
                <Link
                  href={`/articles/${encodeURIComponent(article.slug || article.id)}`}
                  onClick={() => onNotify(`Opened: ${article.title}`, "INFO")}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors shrink-0"
                >
                  Read article
                  <ArrowRight size={14} />
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
