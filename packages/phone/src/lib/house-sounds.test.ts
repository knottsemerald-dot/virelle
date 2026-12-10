import test from 'node:test';
import assert from 'node:assert/strict';
import { forListening, mixWithOtherAudio } from './house-sounds';

test('house sounds mix with her music instead of stopping it; a voice note she presses play on may take the speaker', () => {
  const nav = { audioSession: { type: 'playback' } };
  assert.equal(mixWithOtherAudio(nav), true);
  assert.equal(nav.audioSession.type, 'ambient');
  assert.equal(forListening(nav), true);
  assert.equal(nav.audioSession.type, 'playback');
});

test('a phone without that setting is left alone, and nothing throws', () => {
  assert.equal(mixWithOtherAudio({}), false);
  assert.equal(mixWithOtherAudio(undefined), false);
  const locked = { audioSession: Object.freeze({ type: 'auto' }) };
  assert.equal(mixWithOtherAudio(locked), false);
});

test('click sounds: twelve to choose from, unique ids, the original first; with nothing chosen it is her wood tock', async () => {
  const { CLICK_STYLES, clickStyle, clickTarget } = await import('./house-sounds');
  assert.equal(CLICK_STYLES.length, 12);
  assert.equal(new Set(CLICK_STYLES.map((s) => s.id)).size, 12);
  assert.equal(CLICK_STYLES[0].id, 'key');
  assert.equal(clickStyle(), 'tock'); // no storage here, so the default: her pick, the wood tock
  // The picker's own rows are skipped by the house click, so auditioning plays one sound, not two.
  const row = { getAttribute: (name: string) => (name === 'data-own-sound' ? '' : null) };
  assert.equal(clickTarget({ closest: () => row }), null);
  const plain = { getAttribute: () => null };
  assert.equal(clickTarget({ closest: () => plain }), plain);
});

// A fake phone: an asleep audio engine and a window that records listeners.
function fakePhone() {
  const listeners = new Map<string, Set<() => void>>();
  const timers: (() => void)[] = [];
  const target = {
    addEventListener: (e: string, f: () => void) => { if (!listeners.has(e)) listeners.set(e, new Set()); listeners.get(e)!.add(f); },
    removeEventListener: (e: string, f: () => void) => { listeners.get(e)?.delete(f); },
    setTimeout: (f: () => void) => { timers.push(f); return timers.length; },
    clearTimeout: (n: number) => { timers[n - 1] = () => undefined; },
  };
  const audio = {
    state: 'suspended' as string,
    resume() { this.state = 'running'; return Promise.resolve(); },
    addEventListener() {}, removeEventListener() {},
  };
  const touch = (e: string) => [...(listeners.get(e) ?? [])].forEach((f) => f());
  const listening = () => [...listeners.values()].reduce((n, s) => n + s.size, 0);
  return { target, audio, touch, listening, expire: () => timers.forEach((f) => f()) };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

test('a bird that landed while the phone slept still coos on the first touch, however late', async () => {
  const { whenAwake } = await import('./house-sounds');
  const p = fakePhone();
  let played = 0;
  whenAwake(p.audio as unknown as AudioContext, () => { played += 1; }, null, p.target as never);
  p.expire(); // an hour goes by: nothing gives up
  assert.equal(played, 0);
  p.touch('touchend'); // an iPhone counts the finished tap
  await tick();
  assert.equal(played, 1);
  assert.equal(p.listening(), 0, 'it stops listening once it has played');
});

test('other sounds still give up quietly when nobody touches the screen', async () => {
  const { whenAwake } = await import('./house-sounds');
  const p = fakePhone();
  let played = 0;
  whenAwake(p.audio as unknown as AudioContext, () => { played += 1; }, 20_000, p.target as never);
  p.expire();
  p.touch('pointerdown');
  await tick();
  assert.equal(played, 0);
  assert.equal(p.listening(), 0);
});
