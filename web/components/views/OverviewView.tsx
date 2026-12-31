'use client';
import Link from 'next/link';
import { getRepo } from '../../lib/data';
import { useAsync } from '../../lib/useAsync';
import { useLang } from '../../lib/lang';
import { useCurrentWeek } from '../../lib/context';
import { statusOf, totalHours } from '../../lib/capacity';
import { fmtNum } from '../../lib/format';
import { StatusTag } from '../ui';
import { LineChart } from '../LineChart';
import { LoadState, shortDate } from './Common';

const TAKE = 5;

export function OverviewView() {
  const { t, locale } = useLang();
  const { currentWeek, error: ctxError, reload: reloadCtx } = useCurrentWeek();
  const repo = getRepo();
  const delivery = useAsync(() => repo.delivery(12), []);
  const members = useAsync(() => repo.members(), []);
  const projects = useAsync(() => repo.projects(), []);
  const oneOnOnes = useAsync(() => repo.oneOnOnes(), []);
  const caps = useAsync(() => (currentWeek ? repo.capacity(currentWeek) : Promise.resolve([])), [currentWeek]);

  const error = ctxError ?? delivery.error ?? members.error ?? projects.error ?? oneOnOnes.error ?? caps.error;
  const loading = !currentWeek || delivery.loading || members.loading || projects.loading || oneOnOnes.loading || caps.loading;
  const retry = () => { reloadCtx(); delivery.reload(); members.reload(); projects.reload(); oneOnOnes.reload(); caps.reload(); };
  const ready = !!(currentWeek && delivery.data && members.data && projects.data && oneOnOnes.data && caps.data);

  const n = (v: number) => fmtNum(locale, v, 1);
  const n0 = (v: number) => fmtNum(locale, v, 0);
  const nameOf = (id: string) => members.data?.find((m) => m.id === id)?.name ?? id;
  const projectName = (id: string) => projects.data?.find((p) => p.id === id)?.name ?? id;

  // Delivery: média das últimas 4 semanas contra as 4 anteriores.
  let takeaway = '';
  let itemsValues: number[] = [];
  let itemsLabels: string[] = [];
  if (delivery.data && delivery.data.length >= 8) {
    const d = delivery.data;
    const avg = (xs: typeof d) => xs.reduce((s, w) => s + w.itemsDone, 0) / xs.length;
    takeaway = t.deliveryTakeaway(n(avg(d.slice(-8, -4))), n(avg(d.slice(-4))), d.length);
    itemsValues = d.map((w) => w.itemsDone);
    itemsLabels = d.map((w) => shortDate(locale, w.weekStart));
  }

  // Capacidade de todas as pessoas, em ordem alfabética (não é ranking).
  const people = (caps.data ?? []).map((c) => {
    const total = totalHours(c);
    const s = statusOf(c);
    const top = [...c.allocations].sort((a, b) => b.hours - a.hours)[0];
    return { c, total, s, name: nameOf(c.memberId), top };
  }).sort((a, b) => a.name.localeCompare(b.name, locale));
  const overCount = people.filter((p) => p.s.kind === 'over').length;

  const open = (oneOnOnes.data ?? [])
    .flatMap((o) => o.actionItems.filter((i) => !i.done).map((i) => ({ id: i.id, text: i.text, who: nameOf(o.memberId), date: o.date })))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  return (
    <div className="overview">
      <header className="page-head">
        <h1>{t.overviewTitle}</h1>
        <p className="lead">{t.overviewLead}</p>
      </header>
      <LoadState loading={loading} error={error} onRetry={retry} />
      {ready && (
        <>
          <section className="q" aria-labelledby="q-delivery">
            <h2 id="q-delivery" className="q-title">{t.qDelivery}</h2>
            <div className="q-body">
              <p className="takeaway">{takeaway}</p>
              <LineChart
                values={itemsValues}
                labels={itemsLabels}
                zeroBased
                format={n0}
                metric={t.metricItems}
                summary={`${t.metricItems}: ${itemsValues.map(n0).join(', ')}`}
                height={150}
              />
              <p><Link href="/delivery/" className="link">{t.seeDelivery} →</Link></p>
            </div>
          </section>

          <section className="q" aria-labelledby="q-load">
            <h2 id="q-load" className="q-title">{t.qLoad}</h2>
            <div className="q-body">
              {overCount === 0 && <p><StatusTag kind="ok">{t.noneOver}</StatusTag></p>}
              <p className="muted small">{t.allPeople}</p>
              <ul className="people" aria-label={t.allPeople}>
                {people.map(({ c, total, s, name, top }) => (
                  <li key={c.memberId} className={`person-row person-${s.kind}`}>
                    <span className="person-name">{name}</span>
                    <span className="person-bar" aria-hidden="true">
                      <span className="bar-fill" style={{ width: `${Math.min(100, c.availableHours ? (Math.min(total, c.availableHours) / c.availableHours) * 100 : 0)}%` }} />
                    </span>
                    <span className="person-hours num">{t.allocatedOf(n0(total), n0(c.availableHours))}</span>
                    <span className="person-status">
                      {s.kind === 'over' ? (
                        <StatusTag kind="over">
                          {t.overShort(n0(s.hours), top ? projectName(top.projectId) : t.noProject)}
                        </StatusTag>
                      ) : (
                        <StatusTag kind={s.kind}>{s.kind === 'under' ? t.statusUnder(n0(s.hours)) : s.kind === 'none' ? t.statusNoAvailability : t.statusOk}</StatusTag>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              <p><Link href="/capacity/" className="link">{t.seeCapacity} →</Link></p>
            </div>
          </section>

          <section className="q" aria-labelledby="q-promises">
            <h2 id="q-promises" className="q-title">{t.qPromises}</h2>
            <div className="q-body">
              <p className="kpi-line">{t.openItems(open.length)}</p>
              {open.length === 0 ? <p className="muted">{t.noFollowUps}</p> : (
                <ul className="list">
                  {open.slice(0, TAKE).map((i) => (
                    <li key={i.id}><span>{i.text}</span> <span className="muted small">· {i.who}</span></li>
                  ))}
                </ul>
              )}
              {open.length > TAKE && (
                <p className="small">
                  {t.moreItems(open.length - TAKE)} · <Link href="/one-on-ones/" className="link">{t.seeAll} →</Link>
                </p>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
