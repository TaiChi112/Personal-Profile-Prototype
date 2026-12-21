"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { InternshipResumeData } from "@/app/data/resume";

interface ResumeEditorFormProps {
  data: InternshipResumeData;
  onChange: (next: InternshipResumeData) => void;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none";
const CARD_CLASS = "rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3";

function moveItem<T>(list: T[], index: number, delta: number): T[] {
  const next = [...list];
  const target = index + delta;
  if (target < 0 || target >= next.length) return next;
  const tmp = next[index];
  next[index] = next[target];
  next[target] = tmp;
  return next;
}

export function ResumeEditorForm({ data, onChange }: ResumeEditorFormProps) {
  const experience = data.experience ?? [];
  const visibility = data.sectionVisibility ?? {
    summary: true,
    experience: true,
    education: true,
    projects: true,
    skills: true,
    additionalInformation: true,
  };

  return (
    <div className="space-y-6">
      <section className={CARD_CLASS}>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
          Basics & Contact
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <input
            className={INPUT_CLASS}
            value={data.name}
            onChange={(e) => onChange({ ...data, name: e.target.value })}
            placeholder="Full Name"
          />
          <input
            className={INPUT_CLASS}
            value={data.title}
            onChange={(e) => onChange({ ...data, title: e.target.value })}
            placeholder="Headline Title"
          />
          <input
            className={INPUT_CLASS}
            value={data.contact.email}
            onChange={(e) => onChange({ ...data, contact: { ...data.contact, email: e.target.value } })}
            placeholder="Email"
          />
          <input
            className={INPUT_CLASS}
            value={data.contact.phone}
            onChange={(e) => onChange({ ...data, contact: { ...data.contact, phone: e.target.value } })}
            placeholder="Phone"
          />
          <input
            className={INPUT_CLASS}
            value={data.contact.location}
            onChange={(e) => onChange({ ...data, contact: { ...data.contact, location: e.target.value } })}
            placeholder="Location"
          />
          <input
            className={INPUT_CLASS}
            value={data.contact.portfolio}
            onChange={(e) => onChange({ ...data, contact: { ...data.contact, portfolio: e.target.value } })}
            placeholder="Portfolio Domain"
          />
          <input
            className={INPUT_CLASS}
            value={data.contact.github}
            onChange={(e) => onChange({ ...data, contact: { ...data.contact, github: e.target.value } })}
            placeholder="GitHub"
          />
          <input
            className={INPUT_CLASS}
            value={data.contact.linkedin}
            onChange={(e) => onChange({ ...data, contact: { ...data.contact, linkedin: e.target.value } })}
            placeholder="LinkedIn"
          />
        </div>
      </section>

      <section className={CARD_CLASS}>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
          Summary & Section Visibility
        </h3>
        <textarea
          className={`${INPUT_CLASS} min-h-[88px]`}
          value={data.summary}
          onChange={(e) => onChange({ ...data, summary: e.target.value })}
          placeholder="Professional summary"
        />
        <div className="flex flex-wrap gap-3 text-xs text-slate-300">
          {(["summary", "experience", "projects", "skills", "education", "additionalInformation"] as const).map(
            (key) => (
              <label key={key} className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={visibility[key] ?? true}
                  onChange={(e) =>
                    onChange({
                      ...data,
                      sectionVisibility: { ...visibility, [key]: e.target.checked },
                    })
                  }
                />
                <span className="capitalize">{key}</span>
              </label>
            ),
          )}
        </div>
      </section>

      <section className={CARD_CLASS}>
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
            Experience ({experience.length})
          </h3>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...data,
                experience: [
                  ...experience,
                  {
                    id: `exp-${Date.now()}`,
                    role: "Software Engineer",
                    company: "Company",
                    period: "2026",
                    description: [""],
                  },
                ],
              })
            }
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            <Plus size={12} /> Add
          </button>
        </div>
        {experience.map((item, idx) => (
          <div key={item.id} className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono text-slate-400">{item.id}</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onChange({ ...data, experience: moveItem(experience, idx, -1) })}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Move up"
                >
                  <ArrowUp size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ ...data, experience: moveItem(experience, idx, 1) })}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Move down"
                >
                  <ArrowDown size={13} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...data, experience: experience.filter((_, i) => i !== idx) })
                  }
                  className="p-1 text-rose-400 hover:text-rose-300 cursor-pointer"
                  aria-label="Remove experience"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <input
                className={INPUT_CLASS}
                value={item.role}
                onChange={(e) => {
                  const next = [...experience];
                  next[idx] = { ...item, role: e.target.value };
                  onChange({ ...data, experience: next });
                }}
                placeholder="Role"
              />
              <input
                className={INPUT_CLASS}
                value={item.company}
                onChange={(e) => {
                  const next = [...experience];
                  next[idx] = { ...item, company: e.target.value };
                  onChange({ ...data, experience: next });
                }}
                placeholder="Company"
              />
              <input
                className={INPUT_CLASS}
                value={item.period}
                onChange={(e) => {
                  const next = [...experience];
                  next[idx] = { ...item, period: e.target.value };
                  onChange({ ...data, experience: next });
                }}
                placeholder="Period"
              />
            </div>
            <textarea
              className={`${INPUT_CLASS} min-h-[64px]`}
              value={item.description.join("\n")}
              onChange={(e) => {
                const next = [...experience];
                next[idx] = {
                  ...item,
                  description: e.target.value.split("\n").filter((line) => line.length > 0),
                };
                onChange({ ...data, experience: next });
              }}
              placeholder="One bullet per line"
            />
          </div>
        ))}
      </section>

      <section className={CARD_CLASS}>
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
            Selected Systems / Projects ({data.keyProjects.length})
          </h3>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...data,
                keyProjects: [
                  ...data.keyProjects,
                  {
                    id: `proj-${Date.now()}`,
                    title: "New System",
                    description: [""],
                    timeline: { start: "2026-12", status: "present" },
                  },
                ],
              })
            }
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            <Plus size={12} /> Add
          </button>
        </div>
        {data.keyProjects.map((proj, idx) => (
          <div key={proj.id} className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono text-slate-400">{proj.id}</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onChange({ ...data, keyProjects: moveItem(data.keyProjects, idx, -1) })}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Move up"
                >
                  <ArrowUp size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ ...data, keyProjects: moveItem(data.keyProjects, idx, 1) })}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Move down"
                >
                  <ArrowDown size={13} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...data, keyProjects: data.keyProjects.filter((_, i) => i !== idx) })
                  }
                  className="p-1 text-rose-400 hover:text-rose-300 cursor-pointer"
                  aria-label="Remove project"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <input
                className={INPUT_CLASS}
                value={proj.title}
                onChange={(e) => {
                  const next = [...data.keyProjects];
                  next[idx] = { ...proj, title: e.target.value };
                  onChange({ ...data, keyProjects: next });
                }}
                placeholder="Project Title"
              />
              <input
                className={INPUT_CLASS}
                value={proj.repoUrl ?? ""}
                onChange={(e) => {
                  const next = [...data.keyProjects];
                  next[idx] = { ...proj, repoUrl: e.target.value || undefined };
                  onChange({ ...data, keyProjects: next });
                }}
                placeholder="Repo / Live URL (optional)"
              />
            </div>
            <textarea
              className={`${INPUT_CLASS} min-h-[64px]`}
              value={proj.description.join("\n")}
              onChange={(e) => {
                const next = [...data.keyProjects];
                next[idx] = {
                  ...proj,
                  description: e.target.value.split("\n").filter((line) => line.length > 0),
                };
                onChange({ ...data, keyProjects: next });
              }}
              placeholder="One bullet per line"
            />
          </div>
        ))}
      </section>

      <section className={CARD_CLASS}>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
          Technical Skills ({data.skillGroups.length})
        </h3>
        {data.skillGroups.map((group, idx) => (
          <div key={group.id} className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <input
              className={INPUT_CLASS}
              value={group.title}
              onChange={(e) => {
                const next = [...data.skillGroups];
                next[idx] = { ...group, title: e.target.value };
                onChange({ ...data, skillGroups: next });
              }}
              placeholder="Category"
            />
            <input
              className={`${INPUT_CLASS} md:col-span-2`}
              value={group.items.join(", ")}
              onChange={(e) => {
                const next = [...data.skillGroups];
                next[idx] = {
                  ...group,
                  items: e.target.value
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                };
                onChange({ ...data, skillGroups: next });
              }}
              placeholder="Comma-separated skills"
            />
          </div>
        ))}
      </section>

      <section className={CARD_CLASS}>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
          Education ({data.education.length})
        </h3>
        {data.education.map((edu, idx) => (
          <div key={edu.id} className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <input
              className={INPUT_CLASS}
              value={edu.degree}
              onChange={(e) => {
                const next = [...data.education];
                next[idx] = { ...edu, degree: e.target.value };
                onChange({ ...data, education: next });
              }}
              placeholder="Degree"
            />
            <input
              className={INPUT_CLASS}
              value={edu.institution}
              onChange={(e) => {
                const next = [...data.education];
                next[idx] = { ...edu, institution: e.target.value };
                onChange({ ...data, education: next });
              }}
              placeholder="Institution"
            />
            <input
              className={INPUT_CLASS}
              value={edu.year}
              onChange={(e) => {
                const next = [...data.education];
                next[idx] = { ...edu, year: e.target.value };
                onChange({ ...data, education: next });
              }}
              placeholder="Year"
            />
          </div>
        ))}
      </section>
    </div>
  );
}
