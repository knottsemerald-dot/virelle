import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Copy, ExternalLink, Loader2, Unplug } from 'lucide-react';
import { apiFetch } from '../bytelight';
import { cn } from '../lib/utils';
import type { ThemeConfig } from '../lib/theme';
import { copyToClipboard } from '../lib/clipboard';
import { DeskWin, deskLookOn } from './DeskBits';
import { DeskAsk } from './cc/CcDeskBits';
import { Pass, DeskWait } from './IntegrationsDeskBits';

type Status = { configured: boolean; connected: boolean; account?: string; redirectUri?: string };

export function GoogleDriveApp({ themeConfig, themeMode }: { themeConfig: ThemeConfig; themeMode: 'light' | 'dark' }) {
  const colors = themeConfig[themeMode];
  const [status, setStatus] = useState<Status | null>(null);
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [asking, setAsking] = useState(false);
  const poll = useRef<ReturnType<typeof setInterval> | null>(null);
  const callback = status?.redirectUri || `${window.location.origin}/api/auth/google-drive/callback`;

  async function load() {
    const res = await apiFetch('/api/integrations/google-drive/status');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not read Google Drive status.');
    setStatus(data);
    return data as Status;
  }

  useEffect(() => {
    void load().catch((e) => setError(e instanceof Error ? e.message : 'Status failed.'));
    return () => { if (poll.current) clearInterval(poll.current); };
  }, []);

  async function configure() {
    if (!clientId.trim() || !clientSecret.trim()) { setError('Both OAuth fields are required.'); return; }
    setBusy(true); setError(null);
    try {
      const res = await apiFetch('/api/integrations/google-drive/configure', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clientId, clientSecret }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not save Google OAuth settings.');
      setClientId(''); setClientSecret(''); await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Setup failed.'); }
    finally { setBusy(false); }
  }

  async function connect() {
    setBusy(true); setError(null);
    try {
      const res = await apiFetch('/api/integrations/google-drive/login', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.error || 'Could not start Google sign-in.');
      window.open(data.url, '_blank', 'noopener,noreferrer');
      if (poll.current) clearInterval(poll.current);
      poll.current = setInterval(async () => {
        try {
          const next = await load();
          if (next.connected && poll.current) { clearInterval(poll.current); poll.current = null; setBusy(false); }
        } catch { /* keep polling while the sign-in window is open */ }
      }, 2000);
      setTimeout(() => { if (poll.current) { clearInterval(poll.current); poll.current = null; setBusy(false); } }, 120_000);
    } catch (e) { setError(e instanceof Error ? e.message : 'Connection failed.'); setBusy(false); }
  }

  async function disconnect(asked = false) {
    if (!asked && !window.confirm('Disconnect Google Drive from Virelle? Your files will not be changed.')) return;
    setBusy(true); setError(null);
    try {
      const res = await apiFetch('/api/integrations/google-drive/disconnect', { method: 'POST' });
      if (!res.ok) throw new Error('Disconnect failed.');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Disconnect failed.'); }
    finally { setBusy(false); }
  }

  async function copyCallback() {
    const ok = await copyToClipboard(callback);
    setCopied(ok);
    setError(ok ? null : 'Your phone refused clipboard access. Press and hold the address below to copy it.');
    if (ok) setTimeout(() => setCopied(false), 1800);
  }

  if (deskLookOn()) {
    const state = status?.connected ? 'connected' : status?.configured ? 'ready' : status ? 'setup needed' : 'reading…';
    return (
      <>
        <DeskWin title="google_drive.door" slot={4} right={state}>
          {!status && !error && <DeskWait what="the Google door" />}
          {status?.connected && (
            <>
              <Pass lamp="on" title="Google Drive & Docs" sub={status.account || 'Google account connected'}>
                <button type="button" className="dk-jbtn" disabled={busy} onClick={() => setAsking(true)}>disconnect</button>
              </Pass>
              <p className="dk-ig-note">We may search and read your Docs. We write only when you ask in the message you're sending. Wakes can never write.</p>
            </>
          )}
          {status && !status.connected && status.configured && (
            <>
              <Pass lamp="wait" tone="plain" title="Google Drive & Docs" sub={busy ? 'Waiting for you to finish in the browser.' : 'Set up. Nobody signed in yet.'} />
              <div className="dk-lrow dk-ig-bigrow"><button type="button" className="dk-lbig" disabled={busy} onClick={connect}>{busy ? 'WAITING…' : 'CONNECT GOOGLE ACCOUNT ▸'}</button></div>
            </>
          )}
          {status && !status.connected && !status.configured && (
            <>
              <div className="dk-ig-stepn"><i>1</i><div>In Google Cloud, make an OAuth client of type <u>Web application</u> and turn on the Drive and Docs APIs.<br /><button type="button" className="dk-jbtn" onClick={() => window.open('https://console.cloud.google.com/apis/credentials', '_blank', 'noopener,noreferrer')}>open Google Cloud ▸</button></div></div>
              <div className="dk-ig-stepn"><i>2</i><div>Paste this into <u>Authorized redirect URIs</u>. Don't open it. Google uses it to send you back here.<span className="dk-ig-addr">{callback}</span><button type="button" className="dk-jbtn" onClick={copyCallback}>{copied ? 'copied' : 'copy'}</button></div></div>
              <div className="dk-ig-stepn"><i>3</i><div>Give the house the two things Google hands you.
                <input className="dk-lfield" value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder="OAuth client ID" aria-label="OAuth client ID" />
                <input className="dk-lfield" type="password" value={clientSecret} onChange={(e) => setClientSecret(e.target.value)} placeholder="OAuth client secret" aria-label="OAuth client secret" />
              </div></div>
              <div className="dk-ltools"><span /><button type="button" className="dk-lbig" disabled={busy} onClick={configure}>{busy ? 'SAVING…' : 'SAVE SETUP ▸'}</button></div>
            </>
          )}
          {error && <p className="dk-ig-note" data-bad="" role="alert">{error}</p>}
        </DeskWin>
        <div className="dk-ig-pin">
          <b>house_rules.txt</b>
          <span>No bulk reading and no crawling your Drive in the background.</span>
          <span>Every search and read shows up in the tool receipts.</span>
          <span>Disconnect removes the house's key. It never deletes a Doc.</span>
        </div>
        {asking && <DeskAsk title="Disconnect Google Drive from Virelle?" detail="Your files will not be changed." yes="DISCONNECT" onYes={() => { setAsking(false); void disconnect(true); }} onNo={() => setAsking(false)} />}
      </>
    );
  }

  const button = 'rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50 flex items-center justify-center gap-2';
  return (
    <div className="space-y-3">
      <div data-appearance-card="" className={cn('rounded-2xl border p-4', colors.panelBg, colors.panelBorder)}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className={cn('font-semibold', colors.textMain)}>Google Drive & Docs</h3>
            <p className={cn('text-xs mt-1', colors.textMuted)}>One controlled doorway for Codex, Claude, Gemini/Neon, and read-only wakes.</p>
          </div>
          <div className={cn('text-xs font-semibold', status?.connected ? 'text-emerald-500' : colors.textMuted)}>
            {status?.connected ? 'Connected' : status?.configured ? 'Ready' : 'Setup needed'}
          </div>
        </div>

        {status?.connected ? (
          <div className="mt-4 space-y-3">
            <div className="flex items-center gap-2 text-sm text-emerald-500"><CheckCircle2 size={17} />{status.account || 'Google account connected'}</div>
            <p className={cn('text-xs', colors.textMuted)}>Companions may search and read Docs. Writes require your explicit request in the current interactive message; autonomous wakes cannot write.</p>
            <button disabled={busy} onClick={() => void disconnect()} className={cn(button, 'border', colors.panelBorder, colors.textMain)}><Unplug size={16} />Disconnect</button>
          </div>
        ) : status?.configured ? (
          <div className="mt-4">
            <button disabled={busy} onClick={connect} className={button} style={{ background: colors.accent, color: 'var(--bytelight-on-accent)' }}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <ExternalLink size={16} />}Connect Google account
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <p className={cn('text-xs', colors.textMuted)}>Create a Google Cloud OAuth client of type <b>Web application</b>, enable the Google Drive and Google Docs APIs, then paste the callback address below into <b>Authorized redirect URIs</b>.</p>
            <p className={cn('text-[11px] font-semibold', colors.textMain)}>Do not open this address. Google uses it to return you to Virelle after sign-in.</p>
            <div className={cn('rounded-xl border p-2 text-[11px] break-all select-all', colors.panelBorder, colors.textMain)}>{callback}</div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button type="button" onClick={copyCallback} className={cn(button, 'border', colors.panelBorder, colors.textMain)}>
                <Copy size={16} />{copied ? 'Copied' : 'Copy redirect URI'}
              </button>
              <button type="button" onClick={() => window.open('https://console.cloud.google.com/apis/credentials', '_blank', 'noopener,noreferrer')} className={cn(button, 'border', colors.panelBorder, colors.textMain)}>
                <ExternalLink size={16} />Open Google Cloud setup
              </button>
            </div>
            <input value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder="OAuth client ID" className={cn('w-full rounded-xl border bg-transparent px-3 py-2 text-sm', colors.panelBorder, colors.textMain)} />
            <input type="password" value={clientSecret} onChange={(e) => setClientSecret(e.target.value)} placeholder="OAuth client secret" className={cn('w-full rounded-xl border bg-transparent px-3 py-2 text-sm', colors.panelBorder, colors.textMain)} />
            <button disabled={busy} onClick={configure} className={button} style={{ background: colors.accent, color: 'var(--bytelight-on-accent)' }}>
              {busy && <Loader2 size={16} className="animate-spin" />}Save OAuth setup
            </button>
          </div>
        )}
        {error && <p className="text-xs mt-3 text-red-500">{error}</p>}
      </div>

      <div className={cn('rounded-2xl border p-4', colors.panelBg, colors.panelBorder)}>
        <h4 className={cn('text-sm font-semibold', colors.textMain)}>House boundaries</h4>
        <ul className={cn('text-xs mt-2 space-y-1.5', colors.textMuted)}>
          <li>• No automatic bulk ingestion or background Drive crawl.</li>
          <li>• Search and reads appear in the normal tool receipts.</li>
          <li>• Disconnect removes Virelle’s local token; it never deletes a Doc.</li>
        </ul>
      </div>
    </div>
  );
}
