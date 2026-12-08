import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { MapPin, Pin, RefreshCw, Shuffle, X } from 'lucide-react';
import { apiFetch } from '../../bytelight';

type Ability = { id: string; name: string; roll: string; effect: string; limitLabel: string; limit: string; needs?: string };
type Sheet = { slug: string; name: string; className: string; emoji: string; level: number; xp: number; hp: number; maxHp: number; guard: number; fortitude: number; resolve: number; stats: Record<string, number>; expert: string[]; trained: string[]; resource?: { name: string; value: number; max: number }; abilities: Ability[]; equipment: string[] };
type Realm = { name: string; blurb: string; mood: string; palette: { sky: string; glow: string; accent: string }; particles: string };
type Seed = { title: string; hook: string; tone: string; danger: 'low' | 'medium' | 'high'; length: string; sigil: string };
type State = { realm: Realm | null; realmSource: 'auto' | 'manual'; backdrop: { url: string | null; state: string }; seeds: Seed[]; party: Sheet[]; quest: { realm: string; seed: Seed; startedAt: string } | null; narratorBusy?: string | null };

async function adv(path = '', init?: RequestInit): Promise<any> {
  const res = await apiFetch(`/api/questing/adventure${path}`, { headers: { 'Content-Type': 'application/json' }, ...init });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'The way in is stuck.');
  return json;
}
const post = (body: unknown = {}) => ({ method: 'POST', body: JSON.stringify(body) });

const CSS = `
.vg{position:fixed;inset:0;z-index:200;overflow:hidden;color:#f6eefc;font-family:'Cormorant Garamond','EB Garamond',Georgia,serif;background:var(--vg-sky);animation:vg-in .9s ease both}
@keyframes vg-in{from{opacity:0;filter:blur(8px)}to{opacity:1;filter:none}}
.vg-bg{position:absolute;inset:0;background-size:cover;background-position:center;transform:scale(1.06);animation:vg-drift 40s ease-in-out infinite alternate;transition:opacity 2s}
@keyframes vg-drift{to{transform:scale(1.12) translate(-1.5%,1%)}}
.vg-veil{position:absolute;inset:0;background:radial-gradient(120% 70% at 50% 0%,transparent 0%,color-mix(in srgb,var(--vg-sky) 55%,transparent) 55%,var(--vg-sky) 100%),linear-gradient(180deg,transparent 40%,color-mix(in srgb,var(--vg-sky) 92%,transparent))}
.vg-p{position:absolute;top:-5%;border-radius:50%;background:var(--vg-glow);opacity:.0;animation:vg-fall linear infinite;pointer-events:none;box-shadow:0 0 6px var(--vg-glow)}
.vg[data-p=embers] .vg-p{top:auto;bottom:-5%;background:var(--vg-accent);animation-name:vg-rise}
.vg[data-p=rain] .vg-p{width:1px!important;height:14px!important;border-radius:0}
@keyframes vg-fall{0%{transform:translate(0,0);opacity:0}10%{opacity:.8}100%{transform:translate(30px,110vh);opacity:0}}
@keyframes vg-rise{0%{transform:translate(0,0);opacity:0}10%{opacity:.9}100%{transform:translate(-30px,-110vh);opacity:0}}
.vg-scroll{position:absolute;inset:0;overflow-y:auto;padding:max(env(safe-area-inset-top),18px) 18px calc(env(safe-area-inset-bottom) + 120px)}
.vg-top{display:flex;justify-content:space-between;align-items:center}
.vg-btn{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 14px;border-radius:999px;border:1px solid color-mix(in srgb,var(--vg-glow) 45%,transparent);background:color-mix(in srgb,var(--vg-sky) 55%,transparent);backdrop-filter:blur(10px);color:#f6eefc;font:600 13px/1 system-ui,sans-serif;letter-spacing:.02em}
.vg-btn:disabled{opacity:.5}
.vg-realm{margin:28px auto 8px;max-width:560px;text-align:center}
.vg-eyebrow{font:600 11px/1 system-ui,sans-serif;letter-spacing:.32em;text-transform:uppercase;color:var(--vg-accent)}
.vg-name{font-size:clamp(38px,11vw,64px);line-height:.95;margin:10px 0;font-weight:500;text-shadow:0 0 28px color-mix(in srgb,var(--vg-glow) 60%,transparent)}
.vg-blurb{font-size:19px;font-style:italic;opacity:.88}
.vg-orn{margin:16px auto;width:180px;height:14px;background:linear-gradient(90deg,transparent,var(--vg-accent),transparent) center/100% 1px no-repeat}
.vg-orn:after{content:'✦';display:block;text-align:center;line-height:14px;color:var(--vg-accent);font-size:12px}
.vg-cards{display:grid;gap:16px;max-width:560px;margin:10px auto}
.vg-card{position:relative;text-align:left;padding:22px 20px 18px;border-radius:22px 22px 22px 22px;border:1px solid color-mix(in srgb,var(--vg-accent) 55%,transparent);background:linear-gradient(160deg,color-mix(in srgb,var(--vg-glow) 16%,transparent),color-mix(in srgb,var(--vg-sky) 78%,transparent) 60%);backdrop-filter:blur(14px);box-shadow:0 12px 40px #0006,inset 0 0 0 4px color-mix(in srgb,var(--vg-sky) 40%,transparent),inset 0 0 0 5px color-mix(in srgb,var(--vg-accent) 25%,transparent);animation:vg-card .7s cubic-bezier(.2,.8,.2,1) both;overflow:hidden}
.vg-card:before{content:'';position:absolute;inset:0;background:linear-gradient(115deg,transparent 30%,#ffffff22 45%,#c9b8ff22 50%,transparent 65%);background-size:250% 100%;animation:vg-sheen 7s ease-in-out infinite;pointer-events:none}
@keyframes vg-sheen{0%,60%{background-position:150% 0}100%{background-position:-100% 0}}
@keyframes vg-card{from{opacity:0;transform:translateY(24px) rotateX(18deg)}to{opacity:1;transform:none}}
.vg-sigil{position:absolute;right:16px;top:14px;font-size:30px;filter:drop-shadow(0 0 10px var(--vg-glow))}
.vg-card h3{font-size:27px;line-height:1.05;margin:6px 40px 8px 0;font-weight:600}
.vg-card p{font-size:18px;line-height:1.35;opacity:.92}
.vg-meta{display:flex;gap:10px;align-items:center;margin-top:12px;font:600 11px/1 system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--vg-accent)}
.vg-pips{display:inline-flex;gap:3px}.vg-pips i{width:7px;height:7px;transform:rotate(45deg);border:1px solid var(--vg-accent)}.vg-pips i.on{background:var(--vg-accent)}
.vg-choose{margin-top:14px;width:100%;min-height:46px;border-radius:14px;border:0;background:linear-gradient(90deg,var(--vg-accent),var(--vg-glow));color:#1b1024;font:700 14px/1 system-ui,sans-serif;letter-spacing:.06em}
.vg-party{position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:center;gap:18px;padding:14px 14px calc(env(safe-area-inset-bottom) + 14px);background:linear-gradient(0deg,var(--vg-sky),transparent)}
.vg-med{position:relative;width:66px;height:66px;border-radius:50%;display:grid;place-items:center;font-size:28px;background:color-mix(in srgb,var(--vg-sky) 70%,transparent);border:0}
.vg-med svg{position:absolute;inset:0;transform:rotate(-90deg)}
.vg-med small{position:absolute;bottom:-14px;font:600 10px/1 system-ui,sans-serif;letter-spacing:.1em;color:#f6eefc;white-space:nowrap}
.vg-sheet{position:absolute;inset:auto 0 0 0;max-height:82%;overflow-y:auto;border-radius:26px 26px 0 0;padding:22px 20px calc(env(safe-area-inset-bottom) + 24px);background:color-mix(in srgb,var(--vg-sky) 94%,#000);border-top:1px solid var(--vg-accent);animation:vg-up .35s ease both;z-index:3}
@keyframes vg-up{from{transform:translateY(100%)}to{transform:none}}
.vg-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:14px 0}
.vg-stat{text-align:center;padding:10px 4px;border-radius:12px;border:1px solid color-mix(in srgb,var(--vg-glow) 30%,transparent)}
.vg-stat b{display:block;font-size:24px}.vg-stat span{font:600 10px/1 system-ui,sans-serif;letter-spacing:.14em;opacity:.75}
.vg-ab{padding:12px 0;border-top:1px solid color-mix(in srgb,var(--vg-glow) 18%,transparent)}
.vg-ab-top{display:flex;justify-content:space-between;gap:8px;align-items:baseline}.vg-ab-top b{font-size:19px}
.vg-tag{font:600 10px/1.2 system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:var(--vg-accent);text-align:right}
.vg-ab p{font-size:16px;opacity:.85}.vg-ab code{font:12px system-ui,sans-serif;opacity:.65}
.vg-note{max-width:560px;margin:14px auto;text-align:center;font:500 13px/1.4 system-ui,sans-serif;opacity:.8}
@media (prefers-reduced-motion:reduce){.vg,.vg-bg,.vg-card,.vg-card:before,.vg-p{animation:none!important}}
`;

function Particles({ kind }: { kind: string }) {
  const dots = useMemo(() => Array.from({ length: kind === 'stars' ? 30 : 42 }, (_, i) => ({ left: Math.random() * 100, size: 1.5 + Math.random() * (kind === 'snow' ? 4 : 2.5), dur: 9 + Math.random() * 14, delay: -Math.random() * 20, key: i })), [kind]);
  return <>{dots.map(d => <span key={d.key} className="vg-p" style={{ left: `${d.left}%`, width: d.size, height: d.size, animationDuration: `${d.dur}s`, animationDelay: `${d.delay}s` }} />)}</>;
}
function Medallion({ s, onOpen }: { s: Sheet; onOpen: () => void }) {
  const r = 30, c = 2 * Math.PI * r, frac = Math.max(0, Math.min(1, s.hp / s.maxHp));
  return <button className="vg-med" onClick={onOpen} aria-label={`${s.name}, ${s.className}, ${s.hp} of ${s.maxHp} health`}>
    <svg viewBox="0 0 66 66"><circle cx="33" cy="33" r={r} fill="none" stroke="#ffffff22" strokeWidth="4" /><circle cx="33" cy="33" r={r} fill="none" stroke="var(--vg-accent)" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${c * frac} ${c}`} /></svg>
    <span aria-hidden>{s.emoji}</span><small>{s.hp}/{s.maxHp}</small>
  </button>;
}
function SheetView({ s, onClose }: { s: Sheet; onClose: () => void }) {
  const tr = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
  return <div className="vg-sheet" role="dialog" aria-label={`${s.name}'s sheet`}>
    <div className="vg-top"><div><div className="vg-eyebrow">Level {s.level} · {s.xp} XP</div><h2 style={{ fontSize: 34, lineHeight: 1 }}>{s.emoji} {s.name}</h2><div style={{ fontStyle: 'italic', fontSize: 19, opacity: .85 }}>{s.className}</div></div><button className="vg-btn" onClick={onClose} aria-label="Close sheet"><X size={16} /></button></div>
    <div className="vg-stats">{Object.entries(s.stats).map(([k, v]) => <div key={k} className="vg-stat"><b>{tr(v)}</b><span>{k}</span></div>)}</div>
    <div className="vg-meta" style={{ flexWrap: 'wrap' }}>Health {s.hp}/{s.maxHp} · Guard {s.guard} · Fortitude {s.fortitude} · Resolve {s.resolve}{s.resource && <> · {s.resource.name} {s.resource.value}/{s.resource.max}</>}</div>
    <p style={{ margin: '10px 0', fontSize: 16, opacity: .85 }}><b>Expert:</b> {s.expert.join(', ')} · <b>Trained:</b> {s.trained.join(', ')}</p>
    {s.abilities.map(ab => <div key={ab.id} className="vg-ab"><div className="vg-ab-top"><b>{ab.name}</b><span className="vg-tag">{ab.limitLabel}{ab.needs ? <><br />needs {ab.needs}</> : null}</span></div><p>{ab.effect}</p><code>{ab.roll}</code></div>)}
    <p className="vg-note">Carrying: {s.equipment.join(', ')}</p>
  </div>;
}

export function AdventureGate({ onLeave }: { onLeave: () => void }) {
  const [state, setState] = useState<State | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<string | null>(null);

  const run = useCallback(async (label: string, fn: () => Promise<any>) => {
    setBusy(label); setError(null);
    try { const out = await fn(); const next = out?.state ?? out; setState(next); return next as State; }
    catch (e) { setError((e as Error).message); return null; } finally { setBusy(null); }
  }, []);

  useEffect(() => { let live = true; (async () => {
    try { const first: State = await adv(); if (!live) return; setState(first);
      const placed = await run('The narrator is reading where you are…', () => adv('/realm/detect', post()));
      if (live && placed?.realm && !placed.quest && placed.seeds.length === 0) await run('The narrator is dealing the cards…', () => adv('/seeds', post()));
    } catch (e) { if (live) setError((e as Error).message); }
  })(); return () => { live = false; }; }, [run]);

  useEffect(() => { if (state?.backdrop.state !== 'painting') return; const t = setInterval(() => { adv().then(setState).catch(() => {}); }, 12000); return () => clearInterval(t); }, [state?.backdrop.state]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') sheet ? setSheet(null) : onLeave(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onLeave, sheet]);

  const realm = state?.realm;
  const pal = realm?.palette ?? { sky: '#15132a', glow: '#b8a4ff', accent: '#f2b6d4' };
  const style = { '--vg-sky': pal.sky, '--vg-glow': pal.glow, '--vg-accent': pal.accent } as React.CSSProperties;
  const rename = () => { const name = window.prompt('Where are you now?', realm?.name ?? ''); if (name?.trim()) void run('Mapping a new place…', () => adv('/realm', { method: 'PUT', body: JSON.stringify({ name }) })); };
  const open = sheet ? state?.party.find(p => p.slug === sheet) : null;
  const dangerPips = (d: Seed['danger']) => <span className="vg-pips" aria-label={`${d} danger`}>{[0, 1, 2].map(i => <i key={i} className={i <= ['low', 'medium', 'high'].indexOf(d) ? 'on' : ''} />)}</span>;

  return createPortal(<div className="vg" style={style} data-p={realm?.particles ?? 'motes'} role="dialog" aria-modal="true" aria-label="Adventure">
    <style>{CSS}</style>
    {state?.backdrop.url && <div className="vg-bg" style={{ backgroundImage: `url(${state.backdrop.url})` }} />}
    <div className="vg-veil" /><Particles kind={realm?.particles ?? 'motes'} />
    <div className="vg-scroll">
      <div className="vg-top"><button className="vg-btn" onClick={onLeave}><X size={16} />Leave</button>
        {realm && <div style={{ display: 'flex', gap: 8 }}>{state?.realmSource === 'manual' && <button className="vg-btn" onClick={() => void run('Letting the story decide…', () => adv('/realm/pin', { method: 'DELETE' }))} title="Let the story decide where you are"><Pin size={14} />Pinned</button>}<button className="vg-btn" onClick={rename} disabled={!!busy}><MapPin size={14} />Not here?</button></div>}</div>
      <header className="vg-realm">
        <div className="vg-eyebrow">{realm ? `You are in · ${realm.mood}` : 'Virelle'}</div>
        <h1 className="vg-name">{realm?.name ?? 'Somewhere…'}</h1>
        {realm?.blurb && <p className="vg-blurb">{realm.blurb}</p>}
        <div className="vg-orn" />
      </header>
      {state?.quest ? <section className="vg-cards"><article className="vg-card"><div className="vg-sigil">{state.quest.seed.sigil}</div><div className="vg-eyebrow">Quest underway</div><h3>{state.quest.seed.title}</h3><p>{state.quest.seed.hook}</p>
          <p className="vg-note" style={{ textAlign: 'left', margin: '14px 0 0' }}>The table is set. The narrator, the dice and your abilities arrive in the next part of the build.</p>
          <button className="vg-btn" style={{ marginTop: 14 }} onClick={() => { if (window.confirm('Walk away from this quest?')) void run('Closing the book…', () => adv('/quest', { method: 'DELETE' })); }}>Abandon quest</button></article></section>
        : state?.seeds.length ? <><section className="vg-cards">{state.seeds.map((s, i) => <article key={s.title} className="vg-card" style={{ animationDelay: `${i * 140}ms` }}>
            <div className="vg-sigil" aria-hidden>{s.sigil}</div><div className="vg-eyebrow">{s.tone}</div><h3>{s.title}</h3><p>{s.hook}</p>
            <div className="vg-meta">{dangerPips(s.danger)}<span>{s.length}</span></div>
            <button className="vg-choose" disabled={!!busy} onClick={() => void run('Opening the way…', () => adv('/quest', post({ seed: i })))}>Choose this path</button></article>)}</section>
          <div style={{ textAlign: 'center', marginTop: 16 }}><button className="vg-btn" disabled={!!busy} onClick={() => void run('The narrator is dealing the cards…', () => adv('/seeds', post()))}><Shuffle size={14} />Deal again</button></div></>
        : realm && !busy ? <div style={{ textAlign: 'center' }}><button className="vg-btn" onClick={() => void run('The narrator is dealing the cards…', () => adv('/seeds', post()))}><Shuffle size={14} />Deal the cards</button></div> : null}
      {busy && <p className="vg-note" role="status"><RefreshCw size={13} style={{ display: 'inline', marginRight: 6 }} className="animate-spin" />{busy}</p>}
      {error && <p className="vg-note" role="alert" style={{ color: pal.accent }}>{error}</p>}
      {state?.backdrop.state === 'painting' && <p className="vg-note">The place is being painted…</p>}
    </div>
    {state && <nav className="vg-party" aria-label="Your party">{state.party.map(s => <Medallion key={s.slug} s={s} onOpen={() => setSheet(s.slug)} />)}</nav>}
    {open && <SheetView s={open} onClose={() => setSheet(null)} />}
  </div>, document.body);
}
