import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PostDesk } from './PostDesk';

const edition = {
  id: 'e1', editionDate: '2026-12-08', editionType: 'morning', editionNumber: 1, publishedAt: '', worldLine: 'Lantern Harbor',
  lead: { headline: 'SHIP VANISHES', deck: 'A deck.', byline: 'Pip', body: 'It took five words.', pullQuote: 'I looked.', imageUrl: '/e.png', imageAlt: '', imageCaption: 'A caption' },
  briefs: [{ label: 'EXCLUSIVE', headline: 'One' }, { label: 'LETTERS TO THE EDITOR', headline: 'Two' }, { label: 'CLASSIFIEDS', headline: 'Three' }],
  beyond: [], primaryColumn: { title: 'Flash', body: 'Ink.' }, secondaryColumn: { title: 'Ask', body: 'NO.', redaction: 'Cut.' },
  useful: [{ label: 'TONIGHT', value: 'New moon', appId: 'adventure' }], footer: 'If it did not sell, it did not happen.',
} as never;

const draw = (extra = {}) => renderToStaticMarkup(React.createElement(PostDesk, {
  edition, date: 'Tuesday, December 8', outside: [{ label: 'BOOKS', headline: 'Out', sourceUrl: 'https://example.com', sourceName: 'Example' }],
  gossip: [{ label: 'THE SHIP', headline: 'Who slept there?' }],
  companions: [{ slug: 'companion-a', name: 'Ivy', avatar: '/ivy.png', color: null }, { slug: 'companion-b', name: 'Rook', avatar: null, color: '#123456' }],
  loading: false, notice: null, canOlder: true, canNewer: false, onOlder() {}, onNewer() {}, onRefresh() {}, onClose() {}, onOpenAppId() {}, ...extra,
}));

test('every section of the paper is drawn, inside its window', () => {
  const html = draw();
  for (const piece of ['virelle_post.pdf', 'front_page.news', 'around_the_house/', 'beyond_the_veil/', 'powder_room.mirror', 'first_desk.col', 'second_desk.col', 'editors_note.txt', 'EDITORS INTERVENED', '— Ivy', 'Example ▸', 'SHIP VANISHES']) {
    assert.ok(html.includes(piece), `missing ${piece}`);
  }
});

test('letters, classifieds and corrections look like what they are', () => {
  const html = draw();
  assert.match(html, /dk-vp-clip dk-vp-letter/);
  assert.match(html, /dk-vp-clip dk-vp-classy/);
});

test('our faces, never the emoji; newer is off on the newest edition', () => {
  const html = draw();
  assert.match(html, /<img class="dk-vp-face" src="\/ivy\.png"/);
  assert.match(html, /class="dk-vp-face"[^>]*>R</);
  assert.doesNotMatch(html, /🦇|🦆|💋/);
  assert.match(html, /disabled=""[^>]*aria-label="Newer edition"|aria-label="Newer edition"[^>]*disabled=""/);
});
