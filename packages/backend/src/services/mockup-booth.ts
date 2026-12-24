import sharp from 'sharp';
import { getConfig } from './db.js';

// The mockup booth: a photographed-looking picture of your art on a real thing.
// It hands the art to the house's own picture maker as the reference, with a
// scene dealt from the plain set below. To give your shop its own look, write a
// line under config key `shopkeeper.booth_look` (say "dark wood, candlelight,
// autumn leaves"), or change the lists here.
//
// What that means, plainly: the picture maker REDRAWS your art into the photo.
// It is asked to copy it exactly, and it is good at it, but it is a copy, so
// check it. Nothing here talks to Etsy.

/** What the art is printed on. Decides how the item is described to the picture maker. */
export const BOOTH_KINDS = ['sticker', 'holo', 'print', 'bookmark'] as const;
export type BoothKind = typeof BOOTH_KINDS[number];
/** Where it is photographed. `surprise` deals one of the others' cousins. */
export const BOOTH_SCENES = ['paper', 'laptop', 'mat', 'linen', 'surprise'] as const;
export type BoothScene = typeof BOOTH_SCENES[number];
/** The shop's own look, one line, kept in the house settings. */
export const BOOTH_LOOK_KEY = 'shopkeeper.booth_look';
const houseLook = (): string => { try { return boothNote(getConfig(BOOTH_LOOK_KEY)); } catch { return ''; } };
export const BOOTH_NOTE_MAX = 200, BOOTH_ART_EDGE = 2048;
export class BoothError extends Error { constructor(message: string, public status = 400) { super(message); } }

export const isBoothScene = (value: unknown): value is BoothScene => typeof value === 'string' && (BOOTH_SCENES as readonly string[]).includes(value);
export const isBoothKind = (value: unknown): value is BoothKind => typeof value === 'string' && (BOOTH_KINDS as readonly string[]).includes(value);
/** A seed is a whole number from 0 up; anything else gets a fresh one. */
export const boothSeed = (value: unknown): number => {
  const n = typeof value === 'string' && /^\d{1,10}$/.test(value) ? Number(value) : typeof value === 'number' ? value : NaN;
  return Number.isSafeInteger(n) && n >= 0 && n <= 0xffffffff ? n : Math.floor(Math.random() * 0xffffffff);
};
/** The owner's few words for this one picture ("matte finish", "on a water bottle"). Plain text, one line. */
export const boothNote = (value: unknown): string => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, BOOTH_NOTE_MAX) : '';

/** The same seed always deals the same picture recipe. */
function dealer(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pick = <T>(roll: () => number, from: readonly T[]): T => from[Math.floor(roll() * from.length)];
const pickTwo = (roll: () => number, from: readonly string[]): string => {
  const first = pick(roll, from), rest = from.filter(item => item !== first);
  return `${first}, and ${pick(roll, rest)}`;
};

// A plain set that suits most things. Yours to replace.
const PAPERS = ['soft white', 'warm cream', 'pale grey', 'sage green', 'dusty blue', 'light terracotta'] as const;
const SMALL_THINGS = [
  'a wooden pencil', 'a small ceramic dish', 'a sprig of eucalyptus', 'a brass paperclip', 'a folded linen napkin', 'a smooth grey pebble', 'a roll of kraft tape', 'a small green houseplant, a little out of focus',
] as const;
const LIGHT = ['soft daylight from a window on the left', 'bright even daylight', 'gentle afternoon sun with soft-edged shadows', 'clean diffused studio light'] as const;
const ANGLE = ['shot from directly above', 'shot from slightly above at a gentle angle', 'shot close, from above, a little off-centre'] as const;

type Recipe = (roll: () => number) => { place: string; things: string };
const RECIPES: Record<Exclude<BoothScene, 'surprise'>, Recipe> = {
  paper: roll => ({ place: `lying flat on smooth matte ${pick(roll, PAPERS)} paper`, things: pickTwo(roll, SMALL_THINGS) }),
  laptop: roll => ({
    place: `on the palm rest of an open silver laptop, beside the trackpad, with the corner of the black keyboard at the top of the frame; the laptop sits on ${pick(roll, ['a pale oak desk', 'a white desk', 'a dark walnut desk'])}`,
    things: pickTwo(roll, ['a wooden pencil', 'a mug of coffee at the edge of the frame', 'a blurred plant leaf in the near corner', 'a small notebook']),
  }),
  mat: roll => ({ place: `lying flat on a ${pick(roll, ['green', 'grey', 'dark blue'])} cutting mat with a fine white grid`, things: pickTwo(roll, ['a craft knife with its blade put away', 'a steel ruler', 'a wooden pencil', 'a roll of kraft tape']) }),
  linen: roll => ({ place: `resting on softly creased ${pick(roll, ['natural', 'white', 'charcoal', 'sage'])} linen cloth`, things: pickTwo(roll, SMALL_THINGS) }),
};
const COUSINS: Recipe[] = [
  roll => ({ place: `lying on a round ${pick(roll, ['oak', 'walnut', 'white marble'])} tray`, things: pickTwo(roll, SMALL_THINGS) }),
  roll => ({ place: `on the cover of a plain ${pick(roll, ['black', 'tan', 'navy'])} hardcover journal`, things: pickTwo(roll, SMALL_THINGS) }),
  roll => ({ place: `lying on ${pick(roll, ['glossy white', 'pale stone', 'speckled terrazzo'])} tile`, things: pickTwo(roll, SMALL_THINGS) }),
];

const ITEM: Record<BoothKind, { name: string; made: string }> = {
  sticker: { name: 'die-cut vinyl sticker', made: 'It is a real printed sticker: a thin glossy laminate, cut around the artwork\'s own outline exactly as the reference shows it (keep its border if it has one), lying completely flat with a hairline contact shadow.' },
  holo: { name: 'die-cut holographic glitter sticker', made: 'It is a real sticker printed on holographic glitter vinyl: a fine prismatic sparkle shows through the lighter areas of the print and the laminate catches the light, without changing the artwork\'s own colours. It is cut around the artwork\'s own outline exactly as the reference shows it (keep its border if it has one), lying completely flat with a hairline contact shadow.' },
  print: { name: 'art print', made: 'It is a real giclée print on heavy matte paper with clean straight edges and a narrow white margin, lying flat with a soft contact shadow. The whole print is in frame.' },
  bookmark: { name: 'bookmark', made: 'It is a real printed bookmark on thick card with a soft-touch finish and slightly rounded corners, lying flat with a soft contact shadow. The whole bookmark is in frame.' },
};

export interface BoothAsk { scene: BoothScene; kind: BoothKind; note?: string; seed: number; look?: string }
/** The words handed to the picture maker for one mockup. Pure: the same ask, the same words. */
export function boothPrompt(ask: BoothAsk): string {
  const roll = dealer(ask.seed), item = ITEM[ask.kind], note = boothNote(ask.note);
  const recipe = ask.scene === 'surprise' ? pick(roll, COUSINS) : RECIPES[ask.scene];
  const { place, things } = recipe(roll);
  return `A photorealistic square product photograph for an Etsy listing: one ${item.name} ${place}.
THE ARTWORK ON IT IS THE ATTACHED REFERENCE IMAGE. Reproduce that artwork exactly as it is: the same drawing, the same shapes, the same colours, the same lettering with the same spelling, in the same arrangement. Do not redesign it, restyle it, tidy it, add to it or leave anything out. If the reference has a see-through or plain background around the artwork, that background is not part of the item.
${item.made}
Around it, near the edges of the frame and never touching or covering it: ${things}. Keep it simple: those things and nothing else.
The look: ${boothNote(ask.look) || 'clean, natural and simple'}. ${pick(roll, LIGHT)}. ${pick(roll, ANGLE)}, the ${item.name} large and sharp in the middle of the frame, turned a few degrees, everything behind it a touch softer.
It must read as a real photograph of a real object: true materials, true shadows, a little depth of field. No hands, no people, no watermark, no logo, no caption, and no words anywhere except the artwork's own.${note ? `\nThe seller adds: ${note}` : ''}`;
}

/** The art, made ready to be a reference: upright, no bigger than it needs to be, see-through parts kept. */
export async function boothReference(data: Buffer): Promise<Buffer> {
  try { return await sharp(data, { limitInputPixels: 120_000_000 }).rotate().resize(BOOTH_ART_EDGE, BOOTH_ART_EDGE, { fit: 'inside', withoutEnlargement: true }).png({ compressionLevel: 6 }).toBuffer(); }
  catch { throw new BoothError('That file would not open as a picture. Try a PNG or a JPG.'); }
}

// The house's picture maker, as the booth needs it. Tests hand in their own.
export interface BoothStudio {
  enabled: () => boolean;
  stage: (filename: string, data: Buffer) => Promise<string>;
  start: (input: { prompt: string; oneOffRefs: string[]; size: string; styleId: string; subjects: string[] }) => string;
  status: (id: string) => { status: 'pending' | 'running' | 'completed' | 'failed'; error?: string; result?: { filename: string } } | undefined;
}
async function houseStudio(): Promise<BoothStudio> {
  const gen = await import('./image-gen.js');
  return { enabled: () => gen.getImageGenSettings().enabled, stage: gen.saveOneOffReference, start: input => gen.startGenerateJob(input), status: id => gen.getJobStatus(id) };
}

export interface BoothJob { id: string; scene: BoothScene; kind: BoothKind; seed: number }
export type BoothProgress = { state: 'waiting' | 'developing' } | { state: 'ready'; filename: string } | { state: 'failed'; why: string };
// Only pictures this booth asked for can be fetched through the booth.
const mine = new Map<string, BoothJob>();

/** Ask for one mockup. It takes a minute or two; the answer is a ticket to ask about. */
export async function startBoothShot(data: Buffer, ask: { scene: BoothScene; kind: BoothKind; note?: unknown; seed?: unknown }, studio?: BoothStudio): Promise<BoothJob> {
  const house = studio ?? await houseStudio();
  if (!house.enabled()) throw new BoothError('Picture making is switched off in the Studio. Turn it on there, then come back.', 409);
  const seed = boothSeed(ask.seed), reference = await boothReference(data);
  const token = await house.stage('booth-art.png', reference);
  let id: string;
  try { id = house.start({ prompt: boothPrompt({ scene: ask.scene, kind: ask.kind, note: boothNote(ask.note), seed, look: houseLook() }), oneOffRefs: [token], size: 'square', styleId: '', subjects: [] }); }
  catch (error) { throw new BoothError(error instanceof Error && error.message ? error.message : 'The picture maker would not start. Try again in a moment.', 503); }
  const job: BoothJob = { id, scene: ask.scene, kind: ask.kind, seed };
  mine.set(id, job);
  if (mine.size > 60) mine.delete(mine.keys().next().value!);
  return job;
}

/** How one ticket is doing. Null when it is not one of the booth's. */
export async function boothProgress(id: string, studio?: BoothStudio): Promise<BoothProgress | null> {
  if (!mine.has(id)) return null;
  const job = (studio ?? await houseStudio()).status(id);
  if (!job) return { state: 'failed', why: 'The house restarted before this picture finished. Take it again.' };
  if (job.status === 'completed') return job.result?.filename ? { state: 'ready', filename: job.result.filename } : { state: 'failed', why: 'The picture was made but did not come back. Take it again.' };
  if (job.status === 'failed') return { state: 'failed', why: job.error || 'The picture maker could not make this one. Take it again.' };
  return { state: job.status === 'running' ? 'developing' : 'waiting' };
}
/** Is this finished picture one the booth made? */
export async function boothOwns(filename: string, studio?: BoothStudio): Promise<boolean> {
  const house = studio ?? await houseStudio();
  for (const id of mine.keys()) if (house.status(id)?.result?.filename === filename) return true;
  return false;
}
export function resetBoothForTests(): void { mine.clear(); }
