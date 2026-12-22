"use client";

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, ExternalLink, GitBranch } from 'lucide-react';
import { MarkdownProse } from '../../components/content/MarkdownProse';
import { normalizeExternalUrl } from '../../data/resume';
import type { StyleFactory, UILabels } from '../../models/theme/ThemeConfig';
import type { EventType } from '../../services/system/notification/NotificationBridge';
import type { Project } from '../../data/content';
import { CURATED_CASE_STUDY_SLUGS } from '../../data/content';

type ProjectsSectionProps = {
  readonly currentStyle: StyleFactory;
  readonly labels: UILabels;
  readonly projectsList: Project[];
  readonly activeNodeId: string | null;
  readonly selectedProjectParam?: string;
  readonly isAdmin: boolean;
  readonly onNotify: (message: string, level: EventType) => void;
};

const CATEGORIES = ['All', 'AI & MCP', 'Backend & SaaS', 'Enterprise'] as const;
const CURATED_SLUGS_SET = new Set<string>(CURATED_CASE_STUDY_SLUGS);

export function ProjectsSection({
  labels,
  projectsList,
  selectedProjectParam,
  onNotify,
}: ProjectsSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<(typeof CATEGORIES)[number]>('All');

  const curatedProjects = useMemo(() => {
    const filtered = projectsList.filter((project) => {
      const slug = project.slug ?? project.id;
      return CURATED_SLUGS_SET.has(slug);
    });
    return filtered.length > 0 ? filtered : projectsList;
  }, [projectsList]);

  const selectedProject = useMemo(() => {
    if (!selectedProjectParam) {
      return null;
    }
    const normalized = decodeURIComponent(selectedProjectParam).trim().toLowerCase();
    return (
      curatedProjects.find(
        (project) => (project.slug ?? project.id).trim().toLowerCase() === normalized,
      ) ?? null
    );
  }, [curatedProjects, selectedProjectParam]);

  if (selectedProject) {
    const safeLiveUrl = selectedProject.liveUrl ? normalizeExternalUrl(selectedProject.liveUrl) : null;
    const safeGithubUrl = selectedProject.githubUrl ? normalizeExternalUrl(selectedProject.githubUrl) : null;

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

        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 mb-10 text-xs">
          <div>
            <dt className="font-mono uppercase tracking-wider text-slate-500 mb-1">Timeline</dt>
            <dd className="font-medium text-slate-800 dark:text-slate-200">{selectedProject.date || '2026'}</dd>
          </div>
          <div>
            <dt className="font-mono uppercase tracking-wider text-slate-500 mb-1">Category</dt>
            <dd className="font-medium text-slate-800 dark:text-slate-200">{selectedProject.category || 'Engineering'}</dd>
          </div>
          <div>
            <dt className="font-mono uppercase tracking-wider text-slate-500 mb-1">Status</dt>
            <dd className="font-medium text-slate-800 dark:text-slate-200">
              {safeLiveUrl ? (
                <a
                  href={safeLiveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300"
                >
                  Live System
                  <ExternalLink size={12} />
                </a>
              ) : (
                'Architecture Case Study'
              )}
            </dd>
          </div>
          <div className="sm:col-span-3 pt-3 border-t border-slate-200 dark:border-slate-800/80">
            <dt className="font-mono uppercase tracking-wider text-slate-500 mb-2">Stack</dt>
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
            <p className="text-[15px] text-slate-700 dark:text-slate-300 leading-7">{selectedProject.description}</p>
          )}
        </article>

        {(safeLiveUrl || safeGithubUrl) && (
          <div className="mt-10 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-3">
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
          </div>
        )}
      </div>
    );
  }

  const filteredProjects = curatedProjects.filter(
    (project) => selectedCategory === 'All' || project.category === selectedCategory,
  );

  return (
    <div className="max-w-6xl mx-auto px-4 py-10 md:py-14">
      <header className="mb-8 border-b border-slate-200 dark:border-slate-800 pb-6">
        <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          {labels.sections.projects}
        </h1>
        <p className="text-sm md:text-base text-slate-600 dark:text-slate-400 mt-2">
          {labels.sections.projectsDesc}
        </p>
      </header>

      <div className="flex flex-wrap gap-2 mb-8">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-full transition-colors border cursor-pointer ${
              selectedCategory === cat
                ? 'bg-indigo-600 text-white border-indigo-500'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-500/60 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {filteredProjects.map((project) => {
          const slug = project.slug ?? project.id;
          const safeLiveUrl = project.liveUrl ? normalizeExternalUrl(project.liveUrl) : null;
          const year = project.date ? project.date.slice(0, 4) : '';

          return (
            <div
              key={project.id}
              className="group flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 hover:border-indigo-500/50 p-6 transition-colors"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-mono text-slate-500 dark:text-slate-400 mb-3">
                <span className="text-indigo-600 dark:text-indigo-400">{project.category || 'Engineering'}</span>
                {year && <span>{year}</span>}
              </div>

              <h2 className="text-xl font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-300 transition-colors mb-2">
                <Link
                  href={`/projects/${slug}`}
                  onClick={() => onNotify(`Opened case study: ${project.title}`, 'INFO')}
                >
                  {project.title}
                </Link>
              </h2>

              <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed mb-5">
                {project.description}
              </p>

              <div className="flex flex-wrap gap-1.5 mb-6 mt-auto">
                {project.techStack.slice(0, 5).map((tech) => (
                  <span
                    key={tech}
                    className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700/80"
                  >
                    {tech}
                  </span>
                ))}
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-3">
                <Link
                  href={`/projects/${slug}`}
                  onClick={() => onNotify(`Opened case study: ${project.title}`, 'INFO')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
                >
                  Read Case Study
                  <ArrowRight size={14} />
                </Link>
                {safeLiveUrl && (
                  <a
                    href={safeLiveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Live
                    <ArrowRight size={12} />
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
