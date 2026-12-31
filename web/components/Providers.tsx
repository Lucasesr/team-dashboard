'use client';
import type { ReactNode } from 'react';
import { CurrentWeekProvider } from '../lib/context';
import { LangProvider } from '../lib/lang';
import { Shell } from './Shell';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <LangProvider>
      <CurrentWeekProvider>
        <Shell>{children}</Shell>
      </CurrentWeekProvider>
    </LangProvider>
  );
}
