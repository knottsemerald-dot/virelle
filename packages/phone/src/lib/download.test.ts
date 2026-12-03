import assert from 'node:assert/strict';
import test from 'node:test';
import * as downloadModule from './download';

test('chat and house file saves share files in-app on iOS without navigating to ?download=1', async () => {
  assert.equal(typeof (downloadModule as Record<string, unknown>).createDeviceFileSaver, 'function', 'createDeviceFileSaver must exist so chat/lightbox/cutout/gif/files never navigate to ?download=1');
  const createDeviceFileSaver = (downloadModule as unknown as {
    createDeviceFileSaver: (deps: Record<string, unknown>) => {
      prepare: (src: string) => Promise<unknown>;
      save: (src: string, suggestedName?: string) => Promise<string>;
      clear: () => void;
    };
  }).createDeviceFileSaver;

  const fetched: string[] = [];
  const shared: ShareData[] = [];
  const downloads: File[] = [];
  const opened: string[] = [];

  const saver = createDeviceFileSaver({
    baseUrl: 'https://virelle.test/',
    fetchFile: async (url: string) => {
      fetched.push(url);
      return new Response(new Blob(['png-bytes'], { type: 'image/png' }), {
        headers: { 'content-type': 'image/png' },
      });
    },
    preferShareSheet: () => true,
    isStandaloneIos: () => true,
    canShare: () => true,
    share: async (data: ShareData) => { shared.push(data); },
    hasActivation: () => true,
    downloadBlob: (file: File) => { downloads.push(file); },
    openExternal: (url: string) => { opened.push(url); },
  });

  const chatSrc = '/api/files/f94cb85c-75f3-4070-bd9f-55eaa69ad143.png?download=1';
  await saver.prepare(chatSrc);
  assert.deepEqual(fetched, ['https://virelle.test/api/files/f94cb85c-75f3-4070-bd9f-55eaa69ad143.png']);

  const promise = saver.save(chatSrc);
  assert.equal(shared.length, 1, 'warm iOS save must invoke navigator.share synchronously during the tap');
  assert.equal(await promise, 'shared');
  assert.equal(shared[0].files?.[0].name, 'virelle-f94cb85c.png');
  assert.equal(shared[0].files?.[0].type, 'image/png');
  assert.equal(downloads.length, 0);
  assert.equal(opened.length, 0);
  saver.clear();
});

test('cold iOS save keeps the fetched blob ready for one tap and never navigates to the white preview trap', async () => {
  const createDeviceFileSaver = (downloadModule as unknown as {
    createDeviceFileSaver: (deps: Record<string, unknown>) => {
      save: (src: string, suggestedName?: string) => Promise<string>;
      clear: () => void;
    };
  }).createDeviceFileSaver;

  let active = false;
  const shared: ShareData[] = [];
  const downloads: File[] = [];
  const saver = createDeviceFileSaver({
    baseUrl: 'https://virelle.test/',
    fetchFile: async () => new Response(new Blob(['png'], { type: 'image/png' }), { headers: { 'content-type': 'image/png' } }),
    preferShareSheet: () => true,
    isStandaloneIos: () => true,
    canShare: () => true,
    share: async (data: ShareData) => { shared.push(data); },
    hasActivation: () => active,
    downloadBlob: (file: File) => { downloads.push(file); },
    openExternal: () => { throw new Error('must not open window'); },
  });

  assert.equal(await saver.save('/api/files/f94cb85c-75f3-4070-bd9f-55eaa69ad143.png'), 'ready');
  assert.equal(shared.length, 0);
  assert.equal(downloads.length, 0);

  active = true;
  assert.equal(await saver.save('/api/files/f94cb85c-75f3-4070-bd9f-55eaa69ad143.png'), 'shared');
  assert.equal(shared.length, 1);
  assert.equal(downloads.length, 0);
  saver.clear();
});

test('standalone iOS PWA refuses top-frame anchor navigation even if file sharing is unavailable', async () => {
  const createDeviceFileSaver = (downloadModule as unknown as {
    createDeviceFileSaver: (deps: Record<string, unknown>) => {
      save: (src: string, suggestedName?: string) => Promise<string>;
      clear: () => void;
    };
  }).createDeviceFileSaver;

  const downloads: File[] = [];
  const saver = createDeviceFileSaver({
    baseUrl: 'https://virelle.test/',
    fetchFile: async () => new Response(new Blob(['png'], { type: 'image/png' }), { headers: { 'content-type': 'image/png' } }),
    preferShareSheet: () => true,
    isStandaloneIos: () => true,
    canShare: () => false,
    downloadBlob: (file: File) => { downloads.push(file); },
    openExternal: () => {},
  });

  await assert.rejects(saver.save('/api/files/pic.png'), /cannot save directly inside the Home Screen web app/i);
  assert.equal(downloads.length, 0);
  saver.clear();
});

test('desktop browsers download a local blob with the requested filename instead of opening share sheets or ?download=1', async () => {
  const createDeviceFileSaver = (downloadModule as unknown as {
    createDeviceFileSaver: (deps: Record<string, unknown>) => {
      save: (src: string, suggestedName?: string) => Promise<string>;
      clear: () => void;
    };
  }).createDeviceFileSaver;

  const shared: ShareData[] = [];
  const downloads: File[] = [];
  const saver = createDeviceFileSaver({
    baseUrl: 'https://virelle.test/',
    fetchFile: async () => new Response(new Blob(['gif-bytes'], { type: 'image/gif' }), { headers: { 'content-type': 'image/gif' } }),
    preferShareSheet: () => false,
    isStandaloneIos: () => false,
    canShare: () => true,
    share: async (data: ShareData) => { shared.push(data); },
    downloadBlob: (file: File) => { downloads.push(file); },
    openExternal: () => {},
  });

  assert.equal(await saver.save('/api/gif/out.gif', 'emoji-party.gif'), 'downloaded');
  assert.equal(shared.length, 0);
  assert.equal(downloads.length, 1);
  assert.equal(downloads[0].name, 'emoji-party.gif');
  assert.equal(downloads[0].type, 'image/gif');
  saver.clear();
});
