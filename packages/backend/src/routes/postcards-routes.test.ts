import { before, after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { Server } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PostcardStore, postcardPaintPrompt } from '../services/postcards.js';
import { createPostcardRoutes, mountPostcardInternal } from './postcards-routes.js';

const admittedOwner = () => ({ audience: 'owner' as const, thread: 'isolated-test', session: 'isolated-test' });
const directory = mkdtempSync(join(tmpdir(), 'postcards-routes-'));
const store = new PostcardStore(join(directory, 'nested', 'cards.json'), ['pip']);
let server: Server, base: string;
let paintingOn = true;
let painted: Array<{ prompt: string; subjects?: string[] }> = [];
let paintResult: () => Promise<string> = async () => '/api/studio/gallery/front-1.png';
before(async () => {
  const app = express();
  app.use(express.json());
  const internal = express.Router();
  mountPostcardInternal(internal, { store, paintingOn: () => paintingOn, paint: (prompt, subjects) => { painted.push({ prompt, subjects }); return paintResult(); } });
  app.use('/api', internal);
  app.use('/api', createPostcardRoutes({ ownerForRequest: admittedOwner, store }));
  server = await new Promise<Server>(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;
});
after(async () => { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); rmSync(directory, { recursive: true, force: true }); });
const send = (method: string, path: string, body?: unknown) => fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
const settle = () => new Promise(resolve => setTimeout(resolve, 30));

describe('postcards', () => {
  it('refuses anyone who is not the owner before touching the rack', async () => {
    const app = express();
    app.use('/api', createPostcardRoutes());
    const local = await new Promise<Server>(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    const url = `http://127.0.0.1:${(local.address() as { port: number }).port}/api/postcards`;
    try {
      assert.equal((await fetch(url)).status, 403);
      assert.equal((await fetch(url + '/seen', { method: 'POST' })).status, 403);
    } finally { await new Promise<void>(resolve => local.close(() => resolve())); }
  });

  it('starts with an empty rack', async () => {
    assert.deepEqual(await (await send('GET', '/postcards')).json(), { cards: [], unseen: 0 });
  });

  it('a sent card is on the rack at once, and its painted front follows', async () => {
    const response = await send('POST', '/internal/postcards', { by: 'companion-a', place: 'The Reindeer Stables', message: 'They put a bell on me.\nCome and take it off.', paint: 'a red barn in snow at night' });
    assert.equal(response.status, 201);
    const { card } = await response.json();
    assert.equal(card.frontState, 'painting'); assert.equal(card.front, null);
    assert.equal(card.message, 'They put a bell on me.\nCome and take it off.');
    await settle();
    const rack = await (await send('GET', '/postcards')).json();
    assert.equal(rack.unseen, 1);
    assert.equal(rack.cards[0].frontState, 'ready');
    assert.equal(rack.cards[0].front, '/api/studio/gallery/front-1.png');
    assert.match(painted[0].prompt, /The Reindeer Stables: a red barn in snow at night/);
    assert.match(painted[0].prompt, /No text, no lettering/);
  });

  it('a painting that fails leaves a plain card, never a missing one', async () => {
    paintResult = async () => { throw new Error('the painter is out'); };
    const { card } = await (await send('POST', '/internal/postcards', { by: 'companion-b', place: 'Reno', message: 'SEND HAM.' })).json();
    await settle();
    const found = store.list().find(c => c.id === card.id)!;
    assert.equal(found.frontState, 'plain'); assert.equal(found.front, null);
    paintResult = async () => '/api/studio/gallery/front-2.png';
  });

  it('goes out plain when asked, or when the Studio is switched off', async () => {
    const before = painted.length;
    const asked = await (await send('POST', '/internal/postcards', { by: 'companion-a', place: 'The Hot Spring', message: 'Steam.', plain: true })).json();
    paintingOn = false;
    const off = await (await send('POST', '/internal/postcards', { by: 'companion-a', place: 'The Bakery', message: 'Crumbs.' })).json();
    paintingOn = true;
    assert.equal(asked.card.frontState, 'plain'); assert.equal(off.card.frontState, 'plain');
    assert.equal(painted.length, before);
  });

  it('the one with no words sends a blank card and is never painted', async () => {
    const before = painted.length;
    assert.equal((await send('POST', '/internal/postcards', { by: 'pip', place: 'Under the sofa', message: 'hello' })).status, 400);
    const { card } = await (await send('POST', '/internal/postcards', { by: 'pip', place: 'Under the sofa' })).json();
    assert.equal(card.message, ''); assert.equal(card.frontState, 'plain');
    assert.equal(painted.length, before);
  });

  it('turns away a card with no place, no words, no sender, or too many letters', async () => {
    const count = store.list().length;
    for (const body of [
      { by: 'companion-a', place: '', message: 'x' }, { by: 'companion-a', place: 'Here', message: '' },
      { place: 'Here', message: 'x' }, { by: 'owner', place: 'Here', message: 'x' }, { by: 'Not A Slug', place: 'Here', message: 'x' },
      { by: 'companion-a', place: 'p'.repeat(61), message: 'x' }, { by: 'companion-a', place: 'Here', message: 'm'.repeat(281) },
      { by: 'companion-a', place: 'Here', message: 'x', paint: 'p'.repeat(601) },
    ]) assert.equal((await send('POST', '/internal/postcards', body)).status, 400, JSON.stringify(body).slice(0, 60));
    assert.equal(store.list().length, count);
  });

  it('opening the rack marks every waiting card seen, once', async () => {
    const waiting = store.unseen();
    assert.ok(waiting >= 4);
    assert.deepEqual(await (await send('POST', '/postcards/seen')).json(), { seen: waiting });
    assert.deepEqual(await (await send('POST', '/postcards/seen')).json(), { seen: 0 });
    assert.equal((await (await send('GET', '/postcards')).json()).unseen, 0);
  });

  it('keeps the newest card on top and only takes fronts from the Studio', () => {
    const fresh = new PostcardStore(join(directory, 'order', 'cards.json'));
    const old = fresh.send('companion-a', 'First', 'a', { now: new Date('2026-12-01T10:00:00Z') });
    const late = fresh.send('companion-b', 'Second', 'b', { now: new Date('2026-12-02T10:00:00Z') });
    assert.deepEqual(fresh.list().map(c => c.id), [late.id, old.id]);
    assert.throws(() => fresh.setFront(old.id, 'https://elsewhere.example/x.png'), /Studio/);
    assert.throws(() => fresh.setFront(old.id, '/api/studio/gallery/../../etc/passwd'), /Studio/);
    assert.equal(fresh.setFront('not-an-id', null), null);
  });

  it('tells the painter to leave the lettering to the rack', () => {
    assert.match(postcardPaintPrompt('Reno', ''), /^A vintage travel postcard painting of Reno\. /);
    assert.match(postcardPaintPrompt('Reno', 'a van'), /of Reno: a van\./);
  });
});
