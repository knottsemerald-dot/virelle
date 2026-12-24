import { before, after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { Server } from 'node:http';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TarotStore } from '../services/tarot.js';
import { createTarotRoutes } from './tarot-routes.js';

const admittedOwner = () => ({ audience: 'owner' as const, thread: 'isolated-test', session: 'isolated-test' });
const directory = mkdtempSync(join(tmpdir(), 'tarot-routes-'));
const dir = join(directory, 'nested', 'tarot');
const store = new TarotStore(dir);
let server: Server, base: string;
before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api', createTarotRoutes({ ownerForRequest: admittedOwner, store }));
  server = await new Promise<Server>(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;
});
after(async () => { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); rmSync(directory, { recursive: true, force: true }); });
const send = (method: string, path: string, body?: unknown) => fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
const three = [{ card: 'major-17', reversed: false, place: '1' }, { card: 'cups-06', reversed: false, place: '2' }, { card: 'wands-13', reversed: true, place: '3' }];

describe('tarot API', () => {
  it('refuses anyone who is not the owner before touching storage', async () => {
    const app = express();
    app.use(express.json());
    app.use('/api', createTarotRoutes());
    const local = await new Promise<Server>(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    const url = `http://127.0.0.1:${(local.address() as { port: number }).port}/api/tarot`;
    try {
      for (const [method, suffix] of [['GET', ''], ['GET', '/art/back'], ['POST', '/pulls'], ['PATCH', '/pulls/x'], ['DELETE', '/pulls/x'], ['POST', '/spreads'], ['DELETE', '/spreads/x'], ['PATCH', '/settings']] as const) {
        assert.equal((await fetch(url + suffix, { method })).status, 403, `${method} ${suffix}`);
      }
    } finally { await new Promise<void>(resolve => local.close(() => resolve())); }
  });

  it('starts as an empty table with reversals off and no words for the cards', async () => {
    const body = await (await send('GET', '/tarot')).json();
    assert.deepEqual(body.pulls, []); assert.deepEqual(body.spreads, []);
    assert.deepEqual(body.settings, { reversals: false });
    assert.deepEqual(body.meanings, { cards: {}, columns: {}, author: '' });
    assert.deepEqual(body.painted, { cards: [], back: false });
  });

  it('keeps a pull exactly as it was laid, newest first, and lets her write on it and tear it out', async () => {
    const first = await (await send('POST', '/tarot/pulls', { spreadId: 'three', spreadName: 'three cards', question: '  what now  ', cards: three })).json();
    assert.equal(first.pull.question, 'what now');
    assert.deepEqual(first.pull.cards.map((c: { card: string }) => c.card), ['major-17', 'cups-06', 'wands-13']);
    assert.equal(first.pull.cards[2].reversed, true);
    const second = await (await send('POST', '/tarot/pulls', { spreadId: 'one', spreadName: 'one card', cards: [three[0]] })).json();
    const listed = await (await send('GET', '/tarot')).json();
    assert.deepEqual(listed.pulls.map((p: { id: string }) => p.id), [second.pull.id, first.pull.id]);
    const noted = await (await send('PATCH', `/tarot/pulls/${first.pull.id}`, { note: 'the queen is me' })).json();
    assert.equal(noted.pull.note, 'the queen is me');
    assert.equal((await send('DELETE', `/tarot/pulls/${second.pull.id}`)).status, 200);
    assert.equal((await send('DELETE', `/tarot/pulls/${second.pull.id}`)).status, 404);
    assert.equal((await (await send('GET', '/tarot')).json()).pulls.length, 1);
  });

  it('refuses a pull that could not have come from one deck, and changes nothing', async () => {
    const before = readFileSync(join(dir, 'table.json'), 'utf8');
    for (const cards of [[], [{ card: 'major-22', reversed: false, place: '' }], [{ card: 'cups-15', reversed: false, place: '' }], [three[0], three[0]], 'no']) {
      assert.equal((await send('POST', '/tarot/pulls', { spreadId: 'one', spreadName: 'one card', cards })).status, 400, JSON.stringify(cards));
    }
    assert.equal((await send('POST', '/tarot/pulls', { spreadName: 'x', cards: three })).status, 400);
    assert.equal(readFileSync(join(dir, 'table.json'), 'utf8'), before);
  });

  it('lets her add her own spread, refuses a twin or an empty one, and lets her take it out', async () => {
    const made = await (await send('POST', '/tarot/spreads', { name: 'New moon', places: ['what is leaving', 'what is arriving', ''] })).json();
    assert.deepEqual(made.spread.places, ['what is leaving', 'what is arriving', '']);
    assert.equal((await send('POST', '/tarot/spreads', { name: 'new MOON', places: ['a'] })).status, 400);
    assert.equal((await send('POST', '/tarot/spreads', { name: 'Empty', places: [] })).status, 400);
    assert.equal((await send('POST', '/tarot/spreads', { name: 'Huge', places: Array(11).fill('x') })).status, 400);
    assert.equal((await send('POST', '/tarot/spreads', { name: '', places: ['a'] })).status, 400);
    assert.equal((await (await send('GET', '/tarot')).json()).spreads.length, 1);
    // A kept pull may name her own spread by its id.
    assert.equal((await send('POST', '/tarot/pulls', { spreadId: made.spread.id, spreadName: 'New moon', cards: [three[1]] })).status, 201);
    assert.equal((await send('DELETE', `/tarot/spreads/${made.spread.id}`)).status, 200);
    assert.equal((await (await send('GET', '/tarot')).json()).spreads.length, 0);
  });

  it('turns reversals on and off and takes nothing else for an answer', async () => {
    assert.deepEqual((await (await send('PATCH', '/tarot/settings', { reversals: true })).json()).settings, { reversals: true });
    assert.equal((await send('PATCH', '/tarot/settings', { reversals: 'yes' })).status, 400);
    assert.equal((await (await send('GET', '/tarot')).json()).settings.reversals, true);
  });

  it('reads the meanings file beside her data, drops anything that is not a card, and survives a broken file', async () => {
    writeFileSync(join(dir, 'meanings.json'), JSON.stringify({
      author: 'Juniper', columns: { 3: 'Pleasure', 9: 'nope' },
      cards: { 'major-17': { source: 'book', book: 'Rebirth Line', gist: 'Rest in the light.', questions: ['a?', 'b?', 7] }, 'wands-13': { gist: 'mine' }, 'major-99': { gist: 'x' }, 'cups-01': { source: 'book' } },
    }));
    const { meanings } = await (await send('GET', '/tarot')).json();
    assert.deepEqual(Object.keys(meanings.cards).sort(), ['major-17', 'wands-13']);
    assert.deepEqual(meanings.cards['major-17'], { source: 'book', book: 'Rebirth Line', gist: 'Rest in the light.', questions: ['a?', 'b?'] });
    assert.equal(meanings.cards['wands-13'].source, 'companion');
    assert.deepEqual(meanings.columns, { 3: 'Pleasure' }); assert.equal(meanings.author, 'Juniper');
    writeFileSync(join(dir, 'meanings.json'), '{ not json');
    assert.deepEqual((await (await send('GET', '/tarot')).json()).meanings, { cards: {}, columns: {}, author: '' });
  });

  it('serves only her own paintings by card name, and never a path', async () => {
    mkdirSync(join(dir, 'painted'), { recursive: true });
    writeFileSync(join(dir, 'painted', 'major-17.webp'), 'RIFFxxxxWEBP');
    writeFileSync(join(dir, 'painted', 'back.webp'), 'RIFFxxxxWEBP');
    writeFileSync(join(dir, 'painted', 'notes.txt'), 'x');
    assert.deepEqual((await (await send('GET', '/tarot')).json()).painted, { cards: ['major-17'], back: true });
    const art = await send('GET', '/tarot/art/major-17');
    assert.equal(art.status, 200); assert.equal(art.headers.get('content-type'), 'image/webp');
    assert.equal((await send('GET', '/tarot/art/back')).status, 200);
    assert.equal((await send('GET', '/tarot/art/cups-02')).status, 404);
    assert.equal((await send('GET', '/tarot/art/..%2Ftable.json')).status, 404);
    assert.equal((await send('GET', '/tarot/art/notes')).status, 404);
  });
});
