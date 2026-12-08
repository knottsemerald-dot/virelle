// The Companions room in the Desktop look, built to her approved drawing (2026-12-08):
// a roster of faces on companions.exe; tap one and that companion's papers are laid
// out: <name>.id (polaroid, mark, color), about_<name>.txt, mind.cfg, voice.key.
// Every action is handed in from CompanionsApp unchanged; this file draws, it does
// not decide. Styles: `.dk-co-*` at the end of DesktopSkin.css.
import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import Cropper from 'react-easy-crop';
import { HexColorPicker } from 'react-colorful';
import type { ThemeConfig } from '../lib/theme';
import { COMPANION_COLORS, COMPANION_MARKS, markSlug } from '../lib/companion-marks';
import { DeskShellContext, DeskTaskbar } from './DeskChrome';
import { DeskWin, deskSlug } from './DeskBits';
import { ModelPill } from './ModelPill';
import { SecretInput } from './SecretInput';
import type { Companion } from './CompanionsApp';

type Draft = { name: string; slug: string; emoji: string; color: string };
type Tier = 'interactive' | 'autonomous';
type Little = { kind: 'mark' | 'color' | 'delete'; who: string };

export interface CompanionsDeskProps {
  onClose: () => void;
  themeConfig: ThemeConfig;
  themeMode: 'light' | 'dark';
  companions: Companion[];
  loading: boolean;
  error: string | null;
  clearError: () => void;
  /** The id or slug being written right now ('new' while someone moves in). */
  saving: string | null;
  /** The id or slug whose last write the house kept. */
  savedId: string | null;
  voiceIds: Record<string, string>;
  setVoiceId: (slug: string, value: string) => void;
  saveVoiceId: (slug: string, value: string) => Promise<void>;
  /** Type into a box: changes the screen only. */
  setField: (id: string, patch: Partial<Companion>) => void;
  /** Write to the house. */
  update: (id: string, patch: Partial<Companion>) => Promise<void>;
  /** Delete, already confirmed. */
  remove: (slug: string) => Promise<void>;
  draft: Draft;
  setDraft: React.Dispatch<React.SetStateAction<Draft>>;
  add: () => Promise<boolean | undefined>;
  pickPhoto: (id: string, file: File | undefined | null) => void;
  crop: null | {
    src: string; crop: { x: number; y: number }; zoom: number;
    setCrop: (c: { x: number; y: number }) => void; setZoom: (z: number) => void;
    onCropComplete: (area: unknown, pixels: unknown) => void;
    cancel: () => void; useFull: () => void; apply: () => void;
  };
  /** The model key for one lane. The house's own picker unless told otherwise (the checks hand in a stand-in). */
  renderModel?: (c: Companion, tier: Tier) => React.ReactNode;
  /** Who to open on: a companion id, or 'new'. The first one unless told otherwise. */
  startOn?: string;
  /** A little window to open with (the checks use this). */
  startLittle?: Little;
}

const FALLBACK = '#6366f1';
const initial = (name: string) => (name.trim().charAt(0) || '?').toUpperCase();

/** A round face: the photo if there is one, the initial on their color if not. */
function Face({ name, photo, color }: { name: string; photo?: string | null; color?: string | null }) {
  return <span className="dk-co-face" style={photo ? undefined : { background: color || FALLBACK }} aria-hidden>{photo ? <img src={photo} alt="" /> : initial(name)}</span>;
}

/** A little window over the room. Tapping outside it closes it. */
function Over({ file, label, onClose, children, wide }: { file: string; label: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="dk-gover dk-mover dk-lb-over dk-pk-ask dk-co-over" data-desk="" onClick={onClose}>
      <section className="dk-win dk-bwin dk-lb-sheet" data-wide={wide || undefined} role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()} style={{ ['--dk-bar' as string]: 'var(--dk-highlight)', ['--dk-on-bar' as string]: 'var(--dk-on-highlight,var(--dk-ink))' }}>
        <div className="dk-bar"><span className="dk-bar-title">{file}</span><button type="button" className="dk-apps-back" aria-label="Close" onClick={onClose}>✕</button></div>
        {children}
      </section>
    </div>
  );
}

/** mix_a_color.txt: nothing is written until DONE. */
function ColorMixer({ start, onDone, onClose }: { start: string; onDone: (hex: string) => void; onClose: () => void }) {
  const [hex, setHex] = useState(start);
  return (
    <Over file="mix_a_color.txt" label="Mix a color" onClose={onClose}>
      <div className="dk-co-mix"><HexColorPicker color={hex} onChange={setHex} /></div>
      <div className="dk-lrow">
        <span className="dk-ig-lab">six quick ones</span>
        <span className="dk-co-chips">{COMPANION_COLORS.map((c) => <button key={c} type="button" aria-label={`Use ${c}`} aria-pressed={hex.toLowerCase() === c} data-on={hex.toLowerCase() === c || undefined} style={{ background: c }} onClick={() => setHex(c)} />)}</span>
      </div>
      <div className="dk-ltools dk-ltools-top"><span className="dk-co-hex"><i style={{ background: hex }} aria-hidden />{hex}</span><button type="button" className="dk-lbig" onClick={() => onDone(hex)}>DONE ▸</button></div>
    </Over>
  );
}

export function CompanionsDesk(p: CompanionsDeskProps) {
  const deskShell = React.useContext(DeskShellContext);
  const [sel, setSel] = useState<string | null>(p.startOn ?? null);
  const [little, setLittle] = useState<Little | null>(p.startLittle ?? null);
  // Someone who just moved in: open their card as soon as the house lists them.
  const [arriving, setArriving] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const photoFor = useRef<string | null>(null);

  useEffect(() => {
    if (!arriving) return;
    const here = p.companions.find((c) => c.slug === arriving || c.id === arriving);
    if (here) { setSel(here.id); setArriving(null); }
  }, [arriving, p.companions]);

  const isNew = sel === 'new';
  const c = isNew ? null : p.companions.find((x) => x.id === sel) ?? p.companions[0] ?? null;
  const file = c ? deskSlug(c.display_name) || c.slug : '';
  const color = c?.color || FALLBACK;
  const busy = !!c && (p.saving === c.id || p.saving === c.slug);
  const kept = !!c && !busy && (p.savedId === c.id || p.savedId === c.slug);
  const pill = busy ? <span className="dk-pill" data-warn="" role="status">saving…</span> : kept ? <span className="dk-pill" data-on="" role="status">saved ✓</span> : undefined;
  const model = p.renderModel ?? ((who: Companion, tier: Tier) => (
    <ModelPill cart themeConfig={p.themeConfig} themeMode={p.themeMode} defaultFor={{ companionId: who.id, name: who.display_name, tier, label: `${who.display_name}'s ${tier === 'autonomous' ? 'wake' : 'chat'} default` }} />
  ));
  const choosePhoto = (id: string) => { photoFor.current = id; fileRef.current?.click(); };

  // The little windows work for a companion on file, or for the blank card ('new').
  const target = little ? (little.who === 'new' ? null : p.companions.find((x) => x.id === little.who) ?? null) : null;
  const littleMark = little?.who === 'new' ? p.draft.emoji : target?.emoji || '💬';
  const marks = COMPANION_MARKS.includes(littleMark) ? COMPANION_MARKS : [littleMark, ...COMPANION_MARKS];
  const setMark = (e: string) => { if (little?.who === 'new') p.setDraft((d) => ({ ...d, emoji: e })); else if (target) void p.update(target.id, { emoji: e }); setLittle(null); };
  const setColor = (hex: string) => { if (little?.who === 'new') p.setDraft((d) => ({ ...d, color: hex })); else if (target) void p.update(target.id, { color: hex }); setLittle(null); };

  const card = c && (
    <>
      <DeskWin title={`${file}.id`} slot={2} right={pill} dots>
        <div className="dk-co-idc">
          <button type="button" className="dk-co-pola" aria-label={`Change ${c.display_name}'s photo`} onClick={() => choosePhoto(c.id)}>
            <span className="dk-co-ph" style={c.avatar_url ? undefined : { background: color }}>{c.avatar_url ? <img src={c.avatar_url} alt="" /> : initial(c.display_name)}</span>
            <span className="dk-co-polacap">change photo ▸</span>
          </button>
          <div className="dk-co-idr">
            <div className="dk-co-name">{c.display_name}</div>
            <small>{c.slug} · {c.phone || 'no phone'}</small>
            <div className="dk-co-two">
              <button type="button" className="dk-co-tile" aria-label={`Change ${c.display_name}'s mark`} onClick={() => setLittle({ kind: 'mark', who: c.id })}><span className="dk-co-v">{c.emoji || '💬'}</span><span>mark ▸</span></button>
              <button type="button" className="dk-co-tile" aria-label={`Change ${c.display_name}'s color`} onClick={() => setLittle({ kind: 'color', who: c.id })}><span className="dk-co-v" style={{ background: color }} /><span>{color} ▸</span></button>
            </div>
          </div>
        </div>
        <div className="dk-co-band" style={{ background: color }} aria-hidden />
      </DeskWin>

      <DeskWin title={`about_${file}.txt`} slot={1}>
        <label className="dk-lrow"><span className="dk-ig-lab">name</span><input className="dk-lfield" type="text" aria-label="Name" value={c.display_name} onChange={(e) => p.setField(c.id, { display_name: e.target.value })} onBlur={() => void p.update(c.id, { display_name: c.display_name })} /></label>
        <label className="dk-lrow"><span className="dk-ig-lab">phone</span><input className="dk-lfield" type="text" aria-label="Phone" value={c.phone || ''} onChange={(e) => p.setField(c.id, { phone: e.target.value })} onBlur={() => void p.update(c.id, { phone: c.phone })} /></label>
        <div className="dk-co-strip"><span>bio</span><small>shows on the contact page</small></div>
        <textarea className="dk-lb-ruled dk-co-bio" aria-label="Bio" rows={3} value={c.bio || ''} onChange={(e) => p.setField(c.id, { bio: e.target.value })} onBlur={() => void p.update(c.id, { bio: c.bio })} />
      </DeskWin>

      <DeskWin title="mind.cfg" slot={4}>
        <div className="dk-lrow"><span className="dk-ig-lab">chat</span>{model(c, 'interactive')}</div>
        <div className="dk-lrow"><span className="dk-ig-lab">wakes</span>{model(c, 'autonomous')}</div>
        <p className="dk-ig-note">Each one carries its own thinking effort. A pick inside a thread still wins there.</p>
      </DeskWin>

      <DeskWin title="voice.key" slot={3}>
        <div className="dk-ig-key"><i className="dk-ig-tag" data-none={p.voiceIds[c.slug] ? undefined : ''} aria-hidden /><b>ElevenLabs voice</b><span className="dk-pill" data-on={p.voiceIds[c.slug] ? '' : undefined}>{p.voiceIds[c.slug] ? 'on file' : 'none yet'}</span></div>
        <div className="dk-ig-keyrow">
          <SecretInput className="dk-lfield" aria-label="Voice ID (ElevenLabs)" placeholder="voice id" value={p.voiceIds[c.slug] || ''} onChange={(e) => p.setVoiceId(c.slug, e.target.value)} onBlur={() => { const v = p.voiceIds[c.slug]; if (v) void p.saveVoiceId(c.slug, v); }} />
        </div>
        <p className="dk-ig-note">Hidden until you tap into the box. It saves when you leave it.</p>
      </DeskWin>

      <div className="dk-co-danger"><button type="button" className="dk-jbtn" onClick={() => setLittle({ kind: 'delete', who: c.id })}>delete {c.slug}…</button></div>
    </>
  );

  const blank = (
    <DeskWin title="new_resident.txt" slot={1}>
      <div className="dk-co-idc">
        <span className="dk-co-pola" data-still="">
          <span className="dk-co-ph" style={{ background: p.draft.color }}>{initial(p.draft.name)}</span>
          <span className="dk-co-polacap">photo comes after</span>
        </span>
        <div className="dk-co-idr">
          <input className="dk-lfield dk-co-newname" type="text" aria-label="New companion's name" placeholder="their name" value={p.draft.name} onChange={(e) => { const name = e.target.value; p.setDraft((d) => ({ ...d, name, slug: markSlug(name) })); }} />
          <small>id: {p.draft.slug || '…'}</small>
          <div className="dk-co-two">
            <button type="button" className="dk-co-tile" aria-label="Pick a mark" onClick={() => setLittle({ kind: 'mark', who: 'new' })}><span className="dk-co-v">{p.draft.emoji}</span><span>mark ▸</span></button>
            <button type="button" className="dk-co-tile" aria-label="Pick a color" onClick={() => setLittle({ kind: 'color', who: 'new' })}><span className="dk-co-v" style={{ background: p.draft.color }} /><span>{p.draft.color} ▸</span></button>
          </div>
        </div>
      </div>
      <div className="dk-ltools dk-ltools-top">
        <button type="button" className="dk-jbtn" onClick={() => setSel(null)}>cancel</button>
        <button type="button" className="dk-lbig" disabled={p.saving === 'new' || !p.draft.name.trim() || !p.draft.slug} onClick={() => { const slug = p.draft.slug; void p.add().then((ok) => { if (ok) setArriving(slug); }); }}>{p.saving === 'new' ? 'MOVING IN…' : 'MOVE IN ▸'}</button>
      </div>
    </DeskWin>
  );

  return (
    <motion.div
      className="dk dk-quests dk-ig dk-co absolute inset-0 z-40 flex flex-col"
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.03, transition: { duration: 0.2 } }}
    >
      <div className="dk-grid-paper" aria-hidden />
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { if (photoFor.current) p.pickPhoto(photoFor.current, e.target.files?.[0]); e.target.value = ''; }} />
      <div className="dk-apps-scroll bytelight-app-body" data-desk="">
        <section className="dk-win dk-apps-top">
          <div className="dk-bar">
            <button type="button" className="dk-apps-back" aria-label="Back from Companions" onClick={p.onClose}>◂</button>
            <span className="dk-bar-title">companions.exe</span>
            {!p.loading && <span className="dk-apps-count">{p.companions.length === 1 ? '1 lives here' : `${p.companions.length} live here`}</span>}
            <span className="dk-dots" aria-hidden><i /><i /><i /></span>
          </div>
          <div className="dk-co-roster" role="tablist" aria-label="Who to edit">
            {p.companions.map((x) => (
              <button key={x.id} type="button" role="tab" aria-selected={!isNew && c?.id === x.id} className="dk-co-who" data-on={(!isNew && c?.id === x.id) || undefined} onClick={() => setSel(x.id)}>
                <Face name={x.display_name} photo={x.avatar_url} color={x.color} /><b>{x.display_name}</b>
              </button>
            ))}
            <button type="button" role="tab" aria-selected={isNew} aria-label="Add a new companion" className="dk-co-who" data-new="" data-on={isNew || undefined} onClick={() => setSel('new')}>
              <span className="dk-co-face" aria-hidden>+</span><b>new</b>
            </button>
          </div>
          <p className="dk-ig-note dk-co-hint">Tap a face to open that one. Changes save as you leave each box.</p>
        </section>
        {p.error && <DeskWin title="uh_oh.txt" tilt={1} className="dk-bpop" right={<button type="button" className="dk-apps-back" aria-label="Dismiss" onClick={p.clearError}>✕</button>}><p className="dk-ig-note" data-bad="" role="alert">{p.error}</p></DeskWin>}
        {p.loading ? <DeskWin title="roster/" slot={3}><p className="dk-bline dk-ig-wait">Finding everyone…</p></DeskWin>
          : isNew ? blank
          : card || <DeskWin title="nobody.txt" slot={3}><p className="dk-bline">Nobody lives here yet. Tap the + to move someone in.</p></DeskWin>}
      </div>
      {deskShell && <DeskTaskbar apps={deskShell.dockApps.slice(0, 4)} active={deskShell.active} onOpenApp={deskShell.onOpenApp} onStart={deskShell.onStart} onHome={deskShell.onHome} badge={deskShell.badge} />}

      {little?.kind === 'mark' && (little.who === 'new' || target) && (
        <Over file="pick_a_mark.txt" label="Pick a mark" onClose={() => setLittle(null)}>
          <div className="dk-co-marks">{marks.map((e) => <button key={e} type="button" aria-pressed={e === littleMark} data-on={e === littleMark || undefined} onClick={() => setMark(e)}>{e}</button>)}</div>
          <p className="dk-ig-note">Tap one and it's set.</p>
        </Over>
      )}
      {little?.kind === 'color' && (little.who === 'new' || target) && (
        <ColorMixer start={little.who === 'new' ? p.draft.color : target?.color || FALLBACK} onDone={setColor} onClose={() => setLittle(null)} />
      )}
      {little?.kind === 'delete' && target && (
        <Over file="are_you_sure.txt" label={`Delete ${target.slug}?`} onClose={() => setLittle(null)}>
          <p className="dk-bline">Delete <b>{target.slug}</b>? This cannot be undone.</p>
          <div className="dk-ltools dk-ltools-top">
            <button type="button" className="dk-lbig" onClick={() => setLittle(null)}>KEEP {target.display_name.toUpperCase()}</button>
            <button type="button" className="dk-jbtn" onClick={() => { const slug = target.slug; setLittle(null); setSel(null); void p.remove(slug); }}>delete</button>
          </div>
        </Over>
      )}
      {p.crop && (
        <Over file="crop_photo.exe" label="Crop the photo" onClose={p.crop.cancel} wide>
          <div className="dk-co-crop">
            <Cropper image={p.crop.src} crop={p.crop.crop} zoom={p.crop.zoom} minZoom={0.1} maxZoom={10} aspect={1} cropShape="round" onCropChange={p.crop.setCrop} onCropComplete={p.crop.onCropComplete} onZoomChange={p.crop.setZoom} restrictPosition={false} />
          </div>
          <div className="dk-co-slide"><span aria-hidden>−</span><input type="range" aria-label="Zoom" min={0.1} max={10} step={0.1} value={p.crop.zoom} onChange={(e) => p.crop!.setZoom(Number(e.target.value))} /><span aria-hidden>+</span></div>
          <div className="dk-ltools dk-ltools-top dk-co-croptools">
            <button type="button" className="dk-jbtn" onClick={p.crop.cancel}>cancel</button>
            <button type="button" className="dk-jbtn" onClick={p.crop.useFull}>use the whole picture</button>
            <button type="button" className="dk-lbig" onClick={p.crop.apply}>APPLY ▸</button>
          </div>
        </Over>
      )}
    </motion.div>
  );
}
