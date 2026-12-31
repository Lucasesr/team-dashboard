'use client';
import { useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { getRepo } from '../../lib/data';
import { useAsync } from '../../lib/useAsync';
import { useLang } from '../../lib/lang';
import { useCurrentWeek } from '../../lib/context';
import { shiftDays, statusOf, totalHours } from '../../lib/capacity';
import { errorText } from '../../lib/errors';
import { fmtNum } from '../../lib/format';
import { parseWeekParam } from '../../lib/params';
import type { Allocation, Capacity } from '../../lib/types';
import { Notice, Panel, StatusTag } from '../ui';
import { LoadState, longDate } from './Common';

interface Undo { memberId: string; weekStart: string; before: Allocation[] }
interface Editing { memberId: string; week: string; draft: Record<string, string> }

export function CapacityView() {
  const { t, locale } = useLang();
  const { currentWeek, error: ctxError } = useCurrentWeek();
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const repo = getRepo();
  const n = (v: number) => fmtNum(locale, v, 0);

  // ?week= inválido (formato, data impossível, não-segunda) cai na semana atual.
  const week = currentWeek ? parseWeekParam(sp.get('week'), currentWeek) : '';

  const members = useAsync(() => repo.members(), []);
  const projects = useAsync(() => repo.projects(), []);
  const caps = useAsync(() => (week ? repo.capacity(week) : Promise.resolve([] as Capacity[])), [week]);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Edição é de uma semana só: trocar de semana descarta o rascunho e avisa.
  useEffect(() => {
    if (editing && editing.week !== week) {
      setEditing(null);
      setMsg({ tone: 'error', text: t.editingOtherWeek });
    }
  }, [week, editing, t]);

  const go = (w: string) => router.replace(`${path}?week=${w}`, { scroll: false });
  const capOf = (id: string): Capacity | undefined => caps.data?.find((c) => c.memberId === id);

  const startEdit = (c: Capacity) => {
    const draft: Record<string, string> = {};
    for (const p of projects.data ?? []) draft[p.id] = String(c.allocations.find((a) => a.projectId === p.id)?.hours ?? 0);
    setEditing({ memberId: c.memberId, week, draft });
    setMsg(null);
  };

  const save = async (memberId: string) => {
    if (!editing || !caps.data) return;
    const next: Allocation[] = [];
    for (const [projectId, raw] of Object.entries(editing.draft)) {
      const hours = Number(raw.replace(',', '.'));
      if (raw.trim() === '' || !Number.isFinite(hours) || hours < 0 || hours > 60) {
        setMsg({ tone: 'error', text: t.invalidHours });
        return;
      }
      if (hours > 0) next.push({ projectId, hours });
    }
    const current = capOf(memberId);
    setBusy(true);
    try {
      const saved = await repo.setAllocations(memberId, editing.week, next);
      caps.setData(caps.data.map((c) => (c.memberId === memberId ? saved : c)));
      setUndo({ memberId, weekStart: editing.week, before: current?.allocations ?? [] });
      setEditing(null);
      setMsg({ tone: 'ok', text: t.saved });
    } catch (e) {
      setMsg({ tone: 'error', text: errorText(e, t) });
    } finally {
      setBusy(false);
    }
  };

  const doUndo = async () => {
    if (!undo || !caps.data) return;
    setBusy(true);
    try {
      const restored = await repo.setAllocations(undo.memberId, undo.weekStart, undo.before);
      if (undo.weekStart === week) caps.setData(caps.data.map((c) => (c.memberId === undo.memberId ? restored : c)));
      setUndo(null);
      setMsg({ tone: 'ok', text: t.undone });
    } catch (e) {
      setMsg({ tone: 'error', text: errorText(e, t) });
    } finally {
      setBusy(false);
    }
  };

  const rows = (members.data ?? []).map((m) => ({ m, c: capOf(m.id) }));
  const error = ctxError ?? members.error ?? projects.error ?? caps.error;
  const loading = !currentWeek || members.loading || projects.loading || caps.loading;

  return (
    <div className="stack">
      <header className="page-head">
        <h1>{t.capacityPageTitle}</h1>
        <p className="lead">{t.capacityPageLead}</p>
      </header>
      {week && (
        <nav className="week-nav" aria-label={t.weekLabel}>
          <button type="button" className="btn btn-ghost btn-icon" onClick={() => go(shiftDays(week, -7))} aria-label={t.prevWeek}>←</button>
          <p className="week-now" aria-live="polite">
            <strong>{longDate(locale, week)}</strong>
            {week !== currentWeek && <button type="button" className="btn btn-link" onClick={() => go(currentWeek ?? week)}>{t.thisWeek}</button>}
          </p>
          <button type="button" className="btn btn-ghost btn-icon" onClick={() => go(shiftDays(week, 7))} aria-label={t.nextWeek}>→</button>
        </nav>
      )}
      <LoadState loading={loading} error={error} onRetry={() => { members.reload(); caps.reload(); }} />
      {msg && <Notice tone={msg.tone === 'error' ? 'error' : 'ok'}>{msg.text}</Notice>}
      {caps.data && members.data && (
        <Panel title={`${t.capacityPageTitle} · ${longDate(locale, week)}`} id="cap-table">
          <div className="table-wrap">
            <table className="cap-table">
              <thead>
                <tr>
                  <th scope="col">{t.colPerson}</th>
                  <th scope="col" className="num">{t.colAvailable}</th>
                  <th scope="col" className="num">{t.colAllocated}</th>
                  <th scope="col">{t.colBar}</th>
                  <th scope="col">{t.colStatus}</th>
                  <th scope="col"><span className="sr-only">{t.colActions}</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ m, c }) => {
                  if (!c) return null;
                  const total = totalHours(c);
                  const s = statusOf(c);
                  const scale = Math.max(c.availableHours, total, 1);
                  const fillPct = (Math.min(total, scale) / scale) * 100;
                  const overPct = total > c.availableHours ? ((total - c.availableHours) / scale) * 100 : 0;
                  const isEditing = editing?.memberId === m.id && editing.week === week;
                  const label =
                    s.kind === 'over' ? t.statusOver(n(s.hours)) : s.kind === 'under' ? t.statusUnder(n(s.hours)) : s.kind === 'none' ? t.statusNoAvailability : t.statusOk;
                  return (
                    <tr key={m.id} className={`${isEditing ? 'editing ' : ''}row-${s.kind}`}>
                      <th scope="row" className="col-person">
                        <span className="person">{m.name}</span>
                        <span className="muted small"> {t.roles[m.role]}</span>
                      </th>
                      <td className="num col-avail"><span className="cell-label">{t.colAvailable}</span>{n(c.availableHours)} {t.hours}</td>
                      <td className="num col-alloc"><span className="cell-label">{t.colAllocated}</span>{n(total)} {t.hours}</td>
                      <td className="col-bar">
                        <div className="bar" role="presentation">
                          <div className="bar-fill" style={{ width: `${fillPct - overPct}%` }} />
                          {overPct > 0 && <div className="bar-over" style={{ width: `${overPct}%` }} />}
                        </div>
                      </td>
                      <td className="col-status"><StatusTag kind={s.kind}>{label}</StatusTag></td>
                      <td className="actions col-act">
                        {!isEditing && (
                          <button type="button" className="btn btn-ghost" onClick={() => startEdit(c)} aria-label={`${t.edit}: ${m.name}`}>{t.edit}</button>
                        )}
                        {undo?.memberId === m.id && undo.weekStart === week && !isEditing && (
                          <button type="button" className="btn btn-ghost" onClick={doUndo} disabled={busy} aria-label={`${t.undo}: ${m.name}`}>{t.undo}</button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {editing && editing.week === week && (
            <form className="edit-form" aria-label={t.edit} onSubmit={(e) => { e.preventDefault(); void save(editing.memberId); }}>
              <fieldset>
                <legend>{members.data.find((x) => x.id === editing.memberId)?.name}</legend>
                <div className="field-grid">
                  {(projects.data ?? []).map((p) => (
                    <label key={p.id} className="field">
                      <span>{p.name}</span>
                      <input
                        inputMode="decimal"
                        value={editing.draft[p.id] ?? '0'}
                        onChange={(e) => setEditing({ ...editing, draft: { ...editing.draft, [p.id]: e.target.value } })}
                        aria-label={t.projectLabel(p.name)}
                      />
                    </label>
                  ))}
                </div>
                <p className="muted small">
                  {t.total}: {n(Object.values(editing.draft).reduce((s, v) => s + (Number(v.replace(',', '.')) || 0), 0))} {t.hours}
                </p>
                <div className="form-actions">
                  <button type="submit" className="btn btn-primary" disabled={busy}>{t.save}</button>
                  <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>{t.cancel}</button>
                </div>
              </fieldset>
            </form>
          )}
        </Panel>
      )}
    </div>
  );
}
