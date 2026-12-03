import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('TypeCard.tsx', import.meta.url), 'utf8');

test('font editor has no packaged pairings', () => {
  assert.doesNotMatch(source, /TYPE_PAIRINGS|title="Pairings"|Start from a pairing/);
});

test('font editor exposes app-wide title, header and body colors', () => {
  assert.match(source, /Title color/);
  assert.match(source, /Header color/);
  assert.match(source, /Body color/);
  assert.match(source, /typography:\{[\s\S]*\[role\]:\{[\s\S]*color/);
  assert.match(source, /aria-label=\{`Reset \$\{label\.toLowerCase\(\)\}`\}/);
});
