import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const panel = readFileSync(new URL('../components/studio/SpellbookPanel.tsx', import.meta.url), 'utf8');
const looks = readFileSync(new URL('../components/studio/spellbook/SpellbookLooks.tsx', import.meta.url), 'utf8');
const vaults = readFileSync(new URL('../components/studio/spellbook/SpellbookVaults.tsx', import.meta.url), 'utf8');

test('Spellbook has complete desktop wall, spell, cast, looks and vault states', () => {
  for (const marker of ['spellbook/', 'render_queue.txt', 'dk-spgrid', 'dk-spdark', 'prompt.txt', 'cast.cfg', 'what_came_back.png']) {
    assert.match(panel, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.match(looks, /dk-splooks/);
  assert.match(vaults, /dk-spvaults/);
});
