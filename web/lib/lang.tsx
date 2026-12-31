'use client';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { DICTS, LANGS, LOCALE, type Dict, type Lang } from './i18n';

interface LangValue { lang: Lang; locale: string; t: Dict; setLang(l: Lang): void }
const Ctx = createContext<LangValue | null>(null);

// Hidratação: o servidor e o primeiro render do cliente usam pt. Só depois do mount o idioma salvo entra.
// Para quem não é pt, o bootstrap marca <html class="i18n-pending">; o CSS esconde a página até o idioma
// estar aplicado, então nenhum texto em pt aparece. Sem JS, a página fica visível em pt.
export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('pt');

  useEffect(() => {
    const v = document.documentElement.lang;
    const found = LANGS.find((l) => v.toLowerCase().startsWith(l));
    if (found && found !== 'pt') setLangState(found);
  }, []);

  // Só libera a página quando o texto renderizado já é o do idioma escolhido. No primeiro mount
  // ainda é pt: liberar ali mostraria um quadro em português.
  useEffect(() => {
    if (document.documentElement.lang === LOCALE[lang]) document.documentElement.classList.remove('i18n-pending');
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    try { localStorage.setItem('portfolio:lang', l); } catch { /* armazenamento indisponível: vale só nesta página */ }
    document.documentElement.lang = LOCALE[l];
    setLangState(l);
  }, []);

  return <Ctx.Provider value={{ lang, locale: LOCALE[lang], t: DICTS[lang], setLang }}>{children}</Ctx.Provider>;
}

export function useLang(): LangValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useLang fora de LangProvider');
  return v;
}
