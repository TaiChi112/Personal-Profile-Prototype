"use client";

import { useState } from "react";
import {
  Code2,
  Database,
  Layout,
  Terminal,
  ExternalLink,
  FileText,
  Server,
  Loader2,
} from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { profileData } from "../../data/profileData";
import type { StyleFactory, UILabels } from "../../models/theme/ThemeConfig";

const renderIcon = (iconName: string, isLoading = false) => {
  if (isLoading) {
    return <Loader2 size={20} className="animate-spin" />;
  }

  switch (iconName) {
    case "terminal":
      return <Terminal size={20} />;
    case "layout":
      return <Layout size={20} />;
    case "database":
      return <Database size={20} />;
    case "architecture":
      return <Code2 size={20} />;
    case "server":
      return <Server size={20} />;
    case "fileText":
      return <FileText size={20} />;
    case "externalLink":
      return <ExternalLink size={20} />;
    default:
      return <Terminal size={20} />;
  }
};

type HeroSectionProps = {
  currentStyle: StyleFactory;
  labels?: UILabels;
  onNavigate?: (tabId: string) => void;
};

export function HeroSection({
  currentStyle,
  onNavigate,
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

  return (
    <div className="max-w-6xl mx-auto px-4 py-12 space-y-12">
      <section className="grid grid-cols-1 md:grid-cols-3 md:grid-rows-2 gap-4">
        <div className="md:col-span-2 bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border border-slate-200 dark:border-slate-800 p-8 rounded-3xl flex flex-col justify-center hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
          <div className="inline-block px-3.5 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-700 dark:text-indigo-300 text-xs font-semibold mb-6 w-fit">
            {profileData.status}
          </div>
          <h1
            className={`text-4xl md:text-5xl lg:text-6xl font-extrabold mb-4 tracking-tight ${currentStyle.name === "Future" ? "text-transparent bg-clip-text bg-linear-to-r from-cyan-400 to-blue-600" : "text-slate-900 dark:text-white"}`}
          >
            {profileData.titlePrefix}
          </h1>
          <h2 className="text-xl md:text-2xl font-semibold text-indigo-600 dark:text-indigo-300 mb-5">
            {profileData.titleHighlight}
          </h2>
          <p className="text-base md:text-lg text-slate-600 dark:text-slate-300 max-w-xl mb-8 leading-relaxed">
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
                  className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors flex items-center gap-2 ${
                    loadingTarget === null
                      ? "cursor-pointer"
                      : "opacity-70 cursor-not-allowed"
                  } ${
                    isPrimary
                      ? "bg-indigo-600 text-white hover:bg-indigo-500"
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

        <div className="bg-linear-to-br from-slate-900 via-indigo-950 to-slate-900 border border-indigo-500/20 p-8 rounded-3xl flex flex-col items-center justify-center text-white shadow-xl">
          <div className="w-32 h-32 rounded-full mb-5 flex items-center justify-center text-4xl font-bold bg-indigo-500/20 border-2 border-indigo-400/40 overflow-hidden">
            {profileData.avatar.imageUrl ? (
              <Image
                src={profileData.avatar.imageUrl}
                alt="Anothai Vichapaiboon"
                width={256}
                height={256}
                className="w-full h-full object-cover object-[100%_80%] scale-200"
                sizes="128px"
                priority
              />
            ) : (
              profileData.avatar.text
            )}
          </div>
          <h3 className="text-xl font-bold text-center text-white">
            {profileData.avatar.position}
          </h3>
          <p className="text-sm text-indigo-100/80 mt-2 text-center leading-relaxed">
            {profileData.avatar.description}
          </p>
        </div>

        <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border border-slate-200 dark:border-slate-800 p-8 rounded-3xl flex flex-col justify-center">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-5">
            {profileData.skills.title}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {profileData.skills.data.map((skill) => (
              <div
                key={skill.name}
                className="flex items-center gap-3 text-slate-700 dark:text-slate-200"
              >
                <div className={skill.colorClass}>
                  {renderIcon(skill.iconName, false)}
                </div>
                <span className="text-sm font-medium">{skill.name}</span>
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
          className="md:col-span-2 bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border border-slate-200 dark:border-slate-800 hover:border-indigo-500/50 p-8 rounded-3xl flex items-center justify-between gap-6 group transition-colors"
        >
          <div>
            <div className="text-xs font-mono font-semibold tracking-wider text-indigo-600 dark:text-indigo-400 mb-2 uppercase">
              {profileData.currentProject.status}
            </div>
            <h3 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">
              {profileData.currentProject.title}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              {profileData.currentProject.description}
            </p>
          </div>
          <div className="w-11 h-11 rounded-full bg-indigo-500/10 flex shrink-0 items-center justify-center text-indigo-600 dark:text-indigo-400 group-hover:bg-indigo-500/20 transition-colors">
            <ExternalLink size={20} />
          </div>
        </a>
      </section>

      <section>
        <div className="mb-5">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Selected Systems
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {profileData.selectedSystems.map((system) => (
            <div
              key={system.id}
              className="bg-white/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between"
            >
              <div>
                <div className="text-xs font-mono uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-2">
                  {system.tag}
                </div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">
                  {system.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-4">
                  {system.description}
                </p>
              </div>
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {system.stack}
                </span>
                {system.href && (
                  <a
                    href={system.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open ${system.title}`}
                    className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-500 shrink-0"
                  >
                    <ExternalLink size={16} />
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
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {profileData.experienceSnapshot.map((item) => (
            <div
              key={item.id}
              className="bg-white/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-6"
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
    </div>
  );
}
