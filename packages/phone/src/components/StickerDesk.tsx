import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { apiFetch } from '../bytelight/api';
import { getStickerPacks, loadStickers, type BackendSticker, type BackendStickerPack } from '../bytelight/stickers';
import { haptic } from '../lib/utils';
import {
  FINISHES, GLASS_ROOMS, PLACED_CACHE, scrollOffset, inPage, PLAIN_LOOK, SIZE_STEP, TILT_STEP,
  cleanPlaced, engineLook, moveTo, nextFinish, nextPattern, onGlass, outlineFor, placeNew, resize, settle, stickerAt, turn,
  type PlacedSticker, type StickerFinish, type StickerLook,
} from '../lib/sticker-desk';
import { rememberTilt, startTilt, stopTilt, tiltWanted, wakeLight } from '../lib/sticker-light';
import { sticker as makeSticker } from '../vendor/stickers/index.js';

// Stickers stuck anywhere, plus the one small thing
// that rides along: the classic arrow that blinks up under a tap.
//
// The sticker itself is drawn by a vendored engine (@cesarvenzac/stickers, MIT,
// in src/vendor/stickers): the cut border, the foils and chrome, the dome, the
// peel on a curl. Where it is stuck, and everything about saving it, is ours.
//
// A stuck sticker never takes a tap from the page: a quick tap goes through
// it, a held thumb picks it up. Once it is up it can be dragged, resized,
// turned, given another finish, or peeled off.

export const STICKER_SHEET_EVENT = 'virelle:sticker-sheet';
const HOLD_MS = 420, SLOP = 9;
const FINISH_WORD: Record<StickerFinish, string> = { plain: 'plain', gloss: 'gloss', holo: 'holo', glitter: 'glitter', glow: 'glow', chrome: 'chrome' };

const readCache = (): PlacedSticker[] => { try { return cleanPlaced(JSON.parse(localStorage.getItem(PLACED_CACHE) || '[]')); } catch { return []; } };
const writeCache = (list: PlacedSticker[]) => { try { localStorage.setItem(PLACED_CACHE, JSON.stringify(list)); } catch { /* a full phone keeps what it has */ } };

type EngineHandle = { peelOff: () => boolean; peeling: () => boolean };
/** One sticker, drawn by the engine. `loose` = it may be peeled from an edge with a finger. If the engine cannot start, the plain picture shows. */
const EngineSticker = forwardRef<EngineHandle, { url: string; look: StickerLook; size: number; loose?: boolean; onPeeled?: () => void }>(function EngineSticker({ url, look, size, loose = false, onPeeled }, ref) {
  const box = useRef<HTMLSpanElement>(null);
  const made = useRef<ReturnType<typeof makeSticker> | null>(null);
  const peeled = useRef(onPeeled); peeled.current = onPeeled;
  const [flat, setFlat] = useState(false);
  const opts = () => ({ ...engineLook(look), outline: outlineFor(size), smooth: outlineFor(size), peel: loose, drag: false, touch: 'press' as const, announce: false });
  useEffect(() => {
    const el = box.current; if (!el) return;
    try { made.current = makeSticker(el, url, { ...opts(), onPeel: () => peeled.current?.() }); setFlat(false); }
    catch { made.current = null; setFlat(true); }
    return () => { try { made.current?.destroy(); } catch { /* already gone */ } made.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);
  useEffect(() => {
    try { made.current?.set(opts()); } catch { /* keeps what it had */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [look.finish, look.pattern, look.puffy, look.gold, size, loose]);
  useImperativeHandle(ref, () => ({
    peelOff: () => { if (!made.current) return false; try { made.current.peelOff(); return true; } catch { return false; } },
    peeling: () => made.current?.state === 'peeling',
  }), []);
  return <span ref={box} className="dk-stk-eng">{flat && <img src={url} alt="" draggable={false} />}</span>;
});

export function StickerDesk({ room, onOpenPacks }: { room: string; onOpenPacks: () => void }) {
  const [placed, setPlaced] = useState<PlacedSticker[]>(readCache);
  const [lifted, setLifted] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [scrollY, setScrollY] = useState(0);
  // The page the stickers live inside, so they scroll with it natively, not a frame behind.
  const [host, setHost] = useState<{ el: HTMLElement; left: number; top: number; sh: number; ch: number } | null>(null);
  const [barTop, setBarTop] = useState<number | null>(null);
  const placedRef = useRef(placed); placedRef.current = placed;
  const scrollRef = useRef(0); scrollRef.current = scrollY;
  const liftedRef = useRef(lifted); liftedRef.current = lifted;
  const scroller = useRef<HTMLElement | null>(null);
  const engines = useRef(new Map<string, EngineHandle>());
  const houseKeeps = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);

  const view = () => ({ width: window.innerWidth, height: window.innerHeight, scrollY: scrollRef.current });

  // The house keeps the list. A house that has not restarted since this was
  // built answers 404; then the phone keeps them, and hands them over later.
  useEffect(() => {
    let off = false;
    (async () => {
      let house: PlacedSticker[] | null = null;
      try {
        const res = await apiFetch('/api/sticker-placements');
        if (res.ok) { house = cleanPlaced((await res.json())?.placed); houseKeeps.current = true; }
      } catch { /* offline: the phone's copy will do */ }
      if (off) return;
      const { use, send } = settle(house, placedRef.current);
      setPlaced(use); writeCache(use);
      if (send) void push(use);
    })();
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const push = async (list: PlacedSticker[]) => {
    if (!houseKeeps.current) return;
    try { await apiFetch('/api/sticker-placements', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ placed: list }) }); } catch { /* next change tries again */ }
  };
  const commit = useCallback((list: PlacedSticker[]) => {
    setPlaced(list); writeCache(list);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => { void push(list); }, 700);
  }, []);
  const change = (id: string, fn: (p: PlacedSticker) => PlacedSticker) => commit(placedRef.current.map((p) => (p.id === id ? fn(p) : p)));

  // Which page is under the stickers, and how far it has scrolled. No guessing from scroll events
  // (a chat kept mounted behind a room scrolls on its own, and some pages never told us): every
  // frame, read the scroll of whatever really scrolls under the middle of the screen. The search
  // for that page runs a few times a second; reading its offset is cheap enough for every frame.
  const hasHere = placed.some((p) => p.room === room);
  useEffect(() => { setLifted(null); }, [room]);
  useEffect(() => {
    scroller.current = null; setScrollY(scrollOffset(room, null)); setHost(null);
    if (GLASS_ROOMS.has(room) || !hasHere) return; // nothing stuck here: no loop, no battery
    const scrolls = (el: HTMLElement) => {
      if (el.scrollHeight <= el.clientHeight + 1 || el.clientHeight < window.innerHeight * 0.3) return false;
      const oy = getComputedStyle(el).overflowY;
      return oy === 'auto' || oy === 'scroll' || oy === 'overlay';
    };
    const find = (): HTMLElement | null => {
      const xs = [0.5, 0.3, 0.7];
      const ys = [0.45, 0.3, 0.6];
      for (const fy of ys) for (const fx of xs) {
        for (const hit of document.elementsFromPoint(window.innerWidth * fx, window.innerHeight * fy)) {
          if (!(hit instanceof HTMLElement)) continue;
          if (hit.closest('.dk-stk-layer,.dk-stk-tag,.dk-stk-sheet,.dk-taskbar')) continue;
          for (let el: HTMLElement | null = hit; el && el !== document.body; el = el.parentElement) {
            if (scrolls(el)) return el;
          }
          break; // only the topmost real thing at this point counts
        }
      }
      return null;
    };
    let frame = 0;
    let lastFind = 0;
    let last = NaN;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (now - lastFind > 300 || (scroller.current && !scroller.current.isConnected)) {
        lastFind = now;
        const found = find();
        if (found || (scroller.current && !scroller.current.isConnected)) scroller.current = found;
      }
      const el = scroller.current;
      const next = scrollOffset(room, el);
      if (next !== last) { last = next; setScrollY(next); }
      // Keep the host's measurements: its left edge, and for chat how far it can scroll (grows as messages land).
      const rect = el ? el.getBoundingClientRect() : null;
      const meas = el && rect ? { el, left: Math.round(rect.left + el.clientLeft), top: Math.round(rect.top + el.clientTop), sh: el.scrollHeight, ch: el.clientHeight } : null;
      if (meas && getComputedStyle(el!).position === 'static') el!.style.position = 'relative';
      setHost((h) => (h?.el === meas?.el && h?.left === meas?.left && h?.top === meas?.top && h?.sh === meas?.sh && h?.ch === meas?.ch ? h : meas));
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [room, hasHere]);

  // Stickers stop at the taskbar instead of sliding over it.
  useEffect(() => {
    const measure = () => {
      const bars = [...document.querySelectorAll<HTMLElement>('.dk-taskbar')].filter((b) => b.offsetParent !== null);
      const top = bars.length ? Math.min(...bars.map((b) => b.getBoundingClientRect().top)) : null;
      setBarTop(top && top > window.innerHeight * 0.5 ? Math.round(top) : null);
    };
    const t = setTimeout(measure, 450);
    window.addEventListener('resize', measure);
    return () => { clearTimeout(t); window.removeEventListener('resize', measure); };
  }, [room, sheet]);

  // The taskbar key opens the sheet.
  useEffect(() => {
    const open = () => { haptic(45); setLifted(null); setSheet(true); };
    window.addEventListener(STICKER_SHEET_EVENT, open);
    return () => window.removeEventListener(STICKER_SHEET_EVENT, open);
  }, []);

  // A held thumb picks a sticker up; a quick tap never reaches it.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let sx = 0, sy = 0;
    const cancel = () => { if (timer) { clearTimeout(timer); timer = null; } };
    const swallowClick = () => {
      const eat = (e: Event) => { e.stopPropagation(); e.preventDefault(); };
      document.addEventListener('click', eat, { capture: true, once: true });
      setTimeout(() => document.removeEventListener('click', eat, true), 600);
    };
    const onDown = (e: PointerEvent) => {
      cancel();
      if (sheet || !e.isPrimary) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('.dk-stk-up,.dk-stk-tag')) return;
      if (liftedRef.current) { setLifted(null); return; }
      if (target?.closest('.dk-gover,.dk-lb-over,[role="dialog"]')) return;
      const hit = stickerAt(placedRef.current, room, e.clientX, e.clientY, view());
      if (!hit) return;
      sx = e.clientX; sy = e.clientY;
      timer = setTimeout(() => {
        timer = null;
        const now = placedRef.current.find((p) => p.id === hit.id);
        if (!now) return;
        const { cx, cy } = onGlass(now, view());
        drag.current = { id: hit.id, dx: sx - cx, dy: sy - cy };
        haptic(70); setLifted(hit.id); swallowClick();
        // On top of the pile once it has been handled.
        commit([...placedRef.current.filter((p) => p.id !== hit.id), now]);
      }, HOLD_MS);
    };
    const onMove = (e: PointerEvent) => {
      if (timer && Math.hypot(e.clientX - sx, e.clientY - sy) > SLOP) cancel();
      const d = drag.current;
      if (d) change(d.id, (p) => moveTo(p, e.clientX - d.dx, e.clientY - d.dy, view()));
    };
    const onUp = () => { cancel(); drag.current = null; };
    const onTouchMove = (e: TouchEvent) => { if (drag.current) e.preventDefault(); };
    const noMenu = (e: Event) => { if (drag.current || liftedRef.current) e.preventDefault(); };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('pointermove', onMove, true);
    document.addEventListener('pointerup', onUp, true);
    document.addEventListener('pointercancel', onUp, true);
    document.addEventListener('scroll', cancel, true);
    document.addEventListener('touchmove', onTouchMove, { passive: false });
    document.addEventListener('contextmenu', noMenu, true);
    return () => {
      cancel();
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('pointermove', onMove, true);
      document.removeEventListener('pointerup', onUp, true);
      document.removeEventListener('pointercancel', onUp, true);
      document.removeEventListener('scroll', cancel, true);
      document.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('contextmenu', noMenu, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room, sheet, commit]);

  // The classic arrow: it blinks up under a tap and fades.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const root = document.documentElement;
      if (!root.classList.contains('dk-on') || root.dataset.dkGhost === 'off' || !e.isPrimary) return;
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
      if (document.querySelectorAll('.dk-ghost').length > 6) return;
      const el = document.createElement('i');
      el.className = 'dk-ghost';
      el.setAttribute('aria-hidden', 'true');
      el.style.left = `${e.clientX}px`; el.style.top = `${e.clientY}px`;
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 900);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, []);

  // The light: resting, or following the phone if she switched that on.
  useEffect(() => wakeLight(), []);

  const gone = (id: string) => { setLeaving(null); if (liftedRef.current === id) setLifted(null); commit(placedRef.current.filter((p) => p.id !== id)); };
  // "peel it off": the engine curls it away from a corner and says when it has gone. If the engine is not drawing this one, it lifts and flies.
  const peel = (id: string) => {
    haptic(60);
    const curled = engines.current.get(id)?.peelOff() ?? false;
    if (!curled) setLeaving(id);
    setLifted(null);
    setTimeout(() => { if (placedRef.current.some((p) => p.id === id)) gone(id); }, curled ? 1600 : 380);
  };
  const stick = (sticker: BackendSticker, look: StickerLook) => {
    const p = placeNew(sticker.url, room, view(), look);
    if (GLASS_ROOMS.has(room)) p.y = Math.round(window.innerHeight * 0.38);
    commit([...placedRef.current, p]);
    haptic(55); setSheet(false); setLifted(p.id);
  };

  if (typeof document === 'undefined') return null;
  const here = placed.filter((p) => p.room === room);
  const v = { width: typeof window === 'undefined' ? 390 : window.innerWidth, scrollY };
  const up = here.find((p) => p.id === lifted) ?? null;
  const upAt = up ? onGlass(up, v) : null;

  return createPortal(
    <>
      {(() => {
        const one = (p: PlacedSticker, pos: { left: number; top: number }, glass: { cx: number; cy: number }) => {
          const isUp = p.id === lifted;
          return (
            <div
              key={p.id}
              className={`dk-stk${isUp ? ' dk-stk-up' : ''}${p.id === leaving ? ' dk-stk-gone' : ''}`}
              style={{ left: pos.left, top: pos.top, width: p.size, ['--t' as string]: `${p.tilt}deg` }}
              onPointerDown={isUp ? (e) => { if (engines.current.get(p.id)?.peeling()) return; drag.current = { id: p.id, dx: e.clientX - glass.cx, dy: e.clientY - glass.cy }; } : undefined}
            >
              <EngineSticker
                ref={(h) => { if (h) engines.current.set(p.id, h); else engines.current.delete(p.id); }}
                url={p.url} look={p} size={p.size} loose={isUp}
                onPeeled={() => { haptic(60); gone(p.id); }}
              />
            </div>
          );
        };
        // A sticker being moved floats on the glass under her finger; the rest live inside the page.
        const floating = here.filter((p) => !host || p.id === lifted);
        const printed = host ? here.filter((p) => p.id !== lifted) : [];
        return (
          <>
            {printed.length > 0 && host && createPortal(
              <div className="dk-stk-inpage" data-desk="" aria-hidden>
                {printed.map((p) => one(p, inPage(p, { scrollHeight: host.sh, clientHeight: host.ch, left: host.left, top: host.top }, v.width), onGlass(p, v)))}
              </div>,
              host.el,
            )}
            <div className="dk-stk-layer" data-desk="" aria-hidden={!up} style={barTop ? { height: barTop } : undefined}>
              {floating.map((p) => { const g = onGlass(p, v); return one(p, { left: g.cx, top: g.cy }, g); })}
            </div>
          </>
        );
      })()}
      {up && upAt && (
        <div className="dk-stk-tag" data-desk="" role="toolbar" aria-label="This sticker" style={{ left: Math.min(Math.max(upAt.cx, 118), v.width - 118), top: upAt.cy + up.size / 2 + 16 > (barTop ?? window.innerHeight) - 146 ? Math.max(6, upAt.cy - up.size / 2 - 150) : upAt.cy + up.size / 2 + 16 }}>
          <div className="dk-stk-row">
            <button type="button" onClick={() => { haptic(35); change(up.id, (p) => resize(p, -SIZE_STEP)); }} aria-label="Smaller">−</button>
            <button type="button" onClick={() => { haptic(35); change(up.id, (p) => resize(p, SIZE_STEP)); }} aria-label="Bigger">+</button>
            <button type="button" onClick={() => { haptic(35); change(up.id, (p) => turn(p, -TILT_STEP)); }} aria-label="Tilt left">↺</button>
            <button type="button" onClick={() => { haptic(35); change(up.id, (p) => turn(p, TILT_STEP)); }} aria-label="Tilt right">↻</button>
          </div>
          <div className="dk-stk-row">
            <button type="button" className="dk-stk-fin" onClick={() => { haptic(45); change(up.id, (p) => ({ ...p, finish: nextFinish(p.finish) })); }} aria-label={`Finish: ${FINISH_WORD[up.finish]}. Tap for the next one.`}>{FINISH_WORD[up.finish]}</button>
            {up.finish === 'holo' && <button type="button" className="dk-stk-pat" onClick={() => { haptic(40); change(up.id, (p) => ({ ...p, pattern: nextPattern(p.pattern) })); }} aria-label={`Foil pattern: ${up.pattern}. Tap for the next one.`}>{up.pattern}</button>}
            {up.finish === 'chrome' && <button type="button" className="dk-stk-pat" onClick={() => { haptic(40); change(up.id, (p) => ({ ...p, gold: !p.gold })); }} aria-label={`Metal: ${up.gold ? 'gold' : 'silver'}. Tap to change.`}>{up.gold ? 'gold' : 'silver'}</button>}
            <button type="button" className="dk-stk-puff" data-on={up.puffy} aria-pressed={up.puffy} onClick={() => { haptic(40); change(up.id, (p) => ({ ...p, puffy: !p.puffy })); }}>puffy</button>
          </div>
          <div className="dk-stk-row">
            <button type="button" className="dk-stk-peel" onClick={() => peel(up.id)}>peel it off</button>
            <button type="button" className="dk-stk-done" onClick={() => { haptic(35); setLifted(null); }}>stick ✓</button>
          </div>
        </div>
      )}
      {sheet && <StickerSheet onClose={() => setSheet(false)} onStick={stick} onOpenPacks={() => { setSheet(false); onOpenPacks(); }} />}
    </>,
    document.body,
  );
}

function StickerSheet({ onClose, onStick, onOpenPacks }: { onClose: () => void; onStick: (s: BackendSticker, look: StickerLook) => void; onOpenPacks: () => void }) {
  const [packs, setPacks] = useState<BackendStickerPack[]>(getStickerPacks);
  const [packId, setPackId] = useState<string | null>(null);
  const [look, setLook] = useState<StickerLook>(PLAIN_LOOK);
  const [oops, setOops] = useState('');
  const [tilt, setTilt] = useState<'off' | 'asking' | 'on'>(tiltWanted() ? 'on' : 'off');
  const [tiltSaid, setTiltSaid] = useState('');
  // Straight from her tap: an iPhone will not ask for its tilt any other way.
  const flipTilt = async () => {
    haptic(45); setTiltSaid('');
    if (tilt !== 'off') { stopTilt(); rememberTilt(false); setTilt('off'); return; }
    setTilt('asking');
    const answer = await startTilt();
    if (answer === 'on') { rememberTilt(true); setTilt('on'); setTiltSaid('Following your phone. Tilt it.'); return; }
    setTilt('off');
    setTiltSaid(answer === 'refused' ? 'The phone said no to sharing its tilt. The light stays where it is.' : "This phone isn't sending any tilt, so the light stays where it is.");
  };
  useEffect(() => { void loadStickers(true).then(setPacks); }, []);
  const pack = packs.find((p) => p.id === packId) ?? packs[0] ?? null;
  const stickers = pack?.stickers ?? [];
  const sample = stickers[0] ?? packs.flatMap((p) => p.stickers ?? [])[0] ?? null;
  // The stamp needs the house to know about "just you"; an older house does not send the field.
  const stamps = stickers.some((s) => typeof s.just_you === 'boolean');

  const flip = async (s: BackendSticker) => {
    haptic(45); setOops('');
    try {
      const res = await apiFetch(`/api/stickers/${encodeURIComponent(s.id)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ justYou: !s.just_you }) });
      if (!res.ok) throw new Error(String(res.status));
      setPacks(await loadStickers(true));
    } catch { setOops("That stamp didn't take. Try it again in a moment."); }
  };

  return (
    <div className="dk-stk-over" data-desk="" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dk-stk-sheet" role="dialog" aria-label="Sticker sheet">
        <div className="dk-stk-bar"><span>stickers.sht</span><button type="button" onClick={onClose} aria-label="Close">✕</button></div>
        <div className="dk-stk-tabs" role="tablist">
          {packs.map((p) => (
            <button key={p.id} type="button" role="tab" aria-selected={p.id === pack?.id} data-on={p.id === pack?.id} onClick={() => { haptic(35); setPackId(p.id); }}>{p.name}</button>
          ))}
          <button type="button" className="dk-stk-add" onClick={() => { haptic(45); onOpenPacks(); }}>+ add yours</button>
        </div>
        <div className="dk-stk-paper">
          {stickers.length === 0 && <p className="dk-stk-empty">{packs.length ? 'Nothing on this sheet yet.' : 'No sticker packs yet. Add yours and they land here.'}</p>}
          {stickers.map((s) => (
            <div key={s.id} className="dk-stk-cell">
              <button type="button" className="dk-stk-pick" onClick={() => onStick(s, look)} aria-label={`Stick ${s.name}`}>
                <span className="dk-stk-thumb"><img src={s.url} alt="" draggable={false} loading="lazy" /></span>
              </button>
              {typeof s.just_you === 'boolean' && (
                <button type="button" className="dk-stk-stamp" data-on={!s.just_you} onClick={() => void flip(s)} aria-pressed={!s.just_you} aria-label={s.just_you ? `${s.name}: just for you. Tap to let your companions use it in chat.` : `${s.name}: your companions can use it in chat. Tap to keep it just for you.`}>
                  {s.just_you ? <>just<br />you</> : <>ours<br />too</>}
                </button>
              )}
              <small>{s.name}</small>
            </div>
          ))}
        </div>
        <div className="dk-stk-fins" role="radiogroup" aria-label="Finish">
          {FINISHES.map((f) => (
            <button key={f} type="button" role="radio" aria-checked={f === look.finish} data-on={f === look.finish} onClick={() => { haptic(35); setLook((l) => ({ ...l, finish: f })); }}>
              {sample && <span className="dk-stk-sample"><EngineSticker url={sample.url} look={{ ...look, finish: f }} size={46} /></span>}
              <small>{FINISH_WORD[f]}</small>
            </button>
          ))}
        </div>
        <div className="dk-stk-opts">
          {look.finish === 'holo' && <button type="button" className="dk-stk-pat" onClick={() => { haptic(40); setLook((l) => ({ ...l, pattern: nextPattern(l.pattern) })); }} aria-label={`Foil pattern: ${look.pattern}. Tap for the next one.`}>foil: {look.pattern}</button>}
          {look.finish === 'chrome' && <button type="button" className="dk-stk-pat" onClick={() => { haptic(40); setLook((l) => ({ ...l, gold: !l.gold })); }} aria-label={`Metal: ${look.gold ? 'gold' : 'silver'}. Tap to change.`}>{look.gold ? 'gold' : 'silver'}</button>}
          <button type="button" className="dk-stk-puff" data-on={look.puffy} aria-pressed={look.puffy} onClick={() => { haptic(40); setLook((l) => ({ ...l, puffy: !l.puffy })); }}>puffy</button>
          <button type="button" className="dk-stk-tilt" data-on={tilt === 'on'} aria-pressed={tilt === 'on'} disabled={tilt === 'asking'} onClick={() => void flipTilt()}>{tilt === 'asking' ? 'asking…' : 'follow my phone'}</button>
        </div>
        {tiltSaid && <p className="dk-stk-how" role="status">{tiltSaid}</p>}
        <p className="dk-stk-how">
          Tap a sticker and it lands on this page, already picked up. Drag it where you like, or pull it off by an edge.
          {stamps ? ' The round stamp says who can use it in chat.' : stickers.length ? ' The chat stamps wake up after the next restart.' : ''}
        </p>
        {oops && <p className="dk-stk-oops" role="alert">{oops}</p>}
      </div>
    </div>
  );
}
