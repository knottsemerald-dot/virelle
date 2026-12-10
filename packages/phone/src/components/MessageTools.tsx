// The tools under a message and the react window, in the Desktop look
// (2026-12-09). These only draw; MessageBubble keeps the
// state and every handler, unchanged.
import React, { useEffect, useMemo, useState } from 'react';
import { Copy, Loader2, Pencil, RefreshCw, Reply, Smile, Square, Star, Trash2, Volume2 } from 'lucide-react';
import { EMOJI_SECTIONS } from '../lib/emoji';
import type { CustomEmoji } from '../types';

export interface DeskMessageToolsProps {
  mine: boolean;
  starred: boolean;
  playing: boolean;
  loadingAudio: boolean;
  /** Shown on the read-aloud key when no voice is set up. */
  speakHint: string;
  ask: 'delete' | 'reroll' | null;
  /** Why read-aloud did nothing, in plain words, or null. */
  trouble?: string | null;
  onClearTrouble?: () => void;
  /** How many messages a rewrite removes, when it is more than this one. */
  rerollRemoves?: number;
  onReact?: () => void;
  onStar: () => void;
  onCopy: () => void;
  onReply?: () => void;
  onEdit?: () => void;
  onSpeak?: () => void;
  /** Set when the sound is fetched and only the phone is holding it: the trouble window offers to play it. */
  onRetrySpeak?: () => void;
  onAskReroll?: () => void;
  onAskDelete?: () => void;
  onReroll: () => void;
  onDelete: () => void;
  onKeep: () => void;
}

const stop = (fn?: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); fn?.(); };

/** Turns the house's answer to a failed read-aloud into a sentence she can act on. */
export function speakTroubleWords(raw: string): string {
  if (/voice_unavailable/.test(raw)) return "No voice is set up yet. The house needs the ElevenLabs key and at least one voice ID.";
  if (/Only text messages/.test(raw)) return 'Only written messages can be read aloud.';
  if (/deleted/.test(raw)) return "That message is gone, so there's nothing to read.";
  if (/quota|credit|limit|402|429/i.test(raw)) return 'ElevenLabs says the voice allowance has run out for now.';
  if (/401|403|invalid|unauthor/i.test(raw)) return "ElevenLabs didn't accept the key. Check it in the vault.";
  return raw ? `Reading aloud didn't work: ${raw}` : "Reading aloud didn't work, and the house didn't say why.";
}

/** The strip of tape under a message with its tools inked on, or the small window asking about delete / write again. */
export function DeskMessageTools(p: DeskMessageToolsProps) {
  if (p.ask) {
    const del = p.ask === 'delete';
    const more = !del && p.rerollRemoves && p.rerollRemoves > 1;
    return (
      <section className="dk-win dk-mt-ask" data-mine={p.mine || undefined} data-kind={p.ask} role="alertdialog" aria-label={del ? 'Delete this message?' : 'Write this reply again?'} onClick={(e) => e.stopPropagation()}>
        <div className="dk-bar"><span className="dk-bar-title">{del ? 'delete.txt' : 'again.txt'}</span><button type="button" className="dk-apps-back" aria-label="Close" onClick={stop(p.onKeep)}>✕</button></div>
        <p className="dk-mt-line">{del ? "Delete this message? It can't be brought back." : more ? `Throw this reply out and write a new one? This also removes the ${p.rerollRemoves! - 1} after it.` : 'Throw this reply out and write a new one?'}</p>
        <div className="dk-mt-foot"><button type="button" className="dk-rbtn" onClick={stop(p.onKeep)}>keep it</button><button type="button" className="dk-lbig" onClick={stop(del ? p.onDelete : p.onReroll)}>{del ? 'DELETE' : 'WRITE AGAIN'}</button></div>
      </section>
    );
  }
  if (p.trouble) {
    return (
      <section className="dk-win dk-mt-ask" data-mine={p.mine || undefined} data-kind="trouble" role="alert" onClick={(e) => e.stopPropagation()}>
        <div className="dk-bar"><span className="dk-bar-title">no_sound.txt</span><button type="button" className="dk-apps-back" aria-label="Close" onClick={stop(p.onClearTrouble)}>✕</button></div>
        <p className="dk-mt-line">{p.trouble}</p>
        {p.onRetrySpeak && <div className="dk-mt-foot"><button type="button" className="dk-lbig" onClick={stop(p.onRetrySpeak)}>PLAY IT</button></div>}
      </section>
    );
  }
  return (
    <div className="dk-mt" data-desk="" data-mine={p.mine || undefined} role="toolbar" aria-label="Message tools" onClick={(e) => e.stopPropagation()}>
      {p.onReact && <button type="button" className="dk-mt-k" aria-label="React" title="React" onClick={stop(p.onReact)}><Smile size={19} strokeWidth={2.3} /></button>}
      <button type="button" className="dk-mt-k" data-on={p.starred || undefined} aria-pressed={p.starred} aria-label={p.starred ? 'Remove star' : 'Star'} title="Star" onClick={stop(p.onStar)}><Star size={19} strokeWidth={2.3} fill={p.starred ? 'currentColor' : 'none'} /></button>
      <button type="button" className="dk-mt-k" aria-label="Copy" title="Copy" onClick={stop(p.onCopy)}><Copy size={19} strokeWidth={2.3} /></button>
      {p.onReply && <button type="button" className="dk-mt-k" aria-label="Reply" title="Reply" onClick={stop(p.onReply)}><Reply size={19} strokeWidth={2.3} /></button>}
      {p.onEdit && <button type="button" className="dk-mt-k" aria-label="Edit" title="Edit" onClick={stop(p.onEdit)}><Pencil size={19} strokeWidth={2.3} /></button>}
      {p.onSpeak && <button type="button" className="dk-mt-k" data-play={p.playing || undefined} disabled={p.loadingAudio} aria-label={p.playing ? 'Stop reading' : 'Read aloud'} title={p.speakHint} onClick={stop(p.onSpeak)}>{p.loadingAudio ? <Loader2 size={19} className="animate-spin" /> : p.playing ? <Square size={15} fill="currentColor" /> : <Volume2 size={19} strokeWidth={2.3} />}</button>}
      {p.onAskReroll && <button type="button" className="dk-mt-k" aria-label="Write this reply again" title="Write again" onClick={stop(p.onAskReroll)}><RefreshCw size={19} strokeWidth={2.3} /></button>}
      {p.onAskDelete && <button type="button" className="dk-mt-k dk-mt-del" aria-label="Delete" title="Delete" onClick={stop(p.onAskDelete)}><Trash2 size={19} strokeWidth={2.3} /></button>}
    </div>
  );
}

/** One reaction: an emoji, or one of the house's own by :shortcode:. */
function Mark({ r, custom }: { r: string; custom?: CustomEmoji[] }) {
  const code = r.startsWith(':') && r.endsWith(':') && r.length > 2 ? r.slice(1, -1) : null;
  const own = code ? custom?.find((e) => e.shortcode === code) : undefined;
  return own ? <img src={own.url} alt={r} referrerPolicy="no-referrer" /> : <span aria-hidden={false}>{r}</span>;
}

/** Reactions as small ink tags under the message. Tapping one takes it back off. */
export function DeskReactionTags({ reactions, custom, mine, onToggle }: { reactions: string[]; custom?: CustomEmoji[]; mine: boolean; onToggle?: (r: string) => void }) {
  return (
    <div className="dk-mt-tags" data-desk="" data-mine={mine || undefined}>
      {reactions.map((r, i) => <button key={`${r}-${i}`} type="button" className="dk-mt-tag" aria-label={`Remove reaction ${r}`} title="tap to take it off" disabled={!onToggle} onClick={stop(() => onToggle?.(r))}><Mark r={r} custom={custom} /></button>)}
    </div>
  );
}

const RECENT_KEY = 'virelle.react-recent';
const RECENT_MAX = 24;

/** The reactions she has used lately, newest first. */
export function readRecent(): string[] {
  try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, RECENT_MAX) : []; } catch { return []; }
}
/** Puts one at the front of the list, without repeats. */
export function withRecent(list: string[], pick: string): string[] {
  return [pick, ...list.filter((x) => x !== pick)].slice(0, RECENT_MAX);
}
/** Which emoji a typed word finds. Words come from the set's own names and tags. */
export function findEmoji(words: Record<string, string>, typed: string): string[] {
  const q = typed.trim().toLowerCase();
  if (!q) return [];
  const parts = q.split(/\s+/);
  return Object.keys(words).filter((e) => parts.every((part) => words[e].includes(part)));
}

export interface DeskReactWindowProps {
  quick: string[];
  custom?: CustomEmoji[];
  /** Name of the message file it reacts to, for the bar. */
  target: string;
  onPick: (r: string) => void;
  onClose: () => void;
  /** For the checks. */
  startOpen?: boolean;
  startTab?: 'recent' | 'all' | 'ours';
}

/** react.exe: five quick keys, and a drawer of everything behind "more". */
export function DeskReactWindow(p: DeskReactWindowProps) {
  const [open, setOpen] = useState(Boolean(p.startOpen));
  const [recent, setRecent] = useState<string[]>(readRecent);
  const [tab, setTab] = useState<'recent' | 'all' | 'ours'>(p.startTab ?? (recent.length ? 'recent' : 'all'));
  const [typed, setTyped] = useState('');
  const [words, setWords] = useState<Record<string, string> | null>(null);
  // The word list is only fetched the first time she types in the find line.
  useEffect(() => { if (typed && !words) void import('../lib/emoji-words').then((m) => setWords(m.EMOJI_WORDS)); }, [typed, words]);
  const found = useMemo(() => (words && typed.trim() ? findEmoji(words, typed) : null), [words, typed]);
  const pick = (r: string) => {
    const next = withRecent(recent, r); setRecent(next);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch { /* private mode: not remembered */ }
    p.onPick(r);
  };
  const key = (r: string) => <button key={r} type="button" className="dk-react-e" aria-label={`React ${r}`} onClick={() => pick(r)}><Mark r={r} custom={p.custom} /></button>;
  return (
    <section className="dk-win dk-react" data-desk="" role="dialog" aria-modal="true" aria-label="React" onClick={(e) => e.stopPropagation()}>
      <div className="dk-bar"><span className="dk-bar-title">react.exe</span><span className="dk-apps-count">to {p.target}</span><button type="button" className="dk-apps-back" aria-label="Close" onClick={p.onClose}>✕</button></div>
      <div className="dk-react-quick">
        {p.quick.map((r) => <button key={r} type="button" className="dk-react-q" aria-label={`React ${r}`} onClick={() => pick(r)}><span>{r}</span></button>)}
        <button type="button" className="dk-react-q dk-react-more" aria-expanded={open} onClick={() => setOpen((v) => !v)}><b>{open ? 'less' : 'more'}</b><i aria-hidden>{open ? '▴' : '▾'}</i></button>
      </div>
      {open && <>
        <div className="dk-react-tabs" role="tablist" aria-label="Which emoji">
          {(['recent', 'all', 'ours'] as const).map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t && !found} data-on={(tab === t && !found) || undefined} onClick={() => { setTyped(''); setTab(t); }}>{t}</button>)}
        </div>
        <div className="dk-react-body">
          {found ? (found.length ? <div className="dk-react-grid">{found.map(key)}</div> : <p className="dk-react-none">Nothing by that word. Try another, like fire or heart.</p>)
            : typed.trim() ? <p className="dk-react-none">looking…</p>
            : tab === 'recent' ? (recent.length ? <div className="dk-react-grid">{recent.map(key)}</div> : <p className="dk-react-none">The ones you use will collect here.</p>)
            : tab === 'ours' ? (p.custom?.length ? <div className="dk-react-grid dk-react-ours">{p.custom.map((e) => key(`:${e.shortcode}:`))}</div> : <p className="dk-react-none">Nothing of ours yet. The house's own emoji will show here.</p>)
            : EMOJI_SECTIONS.map((s) => <React.Fragment key={s.label}><small className="dk-react-head">{s.label.toLowerCase()}</small><div className="dk-react-grid">{s.emojis.map(key)}</div></React.Fragment>)}
        </div>
        <label className="dk-react-find"><span>find</span><input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="type a word, like fire" aria-label="Find an emoji by a word" autoCapitalize="none" autoCorrect="off" /></label>
      </>}
    </section>
  );
}
