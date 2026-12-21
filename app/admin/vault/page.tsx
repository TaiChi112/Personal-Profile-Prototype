import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth-session";
import { listVaultItems } from "@/lib/vault/repository";
import { VaultDashboard } from "@/app/features/admin/vault/VaultDashboard";

export const dynamic = "force-dynamic";

export default async function AdminVaultPage() {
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
            Administrator access is required to manage the Idea & Prototype Vault.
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

  let items: Awaited<ReturnType<typeof listVaultItems>> = [];
  try {
    items = await listVaultItems();
  } catch (error) {
    console.warn("[admin/vault] Failed to load vault items:", error);
  }

  return <VaultDashboard initialItems={items} />;
}
