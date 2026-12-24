import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, lstatSync, renameSync, rmSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import sharp from 'sharp';
import { getBytelightConfig } from '../config.js';

// The Workbench: pieces the operator sets down for the companions to build
// with (door paintings, fonts, sounds). The whole point is that the bytes are
// kept exactly as they arrived: nothing here resizes or re-encodes.

export type WorkbenchKind = 'picture' | 'font' | 'sound' | 'file';
export interface WorkbenchPickup { by: string; at: string }
export interface WorkbenchPiece {
  id: string; name: string; kind: WorkbenchKind; mime: string; bytes: number;
  width?: number; height?: number; note: string; createdAt: string;
  url: string; pickedUp?: WorkbenchPickup;
}
export interface WorkbenchLimits { maxBytes: number; maxPixels: number; maxPieces: number; quotaBytes: number }
export const DEFAULT_WORKBENCH_LIMITS: WorkbenchLimits = {
  maxBytes: 25 * 1024 * 1024, maxPixels: 40_000_000, maxPieces: 200, quotaBytes: 600 * 1024 * 1024,
};
export const WORKBENCH_NOTE_MAX = 140;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const PICTURES: Record<string, { mime: string; exts: string[] }> = {
  png: { mime: 'image/png', exts: ['.png'] },
  jpeg: { mime: 'image/jpeg', exts: ['.jpg', '.jpeg'] },
  webp: { mime: 'image/webp', exts: ['.webp'] },
  gif: { mime: 'image/gif', exts: ['.gif'] },
};
// Everything that is not a decodable picture is taken by its extension and is
// only ever handed back as a download, never rendered as a page.
const OTHERS: Record<string, { mime: string; kind: WorkbenchKind }> = {
  '.woff2': { mime: 'font/woff2', kind: 'font' }, '.woff': { mime: 'font/woff', kind: 'font' },
  '.ttf': { mime: 'font/ttf', kind: 'font' }, '.otf': { mime: 'font/otf', kind: 'font' },
  '.mp3': { mime: 'audio/mpeg', kind: 'sound' }, '.wav': { mime: 'audio/wav', kind: 'sound' },
  '.m4a': { mime: 'audio/mp4', kind: 'sound' }, '.ogg': { mime: 'audio/ogg', kind: 'sound' },
  '.svg': { mime: 'application/octet-stream', kind: 'file' }, '.pdf': { mime: 'application/pdf', kind: 'file' },
  '.zip': { mime: 'application/zip', kind: 'file' }, '.psd': { mime: 'application/octet-stream', kind: 'file' },
  '.txt': { mime: 'text/plain; charset=utf-8', kind: 'file' }, '.md': { mime: 'text/plain; charset=utf-8', kind: 'file' },
  '.json': { mime: 'application/json', kind: 'file' }, '.csv': { mime: 'text/plain; charset=utf-8', kind: 'file' },
  '.mp4': { mime: 'video/mp4', kind: 'file' }, '.mov': { mime: 'video/quicktime', kind: 'file' },
  '.heic': { mime: 'image/heic', kind: 'file' }, '.heif': { mime: 'image/heif', kind: 'file' },
};
export class WorkbenchError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
export function defaultWorkbenchDir(): string {
  return join(process.env.DATA_DIR ? resolve(process.env.DATA_DIR) : dirname(getBytelightConfig().server.db_path), 'workbench');
}
function safeName(value: string): string {
  value = value.trim();
  if (!value || value.length > 160 || /[\x00-\x1f\x7f/\\]/.test(value) || value.startsWith('.')) {
    throw new WorkbenchError('That filename has something odd in it. Rename the file and try again.');
  }
  return value;
}
export function cleanWorkbenchNote(value: unknown): string {
  if (typeof value !== 'string') throw new WorkbenchError('A note is plain words.');
  const note = value.replace(/[\x00-\x1f\x7f]+/g, ' ').trim();
  if (note.length > WORKBENCH_NOTE_MAX) throw new WorkbenchError(`The tape holds ${WORKBENCH_NOTE_MAX} letters.`);
  return note;
}
const megabytes = (bytes: number) => `${Math.round(bytes / (1024 * 1024))} MB`;

/** One directory per piece: the untouched bytes plus metadata.json. A piece is
 * published by rename; its note and pickup stamp are rewritten atomically. */
export class WorkbenchStore {
  readonly directory: string;
  readonly limits: WorkbenchLimits;
  constructor(directory = defaultWorkbenchDir(), limits: Partial<WorkbenchLimits> = {}) {
    this.directory = resolve(directory);
    this.limits = { ...DEFAULT_WORKBENCH_LIMITS, ...limits };
    for (const value of Object.values(this.limits)) if (!Number.isSafeInteger(value) || value < 1) throw new Error('Invalid workbench limits');
  }
  private ensure(): void {
    if (!existsSync(this.directory)) mkdirSync(this.directory, { recursive: true, mode: 0o700 });
    const stat = lstatSync(this.directory);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Invalid workbench directory');
  }
  get(id: string): { piece: WorkbenchPiece; path: string } | null {
    if (!UUID.test(id)) return null;
    const dir = join(this.directory, id);
    try {
      const dirStat = lstatSync(dir);
      if (!dirStat.isDirectory() || dirStat.isSymbolicLink()) return null;
      const metadata = join(dir, 'metadata.json');
      if (lstatSync(metadata).isSymbolicLink() || lstatSync(metadata).size > 8192) return null;
      const piece = JSON.parse(readFileSync(metadata, 'utf8')) as WorkbenchPiece;
      if (piece.id !== id || piece.url !== `/api/workbench/${id}/file` || !Number.isSafeInteger(piece.bytes) || piece.bytes < 1) return null;
      const name = safeName(piece.name);
      const path = join(dir, `piece${extname(name).toLowerCase()}`), stat = lstatSync(path);
      if (!stat.isFile() || stat.isSymbolicLink() || stat.size !== piece.bytes) return null;
      return { piece, path };
    } catch { return null; }
  }
  list(): WorkbenchPiece[] {
    this.ensure();
    return readdirSync(this.directory).filter(id => UUID.test(id)).map(id => this.get(id)?.piece).filter((p): p is WorkbenchPiece => !!p)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async save(data: Buffer, rawName: string, rawNote: unknown = ''): Promise<WorkbenchPiece> {
    const name = safeName(rawName), note = cleanWorkbenchNote(rawNote ?? ''), ext = extname(name).toLowerCase();
    if (!data.length) throw new WorkbenchError('That file arrived empty. Nothing was saved.');
    if (data.length > this.limits.maxBytes) throw new WorkbenchError(`That one is ${megabytes(data.length)} and the bench holds ${megabytes(this.limits.maxBytes)}. Nothing was saved. Try a smaller export.`, 413);
    let kind: WorkbenchKind, mime: string, width: number | undefined, height: number | undefined;
    const pictureByName = Object.values(PICTURES).find(f => f.exts.includes(ext));
    if (pictureByName) {
      try {
        // Read the header only. The stored bytes stay exactly as they arrived.
        const info = await sharp(data, { animated: true, limitInputPixels: this.limits.maxPixels }).metadata();
        const format = info.format ? PICTURES[info.format] : undefined;
        if (!format || !format.exts.includes(ext) || !info.width || !info.height) throw new Error('format');
        const frameHeight = info.pageHeight ?? info.height;
        if (info.width * frameHeight > this.limits.maxPixels) throw new Error('pixels');
        kind = 'picture'; mime = format.mime; width = info.width; height = frameHeight;
      } catch { throw new WorkbenchError('That picture would not open. Use a PNG, JPEG, WebP or GIF whose name matches what it is.'); }
    } else {
      const other = OTHERS[ext];
      if (!other) throw new WorkbenchError(`The bench does not take ${ext || 'files without an ending'} yet. Tell us and we will add it.`);
      kind = other.kind; mime = other.mime;
    }
    const existing = this.list();
    if (existing.length >= this.limits.maxPieces || existing.reduce((n, p) => n + p.bytes, 0) + data.length > this.limits.quotaBytes) {
      throw new WorkbenchError('The bench is full. Toss a few pieces to make room.', 413);
    }
    const id = randomUUID(), temporary = join(this.directory, `.landing-${id}`);
    const piece: WorkbenchPiece = { id, name, kind, mime, bytes: data.length, ...(width && height ? { width, height } : {}), note, createdAt: new Date().toISOString(), url: `/api/workbench/${id}/file` };
    mkdirSync(temporary, { mode: 0o700 });
    try {
      writeFileSync(join(temporary, `piece${ext}`), data, { mode: 0o600, flag: 'wx' });
      writeFileSync(join(temporary, 'metadata.json'), JSON.stringify(piece), { mode: 0o600, flag: 'wx' });
      renameSync(temporary, join(this.directory, id));
    } catch (error) { rmSync(temporary, { recursive: true, force: true }); throw error; }
    return piece;
  }
  /** A small copy for the pegboard only, made once and kept beside the piece.
   * The piece itself is never touched. */
  async thumb(id: string): Promise<string | null> {
    const found = this.get(id);
    if (!found || found.piece.kind !== 'picture') return null;
    const path = join(this.directory, id, 'thumb.webp');
    if (existsSync(path)) return path;
    const temporary = join(this.directory, id, `.thumb-${randomUUID()}`);
    try {
      await sharp(found.path, { limitInputPixels: this.limits.maxPixels }).rotate().resize({ width: 480, height: 480, fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toFile(temporary);
      renameSync(temporary, path);
    } catch (error) { rmSync(temporary, { force: true }); throw error; }
    return path;
  }
  private rewrite(piece: WorkbenchPiece): WorkbenchPiece {
    const dir = join(this.directory, piece.id), temporary = join(dir, `.metadata-${randomUUID()}`);
    writeFileSync(temporary, JSON.stringify(piece), { mode: 0o600, flag: 'wx' });
    renameSync(temporary, join(dir, 'metadata.json'));
    return piece;
  }
  setNote(id: string, rawNote: unknown): WorkbenchPiece | null {
    const found = this.get(id);
    if (!found) return null;
    return this.rewrite({ ...found.piece, note: cleanWorkbenchNote(rawNote) });
  }
  /** A companion opened the file. Only the first pickup is stamped. */
  pickUp(id: string, by: string): { piece: WorkbenchPiece; path: string } | null {
    const found = this.get(id);
    if (!found) return null;
    if (!/^[a-z][a-z0-9-]{0,39}$/.test(by)) throw new WorkbenchError('Say who is picking it up.');
    if (found.piece.pickedUp) return found;
    return { piece: this.rewrite({ ...found.piece, pickedUp: { by, at: new Date().toISOString() } }), path: found.path };
  }
  remove(id: string): boolean {
    if (!this.get(id)) return false;
    const temporary = join(this.directory, `.tossing-${id}-${randomUUID()}`);
    renameSync(join(this.directory, id), temporary);
    rmSync(temporary, { recursive: true });
    return true;
  }
}
