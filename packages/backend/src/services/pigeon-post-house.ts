/**
 * Pigeon Post, wired to this house's own imagination and painter.
 *
 * This is the only file in the kit that knows how a particular house thinks up
 * text and makes pictures. A different house replaces `dream` and `paint` with
 * its own and leaves pigeon-post.ts alone.
 *
 * Nothing from another house passes through here: `dream` is told only about
 * this loft's own birds, and `paint` only ever paints a bird this house adopted.
 */
import { readFile } from 'node:fs/promises';
import type Database from 'better-sqlite3';
import { getConfig, setConfig } from './db.js';
import { MAX_PORTRAIT_BYTES, createPigeonPost, type DreamtStray, type PigeonOptions, type Portrait } from './pigeon-post.js';

const STYLE_KEY = 'pigeon_post.style_id';

export function strayPrompt(count: number, known: string[]): string {
  return `Invent ${count} stray pigeons sitting on a rooftop at dusk, waiting to be adopted. Each must be one of a kind: a real pigeon in shape, but its colouring, markings and bearing can be as strange and lovely as you like. Make the ${count} clearly different from each other.
Return only JSON: {"strays":[{"look":"what a painter needs to paint it: colours, markings, build, expression, in one or two sentences, at most 200 characters","quirks":["one odd physical detail, at most 60 characters","one habit or opinion it holds, at most 60 characters"]}]}.
Quirks are short, funny and specific. No names. No people. No text or symbols on the bird.${known.length ? `\nThis loft already has these birds, so make nothing like them:\n- ${known.join('\n- ')}` : ''}`;
}

export function portraitPrompt(bird: { look: string; quirks: [string, string] }): string {
  return `A portrait of one pigeon. ${bird.look} Character: ${bird.quirks.join(' ')} The whole bird is visible and centred, perched, facing slightly sideways, with a simple soft background. One bird only. No text, no letters, no border, no frame.`;
}

export function parseStrays(text: string, count: number): DreamtStray[] {
  const json = JSON.parse(text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
  if (!Array.isArray(json?.strays) || json.strays.length < count) throw new Error('The model did not return enough strays.');
  return json.strays.slice(0, count).map((s: any) => ({ look: String(s?.look ?? ''), quirks: [String(s?.quirks?.[0] ?? ''), String(s?.quirks?.[1] ?? '')] as [string, string] }));
}

/** Shrinks a painted image until it fits on a pigeon. */
export async function shrinkPortrait(input: Buffer): Promise<Portrait> {
  const sharp = (await import('sharp')).default;
  for (const [edge, quality] of [[512, 82], [448, 76], [384, 70], [320, 62]] as const) {
    const bytes = await sharp(input).rotate().resize(edge, edge, { fit: 'cover', position: 'attention' }).webp({ quality }).toBuffer();
    if (bytes.length <= MAX_PORTRAIT_BYTES) return { type: 'image/webp', bytes };
  }
  throw new Error('The portrait would not shrink small enough.');
}

export const pigeonStyleId = () => getConfig(STYLE_KEY) || '';
export function setPigeonStyleId(id: string): void { setConfig(STYLE_KEY, id); }

export function houseImagination(db: Database.Database): Pick<PigeonOptions, 'dream' | 'paint'> {
  return {
    async dream(count, known) {
      const { recentCompanionChat, runNativeDraft } = await import('./boss-companion.js');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 120_000);
      try { return parseStrays(await runNativeDraft(recentCompanionChat(db), strayPrompt(count, known), controller.signal), count); }
      finally { clearTimeout(timer); controller.abort(); }
    },
    async paint(bird) {
      const { generateImage } = await import('./image-gen.js');
      const styleId = pigeonStyleId();
      const made = await generateImage({ prompt: portraitPrompt(bird), size: 'square', ...(styleId ? { styleId } : {}) });
      return shrinkPortrait(await readFile(made.path));
    },
  };
}

export function createHousePigeonPost(db: Database.Database) {
  return createPigeonPost(db, houseImagination(db));
}
