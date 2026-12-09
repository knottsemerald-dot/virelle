// Adventure, stage two: the table (her approved drawing, 2026-12-08). Drawn
// from what it is handed: the log, the roll the narrator is waiting on, her
// sheet and its spent abilities. AdventureApp owns the calls to the house.
import React, { useEffect, useRef, useState } from 'react';
import { DeskWin } from './DeskBits';
import type { AdvSheet } from './AdventureApp';

export type Stat = 'MIGHT' | 'GRACE' | 'WITS' | 'PRESENCE' | 'RESOLVE' | 'ARCANA';
export type Call = { stat: Stat; training: 'none' | 'trained' | 'expert'; against: string; dc: number; purpose: string };
export type LogEntry = { id: string; seq: number; who: string; kind: 'narrator' | 'move' | 'say' | 'companion' | 'roll' | 'picture' | 'end'; text: string; data: any; at: string };
export type Play = { log: LogEntry[]; call: Call | null; spent: string[]; turns: number };
export type Finished = { questId: string; seed: { title: string }; summary: string; xp: number; keepsake: string | null };

const TRAIN: Record<Call['training'], number> = { none: 0, trained: 2, expert: 4 };
export const OUTCOME_WORD: Record<string, string> = { catastrophe: 'CATASTROPHE', failure: 'MISSED', partial: 'AT A COST', success: 'CLEAN', strong: 'STRONG', legendary: 'LEGENDARY' };
const time = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).toLowerCase(); };
const fileOf = (name: string) => `${name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'someone'}.txt`;

/** The die face, d20 shaped. */
function D20({ n, big }: { n: number | string; big?: boolean }) {
  return <span className="dk-ap-d20" data-big={big || undefined} aria-hidden>{n}</span>;
}

export function RollCard({ r }: { r: any }) {
  const good = ['success', 'strong', 'legendary'].includes(r.outcome);
  return (
    <div className="dk-ap-roll" role="img" aria-label={`Rolled ${r.d20}, total ${r.total} against ${r.against} ${r.dc}: ${OUTCOME_WORD[r.outcome] ?? r.outcome}`}>
      <D20 n={r.d20} />
      <span className="dk-ap-rolln"><b>{r.d20} + {r.bonus} {String(r.stat || '').toUpperCase()}{r.training !== 'none' ? ` (${r.training})` : ''} = {r.total}</b><small>vs {r.against === 'DC' ? 'DC' : r.against} {r.dc}{r.purpose ? ` · ${r.purpose}` : ''}</small></span>
      <span className="dk-ap-stamp" data-good={good || undefined}>{OUTCOME_WORD[r.outcome] ?? r.outcome}</span>
    </div>
  );
}

export interface PlayTableProps {
  play: Play;
  me: AdvSheet | undefined;
  names: Record<string, string>;
  busy: string | null;
  onMove: (kind: 'move' | 'say', text: string, abilityId?: string) => void;
  onRoll: () => void;
}

export function PlayTable({ play, me, names, busy, onMove, onRoll }: PlayTableProps) {
  const [kind, setKind] = useState<'move' | 'say'>('move');
  const [text, setText] = useState('');
  const [tray, setTray] = useState(false);
  const [ability, setAbility] = useState<string | null>(null);
  const [dice, setDice] = useState(false);
  const [tumble, setTumble] = useState<number | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const waiting = !!play.call;
  const chosen = ability && me ? me.abilities.find((a) => a.id === ability) : undefined;
  useEffect(() => { end.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }); }, [play.log.length, busy]);
  useEffect(() => {
    if (tumble === null) return;
    const t = setInterval(() => setTumble(1 + Math.floor(Math.random() * 20)), 70);
    return () => clearInterval(t);
  }, [tumble === null]);

  const send = () => {
    if (busy || waiting || (!text.trim() && !ability)) return;
    onMove(kind, text.trim(), ability ?? undefined);
    setText(''); setAbility(null); setTray(false);
  };
  const roll = () => { setTumble(1); window.setTimeout(() => { setTumble(null); setDice(false); onRoll(); }, 900); };
  const who = (e: LogEntry) => e.who === 'player' || e.who === me?.slug ? (me?.name ?? 'you') : (names[e.who] ?? e.who);

  return (
    <>
      <DeskWin title="adventure.log" slot={3} className="dk-ap-logwin" right={<span>{play.turns ? `turn ${play.turns}` : 'opening'}</span>}>
        <div className="dk-ap-log" aria-live="polite">
          {play.log.length === 0 && !busy && <p className="dk-ig-note">The narrator is about to open the scene.</p>}
          {play.log.map((e) => {
            if (e.kind === 'narrator') return (
              <div key={e.id} className="dk-ap-narr"><span className="dk-ap-who">narrator</span>{e.text}
                {e.data?.call && play.call && e.seq === Math.max(...play.log.filter((x) => x.kind === 'narrator').map((x) => x.seq)) && (
                  <div className="dk-ap-call"><b>Roll {e.data.call.stat}{e.data.call.training !== 'none' ? ` (${e.data.call.training})` : ''} vs {e.data.call.against === 'DC' ? 'DC' : e.data.call.against} {e.data.call.dc}{e.data.call.purpose ? ` to ${e.data.call.purpose}` : ''}.</b>
                    <button type="button" className="dk-lbig" disabled={!!busy} onClick={() => setDice(true)}>ROLL ▸</button></div>
                )}
              </div>
            );
            if (e.kind === 'roll') return <RollCard key={e.id} r={e.data} />;
            if (e.kind === 'picture') return e.data?.url ? <figure key={e.id} className="dk-ap-pic"><img src={e.data.url} alt={e.data.scene || ''} /></figure> : null;
            if (e.kind === 'end') return <div key={e.id} className="dk-ap-narr dk-ap-endnote"><span className="dk-ap-who">the end</span>{e.text}</div>;
            const mine = e.kind === 'move' || e.kind === 'say';
            return (
              <div key={e.id} className="dk-ap-msg" data-who={mine ? 'me' : e.who}>
                <div className="dk-ap-mb"><span>{fileOf(who(e))}</span><span>{time(e.at)}</span></div>
                <p>{e.kind === 'say' ? `“${e.text}”` : e.text}{e.data?.ability && <span className="dk-ap-used">{e.data.ability.name}</span>}</p>
              </div>
            );
          })}
          {busy && <span className="dk-ap-typing" role="status">{busy}</span>}
          <div ref={end} />
        </div>
      </DeskWin>

      <DeskWin title="your_move.txt" slot={0} className="dk-ap-compose">
        <div className="dk-lrow">
          <button type="button" className="dk-lchip" aria-pressed={kind === 'move'} data-on={kind === 'move' || undefined} onClick={() => setKind('move')}>do</button>
          <button type="button" className="dk-lchip" aria-pressed={kind === 'say'} data-on={kind === 'say' || undefined} onClick={() => setKind('say')}>say</button>
          <button type="button" className="dk-lchip" aria-expanded={tray} data-on={tray || undefined} onClick={() => setTray(!tray)}>abilities {tray ? '▴' : '▾'}</button>
        </div>
        {chosen && <div className="dk-lrow"><span className="dk-ap-used">{chosen.name}</span><button type="button" className="dk-jbtn" onClick={() => setAbility(null)}>✕</button></div>}
        <textarea className="dk-lfield dk-ap-field" rows={2} value={text} placeholder={waiting ? 'roll first, then your next move' : kind === 'say' ? `what does ${me?.name ?? 'she'} say?` : `what does ${me?.name ?? 'she'} do?`}
          aria-label="Your move" disabled={waiting} onChange={(e) => setText(e.target.value)} />
        <div className="dk-ltools"><span className="dk-ig-note">{waiting ? 'The narrator is waiting on your roll.' : ''}</span>
          <button type="button" className="dk-lbig" disabled={!!busy || waiting || (!text.trim() && !ability)} onClick={send}>SEND ▸</button></div>
      </DeskWin>

      {tray && me && (
        <DeskWin title={`${me.className.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.abilities`} slot={4} className="dk-ap-abils" right={<button type="button" className="dk-apps-back" aria-label="Close abilities" onClick={() => setTray(false)}>✕</button>}>
          <div className="dk-ap-abgrid">
            {me.abilities.map((a) => {
              const spent = play.spent.includes(a.id);
              return (
                <button key={a.id} type="button" className="dk-ap-ab" data-spent={spent || undefined} data-on={ability === a.id || undefined} disabled={spent || waiting}
                  onClick={() => { setAbility(a.id); setTray(false); }}>
                  <b>{a.name}</b><small>{a.needs ? `needs ${a.needs}` : a.roll}</small>
                  <span className="dk-ap-lim" data-need={a.needs ? '' : undefined}>{spent ? 'spent' : a.limitLabel.toLowerCase()}</span>
                </button>
              );
            })}
          </div>
          {me.resource && <div className="dk-ap-res"><span>{me.resource.name}</span>{Array.from({ length: me.resource.max }, (_, i) => <i key={i} data-on={i < me.resource!.value || undefined} />)}<span>{me.resource.value} / {me.resource.max}</span></div>}
        </DeskWin>
      )}

      {dice && play.call && (
        <div className="dk-gover dk-mover dk-lb-over" data-desk="" onClick={() => tumble === null && setDice(false)}>
          <section className="dk-win dk-bwin dk-ap-tray" role="dialog" aria-modal="true" aria-label="Dice tray" onClick={(e) => e.stopPropagation()}>
            <div className="dk-bar"><span className="dk-bar-title">dice.tray</span><button type="button" className="dk-apps-back" aria-label="Close" disabled={tumble !== null} onClick={() => setDice(false)}>✕</button></div>
            <div className="dk-ap-big"><D20 n={tumble ?? '?'} big /></div>
            <div className="dk-ap-mods"><span>d20</span><span>{(me?.stats[play.call.stat] ?? 0) >= 0 ? '+' : ''}{me?.stats[play.call.stat] ?? 0} {play.call.stat}</span>{play.call.training !== 'none' && <span>+{TRAIN[play.call.training]} {play.call.training}</span>}</div>
            <p className="dk-ap-vs">vs {play.call.against === 'DC' ? 'DC' : play.call.against} {play.call.dc}{play.call.purpose ? ` · ${play.call.purpose}` : ''}</p>
            <div className="dk-ltools"><button type="button" className="dk-jbtn" disabled={tumble !== null} onClick={() => setDice(false)}>not now</button><button type="button" className="dk-lbig" disabled={tumble !== null || !!busy} onClick={roll}>ROLL ▸</button></div>
          </section>
        </div>
      )}
    </>
  );
}

export function FinishedCard({ f, onNext }: { f: Finished; onNext: () => void }) {
  return (
    <DeskWin title="quest_complete.sav" slot={1} tilt={1} className="dk-ap-done">
      <h3 className="dk-ap-donet">{f.seed.title}</h3>
      <p className="dk-ap-dones">{f.summary}</p>
      <div className="dk-lrow dk-ap-prizes"><span className="dk-lchip" data-on="">+{f.xp} XP each</span>{f.keepsake && <span className="dk-lchip" data-on="">keepsake: {f.keepsake}</span>}</div>
      <div className="dk-ltools"><span /><button type="button" className="dk-lbig" onClick={onNext}>NEW PATHS ▸</button></div>
    </DeskWin>
  );
}
