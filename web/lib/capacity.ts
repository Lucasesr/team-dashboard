import type { Capacity } from './types';

export type Status =
  | { kind: 'over'; hours: number }
  | { kind: 'under'; hours: number }
  | { kind: 'ok' }
  | { kind: 'none' };

// Acima = alocado passa da disponibilidade. Com folga = mais de 20% livre. Sem disponibilidade = jornada zero.
export function statusOf(c: Pick<Capacity, 'availableHours' | 'allocations'>): Status {
  const total = c.allocations.reduce((s, a) => s + a.hours, 0);
  if (c.availableHours === 0) return total > 0 ? { kind: 'over', hours: total } : { kind: 'none' };
  if (total > c.availableHours) return { kind: 'over', hours: Math.round((total - c.availableHours) * 10) / 10 };
  if (total < c.availableHours * 0.8) return { kind: 'under', hours: Math.round((c.availableHours - total) * 10) / 10 };
  return { kind: 'ok' };
}

export const totalHours = (c: Pick<Capacity, 'allocations'>) => c.allocations.reduce((s, a) => s + a.hours, 0);

// Desloca uma data ISO em dias, em UTC (não depende do fuso nem da data de hoje).
export function shiftDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
