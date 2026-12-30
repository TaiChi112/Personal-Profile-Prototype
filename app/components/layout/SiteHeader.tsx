"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Moon, Sun, Terminal, X } from "lucide-react";
import { Button } from "../primitives";
import {
  createNavItems,
  isNavItemActive,
} from "../../features/composition/navConfig";
import { STYLES, LOCALES } from "../../models/theme/ThemeConfig";
import { useThemeStore } from "../../store/useThemeStore";

type SiteHeaderProps = {
  readonly activeTab?: string;
  readonly onNavigate?: (tabId: string) => void;
};

function GitHubIcon({ className }: { readonly className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.69 1.25 3.35.96.1-.74.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.04 0 0 .96-.31 3.15 1.18a10.94 10.94 0 0 1 5.74 0c2.19-1.49 3.15-1.18 3.15-1.18.62 1.58.23 2.75.11 3.04.74.81 1.18 1.83 1.18 3.09 0 4.41-2.69 5.39-5.25 5.67.41.35.78 1.05.78 2.12 0 1.53-.01 2.77-.01 3.15 0 .31.21.67.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

export function SiteHeader({ activeTab, onNavigate }: SiteHeaderProps) {
  const pathname = usePathname();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isLangMenuOpen, setIsLangMenuOpen] = useState(false);
  const isDark = useThemeStore((s) => s.isDark);
  const toggleDark = useThemeStore((s) => s.toggleDark);
  const styleKey = useThemeStore((s) => s.styleKey);
  const langKey = useThemeStore((s) => s.langKey);

  const resolvedStyle = STYLES[styleKey];
  const resolvedLabels = LOCALES[langKey].getLabels();

  const navItems = useMemo(
    () => createNavItems(resolvedLabels),
    [resolvedLabels],
  );

  const getActiveDesktopNavTextClassName = () =>
    resolvedStyle.name === "Future"
      ? "text-cyan-400"
      : "text-blue-600 dark:text-blue-400";

  const getInactiveDesktopNavTextClassName = () =>
    "text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white";

  const getDesktopNavClassName = (item: (typeof navItems)[0]) => {
    const isActive = isNavItemActive(item, pathname, activeTab);
    const textClass = isActive
      ? getActiveDesktopNavTextClassName()
      : getInactiveDesktopNavTextClassName();
    return `flex items-center space-x-1 px-3 py-2 text-sm font-medium transition-colors ${textClass}`;
  };

  const getActiveMobileNavClassName = () =>
    "bg-gray-50 dark:bg-gray-800/50 text-blue-600 dark:text-blue-400 font-medium";

  const getMobileNavClassName = (item: (typeof navItems)[0]) => {
    const isActive = isNavItemActive(item, pathname, activeTab);
    const activeClass = isActive ? getActiveMobileNavClassName() : "";
    return `flex items-center gap-2 w-full text-left px-3 py-3 text-gray-600 dark:text-gray-300 border-b border-gray-100 dark:border-gray-800 last:border-0 ${activeClass}`;
  };

  const handleNavClick = (e: React.MouseEvent, item: (typeof navItems)[0]) => {
    setIsMenuOpen(false);
    if (onNavigate && item.id !== "docs") {
      e.preventDefault();
      onNavigate(item.id);
    }
  };

  return (
    <nav className={`${resolvedStyle.getNavbarClass()} print:hidden`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16">
          <Link
            href="/"
            onClick={(e) =>
              handleNavClick(e, {
                id: "home",
                name: resolvedLabels.nav.home,
                icon: null,
                href: "/",
              })
            }
            className="flex items-center cursor-pointer font-bold text-lg text-gray-900 dark:text-white shrink-0 hover:text-blue-500 transition-colors"
          >
            <span
              className={resolvedStyle.name === "Future" ? "text-cyan-400" : ""}
            >
              TaiChi112
            </span>
          </Link>

          <div className="flex max-md:hidden space-x-6 items-center">
            {navItems.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                onClick={(e) => handleNavClick(e, item)}
                className={getDesktopNavClassName(item)}
                data-tour-highlight={`nav-${item.id}`}
              >
                {item.icon}
                <span>{item.name}</span>
              </Link>
            ))}

            <div className="ml-3 pl-3 border-l border-gray-200 dark:border-gray-700 flex items-center gap-3 shrink-0">
              {pathname.match(/^\/(en|th)\/docs/) && (
                <div className="relative flex items-center mr-1">
                  <button
                    type="button"
                    onClick={() => setIsLangMenuOpen(!isLangMenuOpen)}
                    className="flex items-center gap-1 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white transition-colors"
                  >
                    <span className="text-sm font-medium">
                      {pathname.startsWith("/th") ? "TH" : "EN"}
                    </span>
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 9l-7 7-7-7"
                      />
                    </svg>
                  </button>

                  {isLangMenuOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setIsLangMenuOpen(false)}
                      />
                      <div className="absolute right-0 top-full mt-2 bg-fd-popover border border-fd-border rounded-lg shadow-lg py-1 min-w-30 z-50 animate-in fade-in slide-in-from-top-2 duration-200">
                        <Link
                          href={pathname.replace(/^\/(en|th)\/docs/, "/en/docs")}
                          onClick={() => setIsLangMenuOpen(false)}
                          className={`block w-full text-left px-4 py-2.5 text-sm hover:bg-fd-accent hover:text-fd-accent-foreground transition-colors ${pathname.startsWith("/en") ? "text-fd-primary font-bold" : "text-fd-foreground"}`}
                        >
                          English
                        </Link>
                        <Link
                          href={pathname.replace(/^\/(en|th)\/docs/, "/th/docs")}
                          onClick={() => setIsLangMenuOpen(false)}
                          className={`block w-full text-left px-4 py-2.5 text-sm hover:bg-fd-accent hover:text-fd-accent-foreground transition-colors ${pathname.startsWith("/th") ? "text-fd-primary font-bold" : "text-fd-foreground"}`}
                        >
                          Thai
                        </Link>
                      </div>
                    </>
                  )}
                </div>
              )}

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => window.dispatchEvent(new CustomEvent("taichi:open-terminal"))}
                aria-label="Open Interactive Terminal (~ or Ctrl+Shift+T)"
                title="Open Terminal (~ or Ctrl+Shift+T)"
                className="p-2 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
              >
                <Terminal size={16} />
              </Button>
              <a
                href="https://github.com/TaiChi112"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub"
                className="p-2 rounded-md text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
              >
                <GitHubIcon className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={toggleDark}
                aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
                className="p-2 rounded-md text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {isDark ? <Sun size={16} /> : <Moon size={16} />}
              </button>
            </div>
          </div>

          <div className="flex md:hidden items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => window.dispatchEvent(new CustomEvent("taichi:open-terminal"))}
              aria-label="Open Interactive Terminal"
              className="p-2 text-gray-500 dark:text-gray-400"
            >
              <Terminal size={16} />
            </Button>
            <a
              href="https://github.com/TaiChi112"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub"
              className="p-2 rounded-md text-gray-500 dark:text-gray-400"
            >
              <GitHubIcon className="w-4 h-4" />
            </a>
            <button
              type="button"
              onClick={toggleDark}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              className="p-2 rounded-md text-gray-500 dark:text-gray-400 cursor-pointer"
            >
              {isDark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button
              type="button"
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              aria-label="Toggle menu"
              className="text-gray-600 dark:text-gray-300 focus:outline-none"
            >
              {isMenuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
        </div>
      </div>

      {isMenuOpen && (
        <div className="md:hidden absolute top-full left-0 w-full bg-white dark:bg-background border-b border-gray-200 dark:border-gray-800 shadow-xl z-50">
          <div className="px-2 pt-2 pb-3 space-y-1">
            {navItems.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                onClick={(e) => handleNavClick(e, item)}
                className={getMobileNavClassName(item)}
                data-tour-highlight={`nav-${item.id}`}
              >
                {item.icon}
                <span>{item.name}</span>
              </Link>
            ))}

            {pathname.match(/^\/(en|th)\/docs/) && (
              <div className="flex items-center justify-between w-full px-3 py-3 text-gray-600 dark:text-gray-300 border-t border-gray-100 dark:border-gray-800 mt-2">
                <span className="text-sm font-medium">Language</span>
                <div className="flex gap-2">
                  <Link
                    href={pathname.replace(/^\/(en|th)\/docs/, "/en/docs")}
                    onClick={() => setIsMenuOpen(false)}
                    className={`px-3 py-1 rounded text-sm transition-colors ${pathname.startsWith("/en") ? "bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 font-bold" : "bg-gray-100 dark:bg-gray-800"}`}
                  >
                    EN
                  </Link>
                  <Link
                    href={pathname.replace(/^\/(en|th)\/docs/, "/th/docs")}
                    onClick={() => setIsMenuOpen(false)}
                    className={`px-3 py-1 rounded text-sm transition-colors ${pathname.startsWith("/th") ? "bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 font-bold" : "bg-gray-100 dark:bg-gray-800"}`}
                  >
                    TH
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}
