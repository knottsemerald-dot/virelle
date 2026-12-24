import React from 'react';
import { Pencil, ArrowRight, Check, X } from 'lucide-react';
import { BOARD_STRIPS, boardDay, draftIdeas, pinnedBy, stripNotes, stripTitle, type WorkboardLimits, type WorkboardNote, type WorkboardWhere } from '../bytelight/workboard';

// The Workboard, drawn: the second tab of workbench.exe. State lives in
// useWorkboard; these two pieces only draw what they are handed. WorkboardBody
// goes inside the room's window, WorkboardPops are the crooked little windows
// that float over it.

export interface WorkboardDeskProps {
  /** null while the first read is out. */
  notes: WorkboardNote[] | null;
  limits: WorkboardLimits;
  /** A plain line shown instead of the cork (not installed, not answering). */
  quiet: string | null;
  names: Record<string, string>;
  ownerName: string;
  draft: string;
  pinning: boolean;
  onDraft: (value: string) => void;
  onPin: () => void;
  busy: boolean;
  trouble: string | null;
  onClearTrouble: () => void;
  moving: WorkboardNote | null;
  onMove: (note: WorkboardNote | null) => void;
  onMoveTo: (where: WorkboardWhere) => void;
  building: WorkboardNote | null;
  onBuild: (note: WorkboardNote | null) => void;
  onBuildConfirm: () => void;
  unpinning: WorkboardNote | null;
  onUnpin: (note: WorkboardNote | null) => void;
  onUnpinConfirm: () => void;
  editing: WorkboardNote | null;
  editText: string;
  editDetail: string;
  onEdit: (note: WorkboardNote | null) => void;
  onEditText: (value: string) => void;
  onEditDetail: (value: string) => void;
  onEditSave: () => void;
  now?: Date;
}

const TILTS = ['a', 'b', 'c', 'd', 'e', 'f'] as const;

function Card({ note, index, p }: { note: WorkboardNote; index: number; p: WorkboardDeskProps }) {
  const who = pinnedBy(note.by, p.names, p.ownerName);
  const scribbler = note.scribble ? pinnedBy(note.scribble.by, p.names, p.ownerName) : null;
  return (
    <article className="dk-board-card" data-tilt={TILTS[index % TILTS.length]}>
      <i className="dk-board-pin" aria-hidden />
      <span className="dk-board-by" aria-label={`Pinned by ${who.name}`}>{who.initial}</span>
      <b className="dk-board-idea">{note.text}</b>
      {note.detail && <p className="dk-board-detail">{note.detail}</p>}
      {note.scribble && scribbler && <p className="dk-board-scrib" data-by={note.scribble.by}><b>{scribbler.initial}:</b> {note.scribble.text}</p>}
      <div className="dk-bench-tools">
        <button type="button" className="dk-bench-tool" data-tool="pencil" aria-label={`Rewrite ${note.text}`} onClick={() => p.onEdit(note)}><Pencil size={15} strokeWidth={2.4} aria-hidden /></button>
        <button type="button" className="dk-bench-tool" data-tool="move" aria-label={`Move ${note.text}`} onClick={() => p.onMove(note)}><ArrowRight size={15} strokeWidth={2.6} aria-hidden /></button>
        <button type="button" className="dk-bench-tool" data-tool="done" aria-label={`Call ${note.text} built`} onClick={() => p.onBuild(note)}><Check size={15} strokeWidth={2.8} aria-hidden /></button>
        <button type="button" className="dk-bench-tool" data-tool="toss" aria-label={`Take down ${note.text}`} onClick={() => p.onUnpin(note)}><X size={15} strokeWidth={2.6} aria-hidden /></button>
      </div>
    </article>
  );
}

export function WorkboardBody(p: WorkboardDeskProps) {
  const ideas = draftIdeas(p.draft);
  const off = p.pinning || !!p.quiet;
  if (p.quiet) return <p className="dk-bench-quiet">{p.quiet}</p>;
  const notes = p.notes;
  const built = notes ? stripNotes(notes, 'built') : [];
  let tilt = 0;
  return (
    <>
      <form className="dk-board-slipwrap" onSubmit={(e) => { e.preventDefault(); if (ideas && !off) p.onPin(); }}>
        <div className="dk-board-slip">
          <i className="dk-board-pin" aria-hidden />
          <textarea
            value={p.draft} rows={Math.min(6, Math.max(1, p.draft.split('\n').length))} disabled={off}
            aria-label="An idea to pin. Several lines become several notes."
            placeholder="an idea, any size, any state…"
            onChange={(e) => p.onDraft(e.currentTarget.value)}
          />
          <button type="submit" className="dk-board-pinbtn" disabled={off || !ideas}>{p.pinning ? 'pinning…' : ideas > 1 ? `pin ${ideas}` : 'pin it'}</button>
        </div>
      </form>

      {!notes ? <p className="dk-bench-quiet">looking over the board…</p> : (
        <div className="dk-board-cork">
          {notes.length === 0 && (
            <div className="dk-board-notes"><p className="dk-board-card dk-board-blank" data-tilt="a"><i className="dk-board-pin" aria-hidden />Nothing pinned yet. Got an idea? Any size. Stick it up here before it gets away.</p></div>
          )}
          {notes.length > 0 && BOARD_STRIPS.map((strip, s) => {
            const here = stripNotes(notes, strip.where);
            return (
              <React.Fragment key={strip.where}>
                <h3 className="dk-board-band" data-strip={strip.where} data-lean={s % 2 ? 'r' : 'l'}>{strip.title}<small>{strip.aside}</small></h3>
                <div className="dk-board-notes">
                  {here.length === 0 && <p className="dk-board-none">nothing here right now</p>}
                  {here.map((note) => <Card key={note.id} note={note} index={tilt++} p={p} />)}
                </div>
              </React.Fragment>
            );
          })}
        </div>
      )}

      {built.length > 0 && (
        <div className="dk-board-shelf">
          <h3 className="dk-board-band" data-strip="built">built<small>the trophy shelf</small></h3>
          {built.map((note) => (
            <div key={note.id} className="dk-board-built">
              <span className="dk-board-ck" aria-hidden>built<br />{boardDay(note.builtAt, p.now)}</span>
              <span className="dk-board-builtwords"><s>{note.text}</s>{note.detail ? ` · ${note.detail}` : ''}</span>
              <button type="button" className="dk-bench-tool" data-tool="move" aria-label={`Take ${note.text} back off the shelf`} onClick={() => p.onMove(note)}><ArrowRight size={15} strokeWidth={2.6} aria-hidden /></button>
              <button type="button" className="dk-bench-tool" data-tool="toss" aria-label={`Take down ${note.text}`} onClick={() => p.onUnpin(note)}><X size={15} strokeWidth={2.6} aria-hidden /></button>
            </div>
          ))}
          <div className="dk-bench-plank" aria-hidden />
        </div>
      )}
    </>
  );
}

const Dots = () => <span className="dk-dots" aria-hidden><i /><i /><i /></span>;

export function WorkboardPops(p: WorkboardDeskProps) {
  return (
    <>
      {p.trouble && (
        <div className="dk-gover dk-mover dk-bench-over" data-desk="" onClick={p.onClearTrouble}>
          <section className="dk-win dk-bench-pop" data-tilt="r" role="alertdialog" aria-label="Something went wrong" onClick={(e) => e.stopPropagation()}>
            <div className="dk-bar"><span className="dk-bar-title">uh_oh.txt</span><Dots /></div>
            <p>{p.trouble}</p>
            <div className="dk-bench-row"><button type="button" className="dk-bench-btn" data-go="" onClick={p.onClearTrouble}>okay</button></div>
          </section>
        </div>
      )}

      {p.moving && (
        <div className="dk-gover dk-mover dk-bench-over" data-desk="" onClick={() => !p.busy && p.onMove(null)}>
          <section className="dk-win dk-bench-pop" data-tilt="l" role="dialog" aria-label={`Move ${p.moving.text}`} onClick={(e) => e.stopPropagation()}>
            <div className="dk-bar"><span className="dk-bar-title">move.txt</span><Dots /></div>
            <p>Move <b>{p.moving.text}</b> to…</p>
            <div className="dk-board-choose">
              {[...BOARD_STRIPS].reverse().map((strip) => (
                <button key={strip.where} type="button" data-strip={strip.where} disabled={p.busy || p.moving!.where === strip.where} onClick={() => p.onMoveTo(strip.where)}>
                  {strip.title}{p.moving!.where === strip.where ? ' (it is here)' : ''}
                </button>
              ))}
            </div>
            <div className="dk-bench-row"><button type="button" className="dk-bench-btn" disabled={p.busy} onClick={() => p.onMove(null)}>leave it</button></div>
          </section>
        </div>
      )}

      {p.building && (
        <div className="dk-gover dk-mover dk-bench-over" data-desk="" onClick={() => !p.busy && p.onBuild(null)}>
          <section className="dk-win dk-bench-pop" data-tilt="r" role="alertdialog" aria-label={`Is ${p.building.text} built?`} onClick={(e) => e.stopPropagation()}>
            <div className="dk-bar"><span className="dk-bar-title">built.txt</span><Dots /></div>
            <p>Is <b>{p.building.text}</b> built? It goes on the trophy shelf with today's date. You can take it back down any time.</p>
            <div className="dk-bench-row">
              <button type="button" className="dk-bench-btn" disabled={p.busy} onClick={() => p.onBuild(null)}>not yet</button>
              <button type="button" className="dk-bench-btn" data-go="" disabled={p.busy} onClick={p.onBuildConfirm}>{p.busy ? 'shelving…' : "it's built"}</button>
            </div>
          </section>
        </div>
      )}

      {p.unpinning && (
        <div className="dk-gover dk-mover dk-bench-over" data-desk="" onClick={() => !p.busy && p.onUnpin(null)}>
          <section className="dk-win dk-bench-pop" data-tilt="l" role="alertdialog" aria-label={`Take down ${p.unpinning.text}?`} onClick={(e) => e.stopPropagation()}>
            <div className="dk-bar"><span className="dk-bar-title">unpin.txt</span><Dots /></div>
            <p>Take down <b>{p.unpinning.text}</b>? The idea is gone for good.</p>
            <div className="dk-bench-row">
              <button type="button" className="dk-bench-btn" disabled={p.busy} onClick={() => p.onUnpin(null)}>leave it up</button>
              <button type="button" className="dk-bench-btn" data-go="" disabled={p.busy} onClick={p.onUnpinConfirm}>{p.busy ? 'unpinning…' : 'take it down'}</button>
            </div>
          </section>
        </div>
      )}

      {p.editing && (
        <div className="dk-gover dk-mover dk-bench-over" data-desk="" onClick={() => !p.busy && p.onEdit(null)}>
          <form className="dk-win dk-bench-pop" data-tilt="r" aria-label={`Rewrite ${p.editing.text}`} onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); if (p.editText.trim()) p.onEditSave(); }}>
            <div className="dk-bar"><span className="dk-bar-title">note.txt</span><Dots /></div>
            <label className="dk-bench-ask">The idea
              <input type="text" value={p.editText} maxLength={p.limits.textMax} autoFocus onChange={(e) => p.onEditText(e.currentTarget.value)} />
            </label>
            <label className="dk-bench-ask">A little more, if you want
              <textarea className="dk-board-more" value={p.editDetail} maxLength={p.limits.detailMax} rows={3} onChange={(e) => p.onEditDetail(e.currentTarget.value)} />
            </label>
            <div className="dk-bench-row">
              <button type="button" className="dk-bench-btn" disabled={p.busy} onClick={() => p.onEdit(null)}>never mind</button>
              <button type="submit" className="dk-bench-btn" data-go="" disabled={p.busy || !p.editText.trim()}>{p.busy ? 'pinning…' : 'pin it back'}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}

export { stripTitle };
