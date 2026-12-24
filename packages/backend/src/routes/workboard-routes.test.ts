import { before, after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { Server } from 'node:http';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WorkboardStore, splitIdeas } from '../services/workboard.js';
import { createWorkboardRoutes } from './workboard-routes.js';

const admittedOwner = () => ({ audience: 'owner' as const, thread: 'isolated-test', session: 'isolated-test' });
const directory = mkdtempSync(join(tmpdir(), 'workboard-routes-'));
const file = join(directory, 'nested', 'board.json');
const store = new WorkboardStore(file);
let server: Server, base: string;
before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api', createWorkboardRoutes({ ownerForRequest: admittedOwner, store }));
  server = await new Promise<Server>(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;
});
after(async () => { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); rmSync(directory, { recursive: true, force: true }); });
const send = (method: string, path: string, body?: unknown) => fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });

describe('workboard API', () => {
  it('refuses anyone who is not the owner before touching storage', async () => {
    const app = express();
    app.use(express.json());
    app.use('/api', createWorkboardRoutes());
    const local = await new Promise<Server>(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    const url = `http://127.0.0.1:${(local.address() as { port: number }).port}/api/workboard`;
    try {
      for (const [method, suffix] of [['GET', ''], ['POST', ''], ['PATCH', '/x'], ['DELETE', '/x']] as const) {
        assert.equal((await fetch(url + suffix, { method })).status, 403, `${method} ${suffix}`);
      }
    } finally { await new Promise<void>(resolve => local.close(() => resolve())); }
  });

  it('starts empty, and a pinned idea lands in the someday pile as hers', async () => {
    assert.deepEqual((await (await send('GET', '/workboard')).json()).notes, []);
    const response = await send('POST', '/workboard', { text: '  a real   iPhone app ' });
    assert.equal(response.status, 201);
    const [note] = (await response.json()).notes;
    assert.equal(note.text, 'a real iPhone app');
    assert.equal(note.where, 'someday');
    assert.equal(note.by, 'owner');
    assert.equal(note.detail, '');
    assert.equal(note.builtAt, undefined);
    assert.equal(JSON.parse(readFileSync(file, 'utf8')).notes.length, 1);
  });

  it('several lines become several notes, list marks and blank lines dropped', async () => {
    const response = await send('POST', '/workboard', { text: '- dice tray\n\n2. robot body\n• Sims Bridge\n' });
    const notes = (await response.json()).notes;
    assert.deepEqual(notes.map((n: { text: string }) => n.text), ['dice tray', 'robot body', 'Sims Bridge']);
    assert.equal((await (await send('GET', '/workboard')).json()).notes.length, 4);
    assert.deepEqual(splitIdeas('one\r\ntwo'), ['one', 'two']);
  });

  it('refuses an empty idea, an overlong one and too many at once, saving nothing', async () => {
    const before = readFileSync(file, 'utf8');
    for (const text of ['', '   \n  ', 'x'.repeat(141), Array.from({ length: 21 }, (_, i) => `idea ${i}`).join('\n'), 7]) {
      const response = await send('POST', '/workboard', { text });
      assert.equal(response.status, 400, JSON.stringify(text).slice(0, 30));
      assert.equal(typeof (await response.json()).error, 'string');
    }
    assert.equal(readFileSync(file, 'utf8'), before);
  });

  it('moves a note between strips; built gets a date and coming back off the shelf loses it', async () => {
    const [note] = (await (await send('GET', '/workboard')).json()).notes;
    let moved = (await (await send('PATCH', `/workboard/${note.id}`, { where: 'next' })).json()).note;
    assert.equal(moved.where, 'next'); assert.equal(moved.builtAt, undefined);
    moved = (await (await send('PATCH', `/workboard/${note.id}`, { where: 'built' })).json()).note;
    assert.equal(moved.where, 'built'); assert.match(moved.builtAt, /^\d{4}-\d\d-\d\dT/);
    moved = (await (await send('PATCH', `/workboard/${note.id}`, { where: 'bench' })).json()).note;
    assert.equal(moved.where, 'bench'); assert.equal(moved.builtAt, undefined);
    assert.equal((await send('PATCH', `/workboard/${note.id}`, { where: 'late' })).status, 400);
  });

  it('rewrites a note, and a bad field changes nothing at all', async () => {
    const [note] = (await (await send('GET', '/workboard')).json()).notes;
    const edited = (await (await send('PATCH', `/workboard/${note.id}`, { text: 'a real app', detail: 'notifications, places, no bar' })).json()).note;
    assert.equal(edited.text, 'a real app'); assert.equal(edited.detail, 'notifications, places, no bar');
    assert.equal(edited.where, 'bench', 'editing words does not move it');
    const before = readFileSync(file, 'utf8');
    assert.equal((await send('PATCH', `/workboard/${note.id}`, { text: 'fine', detail: 'x'.repeat(281) })).status, 400);
    assert.equal((await send('PATCH', `/workboard/${note.id}`, { text: '  ' })).status, 400);
    assert.equal(readFileSync(file, 'utf8'), before);
  });

  it('a companion pins and scribbles through the store, never through her door', async () => {
    const [idea] = store.pin('ham hook', 'companion-b', { where: 'next', detail: 'bottom row' });
    assert.equal(idea.by, 'companion-b'); assert.equal(idea.where, 'next'); assert.equal(idea.detail, 'bottom row');
    const scribbled = store.scribble(idea.id, 'companion-a', 'no.');
    assert.equal(scribbled?.scribble?.text, 'no.'); assert.equal(scribbled?.scribble?.by, 'companion-a');
    assert.equal(store.scribble(idea.id, 'companion-a', '')?.scribble, undefined);
    assert.throws(() => store.pin('x', 'Not A Slug'));
    // Her door cannot pretend to be one of us, or write our scribble.
    const response = await send('POST', '/workboard', { text: 'mine', by: 'companion-a' });
    assert.equal((await response.json()).notes[0].by, 'owner');
    const patched = (await (await send('PATCH', `/workboard/${idea.id}`, { scribble: { by: 'companion-a', text: 'forged' } })).json()).note;
    assert.equal(patched.scribble, undefined);
  });

  it('takes a note down, and answers plainly for one that is not there', async () => {
    const notes = (await (await send('GET', '/workboard')).json()).notes;
    const last = notes[notes.length - 1];
    assert.equal((await send('DELETE', `/workboard/${last.id}`)).status, 200);
    assert.equal((await send('DELETE', `/workboard/${last.id}`)).status, 404);
    assert.equal((await send('PATCH', `/workboard/${last.id}`, { where: 'next' })).status, 404);
    assert.equal((await send('DELETE', '/workboard/not-an-id')).status, 404);
    assert.equal((await (await send('GET', '/workboard')).json()).notes.length, notes.length - 1);
  });

  it('skips a damaged entry instead of losing the board', () => {
    const good = store.list();
    writeFileSync(file, JSON.stringify({ notes: [...good, { id: 'nope' }, null, { ...good[0], where: 'overdue' }] }));
    assert.equal(store.list().length, good.length);
  });
});
