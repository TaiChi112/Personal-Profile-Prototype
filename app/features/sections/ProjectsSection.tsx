"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ExternalLink,
  GitBranch,
  MessageSquare,
} from "lucide-react";
import { MarkdownProse } from "../../components/content/MarkdownProse";
import {
  getProjectProofHighlight,
  getRelatedArticlesForProject,
  isFlagshipProject,
} from "../../data/content-relations";
import { normalizeExternalUrl } from "../../data/resume";
import {
  useContentViewCounts,
  useTrackContentView,
} from "../../hooks/useContentViews";
import type { PublicViewCountEntry } from "@/lib/metrics/content-views";
import type { StyleFactory, UILabels } from "../../models/theme/ThemeConfig";
import type { EventType } from "../../services/system/notification/NotificationBridge";
import type { Project } from "../../data/content";
import { CURATED_CASE_STUDY_SLUGS } from "../../data/content";

type ProjectsSectionProps = {
  readonly currentStyle: StyleFactory;
  readonly labels: UILabels;
  readonly projectsList: Project[];
  readonly activeNodeId: string | null;
  readonly selectedProjectParam?: string;
  readonly isAdmin: boolean;
  readonly onNotify: (message: string, level: EventType) => void;
};

const CATEGORIES = ["All", "AI & MCP", "Backend & SaaS", "Enterprise"] as const;
const CURATED_SLUGS_SET = new Set<string>(CURATED_CASE_STUDY_SLUGS);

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

function ProjectCard({
  project,
  variant,
  readerLabel,
  onNotify,
}: {
  readonly project: Project;
  readonly variant: "flagship" | "standard";
  readonly readerLabel: string | null;
  readonly onNotify: (message: string, level: EventType) => void;
}) {
  const slug = project.slug ?? project.id;
  const safeLiveUrl = project.liveUrl
    ? normalizeExternalUrl(project.liveUrl)
    : null;
  const year = project.date ? project.date.slice(0, 4) : "";
  const proofHighlight = getProjectProofHighlight(slug);
  const relatedArticles = getRelatedArticlesForProject(slug);
  const isFlagship = variant === "flagship";

  return (
    <div
      className={`group flex flex-col rounded-2xl border bg-white dark:bg-slate-900/80 hover:border-indigo-500/60 p-6 transition-colors ${
        isFlagship
          ? "border-indigo-200 dark:border-indigo-500/40"
          : "border-slate-200 dark:border-slate-800"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-500 dark:text-slate-400 mb-3">
        <div className="flex items-center gap-2">
          {isFlagship && (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Live System
            </span>
          )}
          <span className="text-indigo-600 dark:text-indigo-400">
            {project.category || "Engineering"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {readerLabel && <span className="text-[11px]">{readerLabel}</span>}
          {!isFlagship && year && <span>{year}</span>}
        </div>
      </div>

      <h2
        className={`${
          isFlagship ? "text-xl md:text-2xl" : "text-xl"
        } font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-300 transition-colors mb-2`}
      >
        <Link
          href={`/projects/${slug}`}
          onClick={() => onNotify(`Opened case study: ${project.title}`, "INFO")}
        >
          {project.title}
        </Link>
      </h2>

      <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed mb-4">
        {project.description}
      </p>

      {proofHighlight && (
        <div className="rounded-lg bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-mono text-slate-700 dark:text-slate-300 mb-4">
          {proofHighlight}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5 mb-6 mt-auto">
        {project.techStack.slice(0, 4).map((tech) => (
          <span
            key={tech}
            className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700/80"
          >
            {tech}
          </span>
        ))}
      </div>

      <div className="pt-4 border-t border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
        {isFlagship ? (
          <div className="flex flex-wrap items-center gap-3">
            {safeLiveUrl && (
              <a
                href={safeLiveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors"
              >
                Try Live
                <ExternalLink size={14} />
              </a>
            )}
            <Link
              href={`/projects/${slug}`}
              onClick={() =>
                onNotify(`Opened case study: ${project.title}`, "INFO")
              }
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
            >
              Read Case Study
              <ArrowRight size={14} />
            </Link>
          </div>
        ) : (
          <Link
            href={`/projects/${slug}`}
            onClick={() =>
              onNotify(`Opened case study: ${project.title}`, "INFO")
            }
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
          >
            Read Case Study
            <ArrowRight size={14} />
          </Link>
        )}

        <div className="flex items-center gap-3">
          {relatedArticles.length > 0 && (
            <Link
              href={`/projects/${slug}#related-deep-dives`}
              className="text-xs font-mono text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
            >
              {relatedArticles.length} Deep-Dive
              {relatedArticles.length > 1 ? "s" : ""}
            </Link>
          )}
          {!isFlagship && safeLiveUrl && (
            <a
              href={safeLiveUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Live
              <ExternalLink size={12} />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

export function ProjectsSection({
  labels,
  projectsList,
  selectedProjectParam,
  onNotify,
}: ProjectsSectionProps) {
  const [selectedCategory, setSelectedCategory] =
    useState<(typeof CATEGORIES)[number]>("All");
  const { counts: viewCounts, isOwner } = useContentViewCounts("project");

  const curatedProjects = useMemo(() => {
    const filtered = projectsList.filter((project) =>
      CURATED_SLUGS_SET.has(project.slug ?? project.id),
    );
    return filtered.length > 0 ? filtered : projectsList;
  }, [projectsList]);

  const selectedProject = useMemo(() => {
    if (!selectedProjectParam) {
      return null;
    }
    const normalized = decodeURIComponent(selectedProjectParam)
      .trim()
      .toLowerCase();
    return (
      curatedProjects.find(
        (project) =>
          (project.slug ?? project.id).trim().toLowerCase() === normalized,
      ) ?? null
    );
  }, [curatedProjects, selectedProjectParam]);

  useTrackContentView(
    "project",
    selectedProject ? (selectedProject.slug ?? selectedProject.id) : null,
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: curatedProjects.length };
    for (const cat of CATEGORIES) {
      if (cat !== "All") {
        counts[cat] = curatedProjects.filter(
          (project) => project.category === cat,
        ).length;
      }
    }
    return counts;
  }, [curatedProjects]);

  const liveSystemCount = useMemo(
    () =>
      curatedProjects.filter((project) =>
        Boolean(project.liveUrl && normalizeExternalUrl(project.liveUrl)),
      ).length,
    [curatedProjects],
  );

  if (selectedProject) {
    const slug = selectedProject.slug ?? selectedProject.id;
    const safeLiveUrl = selectedProject.liveUrl
      ? normalizeExternalUrl(selectedProject.liveUrl)
      : null;
    const safeGithubUrl = selectedProject.githubUrl
      ? normalizeExternalUrl(selectedProject.githubUrl)
      : null;
    const relatedArticles = getRelatedArticlesForProject(slug);
    const readerLabel = formatReaderBadge(
      viewCounts[slug.trim().toLowerCase()],
      isOwner,
    );

    return (
      <div className="max-w-3xl mx-auto px-4 py-10 md:py-14">
        <Link
          href="/projects"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors mb-8"
        >
          <ArrowLeft size={15} />
          All Projects
        </Link>

        <header className="mb-8">
          <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white mb-3">
            {selectedProject.title}
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            {selectedProject.description}
          </p>
        </header>

        <dl
          className={`grid grid-cols-1 ${
            readerLabel ? "sm:grid-cols-4" : "sm:grid-cols-3"
          } gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 mb-10 text-xs`}
        >
          <div>
            <dt className="font-mono uppercase tracking-wider text-slate-500 mb-1">
              Timeline
            </dt>
            <dd className="font-medium text-slate-800 dark:text-slate-200">
              {selectedProject.date || "2026"}
            </dd>
          </div>
          <div>
            <dt className="font-mono uppercase tracking-wider text-slate-500 mb-1">
              Category
            </dt>
            <dd className="font-medium text-slate-800 dark:text-slate-200">
              {selectedProject.category || "Engineering"}
            </dd>
          </div>
          <div>
            <dt className="font-mono uppercase tracking-wider text-slate-500 mb-1">
              Status
            </dt>
            <dd className="font-medium text-slate-800 dark:text-slate-200">
              {safeLiveUrl ? (
                <a
                  href={safeLiveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  Live System
                  <ExternalLink size={12} />
                </a>
              ) : (
                "Architecture Case Study"
              )}
            </dd>
          </div>
          {readerLabel && (
            <div>
              <dt className="font-mono uppercase tracking-wider text-slate-500 mb-1">
                Readers
              </dt>
              <dd className="font-mono font-medium text-slate-800 dark:text-slate-200">
                {readerLabel}
              </dd>
            </div>
          )}
          <div
            className={`${
              readerLabel ? "sm:col-span-4" : "sm:col-span-3"
            } pt-3 border-t border-slate-200 dark:border-slate-800/80`}
          >
            <dt className="font-mono uppercase tracking-wider text-slate-500 mb-2">
              Stack
            </dt>
            <dd className="flex flex-wrap gap-1.5">
              {selectedProject.techStack.map((tech) => (
                <span
                  key={tech}
                  className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800/90 text-indigo-700 dark:text-indigo-300 border border-slate-200 dark:border-slate-700/80"
                >
                  {tech}
                </span>
              ))}
            </dd>
          </div>
        </dl>

        <article className="prose-container">
          {selectedProject.content ? (
            <MarkdownProse content={selectedProject.content} />
          ) : (
            <p className="text-[15px] text-slate-700 dark:text-slate-300 leading-7">
              {selectedProject.description}
            </p>
          )}
        </article>

        {relatedArticles.length > 0 && (
          <section
            id="related-deep-dives"
            className="mt-10 pt-8 border-t border-slate-200 dark:border-slate-800"
          >
            <h2 className="text-xs font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-4">
              Related Engineering Deep-Dives
            </h2>
            <div className="grid grid-cols-1 gap-3">
              {relatedArticles.map((article) => (
                <Link
                  key={article.slug}
                  href={`/articles/${encodeURIComponent(article.slug)}`}
                  onClick={() => onNotify(`Opened: ${article.title}`, "INFO")}
                  className="group block rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 hover:border-indigo-500/60 p-4 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-mono text-slate-500 dark:text-slate-400 mb-1">
                    <span className="inline-flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400">
                      <BookOpen size={12} />
                      Engineering Deep-Dive
                    </span>
                    <span>{article.readTime}</span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors mb-1">
                    {article.title}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                    {article.excerpt}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}

        <div className="mt-10 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
          {safeLiveUrl && (
            <a
              href={safeLiveUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors"
            >
              <ExternalLink size={14} />
              Open Live System
            </a>
          )}
          {safeGithubUrl && (
            <a
              href={safeGithubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-sm font-semibold transition-colors"
            >
              <GitBranch size={14} />
              View Source
            </a>
          )}
          <Link
            href="/contact"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 border border-slate-200 dark:border-slate-800 hover:border-indigo-500/60 transition-colors"
          >
            <MessageSquare size={14} />
            Discuss Similar Architecture
          </Link>
        </div>
      </div>
    );
  }

  const filteredProjects = curatedProjects.filter(
    (project) =>
      selectedCategory === "All" || project.category === selectedCategory,
  );
  const flagshipProjects = filteredProjects.filter((project) =>
    isFlagshipProject(project.slug ?? project.id),
  );
  const flagshipSlugSet = new Set(
    flagshipProjects.map((project) => (project.slug ?? project.id).toLowerCase()),
  );
  const secondaryProjects = filteredProjects.filter(
    (project) => !flagshipSlugSet.has((project.slug ?? project.id).toLowerCase()),
  );

  return (
    <div className="max-w-6xl mx-auto px-4 py-10 md:py-14">
      <header className="mb-8 border-b border-slate-200 dark:border-slate-800 pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {labels.sections.projects}
          </h1>
          <p className="text-sm md:text-base text-slate-600 dark:text-slate-400 mt-2">
            {labels.sections.projectsDesc}
          </p>
        </div>
        <div className="text-xs font-mono text-slate-600 dark:text-slate-400 px-3 py-1.5 rounded-lg bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 shrink-0 self-start sm:self-auto">
          {curatedProjects.length} Case Studies · {liveSystemCount} Live Systems
        </div>
      </header>

      <div className="flex flex-wrap gap-2 mb-8">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-full transition-colors border cursor-pointer ${
              selectedCategory === cat
                ? "bg-indigo-600 text-white border-indigo-500"
                : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-500/60 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            {cat} ({categoryCounts[cat] ?? 0})
          </button>
        ))}
      </div>

      {flagshipProjects.length > 0 && (
        <section aria-label="Flagship Live Systems" className="mb-10">
          <div className="text-xs font-mono uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-4">
            FLAGSHIP LIVE SYSTEMS
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {flagshipProjects.map((project) => {
              const slug = (project.slug ?? project.id).trim().toLowerCase();
              return (
                <ProjectCard
                  key={project.id}
                  project={project}
                  variant="flagship"
                  readerLabel={formatReaderBadge(viewCounts[slug], isOwner)}
                  onNotify={onNotify}
                />
              );
            })}
          </div>
        </section>
      )}

      {secondaryProjects.length > 0 && (
        <section aria-label="Architecture Case Studies">
          {flagshipProjects.length > 0 && (
            <div className="text-xs font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-4">
              ARCHITECTURE CASE STUDIES
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {secondaryProjects.map((project) => {
              const slug = (project.slug ?? project.id).trim().toLowerCase();
              return (
                <ProjectCard
                  key={project.id}
                  project={project}
                  variant="standard"
                  readerLabel={formatReaderBadge(viewCounts[slug], isOwner)}
                  onNotify={onNotify}
                />
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
