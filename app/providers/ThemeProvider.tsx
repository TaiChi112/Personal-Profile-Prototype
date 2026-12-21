'use client';

import { useEffect, type ReactNode } from 'react';
import { useTheme } from 'next-themes';
import { getInitialThemePreference } from '../models/theme/ThemeConfig';
import { AppSystemFacade } from '../services/system/AppSystemFacade';
import { useThemeStore } from '../store/useThemeStore';
import { useSessionStore } from '../store/useSessionStore';

export function ThemeProvider({ children }: { readonly children: ReactNode }) {
  const { resolvedTheme, setTheme } = useTheme();
  const setIsDark = useThemeStore((s) => s.setIsDark);
  const setStyleKey = useThemeStore((s) => s.setStyleKey);
  const setFontKey = useThemeStore((s) => s.setFontKey);
  const setLangKey = useThemeStore((s) => s.setLangKey);
  const setIsAdmin = useSessionStore((s) => s.setIsAdmin);
  const isDark = useThemeStore((s) => s.isDark);

  useEffect(() => {
    void AppSystemFacade.initializeSystem(
      { setDark: setIsDark, setStyle: setStyleKey, setFont: setFontKey, setAdmin: setIsAdmin, setLang: setLangKey },
      () => {},
      getInitialThemePreference,
    );
  }, [setIsDark, setStyleKey, setFontKey, setIsAdmin, setLangKey]);

  // Keep Zustand theme store aligned with next-themes (single source of truth).
  useEffect(() => {
    if (!resolvedTheme) return;
    const nextIsDark = resolvedTheme === 'dark';
    if (nextIsDark !== isDark) {
      setIsDark(nextIsDark);
    }
  }, [resolvedTheme, isDark, setIsDark]);

  // Keep next-themes updated when legacy store toggles change.
  useEffect(() => {
    const desired = isDark ? 'dark' : 'light';
    if (resolvedTheme && resolvedTheme !== desired) {
      setTheme(desired);
    }
  }, [isDark, resolvedTheme, setTheme]);

  return <>{children}</>;
}
