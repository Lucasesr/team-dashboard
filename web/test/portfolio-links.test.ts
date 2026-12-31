import { describe, it, expect } from 'vitest';
import { PORTFOLIO_CONTACT, PORTFOLIO_HOME, DICTS, LANGS } from '../lib/i18n';

describe('links para o portfólio', () => {
  it('pt volta a / e en/es a /en/', () => {
    expect(PORTFOLIO_HOME).toEqual({ pt: '/', en: '/en/', es: '/en/' });
  });
  it('contato aponta para a seção #contact no idioma atual', () => {
    expect(PORTFOLIO_CONTACT).toEqual({ pt: '/#contact', en: '/en/#contact', es: '/en/#contact' });
  });
  it('todos os idiomas têm o texto do link de contato', () => {
    for (const l of LANGS) expect(DICTS[l].wantLikeThis).not.toBe('');
  });
});
