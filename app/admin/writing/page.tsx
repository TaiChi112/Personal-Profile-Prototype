import Link from "next/link";
import { getServerSession } from "@/lib/auth-session";
import { AdminSignInButton, AdminSignOutButton } from "../AdminAuthActions";
import { WritingStudio } from "./WritingStudio";

export const dynamic = "force-dynamic";

export default async function AdminWritingPage() {
  const session = await getServerSession();

  if (!session?.user) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center px-4">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 shadow-xl">
          <p className="text-xs font-mono uppercase tracking-widest text-indigo-600 dark:text-indigo-400 mb-2">
            taichi112.works
          </p>
          <h1 className="text-2xl font-bold mb-2">Owner Sign-In</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
            Sign in with the authorized owner Google account to access Writing Studio.
          </p>
          <AdminSignInButton />
          <div className="mt-6 text-center">
            <Link
              href="/admin"
              className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
            >
              Back to Admin Hub
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (session.user.role !== "admin") {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center px-4">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 shadow-xl">
          <p className="text-xs font-mono uppercase tracking-widest text-rose-600 dark:text-rose-400 mb-2">
            403 Forbidden
          </p>
          <h1 className="text-2xl font-bold mb-2">Access Denied</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
            Your account does not have administrator privileges for Writing Studio.
          </p>
          <div className="flex items-center gap-3">
            <AdminSignOutButton />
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

  return <WritingStudio ownerEmail={session.user.email ?? ""} />;
}
