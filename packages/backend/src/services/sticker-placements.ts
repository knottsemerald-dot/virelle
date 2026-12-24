// Stickers stuck on pages. She peels one off the sheet, puts it anywhere in
// the app, and it stays there until she peels it off. This file only decides
// what a saved placement may look like; the phone draws them.

export const PLACED_KEY = 'stickers.placed';
export const FINISHES = ['plain', 'gloss', 'holo', 'glitter', 'glow', 'chrome'] as const;
export const PATTERNS = ['smooth', 'lines', 'squares', 'dots', 'shards'] as const;
export type StickerFinish = (typeof FINISHES)[number];
/** More than this and the oldest fall off, so one runaway loop cannot fill the house. */
export const MAX_PLACED = 300;

export interface PlacedSticker {
  /** This placement's own id (the same sticker can be stuck many times). */
  id: string;
  /** Where the picture lives: /stickers/<pack>/<file>. */
  url: string;
  /** The room it is stuck in: 'home', an app id, or 'messages'. */
  room: string;
  /** Centre, as a fraction of the screen's width (0-1). */
  x: number;
  /** Centre, in px from the top of the room's page (it scrolls with the page). */
  y: number;
  /** Width in px. */
  size: number;
  /** Tilt in degrees. */
  tilt: number;
  finish: StickerFinish;
  /** A holo foil's pattern. */
  pattern: (typeof PATTERNS)[number];
  /** Domed, in any finish. */
  puffy: boolean;
  /** Chrome in gold, not silver. */
  gold: boolean;
}

const num = (v: unknown, lo: number, hi: number, fallback: number): number => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.min(hi, Math.max(lo, n));
};

/** Keep only well-formed placements, clamp every number, and never let a url point outside the sticker folder. */
export function cleanPlacements(input: unknown): PlacedSticker[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: PlacedSticker[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    if (typeof r.id !== 'string' || !/^[A-Za-z0-9_-]{4,64}$/.test(r.id) || seen.has(r.id)) continue;
    if (typeof r.url !== 'string' || !/^\/stickers\/[A-Za-z0-9_-]+\/[A-Za-z0-9._-]+$/.test(r.url) || r.url.includes('..')) continue;
    if (typeof r.room !== 'string' || !/^[A-Za-z0-9_:-]{1,80}$/.test(r.room)) continue;
    seen.add(r.id);
    out.push({
      id: r.id,
      url: r.url,
      room: r.room,
      x: num(r.x, 0, 1, 0.5),
      y: num(r.y, 0, 200000, 200),
      size: Math.round(num(r.size, 40, 260, 96)),
      tilt: Math.round(num(r.tilt, -180, 180, 0)),
      // 'puffy' was a finish of its own on the first morning; now it is gloss, domed.
      finish: r.finish === 'puffy' ? 'gloss' : (FINISHES as readonly string[]).includes(r.finish as string) ? (r.finish as StickerFinish) : 'plain',
      pattern: (PATTERNS as readonly string[]).includes(r.pattern as string) ? (r.pattern as (typeof PATTERNS)[number]) : 'smooth',
      puffy: r.finish === 'puffy' || r.puffy === true,
      gold: r.gold === true,
    });
  }
  return out.slice(-MAX_PLACED);
}
