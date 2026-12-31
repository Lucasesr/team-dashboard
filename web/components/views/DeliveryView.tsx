'use client';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { getRepo } from '../../lib/data';
import { useAsync } from '../../lib/useAsync';
import { useLang } from '../../lib/lang';
import type { DeliveryWeek } from '../../lib/types';
import { LineChart } from '../LineChart';
import { LoadState, fmt, shortDate } from './Common';

const PERIODS = [4, 12, 26] as const;

export function DeliveryView() {
  const { t, locale } = useLang();
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const raw = Number(sp.get('weeks'));
  const weeks = (PERIODS as readonly number[]).includes(raw) ? raw : 12;
  const repo = getRepo();
  const data = useAsync(() => repo.delivery(weeks), [weeks]);

  const metrics: {
    key: string; title: string; help: string; unit: string; pick: (w: DeliveryWeek) => number; digits: number; zero: boolean;
  }[] = [
    { key: 'items', title: t.metricItems, help: t.metricItemsHelp, unit: '', pick: (w) => w.itemsDone, digits: 0, zero: true },
    { key: 'lead', title: t.metricLeadTime, help: t.metricLeadTimeHelp, unit: t.metricUnitDays, pick: (w) => w.leadTimeDaysMedian, digits: 1, zero: false },
    { key: 'deploy', title: t.metricDeployments, help: t.metricDeploymentsHelp, unit: '', pick: (w) => w.deployments, digits: 0, zero: true },
    { key: 'cfr', title: t.metricCfr, help: t.metricCfrHelp, unit: t.metricUnitPercent, pick: (w) => w.changeFailureRate * 100, digits: 1, zero: false },
  ];

  const setWeeks = (n: number) => {
    const q = new URLSearchParams(sp.toString());
    q.set('weeks', String(n));
    router.replace(`${path}?${q.toString()}`, { scroll: false });
  };

  return (
    <div className="stack">
      <header className="page-head">
        <h1>{t.deliveryPageTitle}</h1>
        <p className="lead">{t.deliveryPageLead}</p>
      </header>
      <div className="toolbar">
        <label className="field-inline">
          <span>{t.period}</span>
          <select value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
            {PERIODS.map((p) => <option key={p} value={p}>{t.periodWeeks(p)}</option>)}
          </select>
        </label>
      </div>
      <LoadState loading={data.loading} error={data.error} onRetry={data.reload} />
      {data.data && (
        <div className="grid-metrics">
          {metrics.map((m) => {
            const rows = data.data ?? [];
            const values = rows.map(m.pick);
            const last = values[values.length - 1] ?? 0;
            const f = fmt(locale, m.digits);
            const labels = rows.map((w) => shortDate(locale, w.weekStart));
            return (
              <section key={m.key} className="metric" aria-labelledby={`m-${m.key}`}>
                <h2 id={`m-${m.key}`} className="metric-title">{m.title}</h2>
                <p className="metric-value"><span className="big">{f(last)}</span>{m.unit && <span className="unit"> {m.unit}</span>}</p>
                <p className="muted small">{m.help}</p>
                <LineChart
                  values={values}
                  labels={labels}
                  zeroBased={m.zero}
                  format={f}
                  metric={m.unit ? `${m.title} (${m.unit})` : m.title}
                  summary={`${m.title}: ${values.map(f).join(', ')}`}
                  height={150}
                />
                <details className="table-alt">
                  <summary>{t.tableAlternative}</summary>
                  <table>
                    <caption className="sr-only">{m.title}</caption>
                    <thead><tr><th scope="col">{t.tableWeek}</th><th scope="col">{m.title}{m.unit ? ` (${m.unit})` : ''}</th></tr></thead>
                    <tbody>
                      {rows.map((w) => (
                        <tr key={w.weekStart}><th scope="row">{shortDate(locale, w.weekStart)}</th><td className="num">{f(m.pick(w))}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </details>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
