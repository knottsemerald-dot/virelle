import crypto from 'crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs';
import { join } from 'path';
import { highlightsSoFar, libraryDir, readAlong, readShelf, LibraryError } from './library.js';

export interface FavoriteQuote {
  id: string;
  bookId: number;
  bookTitle: string;
  authors: string[];
  chapter: number | null;
  chapterTitle: string | null;
  quote: string;
  note: string;
  by: string;
  createdAt: string;
}

const FILE = 'favorite-quotes.json';
const fold = (value: string) => value.normalize('NFKC').replace(/\s+/g, ' ').trim().toLocaleLowerCase();

function pathOf(root: string): string { return join(root, FILE); }

export function listFavoriteQuotes(root = libraryDir()): FavoriteQuote[] {
  const path = pathOf(root);
  if (!existsSync(path)) return [];
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8'));
    return Array.isArray(parsed) ? parsed as FavoriteQuote[] : [];
  } catch { return []; }
}

function write(list: FavoriteQuote[], root: string): void {
  mkdirSync(root, { recursive: true });
  const path = pathOf(root);
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, JSON.stringify(list));
  renameSync(tmp, path);
}

export function addFavoriteQuote(input: {
  bookId: unknown; chapter?: unknown; quote: unknown; note?: unknown; by: unknown;
}, root = libraryDir()): FavoriteQuote {
  const bookId = Number(input.bookId);
  const shelf = readShelf(root);
  const shelfBook = shelf.find((book) => book.id === bookId);
  if (!shelfBook) throw new LibraryError('That book is not on the shelf.');
  const requested = typeof input.quote === 'string' ? input.quote.trim() : '';
  if (requested.length < 3) throw new LibraryError('Choose at least a few words for the quote wall.');
  const by = typeof input.by === 'string' ? input.by.trim() : '';
  if (by !== 'owner' && !/^[a-z0-9_-]{1,32}$/.test(by)) throw new LibraryError('Choose who loved this line.');

  let chapter: number | null = null;
  let chapterTitle: string | null = null;
  let quote = '';
  if (shelfBook.source === 'kindle') {
    const found = highlightsSoFar(bookId, root).highlights.find((item) => fold(item.quote) === fold(requested));
    if (!found) throw new LibraryError('That line is not in the Kindle highlights you imported.');
    quote = found.quote;
    chapter = found.chapter;
    chapterTitle = found.chapterTitle;
  } else {
    const n = Number(input.chapter);
    if (!Number.isInteger(n) || n < 0) throw new LibraryError('Choose the chapter this line came from.');
    const reached = readAlong(bookId, n, root);
    const page = fold(reached.paragraphs.join('\n\n'));
    if (!page.includes(fold(requested))) throw new LibraryError('Those exact words are not on a page you have reached.');
    quote = requested.replace(/\s+/g, ' ').trim();
    chapter = reached.chapter;
    chapterTitle = reached.chapterTitle;
  }

  const list = listFavoriteQuotes(root);
  const duplicate = list.find((item) => item.bookId === bookId && item.by === by && fold(item.quote) === fold(quote));
  if (duplicate) return duplicate;
  const favorite: FavoriteQuote = {
    id: crypto.randomUUID(), bookId, bookTitle: shelfBook.title, authors: shelfBook.authors,
    chapter, chapterTitle, quote,
    note: typeof input.note === 'string' ? input.note.trim().slice(0, 1000) : '',
    by, createdAt: new Date().toISOString(),
  };
  write([...list, favorite], root);
  return favorite;
}

export function removeFavoriteQuote(id: string, root = libraryDir()): boolean {
  const list = listFavoriteQuotes(root);
  const next = list.filter((item) => item.id !== id);
  if (next.length === list.length) return false;
  write(next, root);
  return true;
}
