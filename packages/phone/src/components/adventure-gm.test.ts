import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GmSheet, type GmPage, type GmSheetProps } from './AdventureGm';

const noop = () => {};
const page: GmPage = { craft: '## Who you are\nInvisible but opinionated.', edited: false, notebook: [
  { name: 'Sister Icicle', kind: 'person', note: 'Sells hot cocoa and secrets.', updatedAt: '2026-12-09T02:00:00Z' },
  { name: 'The Bell', kind: 'thread', note: 'Rings when someone lies.', updatedAt: '2026-12-09T01:00:00Z' },
] };
const draw = (over: Partial<GmSheetProps>) => renderToStaticMarkup(React.createElement(GmSheet, { page, tab: 'notebook', draft: page.craft, saving: false, error: null, onTab: noop, onDraft: noop, onSave: noop, onReset: noop, onStrike: noop, onClose: noop, ...over }));

test('the notebook shows what the world remembers, each line crossable', () => {
  const html = draw({});
  assert.match(html, /gm_notebook\.txt/);
  assert.match(html, /Sister Icicle/);
  assert.equal((html.match(/aria-label="Cross out /g) || []).length, 2);
});

test('an empty notebook says what it is for', () => {
  assert.match(draw({ page: { ...page, notebook: [] } }), /He writes in it himself/);
});

test('his rules: editable, save only when changed, put back only when edited', () => {
  const html = draw({ tab: 'rules' });
  assert.match(html, /gm_rules\.cfg/);
  assert.match(html, /<textarea[^>]*aria-label="His rules"/);
  assert.match(html, /<button[^>]*disabled=""[^>]*>put back the draft/);
  assert.match(html, /<button[^>]*disabled=""[^>]*>SAVE ▸/);
  const changed = draw({ tab: 'rules', draft: 'Be meaner.', page: { ...page, edited: true } });
  assert.doesNotMatch(changed, /disabled=""[^>]*>SAVE/);
  assert.doesNotMatch(changed, /disabled=""[^>]*>put back/);
  assert.match(changed, /You have edited this/);
});
