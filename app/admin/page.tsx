import Link from "next/link";
import { getServerSession } from "@/lib/auth-session";
import { AdminSignInButton, AdminSignOutButton } from "./AdminAuthActions";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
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
            Restricted area. Sign in with the authorized owner Google account to access admin tools.
          </p>
          <AdminSignInButton />
          <div className="mt-6 text-center">
            <Link
              href="/"
              className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
            >
              Back to homepage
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
            Your account does not have administrator privileges for this workspace.
          </p>
          <div className="flex items-center gap-3">
            <AdminSignOutButton />
            <Link
              href="/"
              className="px-4 py-2 rounded-lg text-sm text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const adminLinks = [
    {
      href: "/admin/writing",
      title: "Writing Studio",
      description: "Split-pane Markdown CRUD editor with live Mermaid, charts, and DB overrides.",
    },
    {
      href: "/admin/vault",
      title: "Idea & Prototype Vault",
      description: "Private Blue Ocean notes, 62 archived MVPs, and visibility controls.",
    },
    {
      href: "/admin/resume",
      title: "Resume Version History",
      description: "Edit, diff, publish, and manage resume versions.",
    },
    {
      href: "/admin/analytics",
      title: "Analytics Dashboard",
      description: "Quiz attempts, accuracy metrics, and recent activity.",
    },
    {
      href: "/keystatic",
      title: "Keystatic CMS",
      description: "Manage structured content and documentation entries.",
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-4 py-12">
      <div className="max-w-4xl mx-auto">
        <header className="flex flex-wrap items-center justify-between gap-4 mb-8 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-indigo-600 dark:text-indigo-400 mb-1">
              Admin Hub
            </p>
            <h1 className="text-3xl font-bold">Workspace Controls</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Signed in as {session.user.email}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="px-4 py-2 rounded-lg text-sm text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Home
            </Link>
            <AdminSignOutButton />
          </div>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {adminLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="block bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500/60 rounded-xl p-5 transition-colors"
            >
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                {item.title}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {item.description}
              </p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
