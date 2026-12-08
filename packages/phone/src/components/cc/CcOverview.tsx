import React, { useEffect, useState } from 'react';
import { Plus, X, Trophy } from 'lucide-react';
import { ThemeConfig } from '../../lib/theme';
import { cn } from '../../lib/utils';
import { apiFetch } from '../../bytelight';
import { todayYmd } from '../../lib/local-date';
import { DeskWin, deskLookOn } from '../DeskBits';
import { DeskEventForm, Ticket } from './CcDeskBits';
import { dayName, flipDigits, jarFill, monthName, shortDay } from '../../lib/cc-desk';

const CC_API = '/api/cc';

interface CcSubPageProps {
  themeConfig: ThemeConfig;
  themeMode: 'light' | 'dark';
  /** Desktop look: the door to Quests, where her to-dos live. */
  onOpenQuests?: () => void;
}

interface ScratchItem {
  type: 'note' | 'task' | 'event';
  id: string;
  text: string;
  time?: string;
}

function todayStr(): string {
  return todayYmd();
}

export function CcOverview({ themeConfig, themeMode, onOpenQuests }: CcSubPageProps) {
  const colors = themeConfig[themeMode];
  // Desktop look (her approved drawing, 2026-12-07): no tasks in here, Quests has them.
  const desk = deskLookOn();
  const [addingEvent, setAddingEvent] = useState(false);
  const [writingNote, setWritingNote] = useState(false);
  const [loading, setLoading] = useState(true);
  const [taskCount, setTaskCount] = useState(0);
  const [events, setEvents] = useState<any[]>([]);
  const [petAlerts, setPetAlerts] = useState<any[]>([]);
  const [scratch, setScratch] = useState<ScratchItem[]>([]);
  const [wins, setWins] = useState<any[]>([]);
  const [countdowns, setCountdowns] = useState<any[]>([]);

  const [note, setNote] = useState('');
  const [showCd, setShowCd] = useState(false);
  const [cdTitle, setCdTitle] = useState('');
  const [cdDate, setCdDate] = useState('');

  async function load() {
    setLoading(true);
    try {
      const today = todayStr();
      const [taskRes, eventRes, petRes, scratchRes, winRes, cdRes] = await Promise.all([
        desk ? Promise.resolve({ tasks: [] }) : apiFetch(`${CC_API}/tasks?status=active`).then((r) => r.json()),
        apiFetch(`${CC_API}/events?start_date=${today}&end_date=${today}`).then((r) => r.json()),
        desk ? Promise.resolve({ items: [] }) : apiFetch(`${CC_API}/pets/upcoming?days=2`).then((r) => r.json()),
        apiFetch(`${CC_API}/scratchpad`).then((r) => r.json()),
        apiFetch(`${CC_API}/wins?date=${today}`).then((r) => r.json()),
        apiFetch(`${CC_API}/countdowns`).then((r) => r.json()),
      ]);
      setTaskCount((taskRes.tasks || []).length);
      setEvents(eventRes.events || []);
      setPetAlerts((petRes.items || []).filter((p: any) => p.overdue || p.isToday));
      const items: ScratchItem[] = [
        ...(scratchRes.events || []).map((e: any) => ({ type: 'event' as const, id: e.id, text: e.title, time: e.start_time })),
        ...(scratchRes.tasks || []).map((t: any) => ({ type: 'task' as const, id: t.id, text: t.text })),
        ...(scratchRes.notes || []).map((n: any) => ({ type: 'note' as const, id: n.id, text: n.text })),
      ];
      setScratch(items);
      setWins(winRes.wins || []);
      setCountdowns((cdRes.countdowns || []).filter((c: any) => c.days_until >= 0).slice(0, 6));
    } catch {
      /* empty */
    }
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function addNote() {
    if (!note.trim()) return;
    await apiFetch(`${CC_API}/scratchpad/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: note.trim(), created_by: 'user' }),
    });
    setNote('');
    await load();
  }

  async function deleteNote(id: string) {
    await apiFetch(`${CC_API}/scratchpad/notes/${id}`, { method: 'DELETE' });
    await load();
  }

  async function addCountdown() {
    if (!cdTitle.trim() || !cdDate) return;
    await apiFetch(`${CC_API}/countdowns`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: cdTitle.trim(), target_date: cdDate }),
    });
    setCdTitle('');
    setCdDate('');
    setShowCd(false);
    await load();
  }

  async function deleteCountdown(id: string) {
    await apiFetch(`${CC_API}/countdowns/${id}`, { method: 'DELETE' });
    await load();
  }

  async function addEventToday(ev: { title: string; time: string; category: string }) {
    await apiFetch(`${CC_API}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: ev.title, start_date: todayStr(), start_time: ev.time || undefined, category: ev.category }),
    });
    setAddingEvent(false);
    await load();
  }

  if (desk) {
    const today = todayStr();
    const hot = { ['--dk-bar' as string]: 'var(--dk-highlight)', ['--dk-on-bar' as string]: 'var(--dk-on-highlight,var(--dk-ink))' };
    const notes = scratch.filter((it) => it.type === 'note');
    const sorted = [...events].sort((a, b) => String(a.start_time || '').localeCompare(String(b.start_time || '')));
    return (
      <>
        <DeskWin title="today.pad" style={hot} right={loading ? 'opening…' : events.length === 0 ? 'nothing on' : `${events.length} ${events.length === 1 ? 'thing' : 'things'} on`}>
          <div className="dk-cc-perf" aria-hidden />
          <div className="dk-cc-day">
            <div className="dk-cc-big"><small>{dayName(today)}</small><b>{Number(today.slice(8))}</b><small>{monthName(today)}</small></div>
            <div className="dk-cc-on">
              {!loading && sorted.length === 0 && <span className="dk-cc-free">Nothing on.<br />The day is yours.</span>}
              {sorted.map((ev) => <Ticket key={ev.id} event={ev} />)}
              <button type="button" className="dk-jbtn dk-cc-add" aria-expanded={addingEvent} onClick={() => setAddingEvent(!addingEvent)}>+ put something on today</button>
            </div>
          </div>
          <div className="dk-ltools dk-ltools-top"><span>to-dos live in Quests</span>{onOpenQuests && <button type="button" className="dk-jbtn" onClick={onOpenQuests}>open Quests ▸</button>}</div>
        </DeskWin>
        {addingEvent && <DeskEventForm dayLabel="today" onCancel={() => setAddingEvent(false)} onSave={addEventToday} />}

        <DeskWin title="countdowns.clk" slot={5} right="days to go">
          <div className="dk-cc-flips">
            {countdowns.map((c) => (
              <div key={c.id} className="dk-cc-flip">
                <div className="dk-cc-digits" role="img" aria-label={c.days_until === 0 ? 'today' : `${c.days_until} days`}>{flipDigits(c.days_until).map((d, i) => <b key={i}>{d}</b>)}</div>
                <small>{c.title}</small>
                <span>{c.days_until === 0 ? 'today' : shortDay(c.target_date)} <button type="button" className="dk-cc-x" aria-label={`Stop counting to ${c.title}`} onClick={() => deleteCountdown(c.id)}>✕</button></span>
              </div>
            ))}
            <button type="button" className="dk-cc-flip dk-cc-flipadd" aria-expanded={showCd} onClick={() => setShowCd(!showCd)}>
              <div className="dk-cc-digits" aria-hidden><b>+</b></div>
              <small>count to…</small>
            </button>
          </div>
        </DeskWin>
        {showCd && (
          <DeskWin title="new_countdown.txt" tilt={0} slot={5} className="dk-bpop dk-cc-pop" right={<button type="button" className="dk-apps-back" aria-label="Close" onClick={() => setShowCd(false)}>✕</button>}>
            <div className="dk-lrow"><span className="dk-cc-lab">counting to</span><input className="dk-lfield" placeholder="Title" value={cdTitle} onChange={(e) => setCdTitle(e.target.value)} aria-label="What you are counting to" /></div>
            <div className="dk-lrow"><span className="dk-cc-lab">on</span><input type="date" className="dk-ldate dk-cc-date" value={cdDate} min={today} onChange={(e) => setCdDate(e.target.value)} aria-label="The day" /></div>
            <div className="dk-ltools"><button type="button" className="dk-jbtn" onClick={() => setShowCd(false)}>cancel</button><button type="button" className="dk-lbig" disabled={!cdTitle.trim() || !cdDate} onClick={addCountdown}>START COUNTING ▸</button></div>
          </DeskWin>
        )}

        <DeskWin title="scratchpad/" slot={0} right={`${notes.length} ${notes.length === 1 ? 'note' : 'notes'}`}>
          <div className="dk-cc-stickies">
            {notes.map((n, i) => (
              <div key={n.id} className="dk-cc-sticky" data-c={i % 3}>
                {n.text}
                <button type="button" className="dk-cc-x" aria-label="Peel this note off" onClick={() => deleteNote(n.id)}>✕</button>
              </div>
            ))}
            {writingNote ? (
              <div className="dk-cc-sticky dk-cc-writing" data-c={notes.length % 3}>
                <textarea autoFocus rows={3} placeholder="Quick note…" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Quick note" />
                <span><button type="button" className="dk-cc-x" aria-label="Never mind" onClick={() => { setWritingNote(false); setNote(''); }}>✕</button><button type="button" className="dk-jbtn" disabled={!note.trim()} onClick={async () => { await addNote(); setWritingNote(false); }}>stick it</button></span>
              </div>
            ) : (
              <button type="button" className="dk-cc-sticky dk-cc-stickynew" onClick={() => setWritingNote(true)}>+ quick note</button>
            )}
          </div>
        </DeskWin>

        <DeskWin title="wins.jar" slot={2} right="today">
          <div className="dk-cc-jarrow">
            <div className="dk-cc-jar" aria-hidden><i /><div style={{ ['--fill' as string]: `${jarFill(wins.length)}%` }}>{wins.slice(0, 9).map((_, i) => <b key={i} />)}</div></div>
            <div className="dk-cc-wins">
              <b>{wins.length === 0 ? 'Empty so far' : `${wins.length} ${wins.length === 1 ? 'win' : 'wins'} today`}</b>
              {wins.length === 0 ? <span>Anything that goes right today lands in here.</span> : wins.map((w, i) => <span key={i}>{w.text || w.description || w.title}</span>)}
            </div>
          </div>
        </DeskWin>
      </>
    );
  }

  const card = cn('rounded-2xl border p-3 mb-3', colors.panelBg, colors.panelBorder);
  const title = cn('text-[11px] font-bold uppercase tracking-[0.12em] mb-2', colors.textMuted);
  const input = cn('rounded-lg border px-3 py-2 text-sm bg-transparent', colors.panelBorder, colors.textMain);

  if (loading) return <div className={cn('rounded-2xl border p-3 backdrop-blur-md text-xs py-6 text-center', colors.panelBg, colors.panelBorder, colors.textMuted)}>Loading…</div>;

  return (
    <>
      {/* Summary */}
      <div className="grid grid-cols-3 gap-2 mb-3">
        {[
          [taskCount, 'tasks'],
          [events.length, 'today'],
          [petAlerts.length, 'alerts'],
        ].map(([v, l]) => (
          <div key={l} className={cn('rounded-2xl border p-2.5 text-center', colors.panelBg, colors.panelBorder)}>
            <div className={cn('text-lg font-bold', colors.textMain)}>{v as number}</div>
            <div className={cn('text-[10px] uppercase', colors.textMuted)}>{l as string}</div>
          </div>
        ))}
      </div>

      {/* Today's scratchpad */}
      <div className={card}>
        <div className={title}>Today</div>
        <div className="flex gap-2 mb-2">
          <input
            className={cn(input, 'flex-1')}
            placeholder="Quick note…"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addNote()}
          />
          <button onClick={addNote} className="rounded-lg px-3 bytelight-on-accent" style={{ background: colors.accent }}>
            <Plus size={16} />
          </button>
        </div>
        {scratch.length === 0 ? (
          <div className={cn('text-xs py-2 text-center', colors.textMuted)}>Nothing yet today.</div>
        ) : (
          scratch.map((it) => (
            <div key={`${it.type}-${it.id}`} className="flex items-center gap-2 py-1.5">
              <span
                className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase shrink-0"
                style={{ background: 'rgba(127,127,127,0.15)', color: 'var(--bytelight-text-muted)' }}
              >
                {it.type}
              </span>
              {it.time && <span className={cn('text-[11px]', colors.textMuted)}>{it.time}</span>}
              <span className={cn('flex-1 text-sm truncate', colors.textMain)}>{it.text}</span>
              {it.type === 'note' && (
                <button onClick={() => deleteNote(it.id)} className={cn('p-0.5', colors.textMuted)}>
                  <X size={13} />
                </button>
              )}
            </div>
          ))
        )}
      </div>

      {/* Pet alerts */}
      {petAlerts.length > 0 && (
        <div className={card} style={{ borderColor: colors.accent }}>
          <div className={title}>Pet care needed</div>
          {petAlerts.map((a, i) => (
            <div key={i} className="flex items-center gap-2 py-1">
              <span className={cn('text-sm font-semibold', colors.textMain)}>{a.pet}</span>
              <span className={cn('flex-1 text-xs truncate', colors.textMuted)}>{a.name}</span>
              <span className="text-[10px] font-semibold" style={{ color: colors.accent, opacity: 0.9 }}>
                {a.overdue ? 'Overdue' : 'Today'}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Wins */}
      {wins.length > 0 && (
        <div className={card}>
          <div className={cn(title, 'flex items-center gap-1.5')}>
            <Trophy size={12} /> Wins today
          </div>
          {wins.map((w, i) => (
            <div key={i} className={cn('text-sm py-1', colors.textMain)}>
              {w.text || w.description || w.title}
            </div>
          ))}
        </div>
      )}

      {/* Countdowns */}
      <div className={card}>
        <div className="flex items-center justify-between mb-2">
          <span className={title} style={{ marginBottom: 0 }}>Countdowns</span>
          <button onClick={() => setShowCd(!showCd)} className="rounded-full p-1 bytelight-on-accent" style={{ background: colors.accent }}>
            <Plus size={13} />
          </button>
        </div>
        {showCd && (
          <div className="flex gap-2 mb-2">
            <input className={cn(input, 'flex-1')} placeholder="Title" value={cdTitle} onChange={(e) => setCdTitle(e.target.value)} />
            <input className={input} type="date" value={cdDate} onChange={(e) => setCdDate(e.target.value)} />
            <button onClick={addCountdown} className="rounded-lg px-3 text-xs font-semibold bytelight-on-accent" style={{ background: colors.accent }}>
              Add
            </button>
          </div>
        )}
        {countdowns.length === 0 ? (
          <div className={cn('text-xs py-2 text-center', colors.textMuted)}>No countdowns.</div>
        ) : (
          countdowns.map((c) => (
            <div key={c.id} className="flex items-center gap-2 py-1.5">
              <span className={cn('flex-1 text-sm truncate', colors.textMain)}>{c.title}</span>
              <span className={cn('text-xs', colors.textMuted)}>
                {c.days_until === 0 ? 'Today' : `${c.days_until}d`}
              </span>
              <button onClick={() => deleteCountdown(c.id)} className={cn('p-0.5', colors.textMuted)}>
                <X size={13} />
              </button>
            </div>
          ))
        )}
      </div>
    </>
  );
}
