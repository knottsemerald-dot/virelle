/**
 * Ink bursts: little marks that fly out of a button when it's pressed.
 * Ported from PlopUI's InkBurst (https://github.com/Snorlark/plop-ui, MIT, (c) 2026 Lark Sigmuond Babao,
 * see LICENSE beside this file). Changes for Virelle: SVG is built with createElementNS instead of markup
 * strings, colours are Virelle's own, plain
 * Math.random instead of seeding, and one fixed layer appended to <body> on first use.
 *
 * In use: hearts on the chat send button. Kept for later: stars and
 * confetti (and sparkle). The "no" styles (poof, zap, drops) also shake the button.
 */

export type BurstStyle = 'confetti' | 'stars' | 'sparkle' | 'hearts' | 'poof' | 'zap' | 'drops';

export const BURST_INK = '#3b3560';
const PAPER = '#fff8f2';

/** Virelle's colours for each style, used when no colours are passed. */
export const BURST_COLORS: Record<BurstStyle, readonly string[]> = {
  hearts: ['#e77c9a', '#f4a7c0', '#ffc6d9'],
  stars: ['#f6d77c', '#f4a7c0', '#9fe0cf', '#9fb1f0'],
  sparkle: ['#f6d77c', '#9fb1f0', '#9fe0cf', '#f4a7c0'],
  confetti: [BURST_INK, '#f6d77c', '#f4a7c0', '#9fb1f0', '#a9c8a4', '#c9b2ec'],
  poof: ['#8a85a8', BURST_INK],
  zap: ['#e77c9a', BURST_INK],
  drops: ['#9fb1f0'],
};

const NS = 'http://www.w3.org/2000/svg';
type Draw = (c: string) => SVGElement;

function path(d: string, fill: string, stroke: string, width: number): SVGElement {
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', d);
  p.setAttribute('fill', fill);
  p.setAttribute('stroke', stroke);
  p.setAttribute('stroke-width', String(width));
  p.setAttribute('stroke-linejoin', 'round');
  p.setAttribute('stroke-linecap', 'round');
  return p;
}

const STAR: Draw = (c) => path('M0 -11 L3.2 -3.6 L11 -3.2 L5 2 L7 10 L0 5.6 L-7 10 L-5 2 L-11 -3.2 L-3.2 -3.6 Z', c, BURST_INK, 1.6);
const TWINKLE: Draw = (c) => path('M0 -11 Q1.4 -1.4 11 0 Q1.4 1.4 0 11 Q-1.4 1.4 -11 0 Q-1.4 -1.4 0 -11Z', c, BURST_INK, 1.5);
const HEART: Draw = (c) => path('M0 9 C -10 2, -11 -5, -6 -8 C -3 -9.5, -0.5 -7.5, 0 -5 C 0.5 -7.5, 3 -9.5, 6 -8 C 11 -5, 10 2, 0 9 Z', c, BURST_INK, 1.6);
const ZIG: Draw = (c) => path('M-10 -6 L-3 -1 L-6 2 L3 6 L0 9 L10 11', 'none', c, 2.8);
const DROP: Draw = (c) => path('M0 -10 C 3 -4, 7 0, 7 4 C 7 8, 4 10.5, 0 10.5 C -4 10.5, -7 8, -7 4 C -7 0, -3 -4, 0 -10 Z', c, BURST_INK, 1.6);
const PUFF: Draw = (c) => path('M-7 3 C -11 3, -11 -3, -7 -3 C -7 -8, 0 -9, 1 -5 C 4 -9, 11 -7, 9 -2 C 13 0, 11 6, 6 5 C 4 9, -4 9, -7 3 Z', PAPER, c, 1.8);
const DOT: Draw = (c) => {
  const e = document.createElementNS(NS, 'circle');
  e.setAttribute('r', '4.2');
  e.setAttribute('fill', c);
  e.setAttribute('stroke', BURST_INK);
  e.setAttribute('stroke-width', '1.6');
  return e;
};
const CONFETTI: Draw[] = [
  (c) => path('M0 -11 L0 5', 'none', c, 4),
  TWINKLE,
  (c) => path('M-11 0 q2.75 -5 5.5 0 t5.5 0 t5.5 0 t5.5 0', 'none', c, 3.6),
  DOT,
];

let layer: HTMLDivElement | null = null;
function theLayer(): HTMLDivElement {
  if (layer && layer.isConnected) return layer;
  layer = document.createElement('div');
  layer.className = 'vb-burst-layer';
  layer.setAttribute('aria-hidden', 'true');
  Object.assign(layer.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: '2000', overflow: 'hidden' });
  document.body.appendChild(layer);
  return layer;
}

type Frame = Keyframe & { transform: string };

function mark(cx: number, cy: number, node: SVGElement, frames: Frame[], duration: number, delay = 0) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '-13 -13 26 26');
  Object.assign(svg.style, { position: 'absolute', width: '34px', height: '34px', overflow: 'visible', left: `${cx - 17}px`, top: `${cy - 17}px`, opacity: '0' });
  svg.appendChild(node);
  theLayer().appendChild(svg);
  if (typeof svg.animate !== 'function') { svg.remove(); return; }
  svg.animate(frames, { duration, delay, easing: 'cubic-bezier(.2,.8,.3,1)' }).onfinish = () => svg.remove();
}

const reducedMotion = () => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

export const isFailBurst = (style: BurstStyle) => style === 'poof' || style === 'zap' || style === 'drops';

/** Throws a handful of marks out of `from`. Decorative only; does nothing under reduced motion. */
export function inkBurst(from: Element, style: BurstStyle = 'confetti', colors: readonly string[] = BURST_COLORS[style], n = 9): void {
  if (typeof document === 'undefined' || reducedMotion()) return;
  const rnd = Math.random;
  const r = from.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const color = (i: number) => colors[i % colors.length] ?? BURST_INK;
  const ring = (ang: number, extra: number) => [Math.cos(ang) * (r.width / 2 + extra), Math.sin(ang) * (r.height / 2 + extra)] as const;

  if (style === 'confetti') {
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + rnd() * 0.5;
      const [dx, dy] = ring(ang, 22 + rnd() * 28);
      const rot = (ang * 180) / Math.PI + 90;
      mark(cx, cy, CONFETTI[i % CONFETTI.length](color(i)), [
        { transform: `translate(${dx * 0.55}px, ${dy * 0.55}px) rotate(${rot}deg) scale(.3)`, opacity: 1 },
        { transform: `translate(${dx}px, ${dy}px) rotate(${rot + 10}deg) scale(1.1)`, opacity: 1, offset: 0.7 },
        { transform: `translate(${dx * 1.12}px, ${dy * 1.12}px) rotate(${rot + 16}deg) scale(.9)`, opacity: 0 },
      ], 600);
    }
  } else if (style === 'stars') {
    const draw = STAR;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + rnd() * 0.4;
      const [dx, dy] = ring(ang, 30 + rnd() * 34);
      const spin = (rnd() > 0.5 ? 1 : -1) * (200 + rnd() * 160);
      const s = 0.9 + rnd() * 0.5;
      mark(cx, cy, draw(color(i)), [
        { transform: `translate(${dx * 0.4}px, ${dy * 0.4}px) rotate(0deg) scale(.2)`, opacity: 1 },
        { transform: `translate(${dx}px, ${dy}px) rotate(${spin * 0.8}deg) scale(${s})`, opacity: 1, offset: 0.65 },
        { transform: `translate(${dx * 1.1}px, ${dy * 1.1 + 10}px) rotate(${spin}deg) scale(${s * 0.7})`, opacity: 0 },
      ], 760);
    }
  } else if (style === 'sparkle') {
    for (let i = 0; i < n; i++) {
      const ang = rnd() * Math.PI * 2;
      const [dx, dy] = ring(ang, 8 + rnd() * 26);
      const s = 0.9 + rnd() * 0.7;
      mark(cx, cy, TWINKLE(color(i)), [
        { transform: `translate(${dx}px, ${dy}px) rotate(0deg) scale(0)`, opacity: 1 },
        { transform: `translate(${dx}px, ${dy}px) rotate(45deg) scale(${s * 1.25})`, opacity: 1, offset: 0.45 },
        { transform: `translate(${dx}px, ${dy}px) rotate(90deg) scale(0)`, opacity: 0.9 },
      ], 560, i * 55);
    }
  } else if (style === 'hearts') {
    for (let i = 0; i < n; i++) {
      const x = (rnd() - 0.5) * Math.max(r.width, 40) * 0.9;
      const rise = r.height / 2 + 40 + rnd() * 40;
      const sway = (rnd() - 0.5) * 30;
      const s = 0.8 + rnd() * 0.5;
      mark(cx, cy, HEART(color(i)), [
        { transform: `translate(${x}px, 0px) scale(.3)`, opacity: 1 },
        { transform: `translate(${x + sway}px, ${-rise * 0.55}px) rotate(${sway / 3}deg) scale(${s})`, opacity: 1, offset: 0.55 },
        { transform: `translate(${x - sway * 0.5}px, ${-rise}px) rotate(${-sway / 4}deg) scale(${s * 0.85})`, opacity: 0 },
      ], 900, i * 70);
    }
  } else if (style === 'zap') {
    for (let i = 0; i < Math.min(n, 6); i++) {
      const side = i % 2 ? 1 : -1;
      const ang = (side > 0 ? 0 : Math.PI) + (rnd() - 0.5) * 1.3;
      const [dx, dy] = ring(ang, 10 + rnd() * 12);
      const rot = (ang * 180) / Math.PI;
      mark(cx, cy, ZIG(color(i)), [
        { transform: `translate(${dx * 0.85}px, ${dy * 0.85}px) rotate(${rot}deg) scale(.4)`, opacity: 1 },
        { transform: `translate(${dx}px, ${dy}px) rotate(${rot}deg) scale(1.15)`, opacity: 1, offset: 0.25 },
        { transform: `translate(${dx * 1.04}px, ${dy * 1.04}px) rotate(${rot + 6}deg) scale(1)`, opacity: 0.2, offset: 0.55 },
        { transform: `translate(${dx * 1.06}px, ${dy * 1.06}px) rotate(${rot + 6}deg) scale(1)`, opacity: 1, offset: 0.7 },
        { transform: `translate(${dx * 1.1}px, ${dy * 1.1}px) rotate(${rot + 10}deg) scale(.9)`, opacity: 0 },
      ], 520, i * 40);
    }
  } else if (style === 'drops') {
    for (let i = 0; i < Math.min(n, 5); i++) {
      const side = i % 2 ? 1 : -1;
      const x = side * (r.width / 2 - 4 + rnd() * 14);
      const y0 = -r.height / 2 + rnd() * 6;
      const fall = r.height * 0.6 + 26 + rnd() * 20;
      const s = 0.55 + rnd() * 0.35;
      mark(cx, cy, DROP(color(i)), [
        { transform: `translate(${x}px, ${y0}px) scale(.2)`, opacity: 1 },
        { transform: `translate(${x + side * 6}px, ${y0 - 6}px) scale(${s})`, opacity: 1, offset: 0.3 },
        { transform: `translate(${x + side * 12}px, ${y0 + fall}px) scale(${s * 0.9})`, opacity: 0 },
      ], 720, i * 60);
    }
  } else {
    for (let i = 0; i < Math.min(n, 6); i++) {
      const side = i % 2 ? 1 : -1;
      const dx = side * (r.width / 2 + 6 + rnd() * 18);
      const dy = (rnd() - 0.3) * r.height * 0.8;
      const s0 = 0.5 + rnd() * 0.3;
      mark(cx, cy, PUFF(color(i)), [
        { transform: `translate(${dx * 0.6}px, ${dy}px) scale(${s0})`, opacity: 0.9 },
        { transform: `translate(${dx}px, ${dy + 4}px) scale(${s0 + 0.35})`, opacity: 0.8, offset: 0.45 },
        { transform: `translate(${dx * 1.08}px, ${dy + 22}px) scale(${s0 + 0.15})`, opacity: 0 },
      ], 650);
    }
  }
  if (isFailBurst(style) && typeof (from as HTMLElement).animate === 'function') {
    (from as HTMLElement).animate(
      [{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }],
      { duration: 320 },
    );
  }
}
