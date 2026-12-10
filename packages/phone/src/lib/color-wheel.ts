// color.wheel (2026-12-09): the house's own color picker. A hue wheel with her
// pin on it, sliders for hue, saturation and brightness, the hex, and color harmonies
// (complementary, triadic, analogous, split, square) that follow her pin around the wheel.

export interface Hsv { h: number; s: number; v: number }

const HEX = /^#?([0-9a-f]{6})$/i;
export const isHexColor = (v: unknown): v is string => typeof v === 'string' && HEX.test(v);

export function hexToHsv(hex: string): Hsv {
  const m = HEX.exec(hex);
  if (!m) return { h: 0, s: 0, v: 0 };
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h: h % 360, s: max ? (d / max) * 100 : 0, v: max * 100 };
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const hh = ((h % 360) + 360) % 360, ss = Math.max(0, Math.min(100, s)) / 100, vv = Math.max(0, Math.min(100, v)) / 100;
  const c = vv * ss, x = c * (1 - Math.abs(((hh / 60) % 2) - 1)), m = vv - c;
  const [r, g, b] = hh < 60 ? [c, x, 0] : hh < 120 ? [x, c, 0] : hh < 180 ? [0, c, x] : hh < 240 ? [0, x, c] : hh < 300 ? [x, 0, c] : [c, 0, x];
  const to = (n: number) => Math.round((n + m) * 255).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

export type Harmony = 'complementary' | 'triadic' | 'analogous' | 'split' | 'square';
export const HARMONIES: ReadonlyArray<{ id: Harmony; text: string; turns: number[]; names: string[] }> = [
  { id: 'complementary', text: 'complementary', turns: [180], names: ['opposite'] },
  { id: 'triadic', text: 'triadic', turns: [120, 240], names: ['+120°', '+240°'] },
  { id: 'analogous', text: 'analogous', turns: [-30, 30], names: ['−30°', '+30°'] },
  { id: 'split', text: 'split', turns: [150, 210], names: ['+150°', '+210°'] },
  { id: 'square', text: 'square', turns: [90, 180, 270], names: ['+90°', '+180°', '+270°'] },
];

/** The colors that match `hsv` in harmony `kind`: same saturation and brightness, turned around the wheel. */
export function harmonyOf(hsv: Hsv, kind: Harmony): Hsv[] {
  const def = HARMONIES.find((x) => x.id === kind) ?? HARMONIES[0];
  return def.turns.map((t) => ({ ...hsv, h: (((hsv.h + t) % 360) + 360) % 360 }));
}

/** Where a color sits on the wheel, as percents from the top-left (red at the top, going clockwise). */
export function wheelSpot({ h, s }: Hsv): { left: number; top: number } {
  const a = (h - 90) * (Math.PI / 180), r = (s / 100) * 50;
  return { left: 50 + r * Math.cos(a), top: 50 + r * Math.sin(a) };
}

/** The color under a point on the wheel (x, y from its center, radius R), keeping brightness. */
export function wheelPick(x: number, y: number, R: number, v: number): Hsv {
  const h = (Math.atan2(y, x) * 180) / Math.PI + 90;
  return { h: Math.round(((h % 360) + 360) % 360), s: Math.round(Math.min(1, Math.hypot(x, y) / R) * 100), v };
}
