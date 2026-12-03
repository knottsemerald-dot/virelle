import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
const home = readFileSync(new URL('./HomeScreen.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('./VirellePostHome.css', import.meta.url), 'utf8');

describe('global snow atmosphere', () => {
  it('is mounted once above every authenticated screen instead of inside Home', () => {
    assert.match(app, /className="global-snow"/);
    assert.doesNotMatch(home, /home-snow|global-snow/);
    assert.match(css, /\.global-snow\{position:fixed/);
    assert.match(css, /pointer-events:none/);
    assert.match(css, /prefers-reduced-motion:reduce/);
  });
});
