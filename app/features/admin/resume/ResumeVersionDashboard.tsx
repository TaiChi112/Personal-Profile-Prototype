"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Download, ExternalLink, GitCompare, History, Rocket, Save, Trash2, Upload } from "lucide-react";
import { ResumeSection } from "@/app/features/sections/ResumeSection";
import { diffResumeBundles } from "@/lib/resume/diff";
import {
  ResumeBundleSchema,
  type ResumeBundle,
  type ResumeVersionRecord,
  type ResumeVersionSummary,
} from "@/lib/resume/schema";
import { ResumeDiffView } from "./ResumeDiffView";
import { ResumeEditorForm } from "./ResumeEditorForm";

interface ResumeVersionDashboardProps {
  initialVersions: ResumeVersionSummary[];
  initialBundle: ResumeBundle;
  initialRecords: Record<string, ResumeVersionRecord>;
}

type ActiveTab = "edit" | "preview" | "diff" | "json";

export function ResumeVersionDashboard({
  initialVersions,
  initialBundle,
  initialRecords,
}: ResumeVersionDashboardProps) {
  const [versions, setVersions] = useState<ResumeVersionSummary[]>(initialVersions);
  const [records, setRecords] = useState<Record<string, ResumeVersionRecord>>(initialRecords);
  const [editorBundle, setEditorBundle] = useState<ResumeBundle>(initialBundle);
  const [editorLang, setEditorLang] = useState<"en" | "th">("en");
  const [activeTab, setActiveTab] = useState<ActiveTab>("edit");
  const [rawJson, setRawJson] = useState<string>(() => JSON.stringify(initialBundle, null, 2));
  const [track, setTrack] = useState("default");
  const [label, setLabel] = useState("");
  const [changeNote, setChangeNote] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [diffBaseId, setDiffBaseId] = useState<string>(
    initialVersions[1]?.id ?? initialVersions[0]?.id ?? "",
  );
  const [diffTargetId, setDiffTargetId] = useState<string>(initialVersions[0]?.id ?? "");

  const diffResult = useMemo(() => {
    const base = records[diffBaseId]?.data;
    const target = records[diffTargetId]?.data;
    if (!base || !target) return null;
    return {
      baseLabel: `v${records[diffBaseId].versionNumber} (${records[diffBaseId].track})`,
      targetLabel: `v${records[diffTargetId].versionNumber} (${records[diffTargetId].track})`,
      diffs: diffResumeBundles(base, target),
    };
  }, [diffBaseId, diffTargetId, records]);

  async function refreshVersions() {
    const res = await fetch("/api/admin/resume/versions", { cache: "no-store" });
    if (!res.ok) throw new Error("Failed to refresh version list");
    const json = (await res.json()) as { versions: ResumeVersionSummary[] };
    setVersions(json.versions);
  }

  async function ensureRecord(id: string): Promise<ResumeVersionRecord | null> {
    if (records[id]) return records[id];
    const res = await fetch(`/api/admin/resume/versions/${id}`, { cache: "no-store" });
    if (!res.ok) return null;
    const json = (await res.json()) as { version: ResumeVersionRecord };
    setRecords((prev) => ({ ...prev, [id]: json.version }));
    return json.version;
  }

  async function handleLoadVersion(id: string) {
    setErrorMessage(null);
    const rec = await ensureRecord(id);
    if (!rec) {
      setErrorMessage("Could not load selected version.");
      return;
    }
    setEditorBundle(rec.data);
    setRawJson(JSON.stringify(rec.data, null, 2));
    setTrack(rec.track);
    setStatusMessage(`Loaded v${rec.versionNumber} (${rec.label}) into editor.`);
  }

  async function handlePublish(id: string) {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch(`/api/admin/resume/versions/${id}/publish`, { method: "POST" });
      if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        throw new Error(body.error ?? "Publish failed");
      }
      await refreshVersions();
      setStatusMessage("Published version is now live on /resume.");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Publish failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: string) {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch(`/api/admin/resume/versions/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        throw new Error(body.error ?? "Delete failed");
      }
      await refreshVersions();
      setStatusMessage("Version deleted.");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleSave(publishNow: boolean) {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const parsed = ResumeBundleSchema.safeParse(editorBundle);
      if (!parsed.success) {
        throw new Error("Editor content failed schema validation.");
      }
      const res = await fetch("/api/admin/resume/versions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          track: track.trim() || "default",
          label: label.trim() || `Snapshot (${new Date().toISOString().slice(0, 10)})`,
          changeNote: changeNote.trim(),
          data: parsed.data,
          publishNow,
        }),
      });
      if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        throw new Error(body.error ?? "Save failed");
      }
      const json = (await res.json()) as { version: ResumeVersionRecord };
      setRecords((prev) => ({ ...prev, [json.version.id]: json.version }));
      setLabel("");
      setChangeNote("");
      await refreshVersions();
      setStatusMessage(
        publishNow
          ? `Saved & published v${json.version.versionNumber} live.`
          : `Saved draft version v${json.version.versionNumber}.`,
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleSeedHistory() {
    setBusy(true);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/admin/resume/seed", { method: "POST" });
      if (!res.ok) throw new Error("Seed failed");
      await refreshVersions();
      setStatusMessage("Seeded initial resume version history.");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Seed failed");
    } finally {
      setBusy(false);
    }
  }

  function handleExportJson() {
    const blob = new Blob([JSON.stringify(editorBundle, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `resume-bundle-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleImportJson(file: File | null) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = ResumeBundleSchema.safeParse(JSON.parse(String(reader.result)));
        if (!parsed.success) {
          setErrorMessage("Imported JSON does not match ResumeBundle schema.");
          return;
        }
        setEditorBundle(parsed.data);
        setRawJson(JSON.stringify(parsed.data, null, 2));
        setStatusMessage("Imported JSON into editor (unsaved).");
        setErrorMessage(null);
      } catch {
        setErrorMessage("Invalid JSON file.");
      }
    };
    reader.readAsText(file);
  }

  return (
    <div className="min-h-screen bg-[#020617] text-slate-100 pb-24">
      <header className="border-b border-slate-800 bg-slate-950/90 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-widest text-indigo-400">
            Owner Studio
          </p>
          <h1 className="text-xl font-bold tracking-tight">
            Resume Version History & CRUD
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/admin"
            className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300 hover:bg-slate-800"
          >
            Admin Hub
          </Link>
          <Link
            href="/resume"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white"
          >
            Live /resume <ExternalLink size={12} />
          </Link>
        </div>
      </header>

      <div className="max-w-[1440px] mx-auto px-4 md:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <aside className="lg:col-span-4 space-y-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <History size={14} className="text-indigo-400" />
                Timeline ({versions.length})
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="p-1.5 rounded border border-slate-700 text-slate-300 hover:bg-slate-800 cursor-pointer"
                  title="Export JSON"
                >
                  <Download size={13} />
                </button>
                <label
                  className="p-1.5 rounded border border-slate-700 text-slate-300 hover:bg-slate-800 cursor-pointer"
                  title="Import JSON"
                >
                  <Upload size={13} />
                  <input
                    type="file"
                    accept="application/json"
                    className="hidden"
                    onChange={(e) => handleImportJson(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>
            </div>

            {versions.length === 0 ? (
              <div className="text-xs text-slate-400 py-6 text-center space-y-3">
                <p>No versions in database yet.</p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSeedHistory}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium cursor-pointer"
                >
                  Seed History (v1 + v2)
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[68vh] overflow-y-auto pr-1">
                {versions.map((v) => (
                  <div
                    key={v.id}
                    className={`rounded-lg border p-3 space-y-2 text-xs ${
                      v.isPublished
                        ? "border-emerald-500/40 bg-emerald-950/15"
                        : "border-slate-800 bg-slate-950/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-slate-100">
                        v{v.versionNumber}
                        {v.isPublished ? (
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px]">
                            LIVE
                          </span>
                        ) : null}
                      </span>
                      <span className="px-1.5 py-0.5 rounded border border-slate-700 text-[10px] text-slate-300">
                        {v.track}
                      </span>
                    </div>
                    <p className="font-medium text-slate-200">{v.label}</p>
                    {v.changeNote ? (
                      <p className="text-slate-400 text-[11px]">{v.changeNote}</p>
                    ) : null}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => handleLoadVersion(v.id)}
                        className="px-2 py-1 rounded border border-slate-700 text-[11px] hover:bg-slate-800 cursor-pointer"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void ensureRecord(v.id);
                          setDiffTargetId(v.id);
                          setActiveTab("diff");
                        }}
                        className="px-2 py-1 rounded border border-slate-700 text-[11px] hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <GitCompare size={11} /> Diff
                      </button>
                      <Link
                        href={`/resume?versionId=${v.id}`}
                        className="px-2 py-1 rounded border border-slate-700 text-[11px] hover:bg-slate-800"
                      >
                        Preview A4
                      </Link>
                      {!v.isPublished ? (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handlePublish(v.id)}
                            className="px-2 py-1 rounded bg-emerald-600/80 hover:bg-emerald-500 text-white text-[11px] cursor-pointer"
                          >
                            Publish Live
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDelete(v.id)}
                            className="p-1 rounded border border-rose-800/60 text-rose-400 hover:bg-rose-950/50 cursor-pointer"
                            title="Delete version"
                          >
                            <Trash2 size={12} />
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>

        <main className="lg:col-span-8 space-y-4">
          {statusMessage ? (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-4 py-2 text-xs text-emerald-200">
              {statusMessage}
            </div>
          ) : null}
          {errorMessage ? (
            <div className="rounded-lg border border-rose-500/30 bg-rose-950/30 px-4 py-2 text-xs text-rose-200">
              {errorMessage}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["edit", "Edit Content"],
                  ["preview", "Live A4 Preview"],
                  ["diff", "Version Diff"],
                  ["json", "Raw JSON"],
                ] as const
              ).map(([tab, text]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    if (tab === "json") setRawJson(JSON.stringify(editorBundle, null, 2));
                    setActiveTab(tab);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    activeTab === tab
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  {text}
                </button>
              ))}
            </div>

            {activeTab === "edit" ? (
              <div className="inline-flex rounded-full border border-slate-700 bg-slate-950 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setEditorLang("en")}
                  className={`px-3 py-1 rounded-full cursor-pointer ${
                    editorLang === "en" ? "bg-indigo-600 text-white" : "text-slate-400"
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setEditorLang("th")}
                  className={`px-3 py-1 rounded-full cursor-pointer ${
                    editorLang === "th" ? "bg-indigo-600 text-white" : "text-slate-400"
                  }`}
                >
                  TH
                </button>
              </div>
            ) : null}
          </div>

          {activeTab === "edit" ? (
            <ResumeEditorForm
              data={editorBundle[editorLang]}
              onChange={(next) =>
                setEditorBundle((prev) => ({ ...prev, [editorLang]: next }))
              }
            />
          ) : null}

          {activeTab === "preview" ? (
            <div className="rounded-xl border border-slate-800 overflow-hidden">
              <ResumeSection
                initialBundle={editorBundle}
                previewBanner="Live Unsaved Editor Preview"
              />
            </div>
          ) : null}

          {activeTab === "diff" ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <select
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                  value={diffBaseId}
                  onChange={(e) => {
                    setDiffBaseId(e.target.value);
                    void ensureRecord(e.target.value);
                  }}
                >
                  {versions.map((v) => (
                    <option key={v.id} value={v.id}>
                      Base: v{v.versionNumber} - {v.label}
                    </option>
                  ))}
                </select>
                <select
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                  value={diffTargetId}
                  onChange={(e) => {
                    setDiffTargetId(e.target.value);
                    void ensureRecord(e.target.value);
                  }}
                >
                  {versions.map((v) => (
                    <option key={v.id} value={v.id}>
                      Target: v{v.versionNumber} - {v.label}
                    </option>
                  ))}
                </select>
              </div>
              {diffResult ? (
                <ResumeDiffView
                  diffs={diffResult.diffs}
                  baseLabel={diffResult.baseLabel}
                  targetLabel={diffResult.targetLabel}
                />
              ) : (
                <p className="text-xs text-slate-400">Select two versions to compare.</p>
              )}
            </div>
          ) : null}

          {activeTab === "json" ? (
            <div className="space-y-3">
              <textarea
                className="w-full min-h-[420px] rounded-xl border border-slate-700 bg-slate-950 p-4 font-mono text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
                value={rawJson}
                onChange={(e) => {
                  const val = e.target.value;
                  setRawJson(val);
                  try {
                    const parsed = ResumeBundleSchema.safeParse(JSON.parse(val));
                    if (parsed.success) {
                      setEditorBundle(parsed.data);
                      setErrorMessage(null);
                    } else {
                      setErrorMessage("JSON schema validation error.");
                    }
                  } catch {
                    setErrorMessage("Invalid JSON syntax.");
                  }
                }}
              />
            </div>
          ) : null}
        </main>
      </div>

      <div className="fixed bottom-0 inset-x-0 z-40 border-t border-slate-800 bg-slate-950/95 backdrop-blur px-4 py-3">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center gap-2.5">
          <input
            className="w-36 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100"
            value={track}
            onChange={(e) => setTrack(e.target.value)}
            placeholder="track"
          />
          <input
            className="flex-1 min-w-[180px] rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Version label (e.g. v3 - AI Orchestrator Track)"
          />
          <input
            className="flex-1 min-w-[180px] rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100"
            value={changeNote}
            onChange={(e) => setChangeNote(e.target.value)}
            placeholder="Change note"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => handleSave(false)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white cursor-pointer"
          >
            <Save size={13} /> Save New Version
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleSave(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
          >
            <Rocket size={13} /> Save & Publish Live
          </button>
        </div>
      </div>
    </div>
  );
}
