// Cross-browser app-settings sync against /api/app-settings (NOT
// /api/settings — that's the agent-config KV route, which shadowed this
// blob's original path for two months). The server stores a single JSON
// blob keyed per install; theme, contacts and the rest of appSettings
// all live inside it so phone and laptop see the same prefs without
// manual export/import.
//
// localStorage still acts as the fast-path cache for first paint; this
// just keeps the server copy fresh and seeds new browsers from it.

import { apiFetch } from './api';
import type { AppSettings, AppTheme, ContactProfile } from '../types';
import { ASSET_PREFIX, findAssetRefs, swapStrings } from '../lib/sync-format';

export interface ServerSettingsBlob {
  theme?: AppTheme;
  contacts?: Record<string, ContactProfile>;
  appSettings?: Partial<AppSettings>;
  // Small localStorage strings that ride along so the server copy is a
  // complete setup: reactions/bookmarks, Studio picks, game bests, radar
  // notes (see EXTRA_KEYS in components/SetupSync.tsx). Applied only by
  // the explicit "bring my setup here" flow, never by passive reconcile.
  extras?: Record<string, string>;
}

// Why an error class instead of just returning null: the previous code
// returned null for both "server legitimately has no blob yet" and
// "fetch failed" (network blip, 401, parse error). The caller couldn't
// tell them apart, so it marked hydration complete on failure too —
// and the push-on-state-change effect then overwrote the server's real
// data with the local defaults. Throwing on failure lets the caller
// keep hydration blocked when the server's answer is unknown.
export class SettingsSyncError extends Error {
  constructor(public reason: 'network' | 'unauth' | 'server' | 'parse', message?: string) {
    super(message ?? reason);
    this.name = 'SettingsSyncError';
  }
}

// Returns the blob on success (null = server confirmed empty, please
// seed me); throws SettingsSyncError on any failure.
export async function fetchServerSettings(): Promise<ServerSettingsBlob | null> {
  let res: Response;
  try {
    res = await apiFetch('/api/app-settings');
  } catch (e) {
    throw new SettingsSyncError('network', e instanceof Error ? e.message : 'network error');
  }
  if (res.status === 401 || res.status === 403) {
    throw new SettingsSyncError('unauth', `auth (${res.status})`);
  }
  if (!res.ok) {
    throw new SettingsSyncError('server', `server (${res.status})`);
  }
  let data: { settings?: ServerSettingsBlob | null };
  try {
    data = await res.json();
  } catch {
    throw new SettingsSyncError('parse', 'invalid response');
  }
  const settings = (data?.settings as ServerSettingsBlob | null) ?? null;
  if (!settings || findAssetRefs(settings).size === 0) return settings;
  try {
    return await unpackPictures(settings);
  } catch (e) {
    // A picture we can't fetch means the house's answer isn't whole yet:
    // treat it like a failed fetch so hydration stays blocked.
    throw new SettingsSyncError('network', e instanceof Error ? e.message : 'a picture could not be fetched');
  }
}

// ── pictures travel as house assets ──────────────────────────────────────
// A wallpaper and a contact photo rode inside the
// JSON as data: URLs, so the saved setup was 6.8 MB. Every setting change
// re-sent all of it and every app resume pulled all of it back, and on a
// phone connection the upload kept dying halfway. Big pictures now go once
// to the content-addressed /api/app-assets store (the same one look-sync
// uses) and the setup carries "bl-asset:<sha256>" in their place. The phone
// swaps them back on pull, so App state still holds plain data: URLs.

const PICTURE_INLINE_MAX = 64 * 1024;
const urlBySha = new Map<string, string>(); // sha -> data URL
const shaByUrl = new Map<string, string>(); // data URL -> sha (already on the house)

function bigDataUrls(v: unknown, out = new Set<string>()): Set<string> {
  if (typeof v === 'string') { if (v.startsWith('data:') && v.length > PICTURE_INLINE_MAX && v.includes(';base64,')) out.add(v); }
  else if (Array.isArray(v)) v.forEach((x) => bigDataUrls(x, out));
  else if (v && typeof v === 'object') Object.values(v as object).forEach((x) => bigDataUrls(x, out));
  return out;
}

function dataUrlBytes(u: string): { bytes: Uint8Array; type: string } {
  const comma = u.indexOf(',');
  const type = u.slice(5, comma).split(';')[0] || 'application/octet-stream';
  const bin = atob(u.slice(comma + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, type };
}

async function bytesToDataUrl(bytes: Uint8Array, type: string): Promise<string> {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${type};base64,${btoa(bin)}`;
}

async function shaHex(bytes: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

async function packPictures<T>(value: T, urls: Set<string>): Promise<T> {
  const map = new Map<string, string>();
  for (const u of urls) {
    let sha = shaByUrl.get(u);
    if (!sha) {
      const { bytes, type } = dataUrlBytes(u);
      const local = await shaHex(bytes);
      const head = await apiFetch(`/api/app-assets/${local}`, { method: 'HEAD' });
      if (head.ok) sha = local;
      else {
        const res = await apiFetch('/api/app-assets', { method: 'PUT', headers: { 'Content-Type': type }, body: new Blob([bytes], { type }) });
        if (!res.ok) throw new Error(res.status === 413 ? 'A picture is over the 25 MB limit.' : `Picture upload failed (HTTP ${res.status}).`);
        const { id } = await res.json() as { id?: unknown };
        if (typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id)) throw new Error('Picture upload gave no id.');
        sha = id;
      }
      shaByUrl.set(u, sha); urlBySha.set(sha, u);
    }
    map.set(u, ASSET_PREFIX + sha);
  }
  return swapStrings(value, map);
}

async function unpackPictures<T>(value: T): Promise<T> {
  const map = new Map<string, string>();
  for (const ref of findAssetRefs(value)) {
    const sha = ref.slice(ASSET_PREFIX.length);
    let url = urlBySha.get(sha);
    if (!url) {
      const res = await apiFetch(`/api/app-assets/${sha}`);
      if (!res.ok) throw new Error(`a picture is missing from the house (HTTP ${res.status})`);
      const type = (res.headers.get('Content-Type') || 'application/octet-stream').split(';')[0].trim();
      url = await bytesToDataUrl(new Uint8Array(await res.arrayBuffer()), type);
      urlBySha.set(sha, url); shaByUrl.set(url, sha);
    }
    map.set(ref, url);
  }
  return swapStrings(value, map);
}

export const MAX_SETTINGS_PAYLOAD_BYTES = 10 * 1024 * 1024;
export type SettingsWriteResult = { ok: true } | { ok: false; error: string };

/** Match the server's bounded general JSON parser, including the envelope.
 * Never log the serialized setup: legacy settings may contain service keys. */
export function serializeSettingsSnapshot(blob: ServerSettingsBlob): string {
  let body: string;
  try { body = JSON.stringify({ settings: blob }); }
  catch { throw new Error('Settings could not be serialized. Your saved setup is unchanged.'); }
  if (new TextEncoder().encode(body).byteLength > MAX_SETTINGS_PAYLOAD_BYTES) {
    throw new Error('This setup exceeds the 10 MB sync limit. Use library image assets or reduce inline wallpaper/preset data before saving.');
  }
  return body;
}

// Old in-flight snapshots finish before a newer explicit Apply. This avoids a
// slow older PUT arriving last and overwriting an acknowledged new look.
let settingsWrites: Promise<unknown> = Promise.resolve();
export async function pushServerSettingsDetailed(blob: ServerSettingsBlob): Promise<SettingsWriteResult> {
  let body: string;
  const pictures = bigDataUrls(blob);
  try {
    // Snapshot now, so later draft edits can't change a queued write.
    body = pictures.size ? JSON.stringify({ settings: blob }) : serializeSettingsSnapshot(blob);
  } catch (cause) { return { ok: false, error: cause instanceof Error ? cause.message : 'Settings are too large to sync.' }; }
  const write = async (): Promise<SettingsWriteResult> => {
  if (pictures.size) {
    try {
      const snapshot = (JSON.parse(body) as { settings: ServerSettingsBlob }).settings;
      body = serializeSettingsSnapshot(await packPictures(snapshot, pictures));
    } catch (cause) {
      return { ok: false, error: cause instanceof Error ? cause.message : 'Could not reach the server. Your locally saved settings are waiting to sync.' };
    }
  }
  try {
    const res = await apiFetch('/api/app-settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    if (res.ok) return { ok: true };
    return { ok: false, error: res.status === 413 ? 'The server refused this setup because it exceeds its size limit.'
      : res.status === 401 || res.status === 403 ? 'Sign in again before syncing your settings.' : `Settings sync failed (HTTP ${res.status}).` };
  } catch {
    return { ok: false, error: 'Could not reach the server. Your locally saved settings are waiting to sync.' };
  }
  };
  const pending = settingsWrites.then(write, write);
  settingsWrites = pending.then(() => undefined, () => undefined);
  return pending;
}

export async function pushServerSettings(blob: ServerSettingsBlob): Promise<boolean> {
  return (await pushServerSettingsDetailed(blob)).ok;
}
