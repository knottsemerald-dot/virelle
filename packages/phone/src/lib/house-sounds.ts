/**
 * The house's small sounds: quest fireworks and pigeon wings are made on the
 * spot by the phone's own audio engine; the coo is one short recording.
 *
 * Everything here is optional texture. One switch turns all of it off, nothing
 * plays before the owner has touched the screen, and every failure is silent.
 */

const KEY = 'bytelight.house-sounds';

export function houseSoundsOn(): boolean {
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
}
export function setHouseSounds(on: boolean): void {
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* private mode */ }
  window.dispatchEvent(new Event('bytelight:house-sounds'));
}

/**
 * The owner asked for house sounds even when the phone's ringer is off. An
 * iPhone treats sounds a page makes as "ambient" (silenced by the switch)
 * unless the page says they are playback, which it can since iOS 16.4. On
 * phones without that setting this does nothing and the switch still wins.
 * The speaker button in the house is the off switch now.
 */
export function throughSilentSwitch(nav: unknown = typeof navigator === 'undefined' ? undefined : navigator): boolean {
  try {
    const session = (nav as { audioSession?: { type?: string } } | undefined)?.audioSession;
    if (!session || !('type' in session)) return false;
    if (session.type !== 'playback') session.type = 'playback';
    return true;
  } catch { return false; }
}

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (!houseSoundsOn()) return null;
  try {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx ??= new Ctor();
    throughSilentSwitch();
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    return ctx;
  } catch { return null; }
}

/**
 * Phones keep an audio engine asleep until the screen is touched. A sound asked
 * for before that (a bird that landed while the app was closed) waits for the
 * next touch, for a little while, then gives up quietly.
 */
function whenAwake(c: AudioContext, play: () => void): void {
  if (c.state === 'running') { play(); return; }
  let done = false;
  const wake = () => { void c.resume().catch(() => undefined); };
  const finish = (run: boolean) => {
    if (done) return;
    done = true;
    c.removeEventListener('statechange', changed);
    window.removeEventListener('pointerdown', wake, true);
    window.clearTimeout(timer);
    if (run) play();
  };
  const changed = () => { if (c.state === 'running') finish(true); };
  const timer = window.setTimeout(() => finish(false), 20_000);
  c.addEventListener('statechange', changed);
  window.addEventListener('pointerdown', wake, true);
}

let noise: AudioBuffer | null = null;
function noiseBuffer(c: AudioContext): AudioBuffer {
  if (noise && noise.sampleRate === c.sampleRate) return noise;
  noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  return noise;
}

/** A burst of filtered noise: the body of a boom, a crackle or a wingbeat. */
function hiss(c: AudioContext, at: number, length: number, peak: number, filter: BiquadFilterType, from: number, to: number, q = 0.8): void {
  const source = c.createBufferSource();
  source.buffer = noiseBuffer(c);
  source.loop = true;
  const shape = c.createBiquadFilter();
  shape.type = filter;
  shape.Q.value = q;
  shape.frequency.setValueAtTime(from, at);
  shape.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + length);
  const gain = c.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + Math.min(0.02, length / 4));
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  source.connect(shape); shape.connect(gain); gain.connect(c.destination);
  source.start(at, Math.random() * 0.5);
  source.stop(at + length + 0.05);
}

function tone(c: AudioContext, at: number, length: number, peak: number, from: number, to: number, type: OscillatorType = 'sine'): void {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + length);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + Math.min(0.03, length / 3));
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain); gain.connect(c.destination);
  osc.start(at);
  osc.stop(at + length + 0.05);
}

/** Burst times (seconds after the tap) shared by the picture and the sound, so they land together. */
export const FIREWORK_BURSTS = [0.38, 0.78, 1.12] as const;

/** Whistle up, soft boom, crackle, and a scatter of glass chimes: once per burst. */
export function playQuestFireworks(): void {
  const c = audio();
  if (!c) return;
  const start = c.currentTime + 0.02;
  // A soft major-pentatonic scatter, so three bursts sound like a little tune, not an alarm.
  const chimes = [1318.5, 1568, 1760, 2093, 2349.3, 2637];
  FIREWORK_BURSTS.forEach((offset, n) => {
    const boom = start + offset;
    tone(c, boom - 0.34, 0.32, 0.035, 420 + n * 90, 1500 + n * 260);       // the rise
    tone(c, boom, 0.42, 0.16, 150 - n * 14, 42);                          // the thump
    hiss(c, boom, 0.5, 0.11, 'lowpass', 2600, 240);                       // the bloom
    for (let i = 0; i < 9; i += 1) hiss(c, boom + 0.12 + Math.random() * 0.55, 0.035, 0.035, 'highpass', 5200, 7400); // crackle
    for (let i = 0; i < 4; i += 1) {
      const pitch = chimes[(n * 2 + i * 2 + Math.floor(Math.random() * 2)) % chimes.length];
      tone(c, boom + 0.06 + i * 0.085, 0.7, 0.03, pitch, pitch * 0.995, 'triangle');
    }
  });
}

/** A handful of wingbeats, quickening as the bird gets going (or slowing as it settles). */
function wingbeats(c: AudioContext, at: number, landing: boolean): number {
  const gaps = landing ? [0.085, 0.09, 0.1, 0.115, 0.14, 0.17] : [0.15, 0.125, 0.105, 0.09, 0.08, 0.075, 0.07, 0.07];
  let t = at;
  gaps.forEach((gap, i) => {
    const fade = landing ? 1 - i / (gaps.length + 1) : 1 - (i / gaps.length) * 0.75; // a leaving bird gets farther away
    hiss(c, t, 0.07, 0.11 * fade, 'bandpass', 1500, 520, 0.9);
    hiss(c, t + 0.012, 0.05, 0.05 * fade, 'highpass', 3200, 2400);
    t += gap;
  });
  return t;
}

let coo: Promise<AudioBuffer | null> | null = null;
function cooBuffer(c: AudioContext): Promise<AudioBuffer | null> {
  coo ??= fetch('/sounds/pigeon-coo.mp3')
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('no coo'))))
    .then((bytes) => c.decodeAudioData(bytes))
    .catch(() => null);
  return coo;
}
/** Fetch the coo ahead of time so the first bird is not silent on a slow connection. */
export function warmPigeonSounds(): void {
  const c = audio();
  if (c) void cooBuffer(c);
}

/** The recorded coo; if it cannot be loaded, a hummed stand-in. */
function playCoo(c: AudioContext, at: number, volume: number): void {
  void cooBuffer(c).then((buffer) => {
    const when = Math.max(at, c.currentTime + 0.01);
    if (!buffer) {
      [0, 0.42].forEach((offset, i) => tone(c, when + offset, i ? 0.6 : 0.3, 0.09 * volume, i ? 470 : 430, i ? 360 : 500));
      return;
    }
    const source = c.createBufferSource();
    const gain = c.createGain();
    source.buffer = buffer;
    gain.gain.value = volume;
    source.connect(gain); gain.connect(c.destination);
    source.start(when);
  });
}

/** 'depart': a coo, then wings fading into the distance. 'arrive': wings settling, then a coo. */
export function playPigeon(kind: 'depart' | 'arrive'): void {
  const c = audio();
  if (!c) return;
  whenAwake(c, () => {
    const start = c.currentTime + 0.03;
    if (kind === 'depart') {
      playCoo(c, start, 0.8);
      wingbeats(c, start + 1.35, false);
    } else {
      const settled = wingbeats(c, start, true);
      playCoo(c, settled + 0.1, 0.9);
    }
  });
}
