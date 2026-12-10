// color.wheel (2026-12-09): replaces the phone's own color grid everywhere in
// the Desktop look. Any color swatch in the house is still a plain <input type="color">;
// this host catches the tap, opens the wheel instead of the phone's picker, and writes the
// chosen color back into that same input, so every existing control works unchanged.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HARMONIES, harmonyOf, hexToHsv, hsvToHex, isHexColor, wheelPick, wheelSpot, type Harmony, type Hsv } from '../lib/color-wheel';
import { haptic } from '../lib/utils';

/** Sent when she taps "+ add matches to palette"; the palette card listens for it. */
export const PALETTE_ADD_EVENT = 'virelle:palette-add';

const setInputValue = (input: HTMLInputElement, hex: string) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, hex);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
};

interface Open { input: HTMLInputElement; original: string; label: string; palette: boolean }

export function ColorWheelHost() {
  const [open, setOpen] = useState<Open | null>(null);
  useEffect(() => {
    // iPhones open their own picker on the finished tap, so the tap itself is caught too.
    const onTap = (e: Event) => {
      const el = e.target;
      if (!(el instanceof HTMLInputElement) || el.type !== 'color' || el.disabled) return;
      if (!document.documentElement.classList.contains('dk-on')) return;
      e.preventDefault();
      el.blur();
      setOpen((cur) => cur ?? {
        input: el,
        original: isHexColor(el.value) ? el.value : '#000000',
        label: el.getAttribute('aria-label') || 'color',
        palette: !!el.closest('[data-palette-add]'),
      });
    };
    document.addEventListener('touchend', onTap, { capture: true, passive: false });
    document.addEventListener('click', onTap, true);
    return () => {
      document.removeEventListener('touchend', onTap, { capture: true } as EventListenerOptions);
      document.removeEventListener('click', onTap, true);
    };
  }, []);
  if (!open) return null;
  return createPortal(<ColorWheel key={open.original + open.label} {...open} onClose={() => setOpen(null)} />, document.body);
}

function ColorWheel({ input, original, label, palette, onClose }: Open & { onClose: () => void }) {
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(original));
  const [kind, setKind] = useState<Harmony>('complementary');
  const [typing, setTyping] = useState<string | null>(null);
  const hex = hsvToHex(hsv);
  const wheel = useRef<HTMLDivElement>(null);
  const pending = useRef<number | null>(null);

  // Live preview, gently: the house redraws at most every 120 ms while her finger moves.
  const push = useCallback((next: string) => {
    if (pending.current !== null) window.clearTimeout(pending.current);
    pending.current = window.setTimeout(() => { pending.current = null; setInputValue(input, next); }, 120);
  }, [input]);
  const change = (next: Hsv) => { setHsv(next); push(hsvToHex(next)); };
  useEffect(() => () => { if (pending.current !== null) window.clearTimeout(pending.current); }, []);

  const pickAt = (e: React.PointerEvent) => {
    const r = wheel.current?.getBoundingClientRect();
    if (!r) return;
    const R = r.width / 2;
    change(wheelPick(e.clientX - r.left - R, e.clientY - r.top - R, R, hsv.v || 100));
  };
  const matches = harmonyOf(hsv, kind);
  const def = HARMONIES.find((h) => h.id === kind)!;
  const finish = (keep: boolean) => {
    if (pending.current !== null) { window.clearTimeout(pending.current); pending.current = null; }
    setInputValue(input, keep ? hex : original);
    haptic(keep ? 35 : 15);
    onClose();
  };
  const spot = wheelSpot(hsv);

  return (
    <div className="dk-gover dk-mover dk-cw-over" data-desk="" onClick={() => finish(false)}>
      <section className="dk-win dk-bwin dk-cw" role="dialog" aria-modal="true" aria-label={`color.wheel: ${label}`} onClick={(e) => e.stopPropagation()}>
        <div className="dk-bar"><span className="dk-bar-title">color.wheel</span><small className="dk-cw-for">{label}</small>
          <button type="button" className="dk-apps-back" aria-label="Cancel" onClick={() => finish(false)}>✕</button></div>
        <div className="dk-cw-wheelbox">
          <div ref={wheel} className="dk-cw-wheel" style={{ ['--dk-cw-dark' as string]: String(1 - hsv.v / 100) }}
            onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); pickAt(e); }}
            onPointerMove={(e) => { if ((e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) pickAt(e); }}>
            {matches.map((m, i) => { const p = wheelSpot(m); return <span key={i} className="dk-cw-pin" data-ghost="" style={{ left: `${p.left}%`, top: `${p.top}%`, background: hsvToHex(m) }} />; })}
            <span className="dk-cw-pin" style={{ left: `${spot.left}%`, top: `${spot.top}%`, background: hex }} />
          </div>
        </div>
        <div className="dk-cw-row"><span className="dk-cw-lab">hue</span>
          <input type="range" className="dk-range dk-cw-range" aria-label="Hue" min={0} max={359} value={Math.round(hsv.h)} onChange={(e) => change({ ...hsv, h: Number(e.target.value) })}
            style={{ background: 'linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)' }} /></div>
        <div className="dk-cw-row"><span className="dk-cw-lab">saturation</span>
          <input type="range" className="dk-range dk-cw-range" aria-label="Saturation" min={0} max={100} value={Math.round(hsv.s)} onChange={(e) => change({ ...hsv, s: Number(e.target.value) })}
            style={{ background: `linear-gradient(90deg,${hsvToHex({ ...hsv, s: 0 })},${hsvToHex({ ...hsv, s: 100 })})` }} /></div>
        <div className="dk-cw-row"><span className="dk-cw-lab">brightness</span>
          <input type="range" className="dk-range dk-cw-range" aria-label="Brightness" min={0} max={100} value={Math.round(hsv.v)} onChange={(e) => change({ ...hsv, v: Number(e.target.value) })}
            style={{ background: `linear-gradient(90deg,#000,${hsvToHex({ ...hsv, v: 100 })})` }} /></div>
        <div className="dk-cw-row">
          <span className="dk-cw-big" style={{ background: hex }} aria-hidden />
          {typing === null
            ? <button type="button" className="dk-cw-hex" onClick={() => setTyping(hex.toUpperCase())} aria-label="Type a hex color">{hex.toUpperCase()}</button>
            : <input className="dk-lfield dk-cw-hexin" autoFocus value={typing} aria-label="Hex color" maxLength={7}
                onChange={(e) => { const v = e.target.value; setTyping(v); const full = v.startsWith('#') ? v : `#${v}`; if (isHexColor(full)) change(hexToHsv(full)); }}
                onBlur={() => setTyping(null)} onKeyDown={(e) => { if (e.key === 'Enter') setTyping(null); }} />}
          <span style={{ flex: 1 }} />
          <button type="button" className="dk-jbtn" onClick={() => change(hexToHsv(original))}>undo</button>
        </div>
        <div className="dk-cw-tabs">
          {HARMONIES.map((h) => <button key={h.id} type="button" className="dk-lchip" data-on={kind === h.id || undefined} aria-pressed={kind === h.id} onClick={() => setKind(h.id)}>{h.text}</button>)}
        </div>
        <div className="dk-cw-harm">
          <span className="dk-cw-sw" data-me="" style={{ background: hex }}><b>yours</b></span>
          {matches.map((m, i) => (
            <button key={i} type="button" className="dk-cw-sw" style={{ background: hsvToHex(m) }} onClick={() => change(m)} aria-label={`Use ${def.names[i]} ${hsvToHex(m)}`}><b>{def.names[i]}</b></button>
          ))}
        </div>
        <div className="dk-ltools">
          <button type="button" className="dk-jbtn" onClick={() => finish(false)}>cancel</button>
          <span className="dk-lrow">
            {palette && <button type="button" className="dk-jbtn" onClick={() => {
              window.dispatchEvent(new CustomEvent(PALETTE_ADD_EVENT, { detail: { colors: matches.map(hsvToHex) } }));
              haptic(25);
            }}>+ add matches to palette</button>}
            <button type="button" className="dk-lbig" onClick={() => finish(true)}>USE ▸</button>
          </span>
        </div>
      </section>
    </div>
  );
}
