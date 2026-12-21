import type { InternshipResumeData } from "@/app/data/resume";
import type { ResumeBundle } from "./schema";

export interface FieldDiffItem {
  section: "summary" | "basics" | "experience" | "projects" | "skills" | "education";
  status: "added" | "removed" | "modified";
  key: string;
  before?: string;
  after?: string;
}

export function diffResumeData(
  base: InternshipResumeData,
  target: InternshipResumeData,
): FieldDiffItem[] {
  const diffs: FieldDiffItem[] = [];

  if (base.name !== target.name) {
    diffs.push({ section: "basics", status: "modified", key: "name", before: base.name, after: target.name });
  }
  if (base.title !== target.title) {
    diffs.push({ section: "basics", status: "modified", key: "title", before: base.title, after: target.title });
  }
  if (base.contact.email !== target.contact.email) {
    diffs.push({
      section: "basics",
      status: "modified",
      key: "contact.email",
      before: base.contact.email,
      after: target.contact.email,
    });
  }
  if (base.contact.portfolio !== target.contact.portfolio) {
    diffs.push({
      section: "basics",
      status: "modified",
      key: "contact.portfolio",
      before: base.contact.portfolio,
      after: target.contact.portfolio,
    });
  }
  if (base.summary !== target.summary) {
    diffs.push({
      section: "summary",
      status: "modified",
      key: "summary",
      before: base.summary,
      after: target.summary,
    });
  }

  diffById(
    "experience",
    base.experience ?? [],
    target.experience ?? [],
    (item) => `${item.role} @ ${item.company} (${item.period})`,
    diffs,
  );
  diffById(
    "projects",
    base.keyProjects,
    target.keyProjects,
    (item) => `${item.title} [${item.timeline?.start ?? "n/a"}]`,
    diffs,
  );
  diffById(
    "skills",
    base.skillGroups,
    target.skillGroups,
    (item) => `${item.title}: ${item.items.join(", ")}`,
    diffs,
  );
  diffById(
    "education",
    base.education,
    target.education,
    (item) => `${item.degree} - ${item.institution} (${item.year})`,
    diffs,
  );

  return diffs;
}

function diffById<T extends { id: string }>(
  section: FieldDiffItem["section"],
  baseList: T[],
  targetList: T[],
  format: (item: T) => string,
  out: FieldDiffItem[],
): void {
  const baseMap = new Map(baseList.map((item) => [item.id, item]));
  const targetMap = new Map(targetList.map((item) => [item.id, item]));

  for (const [id, item] of baseMap) {
    const next = targetMap.get(id);
    if (!next) {
      out.push({ section, status: "removed", key: id, before: format(item) });
    } else if (JSON.stringify(item) !== JSON.stringify(next)) {
      out.push({ section, status: "modified", key: id, before: format(item), after: format(next) });
    }
  }

  for (const [id, item] of targetMap) {
    if (!baseMap.has(id)) {
      out.push({ section, status: "added", key: id, after: format(item) });
    }
  }
}

export function diffResumeBundles(
  base: ResumeBundle,
  target: ResumeBundle,
): { en: FieldDiffItem[]; th: FieldDiffItem[] } {
  return {
    en: diffResumeData(base.en, target.en),
    th: diffResumeData(base.th, target.th),
  };
}
