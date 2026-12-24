import { before, after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { Server } from 'node:http';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { WorkbenchStore } from '../services/workbench.js';
import { createWorkbenchRoutes } from './workbench-routes.js';

const admittedOwner = () => ({ audience: 'owner' as const, thread: 'isolated-test', session: 'isolated-test' });
const directory = mkdtempSync(join(tmpdir(), 'workbench-routes-'));
const store = new WorkbenchStore(directory, { maxBytes: 200_000, maxPieces: 4 });
let server: Server, base: string;
before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api', createWorkbenchRoutes({ ownerForRequest: admittedOwner, store }));
  server = await new Promise<Server>(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;
});
after(async () => { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); rmSync(directory, { recursive: true, force: true }); });
async function setDown(data: Uint8Array, name: string, note?: string): Promise<Response> {
  const body = new FormData();
  if (note !== undefined) body.append('note', note);
  body.append('file', new Blob([data as BlobPart], { type: 'application/octet-stream' }), name);
  return fetch(`${base}/workbench`, { method: 'POST', body });
}
const tallPng = () => sharp({ create: { width: 1632, height: 2912, channels: 3, background: '#8fb07f' } }).png().toBuffer();

describe('workbench API', () => {
  it('refuses anyone who is not the owner before touching storage', async () => {
    const app = express();
    app.use('/api', createWorkbenchRoutes());
    const local = await new Promise<Server>(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    const url = `http://127.0.0.1:${(local.address() as { port: number }).port}/api/workbench`;
    try {
      for (const [method, suffix] of [['GET', ''], ['GET', '/x/file'], ['POST', ''], ['PATCH', '/x'], ['DELETE', '/x']] as const) {
        assert.equal((await fetch(url + suffix, { method })).status, 403, `${method} ${suffix}`);
      }
    } finally { await new Promise<void>(resolve => local.close(() => resolve())); }
  });

  it('keeps a picture byte for byte at full size and reports its real dimensions', async () => {
    const original = await tallPng();
    const response = await setDown(original, 'front-door.png', 'the door, final');
    assert.equal(response.status, 201);
    const { piece } = await response.json();
    assert.equal(piece.kind, 'picture');
    assert.deepEqual([piece.width, piece.height, piece.bytes, piece.note], [1632, 2912, original.length, 'the door, final']);
    const file = await fetch(`${base}/workbench/${piece.id}/file`);
    assert.equal(file.headers.get('content-type'), 'image/png');
    assert.ok(Buffer.from(await file.arrayBuffer()).equals(original), 'the stored bytes are the uploaded bytes');
    assert.ok(readFileSync(join(directory, piece.id, 'piece.png')).equals(original));
    const thumb = await fetch(`${base}/workbench/${piece.id}/file?thumb=1`);
    assert.equal(thumb.headers.get('content-type'), 'image/webp');
    const small = await sharp(Buffer.from(await thumb.arrayBuffer())).metadata();
    assert.ok(small.height === 480 && small.width! < 480, 'the pegboard copy is small');
    assert.ok(readFileSync(join(directory, piece.id, 'piece.png')).equals(original), 'making the small copy leaves the piece alone');
    const listed = await (await fetch(`${base}/workbench`)).json();
    assert.equal(listed.pieces[0].id, piece.id);
    assert.equal(listed.limits.maxBytes, 200_000);
  });

  it('takes fonts and sounds by their ending and only hands other files back as downloads', async () => {
    const sound = await (await setDown(new Uint8Array([1, 2, 3]), 'door-chime.mp3')).json();
    assert.equal(sound.piece.kind, 'sound');
    const svg = await (await setDown(new TextEncoder().encode('<svg onload="alert(1)"/>'), 'crest.svg')).json();
    assert.equal(svg.piece.kind, 'file');
    const served = await fetch(`${base}/workbench/${svg.piece.id}/file`);
    assert.equal(served.headers.get('content-type'), 'application/octet-stream');
    assert.match(served.headers.get('content-disposition') ?? '', /^attachment/);
    assert.equal(served.headers.get('x-content-type-options'), 'nosniff');
    const download = await fetch(`${base}/workbench/${sound.piece.id}/file?download=1`);
    assert.match(download.headers.get('content-disposition') ?? '', /attachment; filename="door-chime.mp3"/);
  });

  it('refuses a picture whose name lies, an unknown ending, and anything too big, saving nothing', async () => {
    const before = store.list().length;
    assert.equal((await setDown(new TextEncoder().encode('not a picture'), 'fake.png')).status, 400);
    assert.equal((await setDown(await tallPng(), 'door.jpg')).status, 400);
    const unknown = await setDown(new Uint8Array([1]), 'thing.exe');
    assert.equal(unknown.status, 400);
    assert.match((await unknown.json()).error, /does not take \.exe/);
    const big = await setDown(new Uint8Array(200_001), 'huge.zip');
    assert.equal(big.status, 413);
    assert.match((await big.json()).error, /Nothing was saved/);
    assert.equal(store.list().length, before);
  });

  it('rewrites the tape, stamps the first pickup only, and tosses a piece', async () => {
    const { piece } = await (await setDown(new Uint8Array([9]), 'notes.txt')).json();
    const noted = await fetch(`${base}/workbench/${piece.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ note: '  for the knocker  ' }) });
    assert.equal((await noted.json()).piece.note, 'for the knocker');
    const long = await fetch(`${base}/workbench/${piece.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ note: 'x'.repeat(141) }) });
    assert.equal(long.status, 400);
    const first = store.pickUp(piece.id, 'companion-a')!;
    assert.equal(first.piece.pickedUp?.by, 'companion-a');
    assert.equal(first.path, join(directory, piece.id, 'piece.txt'));
    assert.equal(store.pickUp(piece.id, 'companion-b')!.piece.pickedUp?.by, 'companion-a');
    assert.equal(store.get(piece.id)!.piece.note, 'for the knocker', 'a pickup keeps the note');
    assert.throws(() => store.pickUp(piece.id, '../x'), /who is picking/);
    assert.equal((await fetch(`${base}/workbench/${piece.id}`, { method: 'DELETE' })).status, 200);
    assert.equal((await fetch(`${base}/workbench/${piece.id}/file`)).status, 404);
    assert.equal((await fetch(`${base}/workbench/${piece.id}`, { method: 'DELETE' })).status, 404);
  });

  it('says the bench is full instead of taking a fifth piece', async () => {
    while (store.list().length < 4) await setDown(new Uint8Array([1]), `filler-${store.list().length}.txt`);
    const full = await setDown(new Uint8Array([1]), 'one-more.txt');
    assert.equal(full.status, 413);
    assert.match((await full.json()).error, /bench is full/);
  });
});
