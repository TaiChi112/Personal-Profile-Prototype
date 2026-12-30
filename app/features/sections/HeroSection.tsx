"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Code2,
  Database,
  ExternalLink,
  FileText,
  Layout,
  Loader2,
  Mail,
  Server,
  Terminal,
} from "lucide-react";

function GitHubIcon({ size = 16 }: { readonly size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.69 1.25 3.35.96.1-.74.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.04 0 0 .96-.31 3.15 1.18a10.94 10.94 0 0 1 5.74 0c2.19-1.49 3.15-1.18 3.15-1.18.62 1.58.23 2.75.11 3.04.74.81 1.18 1.83 1.18 3.09 0 4.41-2.69 5.39-5.25 5.67.41.35.78 1.05.78 2.12 0 1.53-.01 2.77-.01 3.15 0 .31.21.67.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

function LinkedInIcon({ size = 16 }: { readonly size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77Z" />
    </svg>
  );
}
import Image from "next/image";
import { useRouter } from "next/navigation";
import type { Article } from "../../data/content";
import { profileData } from "../../data/profileData";
import type { StyleFactory, UILabels } from "../../models/theme/ThemeConfig";

const renderIcon = (iconName: string, isLoading = false) => {
  if (isLoading) {
    return <Loader2 size={18} className="animate-spin" />;
  }

  switch (iconName) {
    case "terminal":
      return <Terminal size={18} />;
    case "layout":
      return <Layout size={18} />;
    case "database":
      return <Database size={18} />;
    case "architecture":
      return <Code2 size={18} />;
    case "server":
      return <Server size={18} />;
    case "fileText":
      return <FileText size={18} />;
    case "externalLink":
      return <ExternalLink size={18} />;
    default:
      return <Terminal size={18} />;
  }
};

type HeroSectionProps = {
  readonly currentStyle: StyleFactory;
  readonly labels?: UILabels;
  readonly onNavigate?: (tabId: string) => void;
  readonly articlesList?: Article[];
};

export function HeroSection({
  currentStyle,
  onNavigate,
  articlesList = [],
}: HeroSectionProps) {
  const router = useRouter();
  const [loadingTarget, setLoadingTarget] = useState<string | null>(null);

  const handleNavigation = (target: string) => {
    setLoadingTarget(target);

    if (target.startsWith("http://") || target.startsWith("https://")) {
      window.open(target, "_blank", "noopener,noreferrer");
      setLoadingTarget(null);
      return;
    }

    if (target.startsWith("/")) {
      router.push(target);
      return;
    }

    if (onNavigate) {
      onNavigate(target);
      setTimeout(() => setLoadingTarget(null), 300);
    } else {
      router.push(`/${target}`);
    }
  };

  const recentArticles = articlesList.slice(0, 4);

  return (
    <div className="max-w-6xl mx-auto px-4 py-10 md:py-14 space-y-14">
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="md:col-span-2 bg-white/70 dark:bg-slate-900/80 backdrop-blur-md border border-slate-200 dark:border-slate-800 p-8 md:p-10 rounded-2xl flex flex-col justify-center hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
          <p className="font-mono text-xs text-slate-500 dark:text-slate-400 mb-4">
            {profileData.status}
          </p>
          <h1
            className={`text-4xl md:text-5xl font-semibold mb-3 tracking-tight ${
              currentStyle.name === "Future"
                ? "text-transparent bg-clip-text bg-linear-to-r from-cyan-400 to-blue-600"
                : "text-slate-900 dark:text-white"
            }`}
          >
            Anothai (TaiChi) — Software Engineer
          </h1>
          <h2 className="text-base md:text-lg font-medium text-slate-600 dark:text-slate-300 mb-5">
            {profileData.titleHighlight}
          </h2>
          <p className="text-sm md:text-base text-slate-600 dark:text-slate-300 max-w-xl mb-8 leading-relaxed">
            {profileData.description}
          </p>

          <div className="flex flex-wrap gap-3 mt-auto">
            {profileData.buttons.map((btn) => {
              const isPrimary = btn.variant === "primary";
              const isThisBtnLoading = loadingTarget === btn.target;

              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => handleNavigation(btn.target)}
                  disabled={loadingTarget !== null}
                  className={`px-5 py-2.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
                    loadingTarget === null
                      ? "cursor-pointer"
                      : "opacity-70 cursor-not-allowed"
                  } ${
                    isPrimary
                      ? "bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
                >
                  {renderIcon(btn.iconName, isThisBtnLoading)}
                  {isThisBtnLoading ? "Loading..." : btn.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="bg-linear-to-br from-slate-900 via-indigo-950/80 to-slate-900 border border-indigo-500/25 p-8 rounded-3xl flex flex-col items-center justify-center text-white shadow-xl">
          <div className="w-32 h-32 md:w-36 md:h-36 rounded-full mb-5 ring-2 ring-indigo-500/40 overflow-hidden bg-slate-800 shrink-0">
            {profileData.avatar.imageUrl ? (
              <Image
                src={profileData.avatar.imageUrl}
                alt="Anothai Vichapaiboon"
                width={160}
                height={160}
                quality={95}
                sizes="144px"
                className="w-full h-full rounded-full object-cover object-center"
                priority
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-3xl font-bold">
                {profileData.avatar.text}
              </div>
            )}
          </div>
          <h3 className="text-lg font-bold text-center text-white">
            {profileData.avatar.position}
          </h3>
          <p className="text-xs text-indigo-100/80 mt-2 text-center leading-relaxed max-w-[240px]">
            {profileData.avatar.description}
          </p>
          <div className="mt-5 flex items-center gap-3">
            <a
              href="https://github.com/TaiChi112"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub"
              className="p-2 rounded-lg bg-white/5 hover:bg-indigo-500/20 text-slate-300 hover:text-white border border-white/10 transition-colors"
            >
              <GitHubIcon size={16} />
            </a>
            <a
              href="https://www.linkedin.com/in/anothai-vichapaiboon-a88790260/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="LinkedIn"
              className="p-2 rounded-lg bg-white/5 hover:bg-indigo-500/20 text-slate-300 hover:text-white border border-white/10 transition-colors"
            >
              <LinkedInIcon size={16} />
            </a>
            <a
              href="mailto:contact.anothai.v@gmail.com"
              aria-label="Email"
              className="p-2 rounded-lg bg-white/5 hover:bg-indigo-500/20 text-slate-300 hover:text-white border border-white/10 transition-colors"
            >
              <Mail size={16} />
            </a>
          </div>
        </div>

        <div className="bg-white/70 dark:bg-slate-900/80 backdrop-blur-md border border-slate-200 dark:border-slate-800 p-7 rounded-3xl flex flex-col justify-center">
          <h3 className="text-base font-bold text-slate-900 dark:text-white mb-5">
            {profileData.skills.title}
          </h3>
          <div className="grid grid-cols-2 gap-4">
            {profileData.skills.data.map((skill) => (
              <div
                key={skill.name}
                className="flex items-center gap-2.5 text-slate-700 dark:text-slate-200"
              >
                <div className={skill.colorClass}>
                  {renderIcon(skill.iconName, false)}
                </div>
                <span className="text-xs font-medium">{skill.name}</span>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-5 pt-4 border-t border-slate-200 dark:border-slate-800">
            {profileData.skills.secondaryNote}
          </p>
        </div>

        <a
          href={profileData.currentProject.link}
          target="_blank"
          rel="noopener noreferrer"
          className="md:col-span-2 bg-white/70 dark:bg-slate-900/80 backdrop-blur-md border border-slate-200 dark:border-slate-800 hover:border-indigo-500/50 p-7 md:p-8 rounded-3xl flex items-center justify-between gap-6 group transition-colors"
        >
          <div>
            <div className="text-[11px] font-mono font-semibold tracking-wider text-indigo-600 dark:text-indigo-400 mb-2 uppercase">
              {profileData.currentProject.status}
            </div>
            <h3 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-white mb-2 group-hover:text-indigo-600 dark:group-hover:text-indigo-300 transition-colors">
              {profileData.currentProject.title}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              {profileData.currentProject.description}
            </p>
          </div>
          <div className="w-11 h-11 rounded-full bg-indigo-500/10 flex shrink-0 items-center justify-center text-indigo-600 dark:text-indigo-400 group-hover:bg-indigo-500/20 transition-colors">
            <ExternalLink size={18} />
          </div>
        </a>
      </section>

      <section>
        <div className="flex items-center justify-between gap-4 mb-5">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Selected Systems
          </h2>
          <Link
            href="/projects"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
          >
            All case studies
            <ArrowRight size={14} />
          </Link>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {profileData.selectedSystems
            .filter(
              (system) =>
                system.title.toLowerCase() !==
                profileData.currentProject.title.toLowerCase(),
            )
            .map((system) => (
            <div
              key={system.id}
              className="bg-white/70 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
            >
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-2">
                  {system.tag}
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2">
                  {system.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-4">
                  {system.description}
                </p>
              </div>
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                  {system.stack}
                </span>
                {system.href && (
                  <a
                    href={system.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open ${system.title}`}
                    className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-300 shrink-0"
                  >
                    <ExternalLink size={15} />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-5">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Experience Snapshot
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {profileData.experienceSnapshot.map((item) => (
            <div
              key={item.id}
              className="bg-white/70 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-2xl p-6"
            >
              <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mb-2">
                {item.period}
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {item.role}
              </h3>
              <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400 mb-3">
                {item.organization}
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {item.summary}
              </p>
            </div>
          ))}
        </div>
      </section>

      {recentArticles.length > 0 && (
        <section>
          <div className="flex items-center justify-between gap-4 mb-5">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Recent Writing
            </h2>
            <Link
              href="/articles"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
            >
              View all writing
              <ArrowRight size={14} />
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {recentArticles.map((article) => (
              <Link
                key={article.id}
                href={`/articles/${encodeURIComponent(article.slug || article.id)}`}
                className="group bg-white/70 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 hover:border-indigo-500/50 rounded-2xl p-6 flex flex-col justify-between transition-colors"
              >
                <div>
                  <div className="flex items-center gap-3 text-xs font-mono text-slate-500 dark:text-slate-400 mb-2.5">
                    <span>{article.publishedAt}</span>
                    {article.readTime && (
                      <>
                        <span aria-hidden="true">/</span>
                        <span>{article.readTime}</span>
                      </>
                    )}
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-300 transition-colors mb-2">
                    {article.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                    {article.excerpt}
                  </p>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 group-hover:text-indigo-700 dark:group-hover:text-indigo-300">
                  Read article
                  <ArrowRight size={13} />
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section
        aria-label="Direct Collaboration"
        className="bg-white/70 dark:bg-slate-900/80 backdrop-blur-md border border-slate-200 dark:border-slate-800 rounded-3xl p-7 md:p-9 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
      >
        <div className="max-w-2xl">
          <h2 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-white mb-2">
            Let&apos;s Build Together
          </h2>
          <p className="text-sm md:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            Available for software engineering roles, MCP and agentic systems architecture, or a 48-hour StateFlow SOW pilot.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <a
            href="mailto:contact.anothai.v@gmail.com?subject=Engineering%20or%20Architecture%20Inquiry"
            className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 transition-colors inline-flex items-center gap-2"
          >
            <Mail size={16} />
            Email Directly
          </a>
          <a
            href="https://www.linkedin.com/in/anothai-vichapaiboon-a88790260/"
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 transition-colors inline-flex items-center gap-2"
          >
            <LinkedInIcon size={15} />
            LinkedIn
          </a>
          <a
            href="https://stateflow.taichi112.works/playground?utm_source=taichi112_works&utm_medium=portfolio&utm_campaign=epic118_activation_w1&utm_content=flagship1"
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 transition-colors inline-flex items-center gap-2"
          >
            <ExternalLink size={15} />
            Try StateFlow Playground
          </a>
        </div>
      </section>
    </div>
  );
}
