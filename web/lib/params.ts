import { isIsoDate, isMonday } from './rules';

// Query string nunca é confiável: valor inválido cai no padrão, sem tela de erro.
export function parseWeekParam(raw: string | null, fallback: string): string {
  return raw !== null && isIsoDate(raw) && isMonday(raw) ? raw : fallback;
}

export function parseMemberParam(raw: string | null, ids: string[]): string | undefined {
  return raw !== null && ids.includes(raw) ? raw : ids[0];
}
