// Settings card for the Desktop look (2026-12-06): turn it on,
// pick a palette of however many colors, and Shuffle deals the same colors to
// different spots. Ink and paper are chosen once and never shuffle.
import React, { useEffect, useRef, useState } from 'react';
import { listThemeAssets, uploadThemeAsset, type ThemeAsset } from '../bytelight/theme-assets';
import { Plus, Shuffle, X } from 'lucide-react';
import { CLICK_STYLES, clickSoundsOn, clickStyle, houseSoundsOn, previewClick, setClickSounds, setClickStyle, setHouseSounds } from '../lib/house-sounds';
import type { AppTheme } from '../types';
import type { ThemeColors } from '../lib/theme';
import { cn, haptic } from '../lib/utils';
import { Toggle } from './Toggle';
import { PALETTE_ADD_EVENT } from './ColorWheel';
import {
  DESKTOP_DEFAULT_PALETTE, DESKTOP_MAX_COLORS, DESKTOP_MIN_COLORS,
  chatBgId, chatBgFit, chatBgTile, chatBgSoften, winBgFit, winBgStrength, winBgTile, winBgCount, type DeskBgFit,
  DESK_OVERLAY_MAX, DESK_STRIP_KEYS, desktopGlass, nextSeed, overlayIds, overlayStrength, overlayTile, dealDesktop, desktopCorners, desktopDots, desktopFill, desktopRun, desktopStraight, stripColor, withStrip, desktopGrid, desktopLine, desktopShadowSide, desktopTexture, desktopOrder, desktopPalette, desktopShadow, isPinned, readableOn, shuffleOrder, togglePin, withPalette, withPin,
  type DeskDots, type DeskOverlay, type DeskFill, type DeskJob, type DeskRun, type DeskStripKey, type DeskShadowSide, type DeskTexture, type DesktopLook,
} from '../lib/desktop-look';

function Swatch({ value, label, onChange, onRemove, border }: { value: string; label: string; onChange: (v: string) => void; onRemove?: () => void; border: string }) {
  return (
    <div className="relative">
      <div className={cn('relative h-11 w-11 overflow-hidden rounded-lg border', border)} style={{ backgroundColor: value }}>
        <input type="color" value={value} aria-label={label} onChange={(e) => onChange(e.target.value)} className="absolute -left-1/2 -top-1/2 h-[200%] w-[200%] cursor-pointer opacity-0" />
      </div>
      {onRemove && (
        <button type="button" aria-label={`Remove ${label}`} onClick={onRemove} className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border bg-black/70 text-white">
          <X size={11} />
        </button>
      )}
    </div>
  );
}

/** A chunky two-sided switch. */
export function DeskSwitch({ on, onChange, label }: { on: boolean; onChange: (next: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className="dk-switch" data-on={on} onClick={() => { haptic(35); onChange(!on); }}>
      <b data-side="on">ON</b><b data-side="off">OFF</b>
    </button>
  );
}

/** A slider with a handle a thumb can grab. */
export function DeskSlider({ label, value, min, max, step = 1, disabled, onChange }: { label: string; value: number; min: number; max: number; step?: number; disabled?: boolean; onChange: (v: number) => void }) {
  const pct = max > min ? Math.round(((Math.min(max, Math.max(min, value)) - min) / (max - min)) * 100) : 0;
  return <input type="range" className="dk-range" aria-label={label} min={min} max={max} step={step} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} style={{ ['--v' as string]: `${pct}%` }} />;
}

export function DeskSwatch({ value, label, onChange, onRemove, text }: { value: string; label: string; onChange: (v: string) => void; onRemove?: () => void; text?: string }) {
  return (
    <span className="dk-swatch" data-text={text ? 'true' : undefined} style={{ backgroundColor: value }}>
      {text && <span>{text}</span>}
      <input type="color" value={value} aria-label={label} onChange={(e) => onChange(e.target.value)} />
      {onRemove && <button type="button" aria-label={`Remove ${label}`} onClick={onRemove}><X size={10} strokeWidth={3} /></button>}
    </span>
  );
}

export function DesktopLookCard({ theme, onThemeChange, colors, desk }: { theme: AppTheme; onThemeChange: (updates: Partial<AppTheme>) => void; colors: ThemeColors; desk?: boolean }) {
  const look: DesktopLook = theme.desktopLook ?? {};
  const palette = desktopPalette(look);
  const deal = dealDesktop(look);
  const set = (next: DesktopLook) => onThemeChange({ desktopLook: next });
  const setColor = (i: number, v: string) => set(withPalette(look, palette.map((c, j) => (j === i ? v : c))));
  const add = () => set(withPalette(look, [...palette, DESKTOP_DEFAULT_PALETTE[palette.length % DESKTOP_DEFAULT_PALETTE.length]]));
  const remove = (i: number) => set(withPalette(look, palette.filter((_, j) => j !== i)));
  const shuffle = () => { haptic(55); set({ ...look, palette, order: shuffleOrder(desktopOrder(look)) }); };
  const label = cn('text-[11px] font-bold uppercase tracking-wider', colors.textMuted);
  // color.wheel's "+ add matches to palette": the matches join the palette, up to its limit.
  const latest = useRef({ look, palette });
  latest.current = { look, palette };
  useEffect(() => {
    const onAdd = (e: Event) => {
      const colors = ((e as CustomEvent<{ colors?: string[] }>).detail?.colors ?? []).filter((c) => /^#[0-9a-f]{6}$/i.test(c));
      const { look: now, palette: pal } = latest.current;
      const next = [...pal, ...colors.filter((c) => !pal.some((p) => p.toLowerCase() === c.toLowerCase()))].slice(0, DESKTOP_MAX_COLORS);
      if (next.length > pal.length) onThemeChange({ desktopLook: withPalette(now, next) });
    };
    window.addEventListener(PALETTE_ADD_EVENT, onAdd);
    return () => window.removeEventListener(PALETTE_ADD_EVENT, onAdd);
  }, [onThemeChange]);

  // Desktop look, drawn in itself: rows with dashed rules, fat swatches, a big Shuffle.
  if (desk) {
    const grid = desktopGrid(look);
    return (
      <div className="dk-cfg" data-desk="">
        <div className="dk-srow"><div><span>Your palette</span><small>{palette.length} colors. The house deals them to the title bars, buttons and grid. Shuffle deals them again.</small></div></div>
        <div className="dk-spal dk-spal-first" data-palette-add="">
          {palette.map((c, i) => (
            <DeskSwatch key={i} value={c} label={`Palette color ${i + 1}`} onChange={(v) => setColor(i, v)} onRemove={palette.length > DESKTOP_MIN_COLORS ? () => remove(i) : undefined} />
          ))}
          {palette.length < DESKTOP_MAX_COLORS && <button type="button" className="dk-swatch dk-swatch-add" onClick={add} aria-label="Add a color">+</button>}
        </div>
        <div className="dk-room-btns dk-sbtns">
          <button type="button" className="dk-now-read" onClick={shuffle}>SHUFFLE <Shuffle size={13} aria-hidden /></button>
          <DeskSwatch value={deal.ink} label="Ink: outlines and lettering" text="ink" onChange={(ink) => set({ ...look, ink })} />
          <DeskSwatch value={deal.paper} label="Paper: inside the windows" text="paper" onChange={(paper) => set({ ...look, paper })} />
        </div>
        <div className="dk-srow"><div><span>The desk</span><small>its pattern, line color and fade moved to their own drawer: <b>desk</b>.</small></div></div>
        <div className="dk-srow"><div><span>Colors</span><small>back to the six pastels, ink and paper I started you with. Unlocks every color too.</small></div><button type="button" className="dk-sreset" onClick={() => set({ ...look, palette: undefined, order: undefined, ink: undefined, paper: undefined, pins: undefined, gridColor: undefined })}>reset</button></div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className={cn('text-sm font-semibold', colors.textMain)}>Desktop look</div>
          <div className={cn('text-xs', colors.textMuted)}>Paper, ink and little windows across the whole house. Your fonts and corner roundness still apply.</div>
        </div>
        <span className={cn('text-xs font-bold', colors.textMuted)}>always on</span>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className={label}>Palette · {palette.length} colors</span>
          <button type="button" onClick={shuffle} className={cn('flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold', colors.textMain, colors.panelBorder)}>
            <Shuffle size={14} /> Shuffle
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {palette.map((c, i) => (
            <Swatch key={i} value={c} label={`Palette color ${i + 1}`} border={colors.panelBorder} onChange={(v) => setColor(i, v)} onRemove={palette.length > DESKTOP_MIN_COLORS ? () => remove(i) : undefined} />
          ))}
          {palette.length < DESKTOP_MAX_COLORS && (
            <button type="button" onClick={add} aria-label="Add a color" className={cn('flex h-11 w-11 items-center justify-center rounded-lg border border-dashed', colors.textMuted, colors.panelBorder)}>
              <Plus size={18} />
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-5">
        <div className="flex items-center gap-2">
          <Swatch value={deal.ink} label="Ink: outlines and lettering" border={colors.panelBorder} onChange={(ink) => set({ ...look, ink })} />
          <span className={label}>Ink</span>
        </div>
        <div className="flex items-center gap-2">
          <Swatch value={deal.paper} label="Paper: inside the windows" border={colors.panelBorder} onChange={(paper) => set({ ...look, paper })} />
          <span className={label}>Paper</span>
        </div>
        <button type="button" onClick={() => set({ ...look, palette: undefined, order: undefined, ink: undefined, paper: undefined, pins: undefined })} className={cn('ml-auto rounded border px-2 py-1 text-[10px] font-bold uppercase tracking-wider opacity-70', colors.textMain, colors.panelBorder)}>
          Reset colors
        </button>
      </div>

      <div className="flex flex-col gap-3">
        {([
          ['Outline', 'line', desktopLine(look), 1, 6, 'px'],
          ['Shadow', 'shadow', desktopShadow(look), 0, 12, 'px'],
          ['Grid squares', 'grid', desktopGrid(look), 16, 64, 'px'],
        ] as const).map(([name, key, value, min, max, unit]) => (
          <label key={key} className="flex items-center gap-3">
            <span className={cn(label, 'w-24 shrink-0')}>{name}</span>
            <input type="range" min={min} max={max} step={1} value={value || min} disabled={key === 'grid' && value === 0} onChange={(e) => set({ ...look, [key]: Number(e.target.value) })} className="min-w-0 flex-1" style={{ accentColor: colors.accent }} />
            <span className={cn('w-10 text-right text-xs tabular-nums', colors.textMuted)}>{key === 'grid' && value === 0 ? 'off' : `${value}${unit}`}</span>
          </label>
        ))}
        <div className="flex items-center justify-between gap-3">
          <span className={cn('text-sm', colors.textMain)}>Grid lines</span>
          <Toggle on={desktopGrid(look) !== 0} onClick={() => set({ ...look, grid: desktopGrid(look) === 0 ? undefined : 0 })} colors={colors} ariaLabel="Grid lines" />
        </div>
      </div>

      {/* A small look at the current deal. */}
      <div aria-hidden className="rounded-xl p-3" style={{ background: `linear-gradient(180deg, ${deal.gridTop}, ${deal.gridBottom})`, border: `3px solid ${deal.ink}` }}>
        <div className="flex gap-2">
          {deal.bars.slice(0, 3).map((bar, i) => (
            <div key={i} className="min-w-0 flex-1 overflow-hidden rounded-lg" style={{ background: deal.paper, border: `3px solid ${deal.ink}`, boxShadow: `3px 3px 0 ${deal.ink}` }}>
              <div className="truncate px-2 py-1 text-[10px] font-bold" style={{ background: bar, color: readableOn(bar, deal.ink, deal.paper), borderBottom: `3px solid ${deal.ink}`, fontFamily: 'var(--font-heading, inherit)' }}>
                {['hello.txt', 'status', 'today'][i]}
              </div>
              <div className="h-7" />
            </div>
          ))}
        </div>
        <div className="mt-3 rounded-lg px-3 py-1.5 text-center text-xs font-bold" style={{ background: deal.button, color: readableOn(deal.button, deal.ink, deal.paper), border: `3px solid ${deal.ink}`, boxShadow: `3px 3px 0 ${deal.ink}`, fontFamily: 'var(--font-heading, inherit)' }}>
          Enter Virelle
        </div>
      </div>
    </div>
  );
}

const JOB_ROWS: Array<{ job: DeskJob; name: string; note?: string }> = [
  { job: 'button', name: 'Buttons', note: 'SEND, Enter Virelle, Apply' },
  { job: 'highlight', name: 'Highlight', note: 'under your name, the start button' },
  { job: 'gridTop', name: 'Desk, top' },
  { job: 'gridBottom', name: 'Desk, bottom' },
];

/** colors.cfg: give a job an exact color and lock it, so Shuffle only moves the rest. Plus night mode. */
export function DeskColorsCard({ theme, onThemeChange }: { theme: AppTheme; onThemeChange: (updates: Partial<AppTheme>) => void }) {
  const look: DesktopLook = theme.desktopLook ?? {};
  const deal = dealDesktop(look);
  const set = (next: DesktopLook) => onThemeChange({ desktopLook: next });
  const shuffle = () => { haptic(55); set({ ...look, palette: desktopPalette(look), order: shuffleOrder(desktopOrder(look)) }); };
  return (
    <div className="dk-cfg" data-desk="">
      {JOB_ROWS.map(({ job, name, note }) => {
        const locked = isPinned(look, job);
        return (
          <div key={job} className="dk-srow">
            <div><span>{name}</span>{note && <small>{note}</small>}</div>
            <div className="dk-job">
              <DeskSwatch value={deal[job]} label={`${name} color`} onChange={(v) => set(withPin(look, job, v))} />
              <button type="button" className="dk-lock" data-on={locked} aria-pressed={locked} aria-label={`${locked ? 'Unlock' : 'Lock'} ${name}`} onClick={() => { haptic(35); set(togglePin(look, job)); }}>{locked ? 'locked' : 'lock'}</button>
            </div>
          </div>
        );
      })}
      <div className="dk-srow">
        <div><span>Title bars</span><small>shuffle only moves what isn’t locked</small></div>
        <div className="dk-job">
          {deal.bars.slice(0, 3).map((c, i) => <span key={i} className="dk-swatch" data-still="" aria-hidden style={{ backgroundColor: c }} />)}
          <button type="button" className="dk-lock" onClick={shuffle}>shuffle</button>
        </div>
      </div>
      <div className="dk-srow">
        <div><span>Night mode</span><small>same windows, midnight paper and pale ink. Your day ink and paper are kept.</small></div>
        <DeskSwitch on={look.night === true} onChange={(night) => set({ ...look, night: night || undefined })} label="Night mode" />
      </div>
    </div>
  );
}

/** One choice out of a few, as a row of joined buttons. */
export function DeskSeg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: ReadonlyArray<{ id: T; text: string }>; onChange: (v: T) => void }) {
  return (
    <div className="dk-seg" role="group" aria-label={label}>
      {options.map((o) => <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => { haptic(35); onChange(o.id); }}>{o.text}</button>)}
    </div>
  );
}

const SIDE_OPTIONS: ReadonlyArray<{ id: DeskShadowSide; text: string }> = [{ id: 'left', text: '↙︎' }, { id: 'right', text: '↘︎' }, { id: 'none', text: 'none' }];
const DOT_OPTIONS: ReadonlyArray<{ id: DeskDots; text: string }> = [{ id: 'round', text: '● ● ●' }, { id: 'square', text: '■ ■ ■' }, { id: 'hide', text: 'hide' }];
const TEXTURE_OPTIONS: ReadonlyArray<{ id: DeskTexture; text: string }> = [{ id: 'plain', text: 'plain' }, { id: 'dots', text: 'dots' }, { id: 'lines', text: 'lines' }];

const SPREAD_OPTIONS: ReadonlyArray<{ id: 'all' | 'mix'; text: string }> = [{ id: 'all', text: 'all' }, { id: 'mix', text: 'mix' }];

const FEW_OPTIONS: ReadonlyArray<{ id: 'one' | 'two'; text: string }> = [{ id: 'one', text: 'one' }, { id: 'two', text: 'two' }];
const WIN_FIT_OPTIONS: ReadonlyArray<{ id: DeskBgFit; text: string }> = [{ id: 'tile', text: 'pattern' }, { id: 'fill', text: 'one picture' }];

/** One overlay (title bars or outlines): pick up to three pictures, one on every window or dealt around. */
function DeskOverlayRows({ name, hint, value, strength, strengthValue, fit, tileValue, tileMax = 160, few, assets, busy, onUpload, onChange }: { name: string; hint: string; value?: DeskOverlay; strength?: boolean; /** Shown strength when this overlay has its own default. */ strengthValue?: number; /** Tile size shown, and how large it may go, when this overlay has its own range. */ tileValue?: number; tileMax?: number; /** Mix lands on one or two windows only (window pictures); the value is how many. */ few?: 1 | 2; /** Offer one picture / pattern (window pictures). */ fit?: DeskBgFit; assets: ThemeAsset[]; busy: boolean; onUpload: () => void; onChange: (next: DeskOverlay | undefined) => void }) {
  const ids = overlayIds(value);
  const toggle = (id: string) => {
    haptic(35);
    const next = ids.includes(id) ? ids.filter((x) => x !== id) : ids.length < DESK_OVERLAY_MAX ? [...ids, id] : null;
    if (!next) return;
    onChange(next.length ? { ...value, ids: next } : undefined);
  };
  return (
    <>
      <div className="dk-srow">
        <div><span>{name}</span><small>{ids.length === 0 ? `${hint}. Tap a picture to put it on.` : value?.mix && few ? (few === 2 ? 'on two windows a page. the rest stay plain.' : 'on one window a page. the rest stay plain.') : value?.mix ? (ids.length === 1 ? 'on some windows, not others' : `${ids.length} pictures dealt around the windows`) : ids.length > 1 ? 'the first one you picked, on every window. Switch to mix to use them all.' : 'on every window'}</small></div>
        {ids.length > 0 && (
          <div className="dk-job">
            <DeskSeg label={`${name} on`} value={value?.mix ? 'mix' : 'all'} options={SPREAD_OPTIONS} onChange={(v) => onChange({ ...value, ids, mix: v === 'mix' || undefined })} />
            {value?.mix && <button type="button" className="dk-lock" onClick={() => { haptic(55); onChange({ ...value, ids, seed: nextSeed(value?.seed) }); }}>shuffle</button>}
          </div>
        )}
      </div>
      <div className="dk-ovpick" role="group" aria-label={`${name} pictures`}>
        {assets.map((a) => {
          const on = ids.includes(a.id);
          return <button key={a.id} type="button" className="dk-ovtile" aria-pressed={on} aria-label={`${on ? 'Take off' : 'Use'} ${a.name}`} disabled={!on && ids.length >= DESK_OVERLAY_MAX} style={{ backgroundImage: `url(${JSON.stringify(a.url)})` }} onClick={() => toggle(a.id)} />;
        })}
        <button type="button" className="dk-ovtile dk-ovtile-add" aria-label="Upload a picture" disabled={busy} onClick={onUpload}>+</button>
      </div>
      {few && value?.mix && ids.length > 0 && <div className="dk-srow"><div><span>How many windows</span><small>{ids.length > 1 && few === 2 ? 'your first two pictures, one window each' : ids.length > 1 ? 'your first picture, on one window' : 'the same picture each time'}</small></div><DeskSeg label="How many windows" value={few === 2 ? 'two' : 'one'} options={FEW_OPTIONS} onChange={(v) => onChange({ ...value, ids, count: v === 'two' ? 2 : 1 })} /></div>}
      {fit && ids.length > 0 && <div className="dk-srow"><div><span>{name} fit</span><small>{fit === 'tile' ? 'repeated as a pattern' : 'one picture covering each window'}</small></div><DeskSeg label={`${name} fit`} value={fit} options={WIN_FIT_OPTIONS} onChange={(next) => onChange({ ...value, ids, fit: next })} /></div>}
      {ids.length > 0 && fit !== 'fill' && <div className="dk-srow"><span>Tile size</span><DeskSlider label={`${name} tile size`} value={tileValue ?? overlayTile(value)} min={16} max={tileMax} step={tileMax > 160 ? 8 : 4} onChange={(size) => onChange({ ...value, ids, size })} /><em>{tileValue ?? overlayTile(value)}px</em></div>}
      {strength && ids.length > 0 && <div className="dk-srow"><span>Strength</span><DeskSlider label={`${name} strength`} value={strengthValue ?? overlayStrength(value)} min={10} max={100} step={5} onChange={(s) => onChange({ ...value, ids, strength: s })} /><em>{strengthValue ?? overlayStrength(value)}%</em></div>}
    </>
  );
}

const FIT_OPTIONS: ReadonlyArray<{ id: DeskBgFit; text: string }> = [{ id: 'fill', text: 'one picture' }, { id: 'tile', text: 'pattern' }];

/** Her picture library, plus one upload button's worth of state, for any drawer that picks pictures. */
export function usePictureLibrary(added: string) {
  const [assets, setAssets] = useState<ThemeAsset[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let live = true;
    listThemeAssets().then((all) => { if (live) setAssets(all.filter((a) => a.kind === 'image')); }).catch(() => { if (live) setNote('Could not load your picture library. Close this drawer and open it again.'); });
    return () => { live = false; };
  }, []);
  const upload = async (e: React.ChangeEvent<HTMLInputElement>, then?: (asset: ThemeAsset) => void) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || busy) return;
    setBusy(true);
    setNote('');
    try {
      const asset = await uploadThemeAsset(file, 'image');
      setAssets((cur) => [...cur.filter((a) => a.id !== asset.id), asset]);
      setNote(added);
      then?.(asset);
    } catch (cause) {
      setNote(cause instanceof Error ? cause.message : 'That picture could not be added.');
    }
    setBusy(false);
  };
  return { assets, busy, note, fileRef, upload };
}

/** Sound switches. They act at once (they are kept on this phone, not in the look), so no APPLY. */
function DeskSoundRows() {
  const [clicks, setClicks] = useState(clickSoundsOn);
  const [all, setAll] = useState(houseSoundsOn);
  const [style, setStyle] = useState(clickStyle);
  useEffect(() => { const sync = () => { setClicks(clickSoundsOn()); setAll(houseSoundsOn()); setStyle(clickStyle()); }; window.addEventListener('bytelight:house-sounds', sync); return () => window.removeEventListener('bytelight:house-sounds', sync); }, []);
  return (
    <>
      <div className="dk-srow" data-off={!all || undefined}><div><span>Button clicks</span><small>{!all ? 'house sounds are off, so these are too' : 'a small click when you press a button. changes right away, no APPLY.'}</small></div><DeskSwitch on={clicks && all} onChange={(on) => { if (all) setClickSounds(on); }} label="Button click sounds" /></div>
      {all && <div className="dk-clicks" role="radiogroup" aria-label="Click sound">
        <p className="dk-clicks-head"><span>Click sound</span><small>tap one to hear it. the one you tap is the one you keep.</small></p>
        {CLICK_STYLES.map((s, i) => <button key={s.id} type="button" role="radio" aria-checked={style === s.id} data-on={style === s.id || undefined} data-own-sound="" className="dk-click-row" onClick={() => { setClickStyle(s.id); previewClick(s.id); }}><i aria-hidden>{i + 1}</i><span><b>{s.name}</b><small>{s.plain}</small></span><em aria-hidden>{style === s.id ? 'yours' : '▸ hear'}</em></button>)}
      </div>}
      <div className="dk-srow"><div><span>All house sounds</span><small>clicks, quest fireworks, pigeon wings and coos</small></div><DeskSwitch on={all} onChange={(on) => setHouseSounds(on)} label="All house sounds" /></div>
    </>
  );
}

/** windows.cfg: the shape of every window in the house. */
export function DeskWindowsCard({ theme, onThemeChange }: { theme: AppTheme; onThemeChange: (updates: Partial<AppTheme>) => void }) {
  const look: DesktopLook = theme.desktopLook ?? {};
  const set = (next: DesktopLook) => onThemeChange({ desktopLook: next });
  const side = desktopShadowSide(look);
  const glass = desktopGlass(look);
  const [assets, setAssets] = useState<ThemeAsset[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let live = true;
    listThemeAssets().then((all) => { if (live) setAssets(all.filter((a) => a.kind === 'image')); }).catch(() => { if (live) setNote('Could not load your picture library. Close this drawer and open it again.'); });
    return () => { live = false; };
  }, []);
  const upload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || busy) return;
    setBusy(true);
    setNote('');
    try {
      const asset = await uploadThemeAsset(file, 'image');
      setAssets((cur) => [...cur.filter((a) => a.id !== asset.id), asset]);
      setNote('Added. Tap it in either overlay row to use it.');
    } catch (cause) {
      setNote(cause instanceof Error ? cause.message : 'That picture could not be added.');
    }
    setBusy(false);
  };
  return (
    <div className="dk-cfg" data-desk="">
      <div className="dk-srow"><span>Outline</span><DeskSlider label="Outline" value={desktopLine(look)} min={1} max={6} onChange={(line) => set({ ...look, line })} /><em>{desktopLine(look)}px</em></div>
      <div className="dk-srow"><span>Shadow</span><DeskSlider label="Shadow" value={desktopShadow(look)} min={0} max={12} disabled={side === 'none'} onChange={(shadow) => set({ ...look, shadow })} /><em>{side === 'none' ? 'off' : `${desktopShadow(look)}px`}</em></div>
      <div className="dk-srow"><span>Corners</span><DeskSlider label="Corners" value={desktopCorners(look)} min={0} max={26} onChange={(corners) => set({ ...look, corners })} /><em>{desktopCorners(look)}px</em></div>
      <div className="dk-srow"><div><span>Shadow side</span></div><DeskSeg label="Shadow side" value={side} options={SIDE_OPTIONS} onChange={(shadowSide) => set({ ...look, shadowSide })} /></div>
      <div className="dk-srow"><div><span>Title buttons</span></div><DeskSeg label="Title buttons" value={desktopDots(look)} options={DOT_OPTIONS} onChange={(dots) => set({ ...look, dots })} /></div>
      <div className="dk-srow"><div><span>Inside the windows</span></div><DeskSeg label="Inside the windows" value={desktopTexture(look)} options={TEXTURE_OPTIONS} onChange={(texture) => set({ ...look, texture })} /></div>
      <div className="dk-srow"><span>Glass</span><DeskSlider label="Glass" value={glass} min={0} max={70} step={5} onChange={(amount) => set({ ...look, glass: { ...look.glass, amount: amount || undefined } })} /><em>{glass === 0 ? 'solid' : `${glass}%`}</em></div>
      <div className="dk-srow">
        <div><span>Glass on</span><small>{glass === 0 ? 'slide Glass up first' : look.glass?.mix ? 'some windows are glass, the rest stay solid' : 'every window'}</small></div>
        <div className="dk-job">
          <DeskSeg label="Glass on" value={look.glass?.mix ? 'mix' : 'all'} options={SPREAD_OPTIONS} onChange={(v) => set({ ...look, glass: { ...look.glass, mix: v === 'mix' || undefined } })} />
          {look.glass?.mix && <button type="button" className="dk-lock" onClick={() => { haptic(55); set({ ...look, glass: { ...look.glass, seed: nextSeed(look.glass?.seed) } }); }}>shuffle</button>}
        </div>
      </div>
      <DeskOverlayRows name="Window picture" hint="a picture inside the windows, behind what they hold" value={look.winBg} strength strengthValue={winBgStrength(look)} fit={winBgFit(look)} tileValue={winBgTile(look)} tileMax={600} few={winBgCount(look)} assets={assets} busy={busy} onUpload={() => fileRef.current?.click()} onChange={(winBg) => set({ ...look, winBg })} />
      <DeskOverlayRows name="Bar overlay" hint="a picture repeated as a pattern over the title bars" value={look.barOverlay} strength assets={assets} busy={busy} onUpload={() => fileRef.current?.click()} onChange={(barOverlay) => set({ ...look, barOverlay })} />
      <DeskOverlayRows name="Border overlay" hint="a picture repeated as a pattern over the outlines" value={look.borderOverlay} assets={assets} busy={busy} onUpload={() => fileRef.current?.click()} onChange={(borderOverlay) => set({ ...look, borderOverlay })} />
      <DeskSoundRows />
      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden aria-label="Upload an overlay picture" onChange={upload} />
      {note && <p className="dk-set-hint" role="status">{note}</p>}
    </div>
  );
}

const FILL_OPTIONS: ReadonlyArray<{ id: DeskFill; text: string }> = [{ id: 'color', text: 'color' }, { id: 'paper', text: 'paper' }];
const RUN_OPTIONS: ReadonlyArray<{ id: DeskRun; text: string }> = [{ id: 'every', text: 'every one' }, { id: 'first', text: 'first only' }];

/** chat.cfg: the message files. Whose strip wears which color, her message color, when strips show, crooked popups. */
export function DeskChatCard({ theme, onThemeChange, speakers }: { theme: AppTheme; onThemeChange: (updates: Partial<AppTheme>) => void; speakers: ReadonlyArray<{ slug: string; display_name?: string | null }> }) {
  const look: DesktopLook = theme.desktopLook ?? {};
  const set = (next: DesktopLook) => onThemeChange({ desktopLook: next });
  const chat = (patch: NonNullable<DesktopLook['chat']>) => set({ ...look, chat: { ...look.chat, ...patch } });
  const lib = usePictureLibrary('Added, and hung behind your messages.');
  const bgId = chatBgId(look);
  const bg = (patch: NonNullable<DesktopLook['chatBg']>) => set({ ...look, chatBg: { ...look.chatBg, ...patch } });
  const rows: Array<{ key: DeskStripKey; name: string }> = [
    ...speakers.slice(0, 4).map((c, i) => ({ key: DESK_STRIP_KEYS[i], name: `${(c.display_name || c.slug).toLowerCase()}.txt` })),
    { key: 'user', name: 'you.txt' },
  ];
  return (
    <div className="dk-cfg" data-desk="">
      {rows.map(({ key, name }) => {
        const picked = Boolean(look.chat?.strips?.[key]);
        return (
          <div key={key} className="dk-srow">
            <div><span>{name}</span><small>{picked ? 'your pick. Shuffle leaves it alone.' : 'dealt from your palette'}</small></div>
            <div className="dk-job">
              <DeskSwatch value={stripColor(look, key)} label={`${name} strip color`} onChange={(v) => set(withStrip(look, key, v))} />
              <button type="button" className="dk-auto" disabled={!picked} aria-label={`Let the palette deal ${name}`} onClick={() => { haptic(35); set(withStrip(look, key, null)); }}>auto</button>
            </div>
          </div>
        );
      })}
      <div className="dk-srow"><div><span>Your messages</span><small>filled with your button color, or plain paper</small></div><DeskSeg label="Your messages" value={desktopFill(look)} options={FILL_OPTIONS} onChange={(fill) => chat({ fill })} /></div>
      <div className="dk-srow"><div><span>Title strips</span><small>on every message, or only the first of a run</small></div><DeskSeg label="Title strips" value={desktopRun(look)} options={RUN_OPTIONS} onChange={(run) => chat({ run })} /></div>
      <div className="dk-srow"><div><span>Crooked popups</span><small>the house's notes and little popups sit a bit tilted</small></div><DeskSwitch on={!desktopStraight(look)} onChange={(on) => chat({ straight: on ? undefined : true })} label="Crooked popups" /></div>
      <div className="dk-srow">
        <div><span>Message window picture</span><small>{bgId ? 'behind your messages in Messages. Tap it again to take it down.' : 'a picture behind your messages in Messages. Tap one to hang it.'}</small></div>
        {bgId && <DeskSeg label="Picture fit" value={chatBgFit(look)} options={FIT_OPTIONS} onChange={(fit) => bg({ fit })} />}
      </div>
      <div className="dk-ovpick" role="group" aria-label="Message window pictures">
        {lib.assets.map((a) => {
          const on = bgId === a.id;
          return <button key={a.id} type="button" className="dk-ovtile" aria-pressed={on} aria-label={`${on ? 'Take down' : 'Hang'} ${a.name}`} style={{ backgroundImage: `url(${JSON.stringify(a.url)})` }} onClick={() => { haptic(35); set({ ...look, chatBg: on ? undefined : { ...look.chatBg, id: a.id } }); }} />;
        })}
        <button type="button" className="dk-ovtile dk-ovtile-add" aria-label="Upload a picture" disabled={lib.busy} onClick={() => lib.fileRef.current?.click()}>+</button>
      </div>
      {bgId && chatBgFit(look) === 'tile' && <div className="dk-srow"><span>Tile size</span><DeskSlider label="Message picture tile size" value={chatBgTile(look)} min={24} max={240} step={8} onChange={(size) => bg({ size })} /><em>{chatBgTile(look)}px</em></div>}
      {bgId && <div className="dk-srow"><span>Soften</span><DeskSlider label="Soften the message picture" value={chatBgSoften(look)} min={0} max={80} step={5} onChange={(soften) => bg({ soften })} /><em>{chatBgSoften(look) === 0 ? 'off' : `${chatBgSoften(look)}%`}</em></div>}
      <input ref={lib.fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden aria-label="Upload a message window picture" onChange={(e) => void lib.upload(e, (asset) => set({ ...look, chatBg: { ...look.chatBg, id: asset.id } }))} />
      {lib.note && <p className="dk-set-hint" role="status">{lib.note}</p>}
      <div className="dk-srow"><div><span>Chat</span><small>every strip back to the palette, and the rest back to how it started</small></div><button type="button" className="dk-sreset" onClick={() => onThemeChange({ desktopLook: { ...look, chat: undefined, chatBg: undefined }, ...(theme.appearance?.chat ? { appearance: { ...theme.appearance, chat: undefined } } : {}) })}>reset</button></div>
    </div>
  );
}
