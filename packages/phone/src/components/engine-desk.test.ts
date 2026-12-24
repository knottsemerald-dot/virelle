// engine.exe: who-stickers and the grouped model drawer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { groupModels, stickerInitials } from './EngineDesk';

test('who-stickers use initials', () => {
  assert.equal(stickerInitials('Ivy & Rook'), 'I&R');
  assert.equal(stickerInitials('Rook'), 'R');
});

test('the drawer puts starred first, then groups by family in order', () => {
  const m = (name: string, fav = false) => ({ key: name, id: name, name, fav, current: false });
  const g = groupModels([m('Fable 5.2'), m('Opus 5.5', true), m('Opus 5'), m('Fable 5.1')]);
  assert.deepEqual(g.map((x) => x.name), ['starred', 'fable', 'opus']);
  assert.deepEqual(g[1].rows.map((r) => r.name), ['Fable 5.2', 'Fable 5.1']);
  assert.deepEqual(g[0].rows.map((r) => r.name), ['Opus 5.5']);
});
