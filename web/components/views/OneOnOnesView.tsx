'use client';
import { useState, type FormEvent } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { getRepo, type DataRepo } from '../../lib/data';
import { useAsync } from '../../lib/useAsync';
import { useLang } from '../../lib/lang';
import { useCurrentWeek } from '../../lib/context';
import { errorText } from '../../lib/errors';
import { parseMemberParam } from '../../lib/params';
import type { OneOnOne } from '../../lib/types';
import type { Dict } from '../../lib/i18n';
import { Notice, Panel } from '../ui';
import { LoadState, longDate } from './Common';

export function OneOnOnesView() {
  const { t, locale } = useLang();
  const { currentWeek } = useCurrentWeek();
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const repo = getRepo();
  const members = useAsync(() => repo.members(), []);
  const memberId = members.data ? parseMemberParam(sp.get('member'), members.data.map((m) => m.id)) : undefined;
  const meetings = useAsync(() => repo.oneOnOnes(memberId), [memberId]);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [date, setDate] = useState('');
  const [newNotes, setNewNotes] = useState('');

  const pick = (id: string) => router.replace(`${path}?member=${id}`, { scroll: false });
  const replace = (o: OneOnOne) => meetings.setData((meetings.data ?? []).map((x) => (x.id === o.id ? o : x)));
  const dateValue = date || currentWeek || '';

  const run = async (fn: () => Promise<void>, ok: string) => {
    try {
      await fn();
      setMsg({ tone: 'ok', text: ok });
    } catch (e) {
      setMsg({ tone: 'error', text: errorText(e, t) });
    }
  };

  const create = (e: FormEvent) => {
    e.preventDefault();
    if (!memberId) return;
    return run(async () => {
      const created = await repo.createOneOnOne({ memberId, date: dateValue, notes: newNotes });
      meetings.setData([created, ...(meetings.data ?? [])]);
      setNewNotes('');
    }, t.created);
  };

  return (
    <div className="stack">
      <header className="page-head">
        <h1>{t.oneOnOnesTitle}</h1>
        <p className="lead">{t.oneOnOnesLead}</p>
      </header>
      <LoadState loading={members.loading} error={members.error} onRetry={members.reload} />
      {members.data && memberId && (
        <>
          <div className="toolbar">
            <label className="field-inline">
              <span>{t.memberLabel}</span>
              <select value={memberId} onChange={(e) => pick(e.target.value)}>
                {members.data.map((m) => <option key={m.id} value={m.id}>{m.name} · {t.roles[m.role]}</option>)}
              </select>
            </label>
          </div>
          {msg && <Notice tone={msg.tone === 'error' ? 'error' : 'ok'}>{msg.text}</Notice>}

          <Panel title={t.newOneOnOne} id="new-1on1">
            <form className="new-form" onSubmit={create}>
              <label className="field">
                <span>{t.dateLabel}</span>
                <input type="date" value={dateValue} onChange={(e) => setDate(e.target.value)} required />
              </label>
              <label className="field field-wide">
                <span>{t.notesLabel}</span>
                <textarea value={newNotes} onChange={(e) => setNewNotes(e.target.value)} maxLength={4000} rows={3} />
              </label>
              <button type="submit" className="btn btn-primary">{t.create}</button>
            </form>
          </Panel>

          <LoadState loading={meetings.loading} error={meetings.error} onRetry={meetings.reload} />
          {meetings.data && meetings.data.length === 0 && <p className="muted">{t.noOneOnOnes}</p>}
          {meetings.data?.map((o) => (
            <MeetingCard key={o.id} o={o} locale={locale} t={t} onSaved={replace} onRun={run} repo={repo} />
          ))}
        </>
      )}
    </div>
  );
}

function MeetingCard({
  o, locale, t, onSaved, onRun, repo,
}: {
  o: OneOnOne; locale: string; t: Dict; onSaved: (o: OneOnOne) => void;
  onRun: (fn: () => Promise<void>, ok: string) => Promise<void>; repo: DataRepo;
}) {
  const [notes, setNotes] = useState(o.notes);
  const [newItem, setNewItem] = useState('');
  const open = o.actionItems.filter((i) => !i.done).length;

  // Atualização otimista: a marcação muda na hora; se a API recusar, volta ao estado anterior.
  const toggle = (id: string) => {
    const nextItems = o.actionItems.map((i) => ({ id: i.id, text: i.text, done: i.id === id ? !i.done : i.done }));
    onSaved({ ...o, actionItems: nextItems });
    return onRun(async () => {
      try {
        onSaved(await repo.patchOneOnOne(o.id, { actionItems: nextItems }));
      } catch (e) {
        onSaved(o);
        throw e;
      }
    }, t.itemUpdated);
  };

  const saveNotes = () =>
    onRun(async () => {
      onSaved(await repo.patchOneOnOne(o.id, { notes }));
    }, t.notesSaved);

  const addItem = (e: FormEvent) => {
    e.preventDefault();
    const text = newItem.trim();
    if (!text) return;
    return onRun(async () => {
      // Itens novos vão sem id: o servidor gera o id.
      onSaved(await repo.patchOneOnOne(o.id, { actionItems: [...o.actionItems, { text, done: false }] }));
      setNewItem('');
    }, t.itemAdded);
  };

  return (
    <Panel title={longDate(locale, o.date)} id={`o-${o.id}`} actions={<span className="muted small">{t.openItems(open)}</span>}>
      <label className="field field-wide">
        <span>{t.notesLabel}</span>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={4000} />
      </label>
      <div className="form-actions">
        <button type="button" className="btn btn-ghost" onClick={saveNotes} disabled={notes === o.notes}>{t.saveNotes}</button>
      </div>
      <h3 className="h3">{t.actionItemsTitle}</h3>
      {o.actionItems.length === 0 && <p className="muted small">{t.noActionItems}</p>}
      <ul className="checklist">
        {o.actionItems.map((i) => (
          <li key={i.id}>
            <label className={i.done ? 'check done' : 'check'}>
              <input type="checkbox" checked={i.done} onChange={() => toggle(i.id)} />
              <span>{i.text}</span>
            </label>
          </li>
        ))}
      </ul>
      <form className="inline-form" onSubmit={addItem}>
        <label className="field">
          <span className="sr-only">{t.actionItemPlaceholder}</span>
          <input value={newItem} onChange={(e) => setNewItem(e.target.value)} placeholder={t.actionItemPlaceholder} maxLength={500} />
        </label>
        <button type="submit" className="btn btn-ghost">{t.addActionItem}</button>
      </form>
    </Panel>
  );
}

