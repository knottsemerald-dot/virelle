import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { addFavoriteQuote, listFavoriteQuotes, removeFavoriteQuote } from './library-favorite-quotes.js';
import { saveBook, setProgress } from './library.js';

test('favorite quotes are attributed, deduplicated and limited to reached text', () => {
  const root = mkdtempSync(join(tmpdir(), 'favorite-quotes-'));
  try {
    saveBook({ id: 404, title: 'Moon Book', authors: ['A. Writer'], cover: null, source: 'upload', fetchedAt: new Date().toISOString(), chapters: [
      { title: 'One', text: 'The moon kept every secret.\n\nA second line.' },
      { title: 'Two', text: 'This remains ahead.' },
    ] }, root);
    setProgress(404, 0, 1, root);
    const first = addFavoriteQuote({ bookId: 404, chapter: 0, quote: 'The moon kept every secret.', by: 'companion-a', note: 'Mine.' }, root);
    const duplicate = addFavoriteQuote({ bookId: 404, chapter: 0, quote: '  the moon kept every secret. ', by: 'companion-a' }, root);
    assert.equal(first.id, duplicate.id);
    assert.equal(listFavoriteQuotes(root).length, 1);
    assert.throws(() => addFavoriteQuote({ bookId: 404, chapter: 1, quote: 'This remains ahead.', by: 'companion-b' }, root), /no reading ahead|reached/i);
    assert.equal(removeFavoriteQuote(first.id, root), true);
    assert.deepEqual(listFavoriteQuotes(root), []);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
