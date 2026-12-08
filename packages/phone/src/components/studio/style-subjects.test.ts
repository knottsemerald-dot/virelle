import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { wordsFirst } from './my-styles';

const drawers = [{ slug: 'user', description: 'Rosy hair.' }, { slug: 'companion-a', description: '' }, { slug: 'companion-b', description: 'A mallard.' }];

test('a written-subjects style starts the picked people who have words as words, and leaves the rest alone', () => {
  assert.deepEqual(wordsFirst({ subjects: 'written' }, ['user', 'companion-a', 'companion-b'], [], drawers), ['user', 'companion-b']);
  assert.deepEqual(wordsFirst({ subjects: 'written' }, ['user'], ['user'], drawers), []);
  assert.deepEqual(wordsFirst({ subjects: 'written' }, ['ghost'], [], drawers), []);
});

test('a photos style, or no style, moves nobody', () => {
  assert.deepEqual(wordsFirst({ subjects: 'photos' }, ['user'], [], drawers), []);
  assert.deepEqual(wordsFirst({}, ['user'], [], drawers), []);
  assert.deepEqual(wordsFirst(undefined, ['user'], [], drawers), []);
});

test('the style editor offers both choices and sends the choice on create and on save', () => {
  const src = readFileSync(new URL('./MyStylesPanel.tsx', import.meta.url), 'utf8');
  assert.equal((src.match(/\(\['photos', 'written'\] as const\)/g) || []).length, 2, 'one chooser per look');
  assert.equal((src.match(/subjects: draft\.subjects \?\? 'photos'/g) || []).length, 2, 'POST and PATCH');
});
