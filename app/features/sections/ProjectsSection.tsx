"use client";

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ExternalLink, FileCode2, GitBranch, LayoutGrid, List } from 'lucide-react';
import { ContentSectionShell } from '../../components/section/SectionPrimitives';
import { normalizeExternalUrl } from '../../data/resume';
import type { StyleFactory, UILabels } from '../../models/theme/ThemeConfig';
import type { EventType } from '../../services/system/notification/NotificationBridge';
import type { Project } from '../../data/content';
import { CURATED_CASE_STUDY_SLUGS } from '../../data/content';

type ProjectsSectionProps = {
  currentStyle: StyleFactory;
  labels: UILabels;
  projectsList: Project[];
  activeNodeId: string | null;
  selectedProjectParam?: string;
  isAdmin: boolean;
  onNotify: (message: string, level: EventType) => void;
};

const CATEGORIES = ['All', 'AI & MCP', 'Backend & SaaS', 'Enterprise'] as const;
const CURATED_SLUGS_SET = new Set<string>(CURATED_CASE_STUDY_SLUGS);

function renderCaseStudyContent(markdown: string) {
  const blocks = markdown
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  return blocks.map((block, index) => {
    if (block.startsWith('## ')) {
      return (
        <h2
          key={`heading-${index}`}
          className="text-lg font-semibold text-white mt-6 mb-2 border-b border-slate-800 pb-1.5"
        >
          {block.slice(3).trim()}
        </h2>
      );
    }

    const lines = block.split('\n').map((line) => line.trim());
    if (lines.every((line) => line.startsWith('- ') || /^\d+\.\s/.test(line))) {
      return (
        <ul key={`list-${index}`} className="list-disc list-inside space-y-1.5 text-sm text-slate-300 leading-relaxed">
          {lines.map((line, lineIndex) => {
            const clean = line.replace(/^(-|\d+\.)\s+/, '');
            const boldMatch = /^\*\*(.+?)\*\*:?\s*(.*)$/.exec(clean);
            if (boldMatch) {
              return (
                <li key={`item-${lineIndex}`}>
                  <strong className="text-slate-100">{boldMatch[1]}:</strong> {boldMatch[2]}
                </li>
              );
            }
            return <li key={`item-${lineIndex}`}>{clean}</li>;
          })}
        </ul>
      );
    }

    return (
      <p key={`para-${index}`} className="text-sm text-slate-300 leading-relaxed">
        {block}
      </p>
    );
  });
}

export function ProjectsSection({
  currentStyle,
  labels,
  projectsList,
  selectedProjectParam,
  onNotify,
}: Readonly<ProjectsSectionProps>) {
  const [currentLayout, setCurrentLayout] = useState<'grid' | 'list'>('grid');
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
    return curatedProjects.find(
      (project) => (project.slug ?? project.id).trim().toLowerCase() === normalized,
    ) ?? null;
  }, [curatedProjects, selectedProjectParam]);

  if (selectedProject) {
    const safeLiveUrl = selectedProject.liveUrl ? normalizeExternalUrl(selectedProject.liveUrl) : null;
    const safeGithubUrl = selectedProject.githubUrl ? normalizeExternalUrl(selectedProject.githubUrl) : null;

    return (
      <ContentSectionShell
        title={selectedProject.title}
        description={selectedProject.description}
        currentStyle={currentStyle}
      >
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/projects"
            className="inline-flex items-center gap-2 text-sm font-medium text-indigo-300 hover:text-indigo-200 transition-colors"
          >
            <ArrowLeft size={16} />
            Back to Case Studies
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            {selectedProject.category && (
              <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-slate-800 text-slate-200 border border-slate-700">
                {selectedProject.category}
              </span>
            )}
            {selectedProject.date && (
              <span className="px-2.5 py-1 text-xs font-mono rounded-full bg-slate-900 text-slate-400 border border-slate-800">
                {selectedProject.date}
              </span>
            )}
            {safeLiveUrl ? (
              <a
                href={safeLiveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
              >
                <ExternalLink size={12} />
                Live
              </a>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                <FileCode2 size={12} />
                Architecture Case Study
              </span>
            )}
          </div>
        </div>

        <article className="rounded-xl border border-slate-800 bg-slate-900/90 p-6 md:p-8 shadow-lg">
          <div className="flex flex-wrap gap-2 mb-6">
            {selectedProject.techStack.map((tech) => (
              <span
                key={tech}
                className="text-xs font-mono px-2 py-0.5 bg-slate-800 text-indigo-300 rounded border border-slate-700"
              >
                {tech}
              </span>
            ))}
          </div>

          <div className="space-y-3">
            {selectedProject.content
              ? renderCaseStudyContent(selectedProject.content)
              : <p className="text-sm text-slate-300 leading-relaxed">{selectedProject.description}</p>}
          </div>

          {(safeLiveUrl || safeGithubUrl) && (
            <div className="mt-8 pt-5 border-t border-slate-800 flex flex-wrap gap-3">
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
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 text-sm font-semibold transition-colors"
                >
                  <GitBranch size={14} />
                  View Source
                </a>
              )}
            </div>
          )}
        </article>
      </ContentSectionShell>
    );
  }

  const gridClass = currentLayout === 'grid'
    ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6'
    : 'flex flex-col space-y-4';

  const filteredProjects = curatedProjects.filter(
    (project) => selectedCategory === 'All' || project.category === selectedCategory,
  );

  return (
    <ContentSectionShell
      title={labels.sections.projects}
      description={labels.sections.projectsDesc}
      currentStyle={currentStyle}
    >
      <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-full transition-colors border ${
                selectedCategory === cat
                  ? 'bg-indigo-600 text-white border-indigo-500'
                  : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-indigo-500/60 hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        <div className="flex gap-1 bg-slate-900 border border-slate-800 rounded-lg p-1">
          <button
            type="button"
            onClick={() => setCurrentLayout('grid')}
            aria-label="Grid view"
            className={`p-1.5 rounded-md transition-all ${
              currentLayout === 'grid'
                ? 'bg-slate-800 text-indigo-300 shadow-sm'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            <LayoutGrid size={16} />
          </button>
          <button
            type="button"
            onClick={() => setCurrentLayout('list')}
            aria-label="List view"
            className={`p-1.5 rounded-md transition-all ${
              currentLayout === 'list'
                ? 'bg-slate-800 text-indigo-300 shadow-sm'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            <List size={16} />
          </button>
        </div>
      </div>

      <div className={`${gridClass} animate-in fade-in duration-300`}>
        {filteredProjects.map((project) => {
          const slug = project.slug ?? project.id;
          const safeLiveUrl = project.liveUrl ? normalizeExternalUrl(project.liveUrl) : null;
          const safeGithubUrl = project.githubUrl ? normalizeExternalUrl(project.githubUrl) : null;

          return (
            <div
              key={project.id}
              className={`flex ${currentLayout === 'grid' ? 'flex-col' : 'flex-col md:flex-row md:items-center'} gap-4 p-5 rounded-xl border border-slate-800 bg-slate-900/90 hover:border-indigo-500/50 transition-colors group`}
            >
              <div className="flex-1 flex flex-col h-full">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <Link
                      href={`/projects/${slug}`}
                      onClick={() => onNotify(`Opened case study: ${project.title}`, 'INFO')}
                      className="font-bold text-lg text-white group-hover:text-indigo-300 transition-colors"
                    >
                      {project.title}
                    </Link>
                    <div className="flex flex-wrap items-center gap-2 mt-1.5">
                      {project.category && (
                        <span className="px-2 py-0.5 bg-slate-800 text-slate-300 border border-slate-700 text-xs rounded">
                          {project.category}
                        </span>
                      )}
                      {project.date && (
                        <span className="text-[11px] font-mono text-slate-400">
                          {project.date.slice(0, 7)}
                        </span>
                      )}
                    </div>
                  </div>
                  {safeLiveUrl ? (
                    <a
                      href={safeLiveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 text-[10px] uppercase tracking-wider font-semibold bg-indigo-600/20 text-indigo-300 border border-indigo-500/40 rounded-full hover:bg-indigo-600/30 transition-colors"
                    >
                      <ExternalLink size={10} />
                      Live
                    </a>
                  ) : (
                    <span className="shrink-0 px-2.5 py-1 text-[10px] uppercase tracking-wider font-medium bg-slate-800 text-slate-300 border border-slate-700 rounded-full">
                      Case Study
                    </span>
                  )}
                </div>

                <p className="text-sm text-slate-300 mb-4 line-clamp-3 flex-grow leading-relaxed">
                  {project.description}
                </p>

                <div className="flex flex-wrap gap-1.5 mb-4 mt-auto">
                  {project.techStack.map((tech) => (
                    <span
                      key={tech}
                      className="text-xs font-mono px-2 py-0.5 bg-slate-800/80 text-indigo-300 rounded border border-slate-700"
                    >
                      {tech}
                    </span>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3 mt-auto pt-4 border-t border-slate-800">
                  <Link
                    href={`/projects/${slug}`}
                    onClick={() => onNotify(`Opened case study: ${project.title}`, 'INFO')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold rounded-lg transition-colors"
                  >
                    <FileCode2 size={14} />
                    Read Case Study
                  </Link>
                  {safeGithubUrl && (
                    <a
                      href={safeGithubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-sm font-semibold rounded-lg transition-colors"
                    >
                      <GitBranch size={14} />
                      Source
                    </a>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </ContentSectionShell>
  );
}
