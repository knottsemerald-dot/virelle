// House emoji (2026-12-09): ink outline with flat color fill, in place
// of the phone's glossy set. The drawings are OpenMoji (openmoji.org, CC BY-SA 4.0),
// shipped as one color font.
//
// How it reaches every screen at once: each font the house already uses gets one
// extra face under the same name, limited to emoji characters. Wherever that font
// is set, letters come from it and emoji come from the house set; no component
// changes, and the box she types in follows too.
//
// It only switches on after proving, on this device, that the font really draws
// in color. A phone that cannot draw it keeps its own emoji.

export const HOUSE_EMOJI_URL = '/fonts/house-emoji-v1.woff2';
export const HOUSE_EMOJI_KEY = 'virelle.house-emoji';
export const HOUSE_EMOJI_EVENT = 'virelle:house-emoji';
const PROBE_FAMILY = 'Virelle Emoji Probe';

/**
 * The characters the house set takes over. It leaves out the plain marks the
 * interface draws in ink (✓ U+2713, ✕ U+2715, ✦ U+2726), the arrows and the
 * digits, so buttons keep their own lettering.
 */
export const HOUSE_EMOJI_RANGE = [
  'U+1F000-1FAFF', 'U+2600-26FF', 'U+2700-2712', 'U+2714', 'U+2716-2725', 'U+2727-27BF',
  'U+2B00-2BFF', 'U+231A-231B', 'U+23E9-23FA', 'U+3030', 'U+303D', 'U+3297', 'U+3299',
  'U+200D', 'U+FE0F', 'U+20E3', 'U+E0020-E007F',
].join(', ');

export type HouseEmojiState = 'on' | 'off' | 'unsupported' | 'waiting';

/**
 * Always. The phone's glossy set is gone from the house entirely
 * (2026-12-10), so there is no off any more: a stored 'off' from the old switch
 * (one stray tap could put a phone back on its own set) is cleared and ignored.
 */
export function houseEmojiWanted(): boolean {
  try { if (localStorage.getItem(HOUSE_EMOJI_KEY) === 'off') localStorage.removeItem(HOUSE_EMOJI_KEY); } catch { /* nothing stored */ }
  return true;
}

/** What the page is doing right now, read from the root element. */
export function houseEmojiState(): HouseEmojiState {
  if (typeof document === 'undefined') return 'waiting';
  const v = document.documentElement.getAttribute('data-house-emoji');
  return v === 'on' || v === 'off' || v === 'unsupported' ? v : 'waiting';
}

/**
 * Reads two little test drawings of the same emoji: one with the house font,
 * one without. The font is trusted only when it changed the drawing AND the
 * result has real color in it. (Same drawing = the phone ignored the font and
 * used its own. No color = it drew a flat silhouette.)
 */
export function probeVerdict(withFont: ArrayLike<number>, plain: ArrayLike<number>): boolean {
  let differs = false; let colored = 0; let inked = 0;
  for (let i = 0; i + 3 < withFont.length; i += 4) {
    const r = withFont[i], g = withFont[i + 1], b = withFont[i + 2], a = withFont[i + 3];
    if (!differs && (r !== plain[i] || g !== plain[i + 1] || b !== plain[i + 2] || a !== plain[i + 3])) differs = true;
    if (a > 40) { inked++; if (Math.max(r, g, b) - Math.min(r, g, b) > 48) colored++; }
  }
  return differs && inked > 20 && colored > 20;
}

function drawProbe(family: string): Uint8ClampedArray | null {
  const c = document.createElement('canvas'); c.width = 48; c.height = 48;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.textBaseline = 'top'; ctx.font = `36px ${family}`;
  ctx.fillText('\u{1F525}', 4, 4);
  return ctx.getImageData(0, 0, 48, 48).data;
}

const dressed = new Set<string>();
const added: FontFace[] = [];

/** One key per distinct face, so bold and italic text get the house set too. */
export function faceKey(f: { family: string; weight: string; style: string; stretch: string }): string {
  return [f.family.replace(/^["']|["']$/g, ''), f.weight, f.style, f.stretch].join('|');
}

/**
 * Which faces need a (fresh) emoji twin: any face of hers with no twin yet, or one
 * added AFTER its twin. Her own fonts are registered already loaded (font-store),
 * which fires no loading event, and a face added later than the twin can win the
 * emoji over it, so the house drew Apple's set beside a settings line saying "on"
 * (her screenshots, 2026-12-10). Order is the set's insertion order.
 */
export function facesNeedingTwin<F extends { family: string; weight: string; style: string; stretch: string }>(inOrder: F[], isTwin: (f: F) => boolean): string[] {
  const lastHers = new Map<string, number>(); const lastTwin = new Map<string, number>();
  inOrder.forEach((f, i) => { (isTwin(f) ? lastTwin : lastHers).set(faceKey(f), i); });
  const out: string[] = [];
  for (const [key, i] of lastHers) { const t = lastTwin.get(key); if (t === undefined || t < i) out.push(key); }
  return out;
}

function dressFamilies() {
  const mine = new Set(added);
  const inOrder: FontFace[] = [];
  document.fonts.forEach((f) => { if (f.family.replace(/^["']|["']$/g, '') !== PROBE_FAMILY) inOrder.push(f); });
  const stale = new Set(facesNeedingTwin(inOrder, (f) => mine.has(f)));
  if (!stale.size) return;
  const byKey = new Map<string, FontFace>();
  for (const f of inOrder) if (!mine.has(f)) byKey.set(faceKey(f), f);
  for (const key of stale) {
    const f = byKey.get(key); if (!f) continue;
    // Drop the old twin so the fresh one is the newest face of that name.
    for (let i = added.length - 1; i >= 0; i--) if (faceKey(added[i]) === key) { document.fonts.delete(added[i]); added.splice(i, 1); }
    dressed.add(key);
    // Same name, same weight and slant, emoji characters only: the browser treats
    // the pair as one font, taking letters from hers and emoji from the house set.
    const face = new FontFace(f.family, `url(${HOUSE_EMOJI_URL})`, { unicodeRange: HOUSE_EMOJI_RANGE, weight: f.weight, style: f.style, stretch: f.stretch });
    added.push(face); document.fonts.add(face);
  }
}

/** Her fonts call this right after adding a face, since an already-loaded face fires no event. */
export function houseEmojiNewFont(): void {
  if (typeof document !== 'undefined' && document.fonts && houseEmojiState() === 'on') dressFamilies();
}

function undress() {
  for (const face of added) document.fonts.delete(face);
  added.length = 0; dressed.clear();
}

const mark = (state: HouseEmojiState) => {
  document.documentElement.setAttribute('data-house-emoji', state);
  window.dispatchEvent(new Event(HOUSE_EMOJI_EVENT));
};

let proven: boolean | null = null;
let listening = false;
let retried = false;
let probeFace: FontFace | null = null;
const PROVEN_KEY = 'virelle.house-emoji-proven';
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Why the last self-check failed, for the settings line: 'same' (the phone used its own), 'flat', 'load', or ''. */
export function houseEmojiWhy(): string {
  return typeof document === 'undefined' ? '' : document.documentElement.getAttribute('data-house-emoji-why') || '';
}

/**
 * Proves the font draws in color here. A phone that has passed once is trusted
 * from then on: the first version re-tested on every open with a single try,
 * and a test drawn a moment before the font was ready failed and switched the
 * whole set off for that visit (her report, 2026-12-09).
 */
async function prove(): Promise<boolean> {
  if (proven) return true;
  try { if (localStorage.getItem(PROVEN_KEY) === HOUSE_EMOJI_URL) { proven = true; return true; } } catch { /* fall through to the test */ }
  let why = 'load';
  try {
    if (!probeFace) { probeFace = new FontFace(PROBE_FAMILY, `url(${HOUSE_EMOJI_URL})`); document.fonts.add(probeFace); }
    await probeFace.load();
    // A freshly added font is not always usable by a drawing on the very next line; give it a few tries.
    for (let attempt = 0; attempt < 8; attempt++) {
      try { await document.fonts.load(`36px "${PROBE_FAMILY}"`, '\u{1F525}'); } catch { /* keep trying */ }
      const withFont = drawProbe(`"${PROBE_FAMILY}"`); const plain = drawProbe('sans-serif');
      if (withFont && plain) {
        if (probeVerdict(withFont, plain)) { proven = true; break; }
        why = probeVerdict(withFont, new Uint8ClampedArray(withFont.length)) ? 'same' : 'flat';
      }
      await wait(200 + attempt * 100);
    }
  } catch { why = 'load'; }
  if (proven) { try { localStorage.setItem(PROVEN_KEY, HOUSE_EMOJI_URL); } catch { /* re-tested next open */ } }
  document.documentElement.setAttribute('data-house-emoji-why', proven ? '' : why);
  return Boolean(proven);
}

/** Run the self-check again (the settings line's retry, when this device failed it). */
export async function retryHouseEmoji(): Promise<void> {
  await applyHouseEmoji();
}

async function applyHouseEmoji(): Promise<void> {
  if (typeof document === 'undefined' || typeof FontFace === 'undefined' || !document.fonts) return;
  if (!houseEmojiWanted()) { undress(); mark('off'); return; }
  if (!(await prove())) {
    undress(); mark('unsupported');
    // One more look a few seconds in, in case the first was only bad timing.
    if (!retried) { retried = true; setTimeout(() => { if (houseEmojiState() === 'unsupported') void applyHouseEmoji(); }, 4000); }
    return;
  }
  dressFamilies(); mark('on');
  if (!listening) {
    listening = true;
    // Fonts she uploads or picks later arrive after this ran; dress them as they load.
    document.fonts.addEventListener('loadingdone', () => { if (houseEmojiState() === 'on') dressFamilies(); });
    // Faces added already loaded fire nothing; look again a few times while the app settles.
    let looks = 0; const id = setInterval(() => { if (houseEmojiState() === 'on') dressFamilies(); if (++looks >= 15) clearInterval(id); }, 2000);
  }
}

/** Called once when the app starts. */
export function installHouseEmoji(): void { void applyHouseEmoji(); }
