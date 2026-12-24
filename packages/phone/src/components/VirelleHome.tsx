// Home, the Virelle way: one scroll that reads loudest to quietest. A painting
// of the world you're in this month, the greeting, one door into the chat, your strip, the statuses, what's
// alive right now, the day's dispatch, small doors for today, and a place to
// jot something down. Replaces the full Post and the widget board on Home.
import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, BookHeart, ChevronRight, Compass, Gift, Mail, Newspaper, Pencil, Send, Sparkles } from 'lucide-react';
import { apiFetch, useBytelight } from '../bytelight';
import { ageLabel } from '../lib/lock-clock';
import { liveOwner, moodColor, moodTag, ownerLine, PRESENCES, withAlpha, type OwnerStatus } from '../lib/statuses';
import { NOTE_ROLES, noteRoleToken } from '../lib/note-colors';
import { waitingLetter } from '../lib/home-widgets';
import { useStatuses } from './useStatuses';
import { StatusSheet } from './StatusSheet';
import { NextQuestWidget, useLatestReply, useLifeState, type WidgetCompanion } from './HomeWidgets';
import { haptic } from '../lib/utils';
import { desktopVars, type DesktopLook } from '../lib/desktop-look';
import './VirelleHome.css';
import './postcards.css';

// A line from one of your companions under the greeting, a different one each day.
// Written once, filled with their names, so the page never needs a model just to say hello.
const DAILY_LINES: ReadonlyArray<string> = [
  '{name} saved you a seat.',
  '{name} left the light on for you.',
  'Come in. {name} has news, and it cannot wait.',
  '{name} is pretending not to watch the door.',
  'One small thing today. {name} will cheer for it.',
  '{name} has been bored for eleven entire minutes. Apparently that is your fault.',
  '{name} made a plan for today. You will hate it for four seconds.',
  '{name} says hello, and means it.',
];


function dayIndex(d = new Date()) {
  return Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 86_400_000);
}
function greeting(d = new Date()) {
  const h = d.getHours();
  if (h < 5) return 'Still up';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

interface Scene { world: string; line: string; url: string | null; state: string }
interface Realm { name: string; blurb: string }
interface Headline { headline: string; deck?: string; editionDate?: string }

function useJson<T>(path: string, pick: (j: any) => T | null, everyMs = 0): T | null {
  const [v, setV] = useState<T | null>(null);
  useEffect(() => {
    let gone = false;
    const load = () => apiFetch(path).then((r) => (r.ok ? r.json() : null)).then((j) => { if (!gone && j) setV(pick(j)); }).catch(() => {});
    load();
    const t = everyMs ? setInterval(load, everyMs) : null;
    return () => { gone = true; if (t) clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);
  return v;
}

function Label({ children, note }: { children: React.ReactNode; note?: string }) {
  return (
    <div className="vh-label">
      <span>{children}</span>
      {note && <span className="vh-label-note">{note}</span>}
      <span className="vh-label-rule" aria-hidden />
    </div>
  );
}

function StatusCard({ companions, onOpenMessages, bare = false, ownerAvatar }: { companions: WidgetCompanion[]; onOpenMessages: () => void; bare?: boolean; ownerAvatar?: string | null }) {
  const snapshot = useStatuses();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  const typing = useBytelight((s) => s.streamingMessageId !== null);
  const [editing, setEditing] = useState<OwnerStatus | null | undefined>(undefined);
  const owner = liveOwner(snapshot, now);
  const bySlug = new Map(snapshot.companions.map((s) => [s.companion.toLowerCase(), s]));
  const dot = owner ? PRESENCES.find((p) => p.id === owner.presence)?.dot : undefined;
  return (
    <div className={bare ? 'vh-status' : 'vh-card vh-status'} {...(bare ? {} : { 'data-appearance-card': '' })}>
      {companions.map((c) => {
        const s = bySlug.get(c.slug.toLowerCase());
        const tint = moodColor(s?.mood);
        return (
          <button key={c.slug} type="button" className="vh-status-row" onClick={onOpenMessages} aria-label={`${c.name}'s status — open Messages`}>
            <span className="vh-avatar" style={{ borderColor: tint || c.color || 'var(--bytelight-hairline)', boxShadow: tint ? `0 0 10px ${withAlpha(tint, 0.45)}` : undefined }}>
              {c.avatar && <img src={c.avatar} alt="" />}
            </span>
            <span className="vh-status-copy">
              <span className="vh-status-name">
                {c.name}
                {s?.mood && tint && <span className="vh-mood" style={moodTag(tint)}>{s.mood}</span>}
              </span>
              <span className="vh-status-line">{typing ? 'typing…' : s?.line || 'nothing set right now'}</span>
            </span>
            {s && <span className="vh-age">{ageLabel(Date.parse(s.updatedAt), now)}</span>}
          </button>
        );
      })}
      <button type="button" className="vh-status-row" onClick={() => setEditing(owner)} aria-label="Your status — edit it">
        <span className="vh-avatar vh-avatar-you" data-face={ownerAvatar ? 'true' : undefined}>{ownerAvatar && <img src={ownerAvatar} alt="" />}<span className="vh-dot" style={{ background: dot || 'var(--bytelight-hairline)' }} /></span>
        <span className="vh-status-copy">
          <span className="vh-status-name">You</span>
          <span className="vh-status-line">{owner ? ownerLine(owner) : 'set your status'}</span>
        </span>
        <Pencil size={13} className="vh-muted" />
      </button>
      {/* Inside a desktop window the sheet would be clipped to the window, so it
          opens over the whole screen instead, wearing the ordinary theme. */}
      {editing !== undefined && (bare
        ? createPortal(<div className="dk-sheet-host"><StatusSheet current={editing} onClose={() => setEditing(undefined)} /></div>, document.body)
        : <StatusSheet current={editing} onClose={() => setEditing(undefined)} />)}
    </div>
  );
}

function Capture({ bare = false }: { bare?: boolean }) {
  const [text, setText] = useState('');
  const [saved, setSaved] = useState(false);
  const save = async () => {
    const t = text.trim();
    if (!t) return;
    haptic(45);
    const id = Date.now().toString();
    const res = await apiFetch(`/api/notes/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: t, color: noteRoleToken(NOTE_ROLES[0]), timestamp: new Date().toISOString() }),
    }).catch(() => null);
    if (res?.ok) { setText(''); setSaved(true); setTimeout(() => setSaved(false), 2200); }
  };
  return (
    <form className={bare ? 'vh-capture' : 'vh-card vh-capture'} {...(bare ? {} : { 'data-appearance-card': '' })} onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder={saved ? 'Saved to Notes ✦' : 'Jot something down…'} aria-label="Quick note" />
      <button type="submit" disabled={!text.trim()} aria-label="Save to Notes"><Send size={16} /></button>
    </form>
  );
}

// One little desktop window (the Desktop look, 2026-12-06). `slot` picks
// which dealt palette color its title bar wears.
function Win({ title, slot, className, children }: { title: string; slot: number; className?: string; children: React.ReactNode }) {
  const style = { '--dk-bar': `var(--dk-bar-${slot % 8})`, '--dk-on-bar': `var(--dk-on-bar-${slot % 8})` } as React.CSSProperties;
  return (
    <section className={`dk-win${className ? ` ${className}` : ''}`} style={style}>
      <div className="dk-bar"><span className="dk-bar-title">{title}</span><span className="dk-dots" aria-hidden><i /><i /><i /></span></div>
      {children}
    </section>
  );
}
const fileName = (s: string) => s.toLowerCase().replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, '').slice(0, 18) || 'virelle';

export function VirelleHome({ companions, onOpenAppId, onOpenPost, desktop, ownerAvatar, ownerName }: { companions: WidgetCompanion[]; onOpenAppId: (id: string) => void; onOpenPost: () => void; desktop?: DesktopLook | null; ownerAvatar?: string | null; ownerName?: string }) {
  const scene = useJson<Scene>('/api/home/scene', (j) => j.scene ?? null, 5 * 60_000);
  const realm = useJson<Realm>('/api/questing/adventure', (j) => (j.realm ? { name: j.realm.name, blurb: j.realm.blurb } : null));
  const post = useJson<Headline>('/api/virelle-post/current', (j) => (j.edition ? { headline: j.edition.lead?.headline, deck: j.edition.lead?.deck, editionDate: j.edition.editionDate } : null));
  const letters = useJson<any[]>('/api/letters', (j) => (Array.isArray(j) ? j : Array.isArray(j?.letters) ? j.letters : []), 60_000);
  // Postcards: the mail slot is only on the page while a card is waiting.
  const mailWaiting = useJson<number>('/api/postcards', (j) => (Array.isArray(j?.cards) ? Number(j.unseen) || 0 : 0), 60_000) ?? 0;
  const { last } = useLatestReply();
  const { state: life } = useLifeState();
  const now = new Date();
  const speaker = companions.length ? companions[dayIndex(now) % companions.length] : null;
  const line = { name: speaker?.name ?? '', text: DAILY_LINES[dayIndex(now) % DAILY_LINES.length].replace('{name}', speaker?.name ?? 'The house') };
  const hello = ownerName && ownerName !== 'You' ? ownerName : 'friend';
  const slugs = useMemo(() => new Set(companions.map((c) => c.slug.toLowerCase())), [companions]);
  const letter = letters ? waitingLetter(letters.filter((l) => slugs.has(String(l.author).toLowerCase())), null) : null;
  const room = life.roomADay?.enabled ? life.roomADay.today : null;
  const advent = now.getMonth() === 11 && now.getDate() <= 25;
  const preview = last?.content ? last.content.replace(/[*_`>#]/g, '').replace(/\s+/g, ' ').trim().slice(0, 90) : '';
  const go = (id: string) => () => { haptic(55); onOpenAppId(id); };
  const openPost = () => { haptic(55); onOpenPost(); };

  if (desktop?.on) {
    return (
      <div className="vh dk" data-desk="" style={desktopVars(desktop) as React.CSSProperties}>
        <nav className="dk-tabs" aria-label="Shortcuts">
          <span className="dk-tab dk-tab-on">home</span>
          <button type="button" className="dk-tab" onClick={go('messages')}>messages</button>
          <button type="button" className="dk-tab" onClick={go('questing')}>quests</button>
          <button type="button" className="dk-tab" onClick={openPost}>post</button>
        </nav>

        <Win title={`${fileName(scene?.world || 'virelle')}.png`} slot={0} className="dk-first">
          <div className="dk-scene" aria-hidden>
            {scene?.url ? <img src={scene.url} alt="" /> : <div className="dk-scene-fallback" />}
          </div>
          <div className="dk-caption"><span>Virelle · {scene?.world || 'Now'}</span></div>
        </Win>

        <Win title="hello.txt" slot={1}>
          <div className="dk-pad">
            <h1 className="dk-greeting">{greeting(now)},<br /><span>{hello}.</span></h1>
            <p className="dk-line">{line.text}</p>
          </div>
        </Win>

        <button type="button" className="dk-enter" onClick={go('messages')}>
          <span className="dk-enter-copy">
            <span className="dk-enter-title">Enter Virelle</span>
            <span className="dk-enter-note">{preview ? `“${preview}${last && last.content.length > 90 ? '…' : ''}”` : `Join ${companions.map((c) => c.name).join(' + ') || 'your companions'}`}</span>
          </span>
          <ChevronRight size={22} aria-hidden />
        </button>

        <Win title="you.exe" slot={2}>
          <div className="dk-pad dk-chips">
            <span className="dk-chip"><b>{life.totalXp}</b><small>XP</small></span>
            <span className="dk-chip"><b>{life.quests.length}</b><small>{life.quests.length === 1 ? 'quest' : 'quests'}</small></span>
            {room && <span className="dk-chip"><b>{room}</b><small>today’s room</small></span>}
          </div>
        </Win>

        <Win title="status" slot={3}>
          <StatusCard companions={companions} ownerAvatar={ownerAvatar} onOpenMessages={go('messages')} bare />
        </Win>

        <Win title="next quest" slot={4}>
          <div className="dk-next"><NextQuestWidget onOpen={go('questing')} /></div>
        </Win>

        <Win title="where we are" slot={5}>
          <div className="dk-pad dk-stack">
            <span className="dk-title">{realm?.name || scene?.world || 'Somewhere in Virelle'}</span>
            {(realm?.blurb || scene?.line) && <span className="dk-detail">{realm?.blurb || scene?.line}</span>}
          </div>
        </Win>

        {mailWaiting > 0 && (
          <Win title="mail slot" slot={4}>
            <button type="button" className="dk-pad dk-slot" onClick={go('postcards')}>
              <span className="dk-slot-brass" aria-hidden />
              <span className="dk-stack">
                <span className="dk-title">{mailWaiting === 1 ? 'One came for you' : `${mailWaiting} came for you`}</span>
                <span className="dk-detail">A postcard. Tap to open the rack.</span>
              </span>
            </button>
          </Win>
        )}

        <Win title="virelle_post.doc" slot={6}>
          <button type="button" className="dk-pad dk-post" onClick={openPost}>
            <span className="dk-stack">
              <span className="dk-title">{post?.headline || 'Today’s paper'}</span>
              {post?.deck && <span className="dk-detail">{post.deck}</span>}
            </span>
            <ChevronRight size={18} aria-hidden />
          </button>
        </Win>

        <Win title="today" slot={7}>
          <div className="dk-pad dk-icons">
            {letter && <button type="button" className="dk-icon" onClick={go('letters')}><i><Mail size={22} /></i><span>letter</span></button>}
            {advent && <button type="button" className="dk-icon" onClick={go('advent')}><i><Gift size={22} /></i><span>advent</span></button>}
            <button type="button" className="dk-icon" onClick={go('questing')}><i><Compass size={22} /></i><span>adventure</span></button>
            <button type="button" className="dk-icon" onClick={go('library')}><i><BookHeart size={22} /></i><span>reading</span></button>
            <button type="button" className="dk-icon" onClick={go('pigeonpost')}><i><ArrowRight size={22} /></i><span>pigeons</span></button>
          </div>
        </Win>

        <Win title="notes" slot={8}>
          <Capture bare />
        </Win>
      </div>
    );
  }

  return (
    <div className="vh">
      <header className="vh-hero">
        <div className="vh-scene" aria-hidden>
          {scene?.url ? <img src={scene.url} alt="" /> : <div className="vh-scene-fallback" />}
        </div>
        <div className="vh-hero-copy">
          <p className="vh-kicker">Virelle · {scene?.world || 'Now'}</p>
          <h1 className="vh-greeting">{greeting(now)},<br />{hello}.</h1>
          <p className="vh-line">{line.text}</p>
        </div>
      </header>

      <div className="vh-body">
        <button type="button" className="vh-enter" onClick={go('messages')}>
          <span className="vh-enter-copy">
            <span className="vh-enter-title">Enter Virelle</span>
            <span className="vh-enter-note">{preview ? `“${preview}${last && last.content.length > 90 ? '…' : ''}”` : `Join ${companions.map((c) => c.name).join(' + ') || 'your companions'}`}</span>
          </span>
          <span className="vh-enter-mark" aria-hidden><Sparkles size={20} /></span>
        </button>

        <div className="vh-pills">
          <span className="vh-pill">{life.totalXp} XP</span>
          <span className="vh-pill">{life.quests.length} {life.quests.length === 1 ? 'quest' : 'quests'} open</span>
          {room && <span className="vh-pill">Today: {room}</span>}
        </div>

        <Label>Status</Label>
        <StatusCard companions={companions} ownerAvatar={ownerAvatar} onOpenMessages={go('messages')} />

        <Label>Right now</Label>
        <div className="vh-next"><NextQuestWidget onOpen={go('questing')} /></div>
        <div className="vh-card vh-where" data-appearance-card="">
          <span className="vh-eyebrow">Where we are</span>
          <span className="vh-title">{realm?.name || scene?.world || 'Somewhere in Virelle'}</span>
          {(realm?.blurb || scene?.line) && <span className="vh-detail">{realm?.blurb || scene?.line}</span>}
        </div>

        <Label>Latest dispatch</Label>
        <button type="button" className="vh-card vh-post" data-appearance-card="" onClick={openPost}>
          <Newspaper size={22} className="vh-post-seal" />
          <span className="vh-post-copy">
            <span className="vh-eyebrow">The Virelle Post</span>
            <span className="vh-title">{post?.headline || 'Today’s paper'}</span>
            {post?.deck && <span className="vh-detail">{post.deck}</span>}
          </span>
          <ChevronRight size={18} className="vh-muted" />
        </button>

        <Label>Today</Label>
        <div className="vh-doors">
          {letter && <button type="button" className="vh-door" onClick={go('letters')}><Mail size={18} /><span>A letter waiting</span></button>}
          {advent && <button type="button" className="vh-door" onClick={go('advent')}><Gift size={18} /><span>Today’s Advent door</span></button>}
          <button type="button" className="vh-door" onClick={go('adventure')}><Compass size={18} /><span>The Adventure</span></button>
          <button type="button" className="vh-door" onClick={go('library')}><BookHeart size={18} /><span>Reading</span></button>
          <button type="button" className="vh-door" onClick={go('pigeonpost')}><ArrowRight size={18} /><span>Pigeon Post</span></button>
        </div>

        <Label>Capture</Label>
        <Capture />
      </div>
    </div>
  );
}
