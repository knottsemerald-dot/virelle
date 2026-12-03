/**
 * Saving a served file to the device without ever trapping iOS Home-Screen PWAs
 * on an inescapable white attachment preview screen.
 *
 * Why `?download=1` anchor navigation broke on iPhone:
 * Navigating an `<a>` to `Content-Disposition: attachment` (or even clicking a
 * `blob:` download anchor inside `navigator.standalone === true`) replaces the
 * entire iOS standalone webview with QuickLook's white file stub — which has no
 * Back or Done button.
 *
 * Instead:
 * 1. Fetch same-origin bytes via authenticated `apiFetch` (without `?download=1`)
 *    and keep a tiny 3-file warm Blob cache so viewers can pre-fetch on open.
 * 2. In Capacitor native shells, share via Capacitor Filesystem + Share.
 * 3. On mobile / touch / standalone devices where `navigator.canShare({ files })`
 *    is supported, invoke `navigator.share({ files: [file] })` synchronously on a
 *    warm cache (opening the native iOS sheet with "Save Image" straight to Photos,
 *    never leaving the app). If a cold fetch outlasts Safari's user-activation
 *    window, retain the warm Blob and surface a one-tap "Save to phone" pill.
 * 4. On desktop mouse browsers, download a local `blob:` object URL cleanly.
 */

import { apiFetch } from '../bytelight/api';

export type SaveDeviceResult = 'shared' | 'downloaded' | 'cancelled' | 'ready' | 'external';

export interface DeviceSaveDependencies {
  baseUrl: string;
  fetchFile: (url: string, init: RequestInit) => Promise<Response>;
  preferShareSheet?: () => boolean;
  isStandaloneIos?: () => boolean;
  canShare?: (data: ShareData) => boolean;
  share?: (data: ShareData) => Promise<void>;
  hasActivation?: () => boolean;
  nativeShare?: (file: File) => Promise<void>;
  downloadBlob: (file: File) => void;
  openExternal: (url: string) => void;
}

const MAX_BYTES = 64 * 1024 * 1024;

const MIME_EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'application/pdf': 'pdf',
  'application/zip': 'zip',
  'application/json': 'json',
  'text/plain': 'txt',
  'text/markdown': 'md',
  'text/csv': 'csv',
};

const UUID_STEM_RE = /^([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isStandaloneIosWebApp(nav: Navigator | undefined = typeof navigator !== 'undefined' ? navigator : undefined): boolean {
  if (!nav) return false;
  const standalone = (nav as Navigator & { standalone?: boolean }).standalone === true;
  if (!standalone) return false;
  const ua = nav.userAgent || '';
  return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && (nav.maxTouchPoints ?? 0) > 1);
}

export function isMobileOrStandaloneSaveEnvironment(
  win: Window | undefined = typeof window !== 'undefined' ? window : undefined,
  nav: Navigator | undefined = typeof navigator !== 'undefined' ? navigator : undefined,
): boolean {
  if (!nav) return false;
  if ((nav as Navigator & { standalone?: boolean }).standalone === true) return true;
  if (win?.matchMedia?.('(display-mode: standalone)').matches) return true;
  const ua = nav.userAgent || '';
  if (/iPhone|iPad|iPod|Android|Mobile/i.test(ua)) return true;
  if (/Macintosh/i.test(ua) && (nav.maxTouchPoints ?? 0) > 1) return true;
  return false;
}

function cleanFileName(rawUrl: string, mime: string, suggestedName?: string): string {
  const mappedExt = MIME_EXTENSIONS[mime];
  if (suggestedName && suggestedName.trim()) {
    const trimmed = suggestedName.trim();
    const dotMatch = trimmed.match(/^(.*)\.([a-zA-Z0-9]{1,8})$/);
    const rawStem = (dotMatch ? dotMatch[1] : trimmed).replace(/[^a-zA-Z0-9._ -]/g, '-').trim().slice(0, 100) || 'virelle-file';
    const ext = mappedExt || (dotMatch ? dotMatch[2].toLowerCase() : 'bin');
    return `${rawStem}.${ext}`;
  }

  let pathSegment = '';
  try {
    const parsed = new URL(rawUrl);
    pathSegment = decodeURIComponent(parsed.pathname.split('/').pop() || '');
  } catch {
    pathSegment = '';
  }
  const dotMatch = pathSegment.match(/^(.*)\.([a-zA-Z0-9]{1,8})$/);
  const stemCandidate = dotMatch ? dotMatch[1] : pathSegment;
  const urlExt = dotMatch ? dotMatch[2].toLowerCase() : '';
  const ext = mappedExt || urlExt || 'bin';

  const uuidMatch = stemCandidate.match(UUID_STEM_RE);
  if (uuidMatch) {
    return `virelle-${uuidMatch[1].toLowerCase()}.${ext}`;
  }
  const safeStem = stemCandidate.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/^-+|-+$/g, '').slice(0, 100);
  if (!safeStem || safeStem === 'files' || safeStem === 'download') {
    return `virelle-file.${ext}`;
  }
  return `${safeStem}.${ext}`;
}

export function downloadLocalBlobFile(
  file: File,
  documentObject: Document = document,
  urls: Pick<typeof URL, 'createObjectURL' | 'revokeObjectURL'> = URL,
  schedule: (fn: () => void, ms: number) => unknown = setTimeout,
): void {
  const anchor = documentObject.createElement('a');
  if (!('download' in anchor)) {
    throw new Error('This browser cannot download files directly.');
  }
  const href = urls.createObjectURL(file);
  try {
    anchor.href = href;
    anchor.download = file.name;
    documentObject.body.appendChild(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    schedule(() => urls.revokeObjectURL(href), 60_000);
  }
}

async function shareCapacitorFile(file: File): Promise<void> {
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([
    import('@capacitor/filesystem'),
    import('@capacitor/share'),
  ]);
  if (!(await Share.canShare()).value) {
    throw new Error('File sharing is unavailable on this device.');
  }
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not prepare the file for saving.'));
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.readAsDataURL(file);
  });
  const path = `virelle-save-${crypto.randomUUID()}-${file.name}`;
  try {
    const written = await Filesystem.writeFile({ path, data, directory: Directory.Cache });
    await Share.share({ files: [written.uri], dialogTitle: 'Save to device' });
  } finally {
    setTimeout(() => {
      void Filesystem.deleteFile({ path, directory: Directory.Cache }).catch(() => {});
    }, 60_000);
  }
}

export function createDeviceFileSaver(deps: DeviceSaveDependencies) {
  const cache = new Map<string, Blob>();
  const pending = new Map<string, Promise<Blob>>();
  const controllers = new Set<AbortController>();
  let epoch = 0;

  const resolveSameOrigin = (src: string): string | null => {
    try {
      const base = new URL(deps.baseUrl);
      const url = new URL(src, base);
      if (!['http:', 'https:'].includes(url.protocol)) return null;
      if (url.origin !== base.origin) return null;
      url.searchParams.delete('download');
      return url.toString();
    } catch {
      return null;
    }
  };

  const prepare = async (src: string): Promise<Blob | null> => {
    const url = resolveSameOrigin(src);
    if (!url) return null;
    const cached = cache.get(url);
    if (cached) return cached;
    if (pending.has(url)) return pending.get(url)!;
    if (pending.size >= 3) {
      throw new Error('Please wait for the current file saves to finish.');
    }
    const controller = new AbortController();
    const started = epoch;
    controllers.add(controller);
    const timeout = setTimeout(() => controller.abort(), 30_000);
    const operation = (async () => {
      const response = await deps.fetchFile(url, { credentials: 'include', signal: controller.signal });
      if (!response.ok) {
        throw new Error(`Could not load the file for saving (HTTP ${response.status}).`);
      }
      if (Number(response.headers.get('content-length')) > MAX_BYTES) {
        throw new Error('This file is too large to save in-app.');
      }
      const rawBlob = await response.blob();
      const headerMime = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      const blobMime = (rawBlob.type || '').split(';')[0].trim().toLowerCase();
      const mime = blobMime || headerMime || 'application/octet-stream';
      if (started !== epoch || controller.signal.aborted) {
        throw new DOMException('Save preparation cancelled', 'AbortError');
      }
      if (!rawBlob.size) {
        throw new Error('The server returned an empty file.');
      }
      if (rawBlob.size > MAX_BYTES) {
        throw new Error('This file is too large to save in-app.');
      }
      if (mime === 'text/html' && !/\.html?$/i.test(new URL(url).pathname)) {
        throw new Error('The server returned a web page instead of the requested file.');
      }
      const normalized = rawBlob.type === mime ? rawBlob : new Blob([rawBlob], { type: mime });
      if (started === epoch && !controller.signal.aborted) {
        cache.set(url, normalized);
        while (cache.size > 3 || [...cache.values()].reduce((sum, item) => sum + item.size, 0) > MAX_BYTES) {
          cache.delete(cache.keys().next().value!);
        }
      }
      return normalized;
    })().finally(() => {
      clearTimeout(timeout);
      controllers.delete(controller);
      if (pending.get(url) === operation) pending.delete(url);
    });
    pending.set(url, operation);
    return operation;
  };

  const save = async (src: string, suggestedName?: string): Promise<SaveDeviceResult> => {
    const url = resolveSameOrigin(src);
    if (!url) {
      deps.openExternal(src);
      return 'external';
    }
    // Warm cache preserves iOS WebKit's synchronous tap activation with zero awaits.
    let blob = cache.get(url);
    const cold = !blob;
    if (!blob) {
      const prepared = await prepare(src);
      if (!prepared) {
        deps.openExternal(src);
        return 'external';
      }
      blob = prepared;
    }
    const mime = (blob.type || 'application/octet-stream').split(';')[0].toLowerCase();
    const file = new File([blob], cleanFileName(url, mime, suggestedName), { type: mime });

    try {
      if (deps.nativeShare) {
        await deps.nativeShare(file);
        return 'shared';
      }
      const shouldPreferShare = deps.preferShareSheet ? deps.preferShareSheet() : true;
      const data: ShareData = { files: [file] };
      if (shouldPreferShare && deps.share && deps.canShare?.(data)) {
        if (deps.hasActivation?.() === false) return 'ready';
        try {
          await deps.share(data);
          return 'shared';
        } catch (error) {
          if ((error as Error).name === 'NotAllowedError') {
            if (cold) return 'ready';
            throw new Error('The device blocked file sharing. Please tap Save again directly.');
          }
          throw error;
        }
      }
      if (deps.isStandaloneIos?.()) {
        throw new Error('This file cannot save directly inside the Home Screen web app because iOS file sharing is unavailable.');
      }
      deps.downloadBlob(file);
      return 'downloaded';
    } catch (error) {
      if ((error as Error).name === 'AbortError' || /(?:user )?cancel(?:led|ed)/i.test((error as Error).message || '')) {
        return 'cancelled';
      }
      throw error;
    }
  };

  const clear = () => {
    epoch++;
    for (const c of controllers) c.abort();
    controllers.clear();
    pending.clear();
    cache.clear();
  };

  return { prepare, save, clear };
}

let defaultSaver: ReturnType<typeof createDeviceFileSaver> | null = null;

function getDefaultSaver(): ReturnType<typeof createDeviceFileSaver> {
  if (!defaultSaver) {
    const native = (window as typeof window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() === true;
    defaultSaver = createDeviceFileSaver({
      baseUrl: window.location.href,
      fetchFile: (url, init) => apiFetch(url, init),
      preferShareSheet: () => isMobileOrStandaloneSaveEnvironment(),
      isStandaloneIos: () => isStandaloneIosWebApp(),
      canShare: typeof navigator.canShare === 'function' ? (data) => navigator.canShare(data) : undefined,
      share: typeof navigator.share === 'function' ? (data) => navigator.share(data) : undefined,
      hasActivation: () => navigator.userActivation?.isActive ?? true,
      ...(native ? { nativeShare: shareCapacitorFile } : {}),
      downloadBlob: (file) => downloadLocalBlobFile(file),
      openExternal: (url) => { window.open(url, '_blank', 'noopener,noreferrer'); },
    });
  }
  return defaultSaver;
}

let activeBannerCleanup: (() => void) | null = null;

function showDeviceSaveBanner(message: string, actionLabel?: string, onAction?: () => void): void {
  if (typeof document === 'undefined') return;
  activeBannerCleanup?.();
  const host = document.createElement('div');
  host.setAttribute('role', 'status');
  host.style.cssText = [
    'position:fixed',
    'left:50%',
    'bottom:calc(env(safe-area-inset-bottom, 0px) + 1.25rem)',
    'transform:translateX(-50%)',
    'z-index:250',
    'display:flex',
    'align-items:center',
    'gap:10px',
    'max-width:calc(100vw - 2rem)',
    'padding:10px 14px',
    'border-radius:9999px',
    'background:rgba(15,15,20,0.94)',
    'border:1px solid rgba(255,255,255,0.18)',
    'color:#ffffff',
    'font-size:13px',
    'box-shadow:0 12px 32px rgba(0,0,0,0.45)',
    'backdrop-filter:blur(12px)',
  ].join(';');

  const label = document.createElement('span');
  label.textContent = message;
  host.appendChild(label);

  let timer: ReturnType<typeof setTimeout> | null = null;
  const dismiss = () => {
    if (timer) clearTimeout(timer);
    host.remove();
    if (activeBannerCleanup === dismiss) activeBannerCleanup = null;
  };
  activeBannerCleanup = dismiss;

  if (actionLabel && onAction) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = actionLabel;
    btn.style.cssText = 'padding:5px 12px;border-radius:9999px;background:#ffffff;color:#0b0b0f;font-weight:600;font-size:12px;white-space:nowrap;';
    btn.onclick = (e) => {
      e.stopPropagation();
      dismiss();
      onAction();
    };
    host.appendChild(btn);
  }

  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = '✕';
  close.setAttribute('aria-label', 'Dismiss');
  close.style.cssText = 'padding:2px 6px;color:rgba(255,255,255,0.65);font-size:12px;';
  close.onclick = (e) => {
    e.stopPropagation();
    dismiss();
  };
  host.appendChild(close);

  document.body.appendChild(host);
  timer = setTimeout(dismiss, actionLabel ? 12_000 : 5_000);
}

/** Pre-fetch a same-origin image/file so iOS can open its Save sheet on the very first tap. */
export function prepareSaveToDevice(src: string): void {
  if (typeof window === 'undefined' || !src) return;
  void getDefaultSaver().prepare(src).catch(() => {});
}

function sameOriginSaveUrl(src: string): string | null {
  try {
    const url = new URL(src, window.location.href);
    if (url.origin !== window.location.origin) return null;
    url.searchParams.set('download', '1');
    return url.toString();
  } catch {
    return null;
  }
}

/** Legacy href helper retained for non-navigating callers; prefer `saveToDevice` on mobile. */
export function saveHref(src: string): string {
  return sameOriginSaveUrl(src) ?? src;
}

/** Trigger an in-app save without navigating away or trapping iOS standalone PWAs. */
export async function saveToDevice(
  src: string,
  suggestedName?: string,
  options?: { suppressBanner?: boolean },
): Promise<SaveDeviceResult> {
  try {
    const result = await getDefaultSaver().save(src, suggestedName);
    if (result === 'ready' && !options?.suppressBanner) {
      showDeviceSaveBanner('Ready to save', 'Save to phone', () => {
        void saveToDevice(src, suggestedName, options);
      });
    }
    return result;
  } catch (error) {
    if (!options?.suppressBanner) {
      showDeviceSaveBanner(error instanceof Error ? error.message : 'Could not save file.');
    }
    throw error;
  }
}
