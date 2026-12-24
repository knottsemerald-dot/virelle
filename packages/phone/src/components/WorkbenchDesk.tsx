import React, { useRef } from 'react';
import { Plus, Pencil, Download, X, Hammer, Pin } from 'lucide-react';
import { WorkboardBody, WorkboardPops, type WorkboardDeskProps } from './WorkboardDesk';
import { boardCount } from '../bytelight/workboard';
import { benchCount, benchDay, benchInitial, benchSize, benchSpec, workbenchFileUrl, workbenchThumbUrl, type WorkbenchLimits, type WorkbenchPiece } from '../bytelight/workbench';

// workbench.exe, drawn. State and uploads live in WorkbenchApp; this only
// draws what it is handed, so tests can render every state.

export interface WorkbenchDeskProps {
  onClose: () => void;
  /** null while the first read is out. */
  pieces: WorkbenchPiece[] | null;
  limits: WorkbenchLimits;
  /** A plain line shown instead of the pegboard (not installed, not answering). */
  quiet: string | null;
  names: Record<string, string>;
  /** Sound lengths in seconds, by piece id, once the phone has measured them. */
  lengths: Record<string, number>;
  onLength: (id: string, seconds: number) => void;
  landing: { name: string; percent: number; left: number } | null;
  trouble: string | null;
  onClearTrouble: () => void;
  onPick: (files: File[]) => void;
  viewing: WorkbenchPiece | null;
  onView: (piece: WorkbenchPiece | null) => void;
  taping: WorkbenchPiece | null;
  tapeDraft: string;
  tapeBusy: boolean;
  onTape: (piece: WorkbenchPiece | null) => void;
  onTapeDraft: (value: string) => void;
  onTapeSave: () => void;
  tossing: WorkbenchPiece | null;
  tossBusy: boolean;
  onToss: (piece: WorkbenchPiece | null) => void;
  onTossConfirm: () => void;
  onSave: (piece: WorkbenchPiece) => void;
  /** Which side of the room is showing. The bench unless told otherwise. */
  tab?: 'bench' | 'board';
  onTab?: (tab: 'bench' | 'board') => void;
  /** The plans side. Drawn when tab is 'board'. */
  board?: WorkboardDeskProps;
  now?: Date;
}

const TILTS = ['a', 'b', 'c', 'd'] as const;
const megabytes = (bytes: number) => `${Math.round(bytes / (1024 * 1024))} MB`;

function PieceFace({ piece, onLength }: { piece: WorkbenchPiece; onLength: (id: string, seconds: number) => void }) {
  if (piece.kind === 'picture') return <img src={workbenchThumbUrl(piece)} alt="" loading="lazy" draggable={false} />;
  if (piece.kind === 'font') return <span className="dk-bench-aa" aria-hidden>Aa</span>;
  if (piece.kind === 'sound') {
    return (
      <span className="dk-bench-wave" aria-hidden>
        {[30, 70, 46, 90, 38, 60].map((h, i) => <i key={i} style={{ height: `${h}%` }} />)}
        <audio src={workbenchFileUrl(piece)} preload="metadata" onLoadedMetadata={(e) => onLength(piece.id, e.currentTarget.duration)} />
      </span>
    );
  }
  const ending = (piece.name.match(/\.([^.]+)$/)?.[1] ?? 'file').slice(0, 5);
  return <span className="dk-bench-ext" aria-hidden>.{ending}</span>;
}

export function WorkbenchDesk(p: WorkbenchDeskProps) {
  const picker = useRef<HTMLInputElement>(null);
  const count = p.pieces?.length ?? 0;
  const busy = !!p.landing;
  const viewing = p.viewing;
  const onBoard = p.tab === 'board' && !!p.board;

  return (
    <>
      <section className="dk-win dk-bench" data-desk="">
        <div className="dk-bar">
          <button type="button" className="dk-apps-back" aria-label="Back from the workbench" onClick={p.onClose}>◂</button>
          <span className="dk-bar-title">workbench.exe</span>
          {onBoard ? (p.board!.notes && <span className="dk-apps-count">{boardCount(p.board!.notes)}</span>) : (p.pieces && <span className="dk-apps-count">{benchCount(count)}</span>)}
          <span className="dk-dots" aria-hidden><i /><i /><i /></span>
        </div>

        {/* Two sides of one room: pieces on the bench, plans on the board. */}
        <div className="dk-board-tabs" role="tablist" aria-label="Workbench sides">
          <button type="button" role="tab" aria-selected={!onBoard} className="dk-board-tab" data-tab="bench" data-on={!onBoard ? '' : undefined} onClick={() => p.onTab?.('bench')}><Hammer size={15} strokeWidth={2.4} aria-hidden />bench</button>
          <button type="button" role="tab" aria-selected={onBoard} className="dk-board-tab" data-tab="board" data-on={onBoard ? '' : undefined} onClick={() => p.onTab?.('board')}><Pin size={15} strokeWidth={2.4} aria-hidden />board</button>
        </div>

        {onBoard ? <WorkboardBody {...p.board!} now={p.board!.now ?? p.now} /> : <>
        <div className="dk-bench-top">
          <button type="button" className="dk-bench-tray" disabled={busy || !!p.quiet} aria-label="Set a piece down" onClick={() => picker.current?.click()}>
            <i className="dk-bench-jaw" data-side="l" aria-hidden /><i className="dk-bench-jaw" data-side="r" aria-hidden /><i className="dk-bench-crank" aria-hidden />
            <Plus size={30} strokeWidth={2.4} aria-hidden />
            <b>set a piece down</b>
            <span>pictures, fonts, sounds, anything</span>
          </button>
          <input ref={picker} type="file" multiple hidden data-testid="bench-picker" onChange={(e) => { const files = Array.from(e.currentTarget.files ?? []); e.currentTarget.value = ''; if (files.length) p.onPick(files); }} />
          <p className="dk-bench-rule"><i>full size</i><i>nothing shrunk</i><i>up to {megabytes(p.limits.maxBytes)}</i></p>
          <div className="dk-bench-plank" aria-hidden />
        </div>

        {p.quiet ? <p className="dk-bench-quiet">{p.quiet}</p>
          : !p.pieces ? <p className="dk-bench-quiet">looking over the bench…</p>
            : (
              <div className="dk-bench-peg">
                {count === 0 && <p className="dk-bench-empty">Nothing on the bench yet. Set a piece down and we'll get to work.</p>}
                {p.pieces.map((piece, i) => (
                  <article key={piece.id} className="dk-bench-piece" data-tilt={TILTS[i % TILTS.length]}>
                    <button type="button" className="dk-bench-pic" data-kind={piece.kind} aria-label={`Open ${piece.name}`} onClick={() => p.onView(piece)}>
                      <em>{piece.kind}</em>
                      <PieceFace piece={piece} onLength={p.onLength} />
                    </button>
                    {piece.pickedUp && (
                      <div className="dk-bench-stamp" aria-label={`Picked up by ${p.names[piece.pickedUp.by] ?? piece.pickedUp.by}, ${benchDay(piece.pickedUp.at, p.now)}`}>
                        <span>picked up<b>{benchInitial(piece.pickedUp.by, p.names)}</b>{benchDay(piece.pickedUp.at, p.now)}</span>
                      </div>
                    )}
                    <p className="dk-bench-spec"><b>{piece.name}</b>{benchSpec(piece, p.lengths[piece.id])}</p>
                    <button type="button" className="dk-bench-tape" data-empty={piece.note ? undefined : ''} onClick={() => p.onTape(piece)}>{piece.note || 'add a note'}</button>
                    <div className="dk-bench-tools">
                      <button type="button" className="dk-bench-tool" data-tool="pencil" aria-label={`Write a note on ${piece.name}`} onClick={() => p.onTape(piece)}><Pencil size={15} strokeWidth={2.4} aria-hidden /></button>
                      <button type="button" className="dk-bench-tool" data-tool="save" aria-label={`Save ${piece.name} to your phone`} onClick={() => p.onSave(piece)}><Download size={15} strokeWidth={2.4} aria-hidden /></button>
                      <button type="button" className="dk-bench-tool" data-tool="toss" aria-label={`Toss ${piece.name}`} onClick={() => p.onToss(piece)}><X size={15} strokeWidth={2.6} aria-hidden /></button>
                    </div>
                  </article>
                ))}
              </div>
            )}
        </>}
      </section>

      {onBoard && <WorkboardPops {...p.board!} />}

      {p.landing && (
        <div className="dk-gover dk-mover dk-bench-over" data-desk="">
          <section className="dk-win dk-bench-pop" data-tilt="l" role="status" aria-label={`${p.landing.name} is going up`}>
            <div className="dk-bar"><span className="dk-bar-title">landing.txt</span><span className="dk-dots" aria-hidden><i /><i /><i /></span></div>
            <div className="dk-bench-land"><span>{p.landing.name}</span><i style={{ ['--dk-bench-pct' as string]: `${p.landing.percent}%` }} /><b>{p.landing.percent}%</b></div>
            <p>Going up whole. Nothing is being shrunk.{p.landing.left > 0 ? ` ${p.landing.left} more after this.` : ''}</p>
          </section>
        </div>
      )}

      {p.trouble && !p.landing && (
        <div className="dk-gover dk-mover dk-bench-over" data-desk="" onClick={p.onClearTrouble}>
          <section className="dk-win dk-bench-pop" data-tilt="r" role="alertdialog" aria-label="Something went wrong" onClick={(e) => e.stopPropagation()}>
            <div className="dk-bar"><span className="dk-bar-title">uh_oh.txt</span><span className="dk-dots" aria-hidden><i /><i /><i /></span></div>
            <p>{p.trouble}</p>
            <div className="dk-bench-row"><button type="button" className="dk-bench-btn" data-go="" onClick={p.onClearTrouble}>okay</button></div>
          </section>
        </div>
      )}

      {p.taping && (
        <div className="dk-gover dk-mover dk-bench-over" data-desk="" onClick={() => !p.tapeBusy && p.onTape(null)}>
          <form className="dk-win dk-bench-pop" data-tilt="r" aria-label={`A note for ${p.taping.name}`} onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); p.onTapeSave(); }}>
            <div className="dk-bar"><span className="dk-bar-title">tape.txt</span><span className="dk-dots" aria-hidden><i /><i /><i /></span></div>
            <label className="dk-bench-ask">What is this piece for?
              <input type="text" value={p.tapeDraft} maxLength={p.limits.noteMax} autoFocus placeholder="the door, final" onChange={(e) => p.onTapeDraft(e.currentTarget.value)} />
            </label>
            <div className="dk-bench-row">
              <button type="button" className="dk-bench-btn" disabled={p.tapeBusy} onClick={() => p.onTape(null)}>never mind</button>
              <button type="submit" className="dk-bench-btn" data-go="" disabled={p.tapeBusy}>{p.tapeBusy ? 'sticking…' : 'stick it on'}</button>
            </div>
          </form>
        </div>
      )}

      {p.tossing && (
        <div className="dk-gover dk-mover dk-bench-over" data-desk="" onClick={() => !p.tossBusy && p.onToss(null)}>
          <section className="dk-win dk-bench-pop" data-tilt="l" role="alertdialog" aria-label={`Toss ${p.tossing.name}?`} onClick={(e) => e.stopPropagation()}>
            <div className="dk-bar"><span className="dk-bar-title">toss.txt</span><span className="dk-dots" aria-hidden><i /><i /><i /></span></div>
            <p>Toss <b>{p.tossing.name}</b>? It comes off the bench for good. Anything we already built with it keeps its own copy.</p>
            <div className="dk-bench-row">
              <button type="button" className="dk-bench-btn" disabled={p.tossBusy} onClick={() => p.onToss(null)}>keep it</button>
              <button type="button" className="dk-bench-btn" data-go="" disabled={p.tossBusy} onClick={p.onTossConfirm}>{p.tossBusy ? 'tossing…' : 'toss it'}</button>
            </div>
          </section>
        </div>
      )}

      {viewing && (
        <div className="dk-gover dk-gdark dk-mover" data-desk="" onClick={() => p.onView(null)}>
          <section className="dk-win dk-bwin dk-gview" onClick={(e) => e.stopPropagation()} style={{ ['--dk-bar' as string]: 'var(--dk-bar-3)', ['--dk-on-bar' as string]: 'var(--dk-on-bar-3)' }}>
            <div className="dk-bar">
              <button type="button" className="dk-apps-back" aria-label="Close this piece" onClick={() => p.onView(null)}>✕</button>
              <span className="dk-bar-title">{viewing.name}</span>
              <button type="button" className="dk-qbar-link" onClick={() => p.onSave(viewing)}>save</button>
            </div>
            {viewing.kind === 'picture' ? <div className="dk-gpic"><img src={workbenchFileUrl(viewing)} alt={viewing.name} /></div>
              : viewing.kind === 'sound' ? <div className="dk-faudio"><audio src={workbenchFileUrl(viewing)} controls autoPlay /></div>
                : viewing.kind === 'font' ? (
                  <div className="dk-bench-sample">
                    <style>{`@font-face{font-family:'bench-${viewing.id}';src:url('${workbenchFileUrl(viewing)}')}`}</style>
                    <p style={{ fontFamily: `'bench-${viewing.id}', serif` }}>Knock twice, then come in.<br />ABCDEFGHIJKLM<br />nopqrstuvwxyz 0123456789</p>
                  </div>
                ) : <p className="dk-bline dk-bquiet">This kind of piece doesn't open in here. It's safe on the bench, and save puts it back on your phone.</p>}
            <p className="dk-gfine">{benchSpec(viewing, p.lengths[viewing.id])}{viewing.kind === 'picture' ? ' · full size' : ''}{viewing.note ? ` · ${viewing.note}` : ''}</p>
          </section>
        </div>
      )}
    </>
  );
}

export { benchSize };
