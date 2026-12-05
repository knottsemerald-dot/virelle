import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import Database from 'better-sqlite3';
import { createPigeonPost } from '../services/pigeon-post.js';
import { createPigeonDoorRoutes, createPigeonPostRoutes } from './pigeon-post.js';

/** Two real HTTP houses on loopback, talking through the real door and courier. */
async function house(name: string, clock: { t: number }) {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  const server = createServer(app);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = createPigeonPost(new Database(':memory:'), { now: () => clock.t, dayMs: 1000, allowInsecure: true, chance: () => 0.99 });
  app.use('/api/pigeon-post/door', createPigeonDoorRoutes({ post: () => post }));
  app.use('/api/pigeon-post', createPigeonPostRoutes({ post: () => post, styles: () => ({ chosen: '', styles: [] }), setStyle: () => {} }));
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await fetch(`${origin}/api/pigeon-post${path}`, { method, headers: { 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, body: await res.json() as any };
  };
  await call('PUT', '/loft', { name, url: origin });
  return { origin, call, close: () => new Promise<void>((r) => server.close(() => r())) };
}

test('two houses pair, a letter crosses the door, and the fed bird comes home with a reply', async () => {
  const clock = { t: 5_000_000 };
  const ivy = await house('Ivy House', clock);
  const rook = await house('Rook Hall', clock);
  try {
    const invite = await ivy.call('POST', '/invites');
    assert.equal(invite.status, 200);
    assert.equal((await rook.call('POST', '/peers', { code: invite.body.code })).status, 200);
    await ivy.call('POST', '/adopt', { stray: 0, name: 'Biscuit' });
    const loft = (await ivy.call('GET', '/')).body;
    assert.equal((await ivy.call('POST', '/letters', { birdId: loft.birds[0].id, peerId: loft.peers[0].id, body: 'Over the wall.' })).status, 200);

    clock.t += 1000;
    const guest = (await rook.call('GET', '/')).body.guests[0];
    assert.equal(guest.body, 'Over the wall.');
    assert.equal((await rook.call('POST', `/guests/${guest.letterId}/send-home`, { snack: 'a single cold french fry', body: 'Got it.' })).status, 200);

    clock.t += 3000;
    const home = (await ivy.call('GET', '/')).body;
    assert.equal(home.birds[0].state, 'home');
    assert.equal(home.inbox[0].body, 'Got it.');
  } finally { await ivy.close(); await rook.close(); }
});

test('the door turns away strangers, bad invites and heavy parcels', async () => {
  const clock = { t: 5_000_000 };
  const ivy = await house('Ivy House', clock);
  try {
    const noToken = await ivy.call('POST', '/door/deliver', { letterId: 'x', body: 'hi' });
    assert.equal(noToken.status, 401);
    const wrongToken = await ivy.call('POST', '/door/return', { birdId: 'x' }, { authorization: 'Bearer not-a-paired-token' });
    assert.equal(wrongToken.status, 401);
    const badInvite = await ivy.call('POST', '/door/pair', { secret: 'guess-guess-guess-guess', token: 'k'.repeat(40), house: { id: 'h', name: 'Mallory', url: 'http://127.0.0.1:9' } });
    assert.equal(badInvite.status, 403);
    const heavy = await ivy.call('POST', '/door/deliver', { body: 'x'.repeat(750_000) });
    assert.equal(heavy.status, 413);
    assert.equal((await ivy.call('GET', '/')).body.inbox.length, 0);
    const missing = await fetch(`${ivy.origin}/api/pigeon-post/portraits/own:nope`);
    assert.equal(missing.status, 404);
  } finally { await ivy.close(); }
});

test('pairing with a house that cannot be reached says so plainly', async () => {
  const clock = { t: 5_000_000 };
  const ivy = await house('Ivy House', clock);
  const gone = await house('Gone House', clock);
  try {
    const invite = await gone.call('POST', '/invites');
    await gone.close(); // its address now refuses every connection
    const tried = await ivy.call('POST', '/peers', { code: invite.body.code });
    assert.equal(tried.status, 502);
    assert.match(tried.body.error, /could not be reached/);
    assert.equal((await ivy.call('GET', '/')).body.peers.length, 0);
  } finally { await ivy.close(); }
});

test('a picture crosses the real door, is served only as a picture, and a letter can be shown', async () => {
  const clock = { t: 9_000_000 };
  const ivy = await house('Ivy House', clock);
  const rook = await house('Rook Hall', clock);
  try {
    const invite = await ivy.call('POST', '/invites');
    await rook.call('POST', '/peers', { code: invite.body.code });
    await ivy.call('POST', '/adopt', { stray: 0, name: 'Biscuit' });
    const loft = (await ivy.call('GET', '/')).body;
    const bytes = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(250 * 1024, 3)]);
    const sent = await ivy.call('POST', '/letters', { birdId: loft.birds[0].id, peerId: loft.peers[0].id, body: 'With a picture.', picture: { type: 'image/png', data: bytes.toString('base64') } });
    assert.equal(sent.status, 200, JSON.stringify(sent.body));
    clock.t += 1000;
    const guest = (await rook.call('GET', '/')).body.guests[0];
    assert.equal(guest.picture, true);
    const res = await fetch(`${rook.origin}/api/pigeon-post/pictures/${guest.letterId}`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/png');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.match(res.headers.get('content-security-policy') ?? '', /sandbox/);
    assert.equal((await res.arrayBuffer()).byteLength, bytes.length);
    assert.equal((await fetch(`${rook.origin}/api/pigeon-post/pictures/nope`)).status, 404);
    const shown = await rook.call('POST', `/letters/${guest.letterId}/show`);
    assert.equal(shown.status, 200);
    assert.equal(shown.body.guests[0].shown, true);
    assert.equal((await rook.call('POST', '/letters/nope/show')).status, 404);
  } finally { await ivy.close(); await rook.close(); }
});
