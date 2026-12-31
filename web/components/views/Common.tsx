'use client';
import { useLang } from '../../lib/lang';
import { errorText } from '../../lib/errors';
import { Notice } from '../ui';
import { nf } from '../../lib/format';

export function LoadState({ loading, error, onRetry }: { loading: boolean; error?: unknown; onRetry: () => void }) {
  const { t } = useLang();
  if (error) {
    return (
      <Notice tone="error">
        {t.loadError} <button type="button" className="btn btn-ghost" onClick={onRetry}>{t.retry}</button>
        <span className="sr-only"> {errorText(error, t)}</span>
      </Notice>
    );
  }
  if (loading) return <p className="muted" aria-live="polite">{t.loading}</p>;
  return null;
}

export const fmt = (locale: string, digits = 1) => (n: number) => nf(locale, digits).format(n);
export const shortDate = (locale: string, iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const longDate = (locale: string, iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
