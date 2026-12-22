"use client";

import { useMemo } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { MarkdownProse } from '../../components/content/MarkdownProse';
import type { Article } from '../../data/content';
import type { CompositeNode } from '../../interfaces/content-tree';
import type { StyleFactory, UILabels } from '../../models/theme/ThemeConfig';
import type { EventType } from '../../services/system/notification/NotificationBridge';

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

export function ArticlesSection({
  labels,
  selectedArticleParam,
  articlesList = [],
  onNotify,
}: ArticlesSectionProps) {
  const selectedArticle = useMemo(() => {
    if (!selectedArticleParam) {
      return null;
    }
    const normalized = decodeURIComponent(selectedArticleParam).trim().toLowerCase();
    return (
      articlesList.find(
        (article) =>
          article.slug.trim().toLowerCase() === normalized ||
          article.id.trim().toLowerCase() === normalized,
      ) ?? null
    );
  }, [articlesList, selectedArticleParam]);

  if (selectedArticle) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10 md:py-14">
        <Link
          href="/articles"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors mb-8"
        >
          <ArrowLeft size={15} />
          Back to Writing
        </Link>

        <header className="mb-10 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-slate-500 dark:text-slate-400 mb-3">
            <span>{selectedArticle.publishedAt}</span>
            {selectedArticle.readTime && (
              <>
                <span aria-hidden="true">/</span>
                <span>{selectedArticle.readTime}</span>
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

        <article>
          <MarkdownProse content={selectedArticle.content || selectedArticle.excerpt} />
        </article>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-10 md:py-14">
      <header className="mb-10 border-b border-slate-200 dark:border-slate-800 pb-6">
        <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          {labels.sections.articles}
        </h1>
        <p className="text-sm md:text-base text-slate-600 dark:text-slate-400 mt-2">
          {labels.sections.articlesDesc}
        </p>
      </header>

      <div className="divide-y divide-slate-200 dark:divide-slate-800/80">
        {articlesList.map((article) => (
          <article key={article.id} className="py-8 first:pt-0 group">
            <div className="flex items-center gap-3 text-xs font-mono text-slate-500 mb-2">
              <span>{article.publishedAt}</span>
              {article.readTime && (
                <>
                  <span aria-hidden="true">/</span>
                  <span>{article.readTime}</span>
                </>
              )}
            </div>

            <h2 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors mb-2">
              <Link
                href={`/articles/${encodeURIComponent(article.slug || article.id)}`}
                onClick={() => onNotify(`Opened: ${article.title}`, 'INFO')}
              >
                {article.title}
              </Link>
            </h2>

            <p className="text-sm md:text-[15px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed mb-4">
              {article.excerpt}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap gap-1.5">
                {article.tags.slice(0, 4).map((tag) => (
                  <span
                    key={tag}
                    className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-400 border border-slate-200 dark:border-slate-800"
                  >
                    {tag}
                  </span>
                ))}
              </div>
              <Link
                href={`/articles/${encodeURIComponent(article.slug || article.id)}`}
                onClick={() => onNotify(`Opened: ${article.title}`, 'INFO')}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors shrink-0"
              >
                Read article
                <ArrowRight size={14} />
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
