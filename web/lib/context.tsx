'use client';
import { createContext, useContext, type ReactNode } from 'react';
import { getRepo } from './data';
import { useAsync } from './useAsync';

interface CurrentWeek { currentWeek?: string; error?: string; reload(): void }
const Ctx = createContext<CurrentWeek | null>(null);

// A semana atual vem do servidor (GET /context) em ambos os modos. Nunca da data do navegador.
export function CurrentWeekProvider({ children }: { children: ReactNode }) {
  const repo = getRepo();
  const ctx = useAsync(() => repo.context(), []);
  return (
    <Ctx.Provider value={{ currentWeek: ctx.data?.currentWeek, error: ctx.error, reload: ctx.reload }}>{children}</Ctx.Provider>
  );
}

export function useCurrentWeek(): CurrentWeek {
  const v = useContext(Ctx);
  if (!v) throw new Error('useCurrentWeek fora de CurrentWeekProvider');
  return v;
}
