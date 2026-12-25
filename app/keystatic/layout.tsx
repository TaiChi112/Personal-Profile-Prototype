import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth-session";
import { isKeystaticRuntimeAvailable } from "../../keystatic.config";

export const dynamic = "force-dynamic";

export default async function KeystaticLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!isKeystaticRuntimeAvailable()) {
    return (
      <main className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center px-4">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 shadow-xl">
          <p className="text-xs font-mono uppercase tracking-widest text-amber-600 dark:text-amber-400 mb-2">
            503 Service Unavailable
          </p>
          <h1 className="text-2xl font-bold mb-2">Keystatic CMS Disabled</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
            Local filesystem CMS fallback is disabled in production. Configure GitHub OAuth credentials to enable Keystatic.
          </p>
          <Link
            href="/admin"
            className="inline-flex items-center px-4 py-2 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Back to Admin Hub
          </Link>
        </div>
      </main>
    );
  }

  const session = await getServerSession();
  if (!session?.user) {
    redirect("/admin");
  }

  if (session.user.role !== "admin") {
    return (
      <main className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center px-4">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 shadow-xl">
          <p className="text-xs font-mono uppercase tracking-widest text-rose-600 dark:text-rose-400 mb-2">
            403 Forbidden
          </p>
          <h1 className="text-2xl font-bold mb-2">Admin Access Required</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
            Your account does not have administrator privileges to access Keystatic CMS.
          </p>
          <Link
            href="/"
            className="inline-flex items-center px-4 py-2 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Home
          </Link>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}
