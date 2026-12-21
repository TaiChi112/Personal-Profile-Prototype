"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  X,
} from "lucide-react";
import {
  VAULT_PRIORITIES,
  VAULT_STAGES,
  VAULT_VISIBILITIES,
  type VaultItemDTO,
  type VaultPriority,
  type VaultStage,
  type VaultVisibility,
} from "@/lib/vault/schema";

interface VaultDashboardProps {
  initialItems: VaultItemDTO[];
}

type FilterPill = "ALL" | "PRIVATE" | "PROTECTED" | "PUBLIC" | "HIGH" | "PROTOTYPE" | "MVP";

const FILTER_PILLS: FilterPill[] = ["ALL", "PRIVATE", "PROTECTED", "PUBLIC", "HIGH", "PROTOTYPE", "MVP"];

const VISIBILITY_BADGE: Record<VaultVisibility, string> = {
  PRIVATE: "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  PROTECTED: "bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
  PUBLIC: "bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
};

const PRIORITY_BADGE: Record<VaultPriority, string> = {
  HIGH: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  MEDIUM: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
  LOW: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
};

function VisibilityIcon({ visibility }: { visibility: VaultVisibility }) {
  if (visibility === "PUBLIC") return <Globe className="w-3.5 h-3.5" />;
  if (visibility === "PROTECTED") return <Shield className="w-3.5 h-3.5" />;
  return <Lock className="w-3.5 h-3.5" />;
}

export function VaultDashboard({ initialItems }: VaultDashboardProps) {
  const [items, setItems] = useState<VaultItemDTO[]>(initialItems);
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterPill>("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Quick-create state
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState("Blue Ocean");
  const [newSummary, setNewSummary] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [newStage, setNewStage] = useState<VaultStage>("IDEA");
  const [newPriority, setNewPriority] = useState<VaultPriority>("HIGH");
  const [newVisibility, setNewVisibility] = useState<VaultVisibility>("PRIVATE");
  const [newPasscode, setNewPasscode] = useState("");
  const [newTags, setNewTags] = useState("");

  // Edit drawer state
  const selected = useMemo(
    () => items.find((item) => item.id === selectedId) ?? null,
    [items, selectedId],
  );
  const [editTitle, setEditTitle] = useState("");
  const [editSummary, setEditSummary] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editStage, setEditStage] = useState<VaultStage>("IDEA");
  const [editPriority, setEditPriority] = useState<VaultPriority>("MEDIUM");
  const [editVisibility, setEditVisibility] = useState<VaultVisibility>("PRIVATE");
  const [editPasscode, setEditPasscode] = useState("");
  const [editTags, setEditTags] = useState("");
  const [editLiveUrl, setEditLiveUrl] = useState("");

  function openItem(item: VaultItemDTO) {
    setSelectedId(item.id);
    setEditTitle(item.title);
    setEditSummary(item.summary);
    setEditNotes(item.notesMarkdown);
    setEditCategory(item.category);
    setEditStage(item.stage);
    setEditPriority(item.priority);
    setEditVisibility(item.visibility);
    setEditPasscode("");
    setEditTags(item.tags.join(", "));
    setEditLiveUrl(item.liveUrl ?? "");
    setNotice(null);
  }

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (activeFilter === "PRIVATE" && item.visibility !== "PRIVATE") return false;
      if (activeFilter === "PROTECTED" && item.visibility !== "PROTECTED") return false;
      if (activeFilter === "PUBLIC" && item.visibility !== "PUBLIC") return false;
      if (activeFilter === "HIGH" && item.priority !== "HIGH") return false;
      if (activeFilter === "PROTOTYPE" && item.stage !== "PROTOTYPE") return false;
      if (activeFilter === "MVP" && item.stage !== "MVP") return false;

      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.slug.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [items, search, activeFilter]);

  const counts = useMemo(
    () => ({
      total: items.length,
      private: items.filter((i) => i.visibility === "PRIVATE").length,
      protected: items.filter((i) => i.visibility === "PROTECTED").length,
      public: items.filter((i) => i.visibility === "PUBLIC").length,
    }),
    [items],
  );

  async function handleCopyCheckout(item: VaultItemDTO) {
    if (!item.archivePath) return;
    const tag = item.archiveTag || "archive-micro-apps-v1";
    const cmd = `git checkout ${tag} -- "${item.archivePath}"`;
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 2000);
    } catch {
      setNotice({ type: "err", text: "Clipboard copy failed." });
    }
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const tags = newTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const res = await fetch("/api/admin/vault", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle,
          category: newCategory,
          summary: newSummary,
          notesMarkdown: newNotes,
          stage: newStage,
          priority: newPriority,
          visibility: newVisibility,
          passcode: newVisibility === "PROTECTED" && newPasscode.trim() ? newPasscode.trim() : undefined,
          tags,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { item?: VaultItemDTO; error?: string };
      if (!res.ok || !data.item) {
        setNotice({ type: "err", text: data.error ?? "Failed to create idea." });
        return;
      }
      setItems((prev) => [data.item as VaultItemDTO, ...prev]);
      setCreateOpen(false);
      setNewTitle("");
      setNewSummary("");
      setNewNotes("");
      setNewPasscode("");
      setNewTags("");
      setNotice({ type: "ok", text: `Created "${data.item.title}".` });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true);
    setNotice(null);
    try {
      const tags = editTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const res = await fetch(`/api/admin/vault/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle,
          summary: editSummary,
          notesMarkdown: editNotes,
          category: editCategory,
          stage: editStage,
          priority: editPriority,
          visibility: editVisibility,
          passcode: editPasscode.trim() ? editPasscode.trim() : undefined,
          liveUrl: editLiveUrl.trim() || null,
          tags,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { item?: VaultItemDTO; error?: string };
      if (!res.ok || !data.item) {
        setNotice({ type: "err", text: data.error ?? "Failed to save changes." });
        return;
      }
      setItems((prev) => prev.map((it) => (it.id === data.item?.id ? (data.item as VaultItemDTO) : it)));
      setEditPasscode("");
      setNotice({ type: "ok", text: "Saved changes." });
    } finally {
      setBusy(false);
    }
  }

  async function handleClearPasscode() {
    if (!selected) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/vault/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clearPasscode: true }),
      });
      const data = (await res.json().catch(() => ({}))) as { item?: VaultItemDTO; error?: string };
      if (!res.ok || !data.item) {
        setNotice({ type: "err", text: data.error ?? "Failed to clear passcode." });
        return;
      }
      setItems((prev) => prev.map((it) => (it.id === data.item?.id ? (data.item as VaultItemDTO) : it)));
      setNotice({ type: "ok", text: "Passcode cleared." });
    } finally {
      setBusy(false);
    }
  }

  async function handleSyncArchived() {
    setSyncing(true);
    setNotice(null);
    try {
      const seedRes = await fetch("/api/admin/vault/seed", { method: "POST" });
      const seedData = (await seedRes.json()) as {
        ok?: boolean;
        inserted?: number;
        skipped?: number;
        total?: number;
        error?: string;
      };
      if (!seedRes.ok) {
        setNotice({ type: "err", text: seedData.error ?? "Failed to sync archived prototypes." });
        return;
      }

      const listRes = await fetch("/api/admin/vault", { method: "GET" });
      if (listRes.ok) {
        const listData = (await listRes.json()) as { items?: VaultItemDTO[] };
        if (Array.isArray(listData.items)) {
          setItems(listData.items);
        }
      }

      setNotice({
        type: "ok",
        text: `Synced: ${seedData.inserted ?? 0} inserted, ${seedData.skipped ?? 0} skipped, ${seedData.total ?? 0} total.`,
      });
    } catch {
      setNotice({ type: "err", text: "Network error while syncing archived prototypes." });
    } finally {
      setSyncing(false);
    }
  }

  async function handleDelete() {
    if (!selected) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/vault/${selected.id}`, { method: "DELETE" });
      if (!res.ok) {
        setNotice({ type: "err", text: "Failed to delete item." });
        return;
      }
      setItems((prev) => prev.filter((it) => it.id !== selected.id));
      setSelectedId(null);
      setNotice({ type: "ok", text: "Deleted vault item." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-4 py-8">
      <div className="max-w-7xl mx-auto">
        <header className="flex flex-wrap items-center justify-between gap-4 mb-6 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-indigo-600 dark:text-indigo-400 mb-1">
              Admin Vault
            </p>
            <h1 className="text-3xl font-bold">Idea & Prototype Vault</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              {counts.total} total items ({counts.private} private, {counts.protected} protected, {counts.public} public)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/admin"
              className="px-3.5 py-2 rounded-lg text-sm border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Admin Hub
            </Link>
            <button
              type="button"
              onClick={handleSyncArchived}
              disabled={syncing || busy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 bg-indigo-50/70 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Syncing..." : "Sync 62 Archived Prototypes"}
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New Idea
            </button>
          </div>
        </header>

        {notice && (
          <div
            className={`mb-4 px-4 py-2.5 rounded-lg text-sm border ${
              notice.type === "ok"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-200"
                : "bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/50 dark:border-rose-800 dark:text-rose-200"
            }`}
          >
            {notice.text}
          </div>
        )}

        <div className="flex flex-col md:flex-row gap-3 mb-6">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, slug, category, tag..."
              className="w-full pl-9 pr-3 py-2 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FILTER_PILLS.map((pill) => (
              <button
                key={pill}
                type="button"
                onClick={() => setActiveFilter(pill)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  activeFilter === pill
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                {pill}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between hover:border-indigo-400 dark:hover:border-indigo-500/70 transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${VISIBILITY_BADGE[item.visibility]}`}
                  >
                    <VisibilityIcon visibility={item.visibility} />
                    {item.visibility}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${PRIORITY_BADGE[item.priority]}`}>
                    {item.priority}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => openItem(item)}
                  className="text-left w-full cursor-pointer"
                >
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
                    {item.title}
                  </h2>
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">{item.slug}</p>
                  {item.summary && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 line-clamp-2 leading-relaxed">
                      {item.summary}
                    </p>
                  )}
                </button>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400 truncate">
                  {item.stage} / {item.category}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  {item.archivePath && (
                    <button
                      type="button"
                      onClick={() => handleCopyCheckout(item)}
                      title="Copy git checkout command"
                      className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      {copiedId === item.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  )}
                  {item.repoUrl && (
                    <a
                      href={item.repoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Inspect archived source on GitHub"
                      className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        {filteredItems.length === 0 && (
          <div className="mt-10 text-center py-12 px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {items.length === 0
                ? "Your vault currently has 0 total items. Sync the bundled catalog to populate all 62 archived prototypes."
                : "No vault items match the current filter."}
            </p>
            {items.length === 0 && (
              <button
                type="button"
                onClick={handleSyncArchived}
                disabled={syncing || busy}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white transition-colors disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
                {syncing ? "Syncing..." : "Sync 62 Archived Prototypes"}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Quick-Create Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">New Blue Ocean Idea</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Idea title"
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700"
              />
              <input
                type="text"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Category"
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700"
              />
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={newStage}
                  onChange={(e) => setNewStage(e.target.value as VaultStage)}
                  className="px-2 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700"
                >
                  {VAULT_STAGES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <select
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value as VaultPriority)}
                  className="px-2 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700"
                >
                  {VAULT_PRIORITIES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
                <select
                  value={newVisibility}
                  onChange={(e) => setNewVisibility(e.target.value as VaultVisibility)}
                  className="px-2 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700"
                >
                  {VAULT_VISIBILITIES.map((v) => (
                    <option key={v} value={v}>{v}</option>
                  ))}
                </select>
              </div>
              {newVisibility === "PROTECTED" && (
                <input
                  type="password"
                  value={newPasscode}
                  onChange={(e) => setNewPasscode(e.target.value)}
                  placeholder="Optional passcode (min 4 chars)"
                  className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700"
                />
              )}
              <input
                type="text"
                value={newSummary}
                onChange={(e) => setNewSummary(e.target.value)}
                placeholder="Short one-line summary"
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700"
              />
              <textarea
                rows={4}
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Private market thesis, specs, next steps..."
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700"
              />
              <input
                type="text"
                value={newTags}
                onChange={(e) => setNewTags(e.target.value)}
                placeholder="Tags (comma-separated)"
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 rounded-lg text-sm border border-slate-300 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-60 cursor-pointer"
                >
                  {busy ? "Saving..." : "Create Idea"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail / Edit Drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex justify-end">
          <div className="w-full max-w-xl h-full overflow-y-auto bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 mb-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400">{selected.slug}</p>
                <h2 className="text-xl font-bold">{selected.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selected.archivePath && (
              <div className="mb-4 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <code className="text-[11px] font-mono text-slate-700 dark:text-slate-300 truncate">
                  git checkout {selected.archiveTag || "archive-micro-apps-v1"} -- &quot;{selected.archivePath}&quot;
                </code>
                <button
                  type="button"
                  onClick={() => handleCopyCheckout(selected)}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-500 cursor-pointer"
                >
                  {copiedId === selected.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedId === selected.id ? "Copied" : "Copy"}
                </button>
              </div>
            )}

            <div className="flex flex-wrap gap-2 mb-4">
              {selected.repoUrl && (
                <a
                  href={selected.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  GitHub Archive
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              <Link
                href={`/vault/${selected.slug}`}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Open Viewer
                <ExternalLink className="w-3 h-3" />
              </Link>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3">
              <input
                type="text"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700"
              />
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={editStage}
                  onChange={(e) => setEditStage(e.target.value as VaultStage)}
                  className="px-2 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700"
                >
                  {VAULT_STAGES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <select
                  value={editPriority}
                  onChange={(e) => setEditPriority(e.target.value as VaultPriority)}
                  className="px-2 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700"
                >
                  {VAULT_PRIORITIES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
                <select
                  value={editVisibility}
                  onChange={(e) => setEditVisibility(e.target.value as VaultVisibility)}
                  className="px-2 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700"
                >
                  {VAULT_VISIBILITIES.map((v) => (
                    <option key={v} value={v}>{v}</option>
                  ))}
                </select>
              </div>
              {editVisibility === "PROTECTED" && (
                <div className="flex items-center gap-2">
                  <input
                    type="password"
                    value={editPasscode}
                    onChange={(e) => setEditPasscode(e.target.value)}
                    placeholder={selected.hasPasscode ? "Set new passcode (leave blank to keep)" : "Set passcode (min 4 chars)"}
                    className="flex-1 px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700"
                  />
                  {selected.hasPasscode && (
                    <button
                      type="button"
                      onClick={handleClearPasscode}
                      disabled={busy}
                      className="px-3 py-2 rounded-lg text-xs border border-amber-400 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/50 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}
              <input
                type="text"
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
                placeholder="Category"
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700"
              />
              <input
                type="text"
                value={editSummary}
                onChange={(e) => setEditSummary(e.target.value)}
                placeholder="Summary"
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700"
              />
              <input
                type="url"
                value={editLiveUrl}
                onChange={(e) => setEditLiveUrl(e.target.value)}
                placeholder="Live URL (optional)"
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700"
              />
              <input
                type="text"
                value={editTags}
                onChange={(e) => setEditTags(e.target.value)}
                placeholder="Tags (comma-separated)"
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700"
              />
              <textarea
                rows={10}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="Notes markdown..."
                className="w-full px-3 py-2 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700"
              />
              <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-60 cursor-pointer"
                >
                  {busy ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
