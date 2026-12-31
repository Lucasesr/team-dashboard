import { ApiError } from './rules';
import type { Dict } from './i18n';

// Código da API → texto localizado. Código desconhecido cai na genérica; nunca mostra a mensagem crua.
export function errorText(e: unknown, t: Dict): string {
  if (e instanceof ApiError) {
    const msg = t.errors[e.code];
    if (msg !== undefined) return msg;
  }
  return t.errors.generic ?? '';
}
