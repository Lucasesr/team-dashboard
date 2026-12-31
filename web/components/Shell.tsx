'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { PALETTES, DEFAULT_PALETTE } from '../lib/palettes';
import { LANGS, PORTFOLIO_CONTACT, PORTFOLIO_HOME, type Lang } from '../lib/i18n';
import { useLang } from '../lib/lang';

const LANG_LABEL: Record<Lang, string> = { pt: 'PT', en: 'EN', es: 'ES' };

export function Shell({ children }: { children: ReactNode }) {
  const { t, lang, setLang } = useLang();
  const path = usePathname();
  // Paleta inicial = a já aplicada pelo bootstrap; o servidor usa o mesmo valor padrão.
  const [palette, setPalette] = useState(DEFAULT_PALETTE);
  useEffect(() => {
    setPalette(document.documentElement.dataset.palette ?? DEFAULT_PALETTE);
  }, []);

  const nav = [
    { href: '/', label: t.navOverview, match: '/' },
    { href: '/delivery/', label: t.navDelivery, match: '/delivery' },
    { href: '/capacity/', label: t.navCapacity, match: '/capacity' },
    { href: '/one-on-ones/', label: t.navOneOnOnes, match: '/one-on-ones' },
  ];
  const isActive = (m: string) => (m === '/' ? path === '/' : (path?.startsWith(m) ?? false));
  const paletteName = PALETTES.find((p) => p.id === palette)?.name[lang] ?? palette;

  return (
    <div className="shell">
      <a className="skip" href="#main">{t.navOverview}</a>
      <header className="topbar">
        <div className="top-row">
          <a className="back" href={PORTFOLIO_HOME[lang]}>← {t.backToPortfolio}</a>
          <a className="back contact" href={PORTFOLIO_CONTACT[lang]}>{t.wantLikeThis}</a>
          <div className="controls">
            <label className="ctl">
              <span className="sr-only">{t.language}</span>
              <select value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
                {LANGS.map((l) => <option key={l} value={l}>{LANG_LABEL[l]}</option>)}
              </select>
            </label>
            <label className="ctl ctl-wide">
              <span className="sr-only">{t.palette}: {paletteName}</span>
              <select
                value={palette}
                aria-label={t.palette}
                onChange={(e) => {
                  document.documentElement.dataset.palette = e.target.value;
                  try { localStorage.setItem('portfolio:palette', e.target.value); } catch { /* sem armazenamento */ }
                  setPalette(e.target.value);
                }}
              >
                {PALETTES.map((p) => <option key={p.id} value={p.id}>{p.name[lang]}</option>)}
              </select>
            </label>
          </div>
        </div>
        <div className="title-row">
          <p className="brand">{t.brand}</p>
          <p className="tagline">{t.tagline}</p>
        </div>
        <nav aria-label={t.brand} className="tabs-wrap">
          <ul className="tabs">
            {nav.map((n) => (
              <li key={n.href}>
                <Link href={n.href} aria-current={isActive(n.match) ? 'page' : undefined} className={isActive(n.match) ? 'tab on' : 'tab'}>
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main id="main" className="main" tabIndex={-1}>
        <p className="demo-line"><span className="demo-dot" aria-hidden="true" />{t.demoLine}</p>
        {children}
      </main>
    </div>
  );
}
