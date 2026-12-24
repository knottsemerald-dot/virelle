import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchServerSettings, pushServerSettingsDetailed, serializeSettingsSnapshot, MAX_SETTINGS_PAYLOAD_BYTES, type ServerSettingsBlob } from './settings-sync';

test('settings writes are serialized, snapshot immediately, and recover after a failed predecessor', async () => {
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const previousFetch = globalThis.fetch;
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { cookie: '' } });
  const calls: string[] = [];
  let release!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  globalThis.fetch = async (_url, options) => {
    const theme = JSON.parse(String(options?.body)).settings.theme;
    calls.push(`${theme.id}:${theme.mode}`);
    if (calls.length === 1) { await blocked; throw new Error('Simulated network failure'); }
    return new Response('{}');
  };
  try {
    const first = pushServerSettingsDetailed({ theme: { mode: 'dark', id: 'magenta' } });
    const next: ServerSettingsBlob = { theme: { mode: 'dark', id: 'teal' } };
    const second = pushServerSettingsDetailed(next);
    next.theme!.mode = 'light';
    await Promise.resolve();
    assert.deepEqual(calls, ['magenta:dark'], 'newer PUT cannot overtake the old one');
    release();
    assert.equal((await first).ok, false);
    assert.equal((await second).ok, true);
    assert.deepEqual(calls, ['magenta:dark', 'teal:dark'], 'queued snapshots cannot be changed by later draft edits');
    await assert.rejects(async () => serializeSettingsSnapshot({ extras: { oversized: 'x'.repeat(MAX_SETTINGS_PAYLOAD_BYTES) } }), /10 MB/);
  } finally {
    release(); globalThis.fetch = previousFetch;
    if (previousDocument) Object.defineProperty(globalThis, 'document', previousDocument);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});

// a saved setup reached 6.8 MB because the wallpaper and
// a contact photo rode inside the JSON as data: URLs, so every setting change
// re-sent it and every app resume re-downloaded it; on a phone connection the
// upload kept dying halfway (ten "request aborted" in four days).
test('big pictures travel once as house assets, and come back whole on the next pull', async () => {
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const previousFetch = globalThis.fetch;
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { cookie: '' } });
  const bytes = new Uint8Array(300_000).map((_, i) => (i * 7) % 251);
  let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
  const wallpaper = `data:image/png;base64,${btoa(bin)}`;
  const stored = new Map<string, { body: Uint8Array; type: string }>();
  const assetPuts: number[] = [];
  let savedBody = '';
  globalThis.fetch = async (url, options) => {
    const u = String(url), method = (options?.method || 'GET').toUpperCase();
    if (u === '/api/app-assets' && method === 'PUT') {
      const body = new Uint8Array(await (options!.body as Blob).arrayBuffer());
      const d = await crypto.subtle.digest('SHA-256', body);
      const id = [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
      stored.set(id, { body, type: (options!.headers as Record<string, string>)['Content-Type'] });
      assetPuts.push(body.byteLength);
      return Response.json({ id });
    }
    const m = u.match(/^\/api\/app-assets\/([a-f0-9]{64})$/);
    if (m) {
      const hit = stored.get(m[1]);
      if (!hit) return new Response(null, { status: 404 });
      return method === 'HEAD' ? new Response(null, { status: 200 }) : new Response(hit.body, { headers: { 'Content-Type': hit.type } });
    }
    if (u === '/api/app-settings' && method === 'PUT') { savedBody = String(options!.body); return Response.json({ ok: true }); }
    if (u === '/api/app-settings') return new Response(savedBody || JSON.stringify({ settings: null }));
    return new Response('{}', { status: 404 });
  };
  try {
    const blob: ServerSettingsBlob = { theme: { mode: 'dark', id: 'custom', wallpaper } as ServerSettingsBlob['theme'], contacts: { 'companion-b': { image: wallpaper } as never } };
    assert.equal((await pushServerSettingsDetailed(blob)).ok, true);
    assert.ok(savedBody.length < 2_000, `the settings PUT stays small (was ${savedBody.length} chars)`);
    assert.deepEqual(assetPuts, [300_000], 'the picture is uploaded once, as raw bytes, even when used twice');
    assert.equal((await pushServerSettingsDetailed(blob)).ok, true);
    assert.deepEqual(assetPuts, [300_000], 'an unchanged picture is never sent again');
    const pulled = await fetchServerSettings();
    assert.equal((pulled?.theme as { wallpaper?: string }).wallpaper, wallpaper, 'the wallpaper comes back as the same picture');
    assert.equal((pulled?.contacts?.['companion-b'] as { image?: string }).image, wallpaper);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousDocument) Object.defineProperty(globalThis, 'document', previousDocument);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});
