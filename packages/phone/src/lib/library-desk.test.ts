import test from 'node:test';
import assert from 'node:assert/strict';
import { bookMeter, currentRead, lastReadLabel } from './library-desk';

const book = (id: number, updatedAt: string | null, extra: object = {}) => ({ id, chapterCount: 100, progress: updatedAt ? { chapter: 10, fraction: 0, updatedAt } : null, ...extra });

test('the current read is the most recently touched book on Reading', () => {
  const a = book(1, '2026-11-01T00:00:00Z');
  const b = book(2, '2026-11-29T00:00:00Z');
  assert.equal(currentRead([a, b])!.id, 2);
  assert.equal(currentRead([a, book(3, null)])!.id, 1);
  assert.equal(currentRead([book(4, '2026-12-01T00:00:00Z', { shelf: 'finished' }), a])!.id, 1);
  assert.equal(currentRead([book(5, '2026-12-01T00:00:00Z', { source: 'kindle' })]), null);
  assert.equal(currentRead([]), null);
  assert.equal(currentRead(null), null);
});

test('the book meter follows chapters and never lies at the ends', () => {
  assert.equal(bookMeter({ id: 1, chapterCount: 686, progress: { chapter: 18, fraction: 0.14, updatedAt: '' } }), 1);
  assert.equal(bookMeter({ id: 1, chapterCount: 30, progress: { chapter: 15, fraction: 0, updatedAt: '' } }), 6);
  assert.equal(bookMeter({ id: 1, chapterCount: 30, progress: { chapter: 0, fraction: 0, updatedAt: '' } }), 0);
  assert.equal(bookMeter({ id: 1, chapterCount: 30, progress: null }), 0);
  assert.equal(bookMeter({ id: 1, chapterCount: 0, progress: { chapter: 3, fraction: 0, updatedAt: '' } }), 0);
});

test('last-read labels are short and survive bad stamps', () => {
  assert.equal(lastReadLabel('2026-11-28T20:00:00Z', 'en-US'), 'Nov 28');
  assert.equal(lastReadLabel('nonsense'), '');
  assert.equal(lastReadLabel(null), '');
});
