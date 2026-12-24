// A message blown up to fill the screen, for screenshots (her ask, 2026-12-07).
// Long-press a message and this shows a copy of it with nothing else on screen:
// no taskbar, no buttons, no neighbours. Tap anywhere to close. It is a copy of
// what the bubble already drew, so it always matches the message exactly.
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export function MessageFullscreen({ source, onClose }: { source: HTMLElement; onClose: () => void }) {
  const holder = useRef<HTMLDivElement>(null);
  const [hint, setHint] = useState(true);
  // The finger that long-pressed is still down when this opens; its lift must not count as the closing tap.
  const openedAt = useRef(Date.now());
  const close = () => { if (Date.now() - openedAt.current > 700) onClose(); };
  useEffect(() => {
    const el = holder.current;
    if (!el) return;
    const copy = source.cloneNode(true) as HTMLElement;
    copy.classList.add('bl-full-msg');
    copy.removeAttribute('style');
    // A copy for looking at: nothing in it should take a tap or play.
    copy.querySelectorAll('button, a, input, textarea, audio, video').forEach((n) => { (n as HTMLElement).setAttribute('tabindex', '-1'); });
    el.replaceChildren(copy);
    const t = setTimeout(() => setHint(false), 1600);
    return () => { clearTimeout(t); el.replaceChildren(); };
  }, [source]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="bl-full" role="dialog" aria-modal="true" aria-label="Message, full screen. Tap to close." onClick={close}>
      <div ref={holder} className="bl-full-holder" />
      {hint && <div className="bl-full-hint" aria-hidden>tap anywhere to close</div>}
    </div>,
    document.body,
  );
}

/** Long-press detection for a message: fires after `ms` unless the finger moves, lifts or the page scrolls. */
export function useLongPress(onLongPress: (target: HTMLElement) => void, ms = 480) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const cancel = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } start.current = null; };
  useEffect(() => cancel, []);
  return {
    /** True once, right after a long press: lets the click that follows be ignored. */
    consumeFired: () => { const was = fired.current; fired.current = false; return was; },
    handlers: {
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
        fired.current = false;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (!longPressAllowed(e.target as Element | null)) return;
        const host = e.currentTarget;
        start.current = { x: e.clientX, y: e.clientY };
        cancel(); start.current = { x: e.clientX, y: e.clientY };
        timer.current = setTimeout(() => { timer.current = null; fired.current = true; onLongPress(host); }, ms);
      },
      onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
        if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) cancel();
      },
      onPointerUp: cancel,
      onPointerCancel: cancel,
      onPointerLeave: cancel,
    },
  };
}

/** Pictures, players, links and buttons inside a message keep their own presses. */
export function longPressAllowed(target: Element | null): boolean {
  return !target?.closest?.('img, video, audio, a, button, input, textarea, select, [data-no-fullscreen]');
}

/** Double-tap: two quick taps close together put a message into "select text" mode. */
export function isDoubleTap(prev: { t: number; x: number; y: number } | null, now: { t: number; x: number; y: number }): boolean {
  return !!prev && now.t - prev.t < 350 && Math.hypot(now.x - prev.x, now.y - prev.y) < 30;
}

/** Where the word around `offset` starts and ends in `text`, so the double-tapped word can be highlighted. */
export function wordBounds(text: string, offset: number): [number, number] {
  const isWord = (ch: string | undefined) => !!ch && /[\p{L}\p{N}'’_-]/u.test(ch);
  let a = Math.max(0, Math.min(offset, text.length));
  if (!isWord(text[a]) && isWord(text[a - 1])) a -= 1;
  if (!isWord(text[a])) return [a, a];
  let b = a;
  while (a > 0 && isWord(text[a - 1])) a -= 1;
  while (b < text.length && isWord(text[b])) b += 1;
  return [a, b];
}

/** Highlight the word under a point, if the browser can tell us what is there. Quietly does nothing otherwise. */
export function selectWordAt(x: number, y: number, within: HTMLElement): boolean {
  try {
    const doc = document as any;
    let node: Node | null = null; let offset = 0;
    if (doc.caretRangeFromPoint) { const r = doc.caretRangeFromPoint(x, y); node = r?.startContainer ?? null; offset = r?.startOffset ?? 0; }
    else if (doc.caretPositionFromPoint) { const c = doc.caretPositionFromPoint(x, y); node = c?.offsetNode ?? null; offset = c?.offset ?? 0; }
    if (!node || node.nodeType !== 3 || !within.contains(node)) return false;
    const [a, b] = wordBounds((node as Text).data, offset);
    if (a === b) return false;
    const range = document.createRange();
    range.setStart(node, a); range.setEnd(node, b);
    const sel = window.getSelection();
    if (!sel) return false;
    sel.removeAllRanges(); sel.addRange(range);
    return true;
  } catch { return false; }
}
