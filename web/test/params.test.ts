import { describe, expect, it } from 'vitest';
import { parseMemberParam, parseWeekParam } from '../lib/params';
import { errorText } from '../lib/errors';
import { ApiError } from '../lib/rules';
import { DICTS, LANGS } from '../lib/i18n';

describe('?week=', () => {
  const now = '2026-12-21';
  it('aceita segunda-feira válida', () => expect(parseWeekParam('2026-12-14', now)).toBe('2026-12-14'));
  it('data impossível cai na semana atual (não quebra o cálculo de semanas)', () => expect(parseWeekParam('2026-99-99', now)).toBe(now));
  it('data que não é segunda cai na semana atual', () => expect(parseWeekParam('2026-12-22', now)).toBe(now));
  it('lixo e ausência caem na semana atual', () => {
    expect(parseWeekParam('abc', now)).toBe(now);
    expect(parseWeekParam(null, now)).toBe(now);
    expect(parseWeekParam('2026-02-30', now)).toBe(now);
  });
});

describe('?member=', () => {
  const ids = ['mem_001', 'mem_002'];
  it('aceita id conhecido', () => expect(parseMemberParam('mem_002', ids)).toBe('mem_002'));
  it('id desconhecido cai na primeira pessoa', () => expect(parseMemberParam('mem_999', ids)).toBe('mem_001'));
  it('ausência cai na primeira pessoa', () => expect(parseMemberParam(null, ids)).toBe('mem_001'));
});

describe('mensagens de erro', () => {
  it('todo código conhecido tem texto em pt, en e es, e o desconhecido cai na genérica', () => {
    const codes = ['invalid_week', 'invalid_weeks', 'invalid_query', 'invalid_path', 'validation_failed', 'duplicate_project',
      'unknown_project', 'unknown_member', 'unknown_one_on_one', 'duplicate_action_item', 'route_not_found', 'bad_request', 'internal', 'unavailable', 'http_error'];
    for (const lang of LANGS) {
      const t = DICTS[lang];
      for (const c of codes) expect(t.errors[c], `${lang}.${c}`).toBeTruthy();
      expect(errorText(new ApiError(422, 'codigo_novo', 'Mensagem crua'), t)).toBe(t.errors.generic);
      expect(errorText(new Error('Mensagem crua em português'), t)).toBe(t.errors.generic);
    }
  });
});
