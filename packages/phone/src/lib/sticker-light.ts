// The light every stuck sticker catches. With nothing else to go on it rests up and to the left, so a foil is never unlit. When you switch
// "follow my phone" on, the phone's tilt moves it.
import { setTilt } from '../vendor/stickers/index.js';

export const TILT_PREF = 'virelle.stickers.tilt';
/** Where the light sits when the phone is not moving it: up and to the left. */
export const REST_LIGHT = { x: -0.42, y: -0.5 } as const;
/** Degrees of tilt that carry the light from the middle to an edge. */
const REACH = 24;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Where the light goes for a tilt, in degrees away from how she is holding the phone. */
export function tiltToLight(dGamma: number, dBeta: number): { x: number; y: number } {
  return { x: clamp(REST_LIGHT.x + dGamma / REACH, -1, 1), y: clamp(REST_LIGHT.y + dBeta / REACH, -1, 1) };
}
/** How she holds the phone drifts; the resting pose follows it slowly, so the light settles back. */
export const easeBase = (base: number, now: number, k = 0.012) => base + (now - base) * k;

export type TiltAnswer = 'on' | 'refused' | 'none';
type Asker = { requestPermission?: () => Promise<string> };

let listening = false, heardAt = 0, base: { g: number; b: number } | null = null, queued = false, last = { x: 9, y: 9 };

function onTilt(e: DeviceOrientationEvent) {
  if (e.gamma == null || e.beta == null) return;
  heardAt = Date.now();
  base = base ? { g: easeBase(base.g, e.gamma), b: easeBase(base.b, e.beta) } : { g: e.gamma, b: e.beta };
  const next = tiltToLight(e.gamma - base.g, e.beta - base.b);
  if (Math.abs(next.x - last.x) < 0.012 && Math.abs(next.y - last.y) < 0.012) return;
  last = next;
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; setTilt(last.x, last.y, true); });
}

/** The light at rest. Safe to call any time. */
export function restLight() { try { setTilt(REST_LIGHT.x, REST_LIGHT.y, true); } catch { /* no engine, no light */ } }

/** Ask the phone for its tilt. On an iPhone this must come straight from a tap. */
export async function startTilt(): Promise<TiltAnswer> {
  if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') return 'none';
  try {
    const ask = (DeviceOrientationEvent as unknown as Asker).requestPermission;
    if (typeof ask === 'function' && (await ask.call(DeviceOrientationEvent)) !== 'granted') return 'refused';
  } catch { return 'refused'; }
  if (!listening) { window.addEventListener('deviceorientation', onTilt); listening = true; }
  base = null;
  await new Promise((r) => setTimeout(r, 1200));
  if (Date.now() - heardAt < 1500) return 'on';
  stopTilt();
  return 'none';
}

export function stopTilt() {
  if (listening) { window.removeEventListener('deviceorientation', onTilt); listening = false; }
  base = null; last = { x: 9, y: 9 };
  restLight();
}

export const tiltWanted = () => { try { return localStorage.getItem(TILT_PREF) === 'on'; } catch { return false; } };
export const rememberTilt = (on: boolean) => { try { if (on) localStorage.setItem(TILT_PREF, 'on'); else localStorage.removeItem(TILT_PREF); } catch { /* fine */ } };

/** On opening the app: rest the light, and pick the tilt back up if she had it on. An iPhone only allows that from a tap, so wait for her first one. */
export function wakeLight(): () => void {
  restLight();
  if (!tiltWanted() || typeof window === 'undefined') return () => {};
  const go = () => { void startTilt(); };
  const needsTap = typeof DeviceOrientationEvent !== 'undefined' && typeof (DeviceOrientationEvent as unknown as Asker).requestPermission === 'function';
  if (!needsTap) { go(); return stopTilt; }
  const once = (e: Event) => { if (!e.isTrusted) return; document.removeEventListener('click', once, true); go(); };
  document.addEventListener('click', once, true);
  return () => { document.removeEventListener('click', once, true); stopTilt(); };
}
