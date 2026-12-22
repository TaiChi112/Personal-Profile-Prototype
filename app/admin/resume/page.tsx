import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth-session";
import {
  STATIC_FALLBACK_RESUME,
  getPublishedResume,
  getResumeVersionById,
  listResumeVersions,
} from "@/lib/resume/repository";
import type { ResumeVersionRecord } from "@/lib/resume/schema";
import { ResumeVersionDashboard } from "@/app/features/admin/resume/ResumeVersionDashboard";

export const dynamic = "force-dynamic";

export default async function AdminResumePage() {
  const session = await getServerSession();

  if (!session?.user) {
    redirect("/admin");
  }

  if (session.user.role !== "admin") {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center px-4">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8">
          <p className="text-xs font-mono uppercase tracking-widest text-rose-600 dark:text-rose-400 mb-2">
            403 Forbidden
          </p>
          <h1 className="text-2xl font-bold mb-2">Access Denied</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
            Administrator access is required to manage resume versions.
          </p>
          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="px-4 py-2 rounded-lg text-sm bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
            >
              Admin Hub
            </Link>
            <Link
              href="/"
              className="px-4 py-2 rounded-lg text-sm text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  let versions = [] as Awaited<ReturnType<typeof listResumeVersions>>;
  const initialRecords: Record<string, ResumeVersionRecord> = {};
  let initialBundle = STATIC_FALLBACK_RESUME;

  try {
    versions = await listResumeVersions();
    const published = await getPublishedResume();
    initialBundle = published.bundle;

    for (const summary of versions.slice(0, 5)) {
      const rec = await getResumeVersionById(summary.id);
      if (rec) {
        initialRecords[rec.id] = rec;
      }
    }
  } catch (error) {
    console.warn("[admin/resume] Failed to preload resume versions:", error);
  }

  return (
    <ResumeVersionDashboard
      initialVersions={versions}
      initialBundle={initialBundle}
      initialRecords={initialRecords}
    />
  );
}
