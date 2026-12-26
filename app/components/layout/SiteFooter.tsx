"use client";

import Link from "next/link";
import { useSessionStore } from "@/app/store/useSessionStore";

const EXPLORE_LINKS = [
  { href: "/projects", label: "Projects" },
  { href: "/en/docs", label: "Docs" },
  { href: "/articles", label: "Articles" },
  { href: "/resume", label: "Resume" },
  { href: "/contact", label: "Contact" },
] as const;

const FLAGSHIP_AND_SOCIAL_LINKS = [
  {
    href: "https://stateflow.taichi112.works/share/grsSItsmvWmVYRVb5mFb01okB-OQJXsu",
    label: "StateFlow AI",
    external: true,
  },
  {
    href: "https://gatekeeper.taichi112.works",
    label: "PR Gatekeeper",
    external: true,
  },
  {
    href: "mailto:contact.anothai.v@gmail.com",
    label: "Email",
    external: false,
  },
  {
    href: "https://github.com/TaiChi112",
    label: "GitHub",
    external: true,
  },
  {
    href: "https://www.linkedin.com/in/anothai-vichapaiboon-a88790260/",
    label: "LinkedIn",
    external: true,
  },
] as const;

const LINK_CLASS =
  "hover:text-slate-900 dark:hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-sm transition-colors";

export function SiteFooter() {
  const isAdmin = useSessionStore((s) => s.isAdmin);

  return (
    <footer className="print:hidden border-t border-slate-200 dark:border-slate-800/80 bg-white/40 dark:bg-slate-950/60 mt-16">
      <div className="max-w-6xl mx-auto px-4 pt-6 pb-20 sm:py-6 grid grid-cols-1 sm:grid-cols-3 gap-6 text-sm text-slate-600 dark:text-slate-400">
        <div className="space-y-1.5">
          <p className="font-semibold text-slate-900 dark:text-slate-100">
            TaiChi112
          </p>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Software Engineer &amp; AI Agentic Orchestrator — Bangkok
          </p>
          {isAdmin && (
            <div className="pt-1">
              <Link
                href="/admin"
                className={`text-xs text-slate-500 dark:text-slate-400 ${LINK_CLASS}`}
              >
                Admin
              </Link>
            </div>
          )}
        </div>

        <nav aria-label="Explore" className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-200">
            Explore
          </h2>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
            {EXPLORE_LINKS.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className={LINK_CLASS}>
                  {item.label}
                </Link>
              </li>
            ))}
            <li>
              <a href="/feed.xml" className={LINK_CLASS}>
                RSS Feed
              </a>
            </li>
          </ul>
        </nav>

        <nav aria-label="Flagships and Connect" className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-200">
            Flagships &amp; Connect
          </h2>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
            {FLAGSHIP_AND_SOCIAL_LINKS.map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  target={item.external ? "_blank" : undefined}
                  rel={item.external ? "noopener noreferrer" : undefined}
                  className={LINK_CLASS}
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
