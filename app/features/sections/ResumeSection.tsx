"use client";

import { useEffect, useMemo, useState } from 'react';
import { Globe, Mail, MapPin, Phone, Printer } from 'lucide-react';

function GitHubIcon({ size = 13 }: { readonly size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className="text-slate-400" aria-hidden="true">
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.69 1.25 3.35.96.1-.74.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.04 0 0 .96-.31 3.15 1.18a10.94 10.94 0 0 1 5.74 0c2.19-1.49 3.15-1.18 3.15-1.18.62 1.58.23 2.75.11 3.04.74.81 1.18 1.83 1.18 3.09 0 4.41-2.69 5.39-5.25 5.67.41.35.78 1.05.78 2.12 0 1.53-.01 2.77-.01 3.15 0 .31.21.67.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

function LinkedInIcon({ size = 13 }: { readonly size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className="text-slate-400" aria-hidden="true">
      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77Z" />
    </svg>
  );
}
import { getInternshipResume, normalizeExternalUrl, validateResumeLinks } from '../../data/resume';
import type { ResumeLanguage } from '../../data/resume';
import type { ResumeBundle } from '@/lib/resume/schema';
import type { StyleFactory, UILabels } from '../../models/theme/ThemeConfig';
import type { EventType } from '../../services/system/notification/NotificationBridge';

type ResumeSectionProps = {
  currentStyle?: StyleFactory;
  labels?: UILabels;
  onNotify?: (message: string, level: EventType) => void;
  initialBundle?: ResumeBundle;
  previewBanner?: string | null;
};

type SectionHeadingLabels = {
  summary: string;
  experience: string;
  projects: string;
  skills: string;
  education: string;
};

const SECTION_LABELS: Record<ResumeLanguage, SectionHeadingLabels> = {
  en: {
    summary: 'Summary',
    experience: 'Experience',
    projects: 'Selected Systems',
    skills: 'Technical Skills',
    education: 'Education',
  },
  th: {
    summary: 'สรุปข้อมูล',
    experience: 'ประสบการณ์ทำงาน',
    projects: 'ระบบและโปรเจกต์สำคัญ',
    skills: 'ทักษะทางเทคนิค',
    education: 'การศึกษา',
  },
};

function renderProjectDescription(text: string) {
  const prefixes = ['Problem/Motivation', 'Solution/Benefit', 'ปัญหา/แรงจูงใจ', 'แนวทางแก้/ประโยชน์'];
  const matched = prefixes.find((prefix) => text.startsWith(`${prefix}:`));
  if (!matched) {
    return text;
  }
  const value = text.slice(matched.length + 1).trim();
  return (
    <>
      <strong className="font-semibold text-slate-900">{matched}:</strong> {value}
    </>
  );
}

function formatTimeline(timeline?: { start: string; status?: string }): string {
  if (!timeline) {
    return 'Present';
  }
  const start = timeline.start.trim();
  const status = timeline.status?.trim();
  if (!status) {
    return start;
  }
  return `${start} | ${status}`;
}

export function ResumeSection({ onNotify, initialBundle, previewBanner }: Readonly<ResumeSectionProps>) {
  const [viewLanguage, setViewLanguage] = useState<ResumeLanguage>('en');
  const resume = useMemo(
    () => (initialBundle ? initialBundle[viewLanguage] : getInternshipResume(viewLanguage)),
    [initialBundle, viewLanguage],
  );
  const headings = SECTION_LABELS[viewLanguage];

  useEffect(() => {
    const warnings = validateResumeLinks(resume);
    if (warnings.length > 0) {
      console.warn('[resume-link-validation]', warnings);
    }
  }, [resume]);

  const contactLinks = {
    email: normalizeExternalUrl(`mailto:${resume.contact.email}`),
    linkedin: normalizeExternalUrl(`https://${resume.contact.linkedin}`),
    github: normalizeExternalUrl(`https://${resume.contact.github}`),
    portfolio: normalizeExternalUrl(`https://${resume.contact.portfolio}`),
  };

  const handlePrint = () => {
    onNotify?.('Preparing printable A4 resume...', 'INFO');
    window.print();
  };

  const visibility = {
    summary: resume.sectionVisibility?.summary ?? true,
    experience: resume.sectionVisibility?.experience ?? true,
    projects: resume.sectionVisibility?.projects ?? true,
    skills: resume.sectionVisibility?.skills ?? true,
    education: resume.sectionVisibility?.education ?? true,
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-100 dark:bg-[#020617] print:bg-white">
      {previewBanner ? (
        <div className="bg-amber-50 dark:bg-amber-500/15 border-b border-amber-200 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-medium px-4 py-2 text-center print:hidden">
          {previewBanner}
        </div>
      ) : null}
      <div className="sticky top-16 z-30 bg-white/90 dark:bg-slate-950/90 backdrop-blur border-b border-slate-200 dark:border-slate-800 print:hidden">
        <div className="max-w-[820px] mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <div
            role="group"
            aria-label="Resume language"
            className="inline-flex items-center rounded-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-0.5"
          >
            <button
              type="button"
              onClick={() => setViewLanguage('en')}
              aria-pressed={viewLanguage === 'en'}
              className={`px-3.5 py-1 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                viewLanguage === 'en'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setViewLanguage('th')}
              aria-pressed={viewLanguage === 'th'}
              className={`px-3.5 py-1 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                viewLanguage === 'th'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              TH
            </button>
          </div>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <Printer size={14} />
            Print / Save PDF
          </button>
        </div>
      </div>

      <div className="py-6 sm:py-10 px-3 sm:px-4 md:px-6 print:p-0">
        <article
          lang={viewLanguage}
          className={`max-w-[820px] mx-auto bg-white text-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xl p-5 sm:p-8 md:p-12 break-words print:max-w-none print:border-0 print:shadow-none print:rounded-none print:p-0 ${
            viewLanguage === 'th' ? 'font-thai-resume' : ''
          }`}
        >
          <header className="pb-6 mb-7 border-b-2 border-slate-200">
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900">
              {resume.name}
            </h1>
            <p className="text-base font-semibold text-indigo-700 mt-1 mb-4">
              {resume.title}
            </p>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <MapPin size={13} className="text-slate-400" />
                {resume.contact.location}
              </span>
              {contactLinks.email ? (
                <a
                  href={contactLinks.email}
                  className="inline-flex items-center gap-1.5 hover:text-slate-900 underline underline-offset-2 decoration-slate-300"
                >
                  <Mail size={13} className="text-slate-400" />
                  {resume.contact.email}
                </a>
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  <Mail size={13} className="text-slate-400" />
                  {resume.contact.email}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <Phone size={13} className="text-slate-400" />
                {resume.contact.phone}
              </span>
              {contactLinks.linkedin && (
                <a
                  href={contactLinks.linkedin}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1.5 hover:text-slate-900 underline underline-offset-2 decoration-slate-300"
                >
                  <LinkedInIcon size={13} />
                  LinkedIn
                </a>
              )}
              {contactLinks.github && (
                <a
                  href={contactLinks.github}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1.5 hover:text-slate-900 underline underline-offset-2 decoration-slate-300"
                >
                  <GitHubIcon size={13} />
                  GitHub
                </a>
              )}
              {contactLinks.portfolio && (
                <a
                  href={contactLinks.portfolio}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1.5 hover:text-slate-900 underline underline-offset-2 decoration-slate-300"
                >
                  <Globe size={13} className="text-slate-400" />
                  {resume.contact.portfolio}
                </a>
              )}
            </div>
          </header>

          {visibility.summary && (
            <section className="mb-7">
              <h2 className="text-xs font-bold uppercase tracking-widest text-slate-900 border-b border-slate-200 pb-1.5 mb-3">
                {headings.summary}
              </h2>
              <p className="text-[13.5px] leading-relaxed text-slate-700">{resume.summary}</p>
            </section>
          )}

          {visibility.experience && (resume.experience?.length ?? 0) > 0 && (
            <section className="mb-7">
              <h2 className="text-xs font-bold uppercase tracking-widest text-slate-900 border-b border-slate-200 pb-1.5 mb-4">
                {headings.experience}
              </h2>
              <div className="space-y-5">
                {resume.experience?.map((exp) => (
                  <div key={exp.id} className="break-inside-avoid">
                    <div className="flex flex-wrap justify-between items-baseline gap-2">
                      <h3 className="text-[15px] font-bold text-slate-900">{exp.role}</h3>
                      <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">
                        {exp.period}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-indigo-700 mb-2">{exp.company}</p>
                    <ul className="list-disc list-outside ml-5 space-y-1.5 text-[13.5px] text-slate-700 leading-relaxed">
                      {exp.description.map((item) => (
                        <li key={`${exp.id}-${item}`}>{item}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}

          {visibility.projects && (
            <section className="mb-7">
              <h2 className="text-xs font-bold uppercase tracking-widest text-slate-900 border-b border-slate-200 pb-1.5 mb-4">
                {headings.projects}
              </h2>
              <div className="space-y-4">
                {resume.keyProjects.map((project) => {
                  const safeUrl = project.repoUrl ? normalizeExternalUrl(project.repoUrl) : null;
                  return (
                    <div key={project.id} className="break-inside-avoid">
                      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
                        <h3 className="text-[14.5px] font-bold text-slate-900">
                          {safeUrl ? (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noreferrer noopener"
                              className="hover:text-indigo-700 underline underline-offset-2 decoration-slate-300"
                            >
                              {project.title}
                            </a>
                          ) : (
                            project.title
                          )}
                        </h3>
                        <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                          {formatTimeline(project.timeline)}
                        </span>
                      </div>
                      <ul className="list-disc list-outside ml-5 space-y-1 text-[13.5px] text-slate-700 leading-relaxed">
                        {project.description.map((item) => (
                          <li key={item}>{renderProjectDescription(item)}</li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {visibility.skills && (
            <section className="mb-7">
              <h2 className="text-xs font-bold uppercase tracking-widest text-slate-900 border-b border-slate-200 pb-1.5 mb-3">
                {headings.skills}
              </h2>
              <div className="space-y-2 text-[13.5px] leading-relaxed">
                {resume.skillGroups.map((group) => (
                  <div key={group.id} className="break-inside-avoid">
                    <span className="font-bold text-slate-900 mr-2">{group.title}:</span>
                    <span className="text-slate-700">{group.items.join(', ')}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {visibility.education && (
            <section>
              <h2 className="text-xs font-bold uppercase tracking-widest text-slate-900 border-b border-slate-200 pb-1.5 mb-3">
                {headings.education}
              </h2>
              <div className="space-y-4">
                {resume.education.map((edu) => (
                  <div key={edu.id} className="break-inside-avoid">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-[14.5px] font-bold text-slate-900">{edu.degree}</h3>
                      <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">
                        {edu.year}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-indigo-700 mb-1">{edu.institution}</p>
                    <ul className="list-disc list-outside ml-5 space-y-1 text-[13.5px] text-slate-700 leading-relaxed">
                      {edu.details.map((detail) => (
                        <li key={detail}>{detail}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}
        </article>
      </div>
    </div>
  );
}
