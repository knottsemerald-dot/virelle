import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { BOOTH_ART_EDGE, BOOTH_KINDS, BOOTH_NOTE_MAX, BOOTH_SCENES, BoothError, boothNote, boothOwns, boothProgress, boothPrompt, boothReference, boothSeed, isBoothKind, isBoothScene, resetBoothForTests, startBoothShot, type BoothStudio } from './mockup-booth.js';

const art = (width = 600, height = 800) => sharp({ create: { width, height, channels: 4, background: { r: 20, g: 90, b: 40, alpha: 0.5 } } }).png().toBuffer();
type Job = NonNullable<ReturnType<BoothStudio['status']>>;
function fakeStudio(on = true) {
  const staged: { filename: string; bytes: number }[] = [], started: Parameters<BoothStudio['start']>[0][] = [], jobs = new Map<string, Job>();
  const studio: BoothStudio = {
    enabled: () => on,
    stage: async (filename, data) => { staged.push({ filename, bytes: data.length }); return `tok-${staged.length}.png`; },
    start: input => { started.push(input); const id = `job_${started.length}`; jobs.set(id, { status: 'pending' }); return id; },
    status: id => jobs.get(id),
  };
  return { studio, staged, started, jobs };
}

describe('the mockup booth', () => {
  beforeEach(() => resetBoothForTests());

  it('knows its own scenes and kinds and no others, and keeps her note to one plain line', () => {
    assert.deepEqual([...BOOTH_SCENES], ['paper', 'laptop', 'mat', 'linen', 'surprise']);
    assert.deepEqual([...BOOTH_KINDS], ['sticker', 'holo', 'print', 'bookmark']);
    for (const bad of ['mug', 'desk', '', 'constructor', '__proto__', 7, null]) { assert.equal(isBoothScene(bad), false); assert.equal(isBoothKind(bad), false); }
    assert.equal(boothNote('  glitter\nfinish\u0000  please '), 'glitter finish please');
    assert.equal(boothNote('x'.repeat(500)).length, BOOTH_NOTE_MAX); assert.equal(boothNote(7), ''); assert.equal(boothNote(null), '');
    assert.equal(boothSeed('42'), 42);
    for (const bad of ['-1', '1.5', 'abc', '99999999999', null, undefined, {}]) { const dealt = boothSeed(bad); assert.ok(Number.isSafeInteger(dealt) && dealt >= 0 && dealt <= 0xffffffff, String(bad)); }
  });

  it('asks for her art exactly as it is, as a real photograph, in her family', () => {
    for (const scene of BOOTH_SCENES) for (const kind of BOOTH_KINDS) {
      const prompt = boothPrompt({ scene, kind, seed: 3 });
      assert.match(prompt, /photorealistic square product photograph/i, `${scene} ${kind}`);
      assert.match(prompt, /Reproduce that artwork exactly as it is/); assert.match(prompt, /same lettering with the same spelling/);
      assert.match(prompt, /Do not redesign it, restyle it, tidy it, add to it or leave anything out/);
      assert.match(prompt, /never touching or covering it/); assert.match(prompt, /clean, natural and simple/);
      assert.match(prompt, /No hands, no people, no watermark, no logo, no caption/);
      assert.ok(prompt.length < 2600, 'short enough to stay sharp');
    }
    assert.match(boothPrompt({ scene: 'paper', kind: 'holo', seed: 1 }), /holographic glitter vinyl/);
    assert.match(boothPrompt({ scene: 'paper', kind: 'sticker', seed: 1 }), /cut around the artwork's own outline/);
    assert.match(boothPrompt({ scene: 'paper', kind: 'print', seed: 1 }), /narrow white margin/);
    assert.match(boothPrompt({ scene: 'laptop', kind: 'sticker', seed: 1 }), /palm rest of an open silver laptop/);
    assert.match(boothPrompt({ scene: 'mat', kind: 'sticker', seed: 1 }), /cutting mat with a fine white grid/);
    assert.match(boothPrompt({ scene: 'linen', kind: 'sticker', seed: 1 }), /softly creased .* linen/);
    assert.doesNotMatch(boothPrompt({ scene: 'paper', kind: 'sticker', seed: 1 }), /The seller adds/);
  });

  it('deals the same words for the same seed and different ones for the next: one family, never the same twice', () => {
    assert.equal(boothPrompt({ scene: 'paper', kind: 'sticker', seed: 9 }), boothPrompt({ scene: 'paper', kind: 'sticker', seed: 9 }));
    for (const scene of BOOTH_SCENES) {
      const dealt = new Set(Array.from({ length: 24 }, (_v, seed) => boothPrompt({ scene, kind: 'sticker', seed })));
      assert.ok(dealt.size >= 14, `${scene}: ${dealt.size} different pictures out of 24`);
    }
  });

  it('carries her own words into the ask, cleaned', () => {
    const prompt = boothPrompt({ scene: 'paper', kind: 'sticker', seed: 2, note: ' on a water\nbottle ' });
    assert.match(prompt, /\nThe seller adds: on a water bottle$/);
  });

  it('makes her art a reference without wrecking it: upright, capped, see-through parts kept', async () => {
    const ready = await boothReference(await art(5000, 2500)), meta = await sharp(ready).metadata();
    assert.deepEqual([meta.format, meta.width, meta.height, meta.hasAlpha], ['png', BOOTH_ART_EDGE, BOOTH_ART_EDGE / 2, true]);
    const small = await sharp(await boothReference(await art(300, 400))).metadata();
    assert.deepEqual([small.width, small.height], [300, 400], 'small art is never blown up');
    await assert.rejects(boothReference(Buffer.from('not a picture')), (error: unknown) => error instanceof BoothError && /would not open/.test(error.message));
  });

  it('hands one square job to the picture maker with her art as its only reference, and no people or styles', async () => {
    const { studio, staged, started } = fakeStudio();
    const job = await startBoothShot(await art(), { scene: 'mat', kind: 'holo', note: 'extra sparkly', seed: '5' }, studio);
    assert.deepEqual(job, { id: 'job_1', scene: 'mat', kind: 'holo', seed: 5 });
    assert.equal(staged.length, 1); assert.equal(staged[0].filename, 'booth-art.png');
    assert.equal(started.length, 1);
    assert.deepEqual({ ...started[0], prompt: '' }, { prompt: '', oneOffRefs: ['tok-1.png'], size: 'square', styleId: '', subjects: [] });
    assert.equal(started[0].prompt, boothPrompt({ scene: 'mat', kind: 'holo', note: 'extra sparkly', seed: 5 }));
  });

  it('says so when picture making is off or the file is not a picture, and starts nothing', async () => {
    const off = fakeStudio(false);
    await assert.rejects(startBoothShot(await art(), { scene: 'paper', kind: 'sticker' }, off.studio), (error: unknown) => error instanceof BoothError && error.status === 409 && /switched off in the Studio/.test(error.message));
    const on = fakeStudio();
    await assert.rejects(startBoothShot(Buffer.from('nope'), { scene: 'paper', kind: 'sticker' }, on.studio), /would not open/);
    assert.equal(off.started.length + on.started.length + on.staged.length, 0);
    const broken = fakeStudio(); broken.studio.start = () => { throw new Error('Image generation is switched off. Turn it on in Studio Settings.'); };
    await assert.rejects(startBoothShot(await art(), { scene: 'paper', kind: 'sticker' }, broken.studio), (error: unknown) => error instanceof BoothError && error.status === 503);
  });

  it('follows a ticket from waiting to ready, tells failures plainly, and only answers for its own', async () => {
    const { studio, jobs } = fakeStudio();
    const job = await startBoothShot(await art(), { scene: 'paper', kind: 'sticker' }, studio);
    assert.deepEqual(await boothProgress(job.id, studio), { state: 'waiting' });
    jobs.set(job.id, { status: 'running' }); assert.deepEqual(await boothProgress(job.id, studio), { state: 'developing' });
    jobs.set(job.id, { status: 'completed', result: { filename: 'img_1.png' } });
    assert.deepEqual(await boothProgress(job.id, studio), { state: 'ready', filename: 'img_1.png' });
    assert.equal(await boothOwns('img_1.png', studio), true); assert.equal(await boothOwns('someone-elses.png', studio), false);
    jobs.set(job.id, { status: 'failed', error: 'The picture maker refused this one.' });
    assert.deepEqual(await boothProgress(job.id, studio), { state: 'failed', why: 'The picture maker refused this one.' });
    jobs.delete(job.id);
    assert.match(((await boothProgress(job.id, studio)) as { why: string }).why, /restarted before this picture finished/);
    jobs.set('job_99', { status: 'completed', result: { filename: 'studio.png' } });
    assert.equal(await boothProgress('job_99', studio), null, 'a Studio job is not the booth\'s to show');
    assert.equal(await boothOwns('studio.png', studio), false);
  });
});
