import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, lstatSync, renameSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { getBytelightConfig } from '../config.js';

// The Workboard: the plans side of the Workbench. Ideas pinned to a cork board
// in three strips (someday, next up, on the bench now) plus a shelf of what got
// built. Her rule for it: no due dates, no counters, no streaks. Nothing on this
// board can be late, so nothing in here records lateness.
//
// One small JSON file, read fresh for every call and rewritten by rename, so the
// companions' command line (tools/sc.mjs `board`) can pin to the same file.

export type WorkboardWhere = 'someday' | 'next' | 'bench' | 'built';
export interface WorkboardScribble { by: string; text: string; at: string }
export interface WorkboardNote {
  id: string; text: string; detail: string; where: WorkboardWhere;
  /** 'owner', or the slug of the companion who pinned it. */
  by: string; createdAt: string; builtAt?: string; scribble?: WorkboardScribble;
}
export const WORKBOARD_LIMITS = { textMax: 140, detailMax: 280, scribbleMax: 140, maxNotes: 300, maxAtOnce: 20 } as const;
export const WORKBOARD_WHERE: readonly WorkboardWhere[] = ['someday', 'next', 'bench', 'built'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const SLUG = /^[a-z][a-z0-9-]{0,39}$/;

export class WorkboardError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
export function defaultWorkboardFile(): string {
  return join(process.env.DATA_DIR ? resolve(process.env.DATA_DIR) : dirname(getBytelightConfig().server.db_path), 'workboard', 'board.json');
}
function words(value: unknown, max: number, what: string): string {
  if (typeof value !== 'string') throw new WorkboardError(`${what} is plain words.`);
  const text = value.replace(/[\x00-\x1f\x7f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (text.length > max) throw new WorkboardError(`${what} holds ${max} letters. Trim it a little.`);
  return text;
}
function isNote(value: unknown): value is WorkboardNote {
  const n = value as WorkboardNote;
  return !!n && typeof n === 'object' && typeof n.id === 'string' && UUID.test(n.id) && typeof n.text === 'string' && !!n.text
    && typeof n.detail === 'string' && WORKBOARD_WHERE.includes(n.where) && typeof n.by === 'string' && typeof n.createdAt === 'string';
}
/** Several lines pinned at once become several notes: a whole head emptied in one go. */
export function splitIdeas(value: unknown): string[] {
  if (typeof value !== 'string') throw new WorkboardError('An idea is plain words.');
  const lines = value.split(/\r?\n/).map(line => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '')).map(line => words(line, WORKBOARD_LIMITS.textMax, 'A note')).filter(Boolean);
  if (!lines.length) throw new WorkboardError('Write the idea first.');
  if (lines.length > WORKBOARD_LIMITS.maxAtOnce) throw new WorkboardError(`That is ${lines.length} ideas at once and the pin tin holds ${WORKBOARD_LIMITS.maxAtOnce}. Pin them in two goes.`);
  return lines;
}

export class WorkboardStore {
  readonly file: string;
  constructor(file = defaultWorkboardFile()) { this.file = resolve(file); }
  list(): WorkboardNote[] {
    if (!existsSync(this.file)) return [];
    const stat = lstatSync(this.file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 2_000_000) throw new Error('Invalid workboard file');
    const parsed = JSON.parse(readFileSync(this.file, 'utf8')) as { notes?: unknown };
    return Array.isArray(parsed?.notes) ? parsed.notes.filter(isNote) : [];
  }
  private write(notes: WorkboardNote[]): void {
    const dir = dirname(this.file);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true, mode: 0o700 });
    const temporary = join(dir, `.board-${randomUUID()}`);
    writeFileSync(temporary, JSON.stringify({ notes }, null, 1), { mode: 0o600, flag: 'wx' });
    renameSync(temporary, this.file);
  }
  /** New notes land in the someday pile unless told otherwise: nothing is a promise until it is moved. */
  pin(rawText: unknown, by: string, options: { where?: unknown; detail?: unknown } = {}): WorkboardNote[] {
    if (by !== 'owner' && !SLUG.test(by)) throw new WorkboardError('Say who is pinning it.');
    const lines = splitIdeas(rawText);
    const where = options.where === undefined ? 'someday' : options.where;
    if (!WORKBOARD_WHERE.includes(where as WorkboardWhere)) throw new WorkboardError('That is not a strip on the board.');
    const detail = options.detail === undefined ? '' : words(options.detail, WORKBOARD_LIMITS.detailMax, 'The longer note');
    const notes = this.list();
    if (notes.length + lines.length > WORKBOARD_LIMITS.maxNotes) throw new WorkboardError('The board is full. Take a few notes down to make room.', 413);
    const at = new Date().toISOString();
    const pinned = lines.map((text): WorkboardNote => ({ id: randomUUID(), text, detail: lines.length === 1 ? detail : '', where: where as WorkboardWhere, by, createdAt: at, ...(where === 'built' ? { builtAt: at } : {}) }));
    this.write([...notes, ...pinned]);
    return pinned;
  }
  private change(id: string, edit: (note: WorkboardNote) => WorkboardNote): WorkboardNote | null {
    if (!UUID.test(id)) return null;
    const notes = this.list(), index = notes.findIndex(n => n.id === id);
    if (index < 0) return null;
    notes[index] = edit(notes[index]);
    this.write(notes);
    return notes[index];
  }
  edit(id: string, patch: { text?: unknown; detail?: unknown; where?: unknown }): WorkboardNote | null {
    // Check everything before touching the file, so a bad field changes nothing.
    const text = patch.text === undefined ? undefined : words(patch.text, WORKBOARD_LIMITS.textMax, 'A note');
    if (text === '') throw new WorkboardError('A note needs at least a word on it.');
    const detail = patch.detail === undefined ? undefined : words(patch.detail, WORKBOARD_LIMITS.detailMax, 'The longer note');
    if (patch.where !== undefined && !WORKBOARD_WHERE.includes(patch.where as WorkboardWhere)) throw new WorkboardError('That is not a strip on the board.');
    const where = patch.where as WorkboardWhere | undefined;
    return this.change(id, note => {
      const next: WorkboardNote = { ...note, ...(text !== undefined ? { text } : {}), ...(detail !== undefined ? { detail } : {}) };
      if (where && where !== note.where) {
        next.where = where;
        if (where === 'built') next.builtAt = new Date().toISOString(); else delete next.builtAt;
      }
      return next;
    });
  }
  /** One line from a companion under a note. An empty line rubs it out. */
  scribble(id: string, by: string, rawText: unknown): WorkboardNote | null {
    if (!SLUG.test(by)) throw new WorkboardError('Say who is scribbling.');
    const text = words(rawText, WORKBOARD_LIMITS.scribbleMax, 'A scribble');
    return this.change(id, note => {
      const next = { ...note };
      if (text) next.scribble = { by, text, at: new Date().toISOString() }; else delete next.scribble;
      return next;
    });
  }
  remove(id: string): boolean {
    if (!UUID.test(id)) return false;
    const notes = this.list(), kept = notes.filter(n => n.id !== id);
    if (kept.length === notes.length) return false;
    this.write(kept);
    return true;
  }
}
