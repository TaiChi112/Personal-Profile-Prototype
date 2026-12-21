'use client';

import { useEffect, useRef, type ReactNode } from 'react';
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
  const lastSyncedIsDarkRef = useRef<boolean>(isDark);

  useEffect(() => {
    void AppSystemFacade.initializeSystem(
      // Let next-themes remain the single source of truth for persisted dark/light preference.
      { setDark: () => {}, setStyle: setStyleKey, setFont: setFontKey, setAdmin: setIsAdmin, setLang: setLangKey },
      () => {},
      getInitialThemePreference,
    );
  }, [setStyleKey, setFontKey, setIsAdmin, setLangKey]);

  // Sync next-themes -> Zustand store without triggering the reverse effect.
  useEffect(() => {
    if (!resolvedTheme) return;
    const nextIsDark = resolvedTheme === 'dark';
    lastSyncedIsDarkRef.current = nextIsDark;
    setIsDark(nextIsDark);
  }, [resolvedTheme, setIsDark]);

  // Sync user-triggered Zustand toggles -> next-themes.
  useEffect(() => {
    if (isDark === lastSyncedIsDarkRef.current) return;
    lastSyncedIsDarkRef.current = isDark;
    setTheme(isDark ? 'dark' : 'light');
  }, [isDark, setTheme]);

  return <>{children}</>;
}
