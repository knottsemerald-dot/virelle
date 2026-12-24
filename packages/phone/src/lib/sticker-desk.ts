// Stickers stuck on pages: peel one off the sheet, put
// it anywhere in the app, and it stays until she peels it off. The pure parts
// live here; components/StickerDesk.tsx draws them. The house keeps the list
// (backend services/sticker-placements.ts holds the same shape and rules).

export const FINISHES = ['plain', 'gloss', 'holo', 'glitter', 'glow', 'chrome'] as const;
export type StickerFinish = (typeof FINISHES)[number];
/** How a holo foil's grooves are laid. */
export const PATTERNS = ['smooth', 'lines', 'squares', 'dots', 'shards'] as const;
export type StickerPattern = (typeof PATTERNS)[number];
/** What she picks on the sheet or the tag: the finish and what rides along with it. */
export interface StickerLook { finish: StickerFinish; pattern: StickerPattern; puffy: boolean; gold: boolean }
export const PLAIN_LOOK: StickerLook = { finish: 'plain', pattern: 'smooth', puffy: false, gold: false };

/** Read a saved look. 'puffy' used to be a finish of its own (the first morning); now it is gloss, domed. */
export function cleanLook(r: Record<string, unknown>): StickerLook {
  const old = r.finish === 'puffy';
  return {
    finish: old ? 'gloss' : (FINISHES as readonly string[]).includes(r.finish as string) ? (r.finish as StickerFinish) : 'plain',
    pattern: (PATTERNS as readonly string[]).includes(r.pattern as string) ? (r.pattern as StickerPattern) : 'smooth',
    puffy: old || r.puffy === true,
    gold: r.gold === true,
  };
}
/** What the sticker engine is told for a look. Lights are always on: its dark mode dims every sticker. */
export function engineLook(l: StickerLook): { finish: 'paper' | 'gloss' | 'holo' | 'glitter' | 'glow' | 'chrome'; pattern: StickerPattern; puffy: boolean; metal: 'silver' | 'gold'; dark: false } {
  return { finish: l.finish === 'plain' ? 'paper' : l.finish, pattern: l.pattern, puffy: l.puffy, metal: l.gold ? 'gold' : 'silver', dark: false };
}
/** The border the engine cuts round the art: thin, and it closes only small gaps, so the edge stays crisp. */
export const outlineFor = (size: number) => Math.max(3, Math.round(size / 22));

export interface PlacedSticker {
  id: string;
  /** /stickers/<pack>/<file> */
  url: string;
  /** The room it is stuck in. */
  room: string;
  /** Centre, as a fraction of the screen's width. */
  x: number;
  /** Centre, px from the top of the room's page. */
  y: number;
  size: number;
  tilt: number;
  finish: StickerFinish;
  pattern: StickerPattern;
  puffy: boolean;
  gold: boolean;
}

export const SIZE_MIN = 40, SIZE_MAX = 260, SIZE_STEP = 16, TILT_STEP = 8;
export const PLACED_CACHE = 'virelle.stickers.placed';
/** Rooms whose page does not scroll under a sticker: it stays where it was put on the glass. */
export const GLASS_ROOMS = new Set<string>();
/**
 * Rooms that grow from the bottom (chat): a sticker there is kept by its distance from the newest
 * message, so it rides the conversation and sits in the same spot in every thread. Their scroll
 * offset is reported as BOTTOM_BASE + (scrollTop - the furthest it can scroll), so at the bottom it is
 * exactly BOTTOM_BASE and stored y stays positive.
 */
export const BOTTOM_ROOMS = new Set(['messages']);
export const BOTTOM_BASE = 100000;
/** The offset a sticker layer should use for a scroller in this room. */
/** Where a sticker's centre sits inside its page's scrolling content (for stickers living in the page). */
export function inPage(p: PlacedSticker, el: { scrollHeight: number; clientHeight: number; left: number; top?: number }, width: number): { left: number; top: number } {
  const y = BOTTOM_ROOMS.has(p.room) ? p.y - BOTTOM_BASE + Math.max(0, el.scrollHeight - el.clientHeight) : p.y;
  return { left: p.x * width - el.left, top: y - (el.top ?? 0) };
}
export function scrollOffset(room: string, el: { scrollTop: number; scrollHeight: number; clientHeight: number } | null): number {
  if (GLASS_ROOMS.has(room)) return 0;
  if (BOTTOM_ROOMS.has(room)) return BOTTOM_BASE + (el ? el.scrollTop - Math.max(0, el.scrollHeight - el.clientHeight) : 0);
  return el ? el.scrollTop : 0;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const num = (v: unknown, lo: number, hi: number, fallback: number) => clamp(typeof v === 'number' && Number.isFinite(v) ? v : fallback, lo, hi);

export function cleanPlaced(input: unknown): PlacedSticker[] {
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
      id: r.id, url: r.url, room: r.room,
      x: num(r.x, 0, 1, 0.5), y: num(BOTTOM_ROOMS.has(r.room) && typeof r.y === 'number' && r.y < BOTTOM_BASE / 2 ? r.y + BOTTOM_BASE : r.y, 0, 200000, 200),
      size: Math.round(num(r.size, SIZE_MIN, SIZE_MAX, 96)), tilt: Math.round(num(r.tilt, -180, 180, 0)),
      ...cleanLook(r),
    });
  }
  return out;
}

export const newPlacedId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** A fresh sticker in the middle of what she is looking at, a little crooked. */
export function placeNew(url: string, room: string, view: { height: number; scrollY: number }, look: StickerLook, tilt = Math.round(Math.random() * 20 - 10)): PlacedSticker {
  return { id: newPlacedId(), url, room, x: 0.5, y: Math.round(view.scrollY + view.height * 0.38), size: 96, tilt, ...look };
}

/** Where a sticker's centre is on the glass right now. */
export function onGlass(p: PlacedSticker, view: { width: number; scrollY: number }): { cx: number; cy: number } {
  return { cx: p.x * view.width, cy: p.y - (GLASS_ROOMS.has(p.room) ? 0 : view.scrollY) };
}

/** The top sticker under a finger in this room, or null. Later in the list = stuck on later = on top. */
export function stickerAt(placed: PlacedSticker[], room: string, px: number, py: number, view: { width: number; scrollY: number }): PlacedSticker | null {
  for (let i = placed.length - 1; i >= 0; i--) {
    const p = placed[i];
    if (p.room !== room) continue;
    const { cx, cy } = onGlass(p, view);
    const half = p.size / 2;
    if (Math.abs(px - cx) <= half && Math.abs(py - cy) <= half) return p;
  }
  return null;
}

/** Move a sticker so its centre sits under a point on the glass. */
export function moveTo(p: PlacedSticker, px: number, py: number, view: { width: number; scrollY: number }): PlacedSticker {
  return { ...p, x: clamp(px / Math.max(1, view.width), 0, 1), y: Math.max(0, Math.round(py + (GLASS_ROOMS.has(p.room) ? 0 : view.scrollY))) };
}

export const resize = (p: PlacedSticker, by: number): PlacedSticker => ({ ...p, size: clamp(p.size + by, SIZE_MIN, SIZE_MAX) });
export const turn = (p: PlacedSticker, by: number): PlacedSticker => ({ ...p, tilt: ((p.tilt + by + 540) % 360) - 180 });
export const nextFinish = (f: StickerFinish): StickerFinish => FINISHES[(FINISHES.indexOf(f) + 1) % FINISHES.length];
export const nextPattern = (p: StickerPattern): StickerPattern => PATTERNS[(PATTERNS.indexOf(p) + 1) % PATTERNS.length];

/** Which list wins when the phone and the house both have one. The house does, unless it has nothing and the phone has something (a house that only just learned to keep them). */
export function settle(house: PlacedSticker[] | null, phone: PlacedSticker[]): { use: PlacedSticker[]; send: boolean } {
  if (house === null) return { use: phone, send: false };
  if (house.length === 0 && phone.length > 0) return { use: phone, send: true };
  return { use: house, send: false };
}
