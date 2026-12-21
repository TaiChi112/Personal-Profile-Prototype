import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { getServerSession } from "@/lib/auth-session";
import { evaluateVaultAccess } from "@/lib/vault/access";
import { getVaultCookieName, verifyUnlockToken } from "@/lib/vault/crypto";
import { getVaultItemBySlug } from "@/lib/vault/repository";
import { VaultUnlockForm } from "./VaultUnlockForm";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const item = await getVaultItemBySlug(slug).catch(() => null);

  if (!item || item.visibility !== "PUBLIC") {
    return {
      title: "Not Found",
      robots: { index: false, follow: false },
    };
  }

  return {
    title: `${item.title} | Prototype Brief`,
    description: item.summary || undefined,
  };
}

export default async function VaultSlugPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getServerSession();
  const isOwner = session?.user.role === "admin";

  const item = await getVaultItemBySlug(slug).catch(() => null);
  if (!item) {
    notFound();
  }

  const cookieStore = await cookies();
  const unlockToken = cookieStore.get(getVaultCookieName(slug))?.value;
  const hasValidUnlockCookie = verifyUnlockToken(slug, item.passcodeHash, unlockToken);

  const decision = evaluateVaultAccess({
    visibility: item.visibility,
    isOwner,
    hasValidUnlockCookie,
  });

  if (decision === "NOT_FOUND") {
    notFound();
  }

  if (decision === "REQUIRE_PASSCODE") {
    return <VaultUnlockForm slug={item.slug} title={item.title} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-4 py-12">
      <div className="max-w-3xl mx-auto">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
          >
            Back to homepage
          </Link>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-mono border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300">
            {item.stage}
          </span>
        </div>

        <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-sm">
          <p className="text-xs font-mono uppercase tracking-widest text-indigo-600 dark:text-indigo-400 mb-2">
            {item.category}
          </p>
          <h1 className="text-3xl font-bold mb-3">{item.title}</h1>
          {item.summary && (
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed mb-6">
              {item.summary}
            </p>
          )}

          {item.tags.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-6">
              {item.tags.map((tag) => (
                <span
                  key={tag}
                  className="px-2.5 py-1 rounded-md text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}

          {(item.repoUrl || item.liveUrl) && (
            <div className="flex flex-wrap gap-3 mb-8 pb-6 border-b border-slate-200 dark:border-slate-800">
              {item.liveUrl && (
                <a
                  href={item.liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
                >
                  Live Demo
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              {item.repoUrl && (
                <a
                  href={item.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Source Archive
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}

          {item.notesMarkdown && (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-5">
              <h2 className="text-xs font-mono uppercase tracking-widest text-slate-500 dark:text-slate-400 mb-3">
                Brief Notes
              </h2>
              <pre className="whitespace-pre-wrap break-words font-sans text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                {item.notesMarkdown}
              </pre>
            </div>
          )}
        </article>
      </div>
    </div>
  );
}
