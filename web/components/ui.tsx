'use client';
import type { ReactNode } from 'react';

export function Panel({ title, children, id, actions }: { title: string; children: ReactNode; id?: string; actions?: ReactNode }) {
  return (
    <section className="panel" aria-labelledby={id}>
      <header className="panel-head">
        <h2 id={id}>{title}</h2>
        {actions}
      </header>
      {children}
    </section>
  );
}

export function Notice({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'error' | 'ok' }) {
  return <p className={`notice notice-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>{children}</p>;
}

// Estado sempre traz ícone e texto, nunca só cor.
export function StatusTag({ kind, children }: { kind: 'over' | 'under' | 'ok' | 'none'; children: ReactNode }) {
  const glyph = { over: '▲', under: '▼', ok: '●', none: '○' }[kind];
  return <span className={`tag tag-${kind}`}><span aria-hidden="true">{glyph}</span> {children}</span>;
}
