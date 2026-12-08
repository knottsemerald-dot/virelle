// Pieces the Command Center pages share in the Desktop look: an event ticket,
// the crooked new_event.txt window, and the "are you sure" window.
// Styles: `.dk-cc-*` at the end of DesktopSkin.css.
import React, { useState } from 'react';
import { DeskWin } from '../DeskBits';
import { EVENT_KINDS, eventTone, ticketTime } from '../../lib/cc-desk';

export interface CcEventRow {
  id: string;
  title: string;
  start_date: string;
  start_time: string | null;
  category: string;
}

/** One event as a ticket: a time stub, a perforation, then what it is. */
export function Ticket({ event, onRemove }: { event: CcEventRow; onRemove?: () => void }) {
  const t = ticketTime(event.start_time);
  return (
    <div className="dk-cc-tik">
      <span className="dk-cc-stub">{t.big}<small>{t.small}</small></span>
      <span className="dk-cc-tikname"><i className="dk-cc-dot" data-tone={eventTone(event.category)} aria-hidden />{event.title}</span>
      {onRemove && <button type="button" className="dk-cc-x" aria-label={`Remove ${event.title}`} onClick={onRemove}>✕</button>}
    </div>
  );
}

/** new_event.txt: what, when (or all day), what kind. */
export function DeskEventForm({ dayLabel, onCancel, onSave }: {
  dayLabel: string;
  onCancel: () => void;
  onSave: (event: { title: string; time: string; category: string }) => Promise<void> | void;
}) {
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('');
  const [allDay, setAllDay] = useState(true);
  const [category, setCategory] = useState('default');
  const [busy, setBusy] = useState(false);
  const ready = title.trim().length > 0 && (allDay || time !== '') && !busy;
  async function save() {
    if (!ready) return;
    setBusy(true);
    try { await onSave({ title: title.trim(), time: allDay ? '' : time, category }); } finally { setBusy(false); }
  }
  return (
    <DeskWin title="new_event.txt" tilt={1} slot={3} className="dk-bpop dk-bpop-right dk-cc-pop" right={<button type="button" className="dk-apps-back" aria-label="Close" onClick={onCancel}>✕</button>}>
      <div className="dk-lrow"><span className="dk-cc-lab">what</span><input className="dk-lfield" placeholder="Event title" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} aria-label="Event title" /></div>
      <div className="dk-lrow"><span className="dk-cc-lab">on</span><span className="dk-cc-val">{dayLabel}</span></div>
      <div className="dk-lrow">
        <span className="dk-cc-lab">when</span>
        <input type="time" className="dk-wk-time" data-empty={allDay || undefined} disabled={allDay} value={allDay ? '' : time} onChange={(e) => setTime(e.target.value)} aria-label="Start time" />
        <span className="dk-cc-val dk-cc-right">all day</span>
        <button type="button" role="switch" aria-checked={allDay} aria-label="All day" className="dk-switch" data-on={allDay} onClick={() => setAllDay(!allDay)}><b data-side="on">ON</b><b data-side="off">OFF</b></button>
      </div>
      <div className="dk-lrow"><span className="dk-cc-lab">kind</span>{EVENT_KINDS.map((k) => <button key={k.id} type="button" className="dk-lchip" data-on={category === k.id || undefined} aria-pressed={category === k.id} onClick={() => setCategory(k.id)}>{k.label}</button>)}</div>
      <div className="dk-ltools"><button type="button" className="dk-jbtn" onClick={onCancel}>cancel</button><button type="button" className="dk-lbig" disabled={!ready} onClick={save}>PUT IT ON THE CALENDAR ▸</button></div>
    </DeskWin>
  );
}

/** A centred "are you sure" window over the page. */
export function DeskAsk({ title, detail, yes, onYes, onNo }: { title: string; detail?: string; yes: string; onYes: () => void; onNo: () => void }) {
  return (
    <div className="dk-gover dk-mover dk-lb-over dk-pk-ask" data-desk="" onClick={onNo}>
      <section className="dk-win dk-bwin dk-lb-sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} style={{ ['--dk-bar' as string]: 'var(--dk-highlight)', ['--dk-on-bar' as string]: 'var(--dk-on-highlight,var(--dk-ink))' }}>
        <div className="dk-bar"><span className="dk-bar-title">are_you_sure.txt</span></div>
        <p className="dk-bline"><b>{title}</b>{detail && <small>{detail}</small>}</p>
        <div className="dk-ltools dk-ltools-top">
          <button type="button" className="dk-jbtn" onClick={onNo}>cancel</button>
          <button type="button" className="dk-lbig" onClick={onYes}>{yes}</button>
        </div>
      </section>
    </div>
  );
}
