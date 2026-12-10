// Adventure as its own room (2026-12-07), built to her approved drawing:
// the painted place is the wallpaper, edge to edge, and the desk's pieces (path
// cards, hero tiles, sheets) float on top of it. You see the place first.
// The old full-screen portal (questing/AdventureGate) is still what opens when
// the Desktop look is off. Styles: `.dk-adv-*` at the end of DesktopSkin.css.
import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { apiFetch } from '../bytelight';
import { DeskShellContext, DeskTaskbar } from './DeskChrome';
import { DeskWin, DeskKV, deskSlug } from './DeskBits';
import { Strip } from './IntegrationsDeskBits';
import { Ask } from './AllowanceDesk';
import { AdventureGate } from './questing/AdventureGate';
import { FinishedCard, PlayTable, type Finished, type Play } from './AdventurePlay';
import { GmDesk } from './AdventureGm';

type Ability = { id: string; name: string; roll: string; effect: string; limitLabel: string; limit: string; needs?: string };
export type AdvSheet = { wounds?: string[]; slug: string; name: string; className: string; emoji: string; level: number; xp: number; hp: number; maxHp: number; guard: number; fortitude: number; resolve: number; stats: Record<string, number>; expert: string[]; trained: string[]; resource?: { name: string; value: number; max: number }; abilities: Ability[]; equipment: string[] };
type Realm = { name: string; blurb: string; mood: string; palette: { sky: string; glow: string; accent: string }; particles: string };
type Seed = { title: string; hook: string; tone: string; danger: 'low' | 'medium' | 'high'; length: string; sigil: string };
export type AdvState = { realm: Realm | null; realmSource: 'auto' | 'manual'; backdrop: { url: string | null; state: string }; seeds: Seed[]; party: AdvSheet[]; quest: { realm: string; seed: Seed; startedAt: string } | null; narratorBusy?: string | null; play?: Play | null; finished?: Finished | null; lastError?: string | null };

async function adv(path = '', init?: RequestInit): Promise<any> {
  const res = await apiFetch(`/api/questing/adventure${path}`, { headers: { 'Content-Type': 'application/json' }, ...init });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'The way in is stuck.');
  return json;
}
const post = (body: unknown = {}) => ({ method: 'POST', body: JSON.stringify(body) });

const DANGER = ['low', 'medium', 'high'];
/** How many of `blocks` health blocks are lit. Anyone still standing keeps at least one. */
export function hpBlocks(hp: number, maxHp: number, blocks = 8): number {
  if (!(maxHp > 0) || !(hp > 0)) return 0;
  return Math.max(1, Math.min(blocks, Math.round((hp / maxHp) * blocks)));
}
const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

function Particles({ kind }: { kind: string }) {
  const dots = useMemo(() => Array.from({ length: kind === 'stars' ? 26 : 38 }, (_, i) => ({ left: Math.random() * 100, size: 2 + Math.random() * (kind === 'snow' ? 4 : 2.5), dur: 9 + Math.random() * 14, delay: -Math.random() * 20, key: i })), [kind]);
  return <>{dots.map((d) => <span key={d.key} className="dk-adv-p" style={{ left: `${d.left}%`, width: d.size, height: d.size, animationDuration: `${d.dur}s`, animationDelay: `${d.delay}s` }} />)}</>;
}

function Health({ s }: { s: AdvSheet }) {
  const lit = hpBlocks(s.hp, s.maxHp);
  return <span className="dk-adv-hp" role="img" aria-label={`${s.hp} of ${s.maxHp} health`}>{Array.from({ length: 8 }, (_, i) => <i key={i} data-on={i < lit || undefined} />)}</span>;
}
function HeroFace({ s, big }: { s: AdvSheet; big?: boolean }) {
  return <span className="dk-tree-face dk-pf-face dk-adv-face" data-who={s.slug} data-big={big || undefined} aria-hidden>{s.name.trim().charAt(0).toUpperCase() || '?'}</span>;
}

function SheetWin({ s, onClose }: { s: AdvSheet; onClose: () => void }) {
  return (
    <DeskWin title={`${deskSlug(s.className) || s.slug}.chr`} slot={1} className="dk-adv-sheet" right={<><span>level {s.level} · {s.xp} xp</span><button type="button" className="dk-apps-back" aria-label="Close sheet" onClick={onClose}>✕</button></>}>
      <div className="dk-pf-id"><HeroFace s={s} /><span className="dk-adv-who"><b>{s.name}</b>{s.className}</span><Health s={s} /></div>
      <div className="dk-adv-stats">{Object.entries(s.stats).map(([k, v]) => <div key={k}><b>{signed(v)}</b><span>{k}</span></div>)}</div>
      <DeskKV k="health">{s.hp} of {s.maxHp}</DeskKV>
      <DeskKV k="guard · fortitude · resolve">{s.guard} · {s.fortitude} · {s.resolve}</DeskKV>
      {s.resource && (
        <div className="dk-lrow"><span className="dk-ig-lab">{s.resource.name.toLowerCase()}</span><span className="dk-adv-meter" role="img" aria-label={`${s.resource.value} of ${s.resource.max}`}>{Array.from({ length: Math.max(0, Math.min(12, s.resource.max)) }, (_, i) => <i key={i} data-on={i < s.resource!.value || undefined} />)}</span><span className="dk-adv-count">{s.resource.value} of {s.resource.max}</span></div>
      )}
      {s.expert.length > 0 && <div className="dk-lrow"><span className="dk-ig-lab">expert</span><span className="dk-ig-chips">{s.expert.map((x) => <span key={x} className="dk-lchip" data-on="">{x}</span>)}</span></div>}
      {s.trained.length > 0 && <div className="dk-lrow"><span className="dk-ig-lab">trained</span><span className="dk-ig-chips">{s.trained.map((x) => <span key={x} className="dk-lchip">{x}</span>)}</span></div>}
      <Strip name="abilities" note={`what ${s.name} can do`} />
      {s.abilities.map((ab) => (
        <div key={ab.id} className="dk-adv-abil">
          <div><b>{ab.name}</b><span className="dk-pill" data-warn="">{ab.limitLabel}{ab.needs ? ` · needs ${ab.needs}` : ''}</span></div>
          <p>{ab.effect}</p>
          <code>{ab.roll}</code>
        </div>
      ))}
      <Strip name="carrying" />
      <div className="dk-adv-slots">{s.equipment.length ? s.equipment.map((e) => <span key={e}>{e}</span>) : <span>nothing</span>}</div>
    </DeskWin>
  );
}

export interface AdventureWorldProps {
  state: AdvState | null;
  busy: string | null;
  error: string | null;
  onLeave: () => void;
  onDeal: () => void;
  onChoose: (index: number) => void;
  onAbandon: () => void;
  onRename: (name: string) => void;
  onUnpin: () => void;
  /** Open on this hero's sheet (the checks use it). */
  startSheet?: string;
  /** The table (stage two). */
  onMove?: (kind: 'move' | 'say', text: string, abilityId?: string) => void;
  onRoll?: () => void;
  onSeen?: () => void;
}

/** The whole room, drawn from what it is handed. */
export function AdventureWorld({ state, busy, error, onLeave, onDeal, onChoose, onAbandon, onRename, onUnpin, startSheet, onMove, onRoll, onSeen }: AdventureWorldProps) {
  const [questOpen, setQuestOpen] = useState(false);
  const playing = !!state?.quest && !!state.play && state.play.log.length > 0;
  const names: Record<string, string> = Object.fromEntries((state?.party ?? []).map((p) => [p.slug, p.name]));
  const deskShell = useContext(DeskShellContext);
  const [sheet, setSheet] = useState<string | null>(startSheet ?? null);
  const [asking, setAsking] = useState(false);
  const [naming, setNaming] = useState<string | null>(null);
  const [gmOpen, setGmOpen] = useState(false);
  const realm = state?.realm ?? null;
  const pal = realm?.palette ?? { sky: '#15132a', glow: '#b8a4ff', accent: '#f2b6d4' };
  const open = sheet ? state?.party.find((p) => p.slug === sheet) : undefined;
  const painted = !!state?.backdrop.url;
  return (
    <motion.div
      className="dk dk-quests dk-ig dk-adv absolute inset-0 z-40 flex flex-col"
      style={{ ['--adv-sky' as string]: pal.sky, ['--adv-glow' as string]: pal.glow, ['--adv-accent' as string]: pal.accent }}
      data-p={realm?.particles ?? 'motes'}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.2 } }}
    >
      <div className="dk-adv-bg" data-painted={painted || undefined} style={painted ? { backgroundImage: `url(${state!.backdrop.url})` } : undefined} aria-hidden />
      <div className="dk-adv-fall" aria-hidden><Particles kind={realm?.particles ?? 'motes'} /></div>
      <div className="dk-adv-scroll bytelight-app-body" data-desk="">
        <div className="dk-adv-hud">
          <button type="button" className="dk-adv-key" onClick={onLeave}>◂ leave</button>
          <span />
          <button type="button" className="dk-adv-key" title="The game master's notebook and rules" onClick={() => setGmOpen(true)}>the gm</button>
          {realm && state?.realmSource === 'manual' && <button type="button" className="dk-adv-key" data-pin="" disabled={!!busy} title="Let the story decide where you are" onClick={onUnpin}>pinned ✕</button>}
          {realm && <button type="button" className="dk-adv-key" disabled={!!busy} onClick={() => setNaming(realm.name)}>not here?</button>}
        </div>

        <header className="dk-adv-vista">
          <small>{realm ? `YOU ARE IN · ${realm.mood}` : 'VIRELLE'}</small>
          <h1>{realm?.name ?? 'Somewhere…'}</h1>
          {realm?.blurb && <p>{realm.blurb}</p>}
          {busy && <span className="dk-adv-say" role="status">{busy}</span>}
          {!busy && state?.backdrop.state === 'painting' && <span className="dk-adv-say" role="status">The place is being painted…</span>}
          {!busy && state && !state.quest && state.seeds.length > 0 && <span className="dk-adv-tag">{state.seeds.length === 3 ? 'three' : state.seeds.length} paths below ▾</span>}
          {!busy && state?.quest && <span className="dk-adv-tag">your quest below ▾</span>}
        </header>

        {error && <DeskWin title="uh_oh.txt" tilt={0} className="dk-bpop"><p className="dk-ig-note" data-bad="" role="alert">{error}</p></DeskWin>}

        {state?.quest ? (
          <>
            <DeskWin title={playing && !questOpen ? `quest.sav · ${state.quest.seed.title}` : 'quest.sav'} slot={3} tilt={playing ? undefined : 2} className="dk-adv-save"
              right={playing ? <button type="button" className="dk-apps-back" aria-expanded={questOpen} aria-label={questOpen ? 'Fold the quest' : 'Show the quest'} onClick={() => setQuestOpen(!questOpen)}>{questOpen ? '▴' : '▾'}</button> : 'underway'}>
              {(!playing || questOpen) && <>
                <article className="dk-adv-card" data-k="0" data-flat="">
                  <div className="dk-adv-hd"><span>{state.quest.seed.tone}</span></div>
                  <h3>{state.quest.seed.title}</h3>
                  <p>{state.quest.seed.hook}</p>
                </article>
                <div className="dk-ltools"><button type="button" className="dk-jbtn" disabled={!!busy} onClick={() => setAsking(true)}>abandon quest</button><span /></div>
              </>}
            </DeskWin>
            {state.play && onMove && onRoll && <PlayTable play={state.play} me={state.party[0]} names={names} busy={busy} onMove={onMove} onRoll={onRoll} />}
          </>
        ) : state?.finished && onSeen ? (
          <FinishedCard f={state.finished} onNext={onSeen} />
        ) : state && state.seeds.length > 0 ? (
          <>
            <section className="dk-adv-deal" aria-label="Three paths">
              {state.seeds.map((s, i) => (
                <article key={`${i}-${s.title}`} className="dk-adv-card" data-k={i % 3}>
                  <div className="dk-adv-hd"><i>{i + 1}</i><span>{s.tone}</span></div>
                  <h3>{s.title}</h3>
                  <p>{s.hook}</p>
                  <div className="dk-adv-ft">
                    <span className="dk-adv-pips" role="img" aria-label={`${s.danger} danger`}>{[0, 1, 2].map((n) => <i key={n} data-on={n <= DANGER.indexOf(s.danger) || undefined} />)}</span>
                    <span>{s.danger} danger · {s.length}</span>
                    <button type="button" className="dk-lbig" disabled={!!busy} onClick={() => onChoose(i)}>CHOOSE ▸</button>
                  </div>
                </article>
              ))}
            </section>
            <div className="dk-adv-mid"><button type="button" className="dk-adv-key" disabled={!!busy} onClick={onDeal}>deal again</button></div>
          </>
        ) : realm && !busy ? (
          <div className="dk-adv-mid"><button type="button" className="dk-adv-key" onClick={onDeal}>deal the cards</button></div>
        ) : null}

        {state && state.party.length > 0 && (
          <nav className="dk-adv-party" aria-label="Your party">
            {state.party.map((s) => (
              <button key={s.slug} type="button" className="dk-adv-hero" data-on={sheet === s.slug || undefined} aria-pressed={sheet === s.slug} aria-label={`${s.name}, ${s.className}, ${s.hp} of ${s.maxHp} health`} onClick={() => setSheet(sheet === s.slug ? null : s.slug)}>
                <HeroFace s={s} big />
                <b>{s.name}</b>
                <small>{s.className}</small>
                <Health s={s} />
                <em>{s.hp}/{s.maxHp} · lv {s.level}</em>
                {(s.wounds?.length ?? 0) > 0 && <span className="dk-adv-tags">{s.wounds!.map((w) => <i key={w}>{w}</i>)}</span>}
              </button>
            ))}
          </nav>
        )}
        {open && <SheetWin s={open} onClose={() => setSheet(null)} />}
      </div>
      {deskShell && <DeskTaskbar apps={deskShell.dockApps.slice(0, 4)} active={deskShell.active} onOpenApp={deskShell.onOpenApp} onStart={deskShell.onStart} onHome={deskShell.onHome} badge={deskShell.badge} />}

      {gmOpen && <GmDesk onClose={() => setGmOpen(false)} />}
      {asking && <Ask file="walk_away.txt" text="Walk away from this quest? The cards get dealt fresh next time." no="stay" yes="WALK AWAY" onNo={() => setAsking(false)} onYes={() => { setAsking(false); onAbandon(); }} />}
      {naming !== null && (
        <div className="dk-gover dk-mover dk-lb-over dk-pk-ask" data-desk="" onClick={() => setNaming(null)}>
          <section className="dk-win dk-bwin dk-lb-sheet" role="dialog" aria-modal="true" aria-label="Where are you now?" onClick={(e) => e.stopPropagation()} style={{ ['--dk-bar' as string]: 'var(--dk-highlight)', ['--dk-on-bar' as string]: 'var(--dk-on-highlight,var(--dk-ink))' }}>
            <div className="dk-bar"><span className="dk-bar-title">where_are_we.txt</span><button type="button" className="dk-apps-back" aria-label="Close" onClick={() => setNaming(null)}>✕</button></div>
            <p className="dk-bline">Where are you now?</p>
            <div className="dk-lrow"><input className="dk-lfield" autoFocus value={naming} aria-label="The place" onChange={(e) => setNaming(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && naming.trim()) { const n = naming.trim(); setNaming(null); onRename(n); } }} /></div>
            <p className="dk-ig-note">The narrator maps it, paints it and deals three new paths. It stays pinned there until you tap pinned ✕ and let the story decide again.</p>
            <div className="dk-ltools dk-ltools-top">
              <button type="button" className="dk-jbtn" onClick={() => setNaming(null)}>cancel</button>
              <button type="button" className="dk-lbig" disabled={!naming.trim()} onClick={() => { const n = naming.trim(); setNaming(null); onRename(n); }}>WE'RE HERE ▸</button>
            </div>
          </section>
        </div>
      )}
    </motion.div>
  );
}

/** Holds the adventure's state and talks to the house; the same calls, in the same order, as the old portal. */
function AdventureRoom({ onClose }: { onClose: () => void }) {
  const [state, setState] = useState<AdvState | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async (label: string, fn: () => Promise<any>) => {
    setBusy(label); setError(null);
    try { const out = await fn(); const next = out?.state ?? out; setState(next); return next as AdvState; }
    catch (e) { setError((e as Error).message); return null; } finally { setBusy(null); }
  }, []);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const first: AdvState = await adv(); if (!live) return; setState(first);
        const placed = await run('The narrator is reading where you are…', () => adv('/realm/detect', post()));
        if (live && placed?.realm && !placed.quest && placed.seeds.length === 0) await run('The narrator is dealing the cards…', () => adv('/seeds', post()));
      } catch (e) { if (live) setError((e as Error).message); }
    })();
    return () => { live = false; };
  }, [run]);

  // A table turn runs in the house's background; watch it until the narrator is done.
  const narrating = state?.narratorBusy ?? null;
  useEffect(() => {
    if (!narrating) return;
    const t = setInterval(() => { adv().then((s: AdvState) => { setState(s); if (!s.narratorBusy && s.lastError) setError(s.lastError); }).catch(() => {}); }, 3000);
    return () => clearInterval(t);
  }, [narrating]);
  const opened = React.useRef<string | null>(null);
  useEffect(() => {
    const q = state?.quest as any;
    if (!state || !q || state.play?.log.length || state.narratorBusy || busy || opened.current === q.startedAt) return;
    opened.current = q.startedAt;
    void run('', () => adv('/play/open', post()));
  }, [state, busy, run]);

  useEffect(() => {
    if (state?.backdrop.state !== 'painting') return;
    const t = setInterval(() => { adv().then(setState).catch(() => {}); }, 12000);
    return () => clearInterval(t);
  }, [state?.backdrop.state]);

  return (
    <AdventureWorld
      state={state} error={error} onLeave={onClose}
      onDeal={() => void run('The narrator is dealing the cards…', () => adv('/seeds', post()))}
      onChoose={(i) => void run('Opening the way…', () => adv('/quest', post({ seed: i })))}
      onAbandon={() => void run('Closing the book…', () => adv('/quest', { method: 'DELETE' }))}
      onRename={(name) => void run('Mapping a new place…', () => adv('/realm', { method: 'PUT', body: JSON.stringify({ name }) }))}
      onUnpin={() => void run('Letting the story decide…', () => adv('/realm/pin', { method: 'DELETE' }))}
      busy={busy || (narrating ? (narrating.startsWith('Your companions') ? `${narrating}…` : `The narrator is ${narrating}…`) : null)}
      onMove={(kind, text, abilityId) => void run('', () => adv('/play/move', post({ kind, text, abilityId })))}
      onRoll={() => void run('', () => adv('/play/roll', post()))}
      onSeen={() => void run('The narrator is dealing the cards…', async () => { const s = await adv('/play/seen', post()); return s.seeds?.length ? s : adv('/seeds', post()); })}
    />
  );
}

export function AdventureApp({ onClose }: { onClose: () => void }) {
  const deskShell = useContext(DeskShellContext);
  return deskShell ? <AdventureRoom onClose={onClose} /> : <AdventureGate onLeave={onClose} />;
}
