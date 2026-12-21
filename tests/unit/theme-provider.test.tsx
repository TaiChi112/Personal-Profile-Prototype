import { beforeEach, describe, expect, it, mock } from 'bun:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { useThemeStore } from '../../app/store/useThemeStore';

const mockSetTheme = mock(() => {});
let mockResolvedTheme: string | undefined = 'dark';

mock.module('next-themes', () => ({
  useTheme: () => ({
    resolvedTheme: mockResolvedTheme,
    setTheme: mockSetTheme,
    theme: mockResolvedTheme,
    themes: ['light', 'dark'],
  }),
  ThemeProvider: ({ children }: { children: React.ReactNode }) => children,
}));

import { ThemeProvider } from '../../app/providers/ThemeProvider';

describe('ThemeProvider', () => {
  beforeEach(() => {
    mockResolvedTheme = 'dark';
    mockSetTheme.mockClear();
    useThemeStore.setState({
      isDark: true,
      styleKey: 'modern',
      fontKey: 'sans',
      langKey: 'en',
    });
  });

  it('renders cleanly in dark theme without throwing', () => {
    mockResolvedTheme = 'dark';
    const html = renderToStaticMarkup(
      React.createElement(ThemeProvider, null, React.createElement('div', null, 'dark-ok')),
    );
    expect(html).toContain('dark-ok');
  });

  it('renders cleanly in light theme without throwing', () => {
    mockResolvedTheme = 'light';
    useThemeStore.setState({ isDark: false });
    const html = renderToStaticMarkup(
      React.createElement(ThemeProvider, null, React.createElement('div', null, 'light-ok')),
    );
    expect(html).toContain('light-ok');
  });

  it('toggles dark -> light -> dark in store cleanly', () => {
    expect(useThemeStore.getState().isDark).toBe(true);
    useThemeStore.getState().toggleDark();
    expect(useThemeStore.getState().isDark).toBe(false);
    useThemeStore.getState().toggleDark();
    expect(useThemeStore.getState().isDark).toBe(true);
  });
});
