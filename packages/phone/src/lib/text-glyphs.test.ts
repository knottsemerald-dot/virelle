// Arrows and play marks that iPhones draw as glossy emoji unless told otherwise
//. In interface text they must
// carry U+FE0E, the "draw me as text" mark, so they stay ink.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const RISKY = /[↔-↙↩↪▶◀▪▫◻-◾](?!︎|️)/;
const SKIP = new Set(['emoji.ts', 'emoji-words.ts']);

function* files(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* files(p);
    else if (/\.(tsx?|css)$/.test(name) && !name.includes('.test.') && !SKIP.has(name)) yield p;
  }
}

test('no interface glyph an iPhone would draw as a glossy emoji', () => {
  const bad: string[] = [];
  for (const f of files(ROOT)) {
    readFileSync(f, 'utf8').split('\n').forEach((line, i) => { if (RISKY.test(line)) bad.push(`${f.slice(ROOT.length)}:${i + 1}`); });
  }
  assert.deepEqual(bad, [], `add \\uFE0E after these: ${bad.join(', ')}`);
});
