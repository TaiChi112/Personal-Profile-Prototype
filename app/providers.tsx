'use client';

import type { ReactNode } from 'react';
import { ThemeProvider } from './providers/ThemeProvider';

type ProvidersProps = {
  readonly children: ReactNode;
};

export function Providers({ children }: ProvidersProps) {
  return (
    <ThemeProvider>
      {children}
    </ThemeProvider>
  );
}
