import React, { useEffect, useState } from 'react';
import { Bot, RefreshCw, Loader2, ChevronRight } from 'lucide-react';
import { AppShell } from './AppShell';
import { Toggle } from './Toggle';
import { ThemeConfig } from '../lib/theme';
import { cn } from '../lib/utils';
import { apiFetch, useThreads } from '../bytelight';
import { DiscordRules } from './DiscordRules';
import { NamePicker, useDiscordDirectory, guildOptions, channelOptions, userOptions } from './DiscordPickers';
import { createPortal } from 'react-dom';
import { DeskWin, deskLookOn } from './DeskBits';
import { DeskSwitch } from './DesktopLookCard';
import { Step, Strip, DeskWait } from './IntegrationsDeskBits';

interface DiscordAppProps {
  onClose: () => void;
  themeConfig: ThemeConfig;
  themeMode: 'light' | 'dark';
  embedded?: boolean;
}

interface DiscordStatus {
  enabled: boolean;
  hasToken: boolean;
  connected: boolean;
  username: string | null;
  guilds: number;
  messagesReceived: number;
  messagesProcessed: number;
  deferred: number;
  deferredPending: number;
  errors: number;
}

interface PairingEntry {
  code: string;
  userId: string;
  username: string | null;
  channelId: string;
  expiresAt: string;
  approvedAt?: string;
}

interface DiscordSettings {
  ownerUserId: string;
  requireMentionInGuilds: boolean;
  debounceMs: number;
  pairingExpiryMs: number;
  ownerActiveThresholdMin: number;
  deferPollIntervalMs: number;
  deferMaxAgeMs: number;
  /** How long a message waits for the room before Companion A and Companion B decide (ms). */
  judgeBeatMs: number;
  /** The longest that wait runs while somebody is still typing (ms). */
  judgeMaxWaitMs: number;
  /** Someone tags, replies to or names the operator → her phone is told, and nobody answers for her. */
  ownerMentions: boolean;
  allowedUsers: string[];
  allowedGuilds: string[];
  // discord.activeChannels is still stored and returned, but nothing in the
  // house has ever read it: the room gates do that job. Not shown.
  activeChannels?: string[];
  /** Where Discord talk lands: Home, one Discord thread, or each room its own. */
  routing?: 'home' | 'one' | 'per-room';
  /** Rooms that keep their own thread whatever the routing says. */
  ownThreadChannels?: string[];
  /** With routing 'home': a thread picked to stand in for Home (null = Home itself). */
  homeThreadId?: string | null;
}

/** The one "Where Discord talk lands" choice: a mode, or a picked thread. */
function landsValue(s: DiscordSettings): string {
  const mode = s.routing ?? 'home';
  if (mode === 'home' && s.homeThreadId) return `thread:${s.homeThreadId}`;
  return mode;
}

export function DiscordApp({ onClose, themeConfig, themeMode, embedded }: DiscordAppProps) {
  const colors = themeConfig[themeMode];
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<DiscordStatus | null>(null);
  const [pending, setPending] = useState<PairingEntry[]>([]);
  const [approved, setApproved] = useState<PairingEntry[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [settings, setSettings] = useState<DiscordSettings | null>(null);
  const threads = useThreads();
  const [showSettings, setShowSettings] = useState(false);
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [replacingToken, setReplacingToken] = useState(false);
  // Desktop look: the refresh slot in integrations.exe.
  const [menuSlot, setMenuSlot] = useState<HTMLElement | null>(null);
  useEffect(() => { setMenuSlot(document.getElementById('dk-ig-menu')); }, []);

  // Names for the id lists below: servers and rooms from Discord, people from the Users list.
  const directory = useDiscordDirectory();
  const [people, setPeople] = useState<Record<string, any>>({});
  useEffect(() => {
    if (!showSettings) return;
    apiFetch('/api/discord/rules')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (j?.users) setPeople(j.users); })
      .catch(() => undefined);
  }, [showSettings]);

  const enabled = status?.enabled ?? false;

  function flash(msg: string) {
    setMessage(msg);
    setTimeout(() => setMessage(null), 3000);
  }

  async function load() {
    try {
      const [statusRes, pairRes] = await Promise.all([
        apiFetch('/api/discord/status'),
        apiFetch('/api/discord/pairings'),
      ]);
      if (statusRes.ok) setStatus(await statusRes.json());
      if (pairRes.ok) {
        const data = await pairRes.json();
        setPending(data.pending || []);
        setApproved(data.approved || []);
      }
    } catch {
      setError('Failed to load Discord status');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function toggleGateway() {
    setBusy('toggle');
    setError(null);
    try {
      const res = await apiFetch('/api/discord/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !enabled }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Toggle failed');
      flash(!enabled ? 'Discord gateway starting…' : 'Discord gateway stopped');
      if (!enabled) await new Promise((r) => setTimeout(r, 2000));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle Discord');
    } finally {
      setBusy(null);
    }
  }

  async function saveToken() {
    const value = tokenInput.trim();
    if (!value) return;
    setBusy('token');
    setError(null);
    try {
      const res = await apiFetch('/api/secrets/discord_bot_token', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Failed to save token');
      setTokenInput('');
      flash('Bot token saved');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save token');
    } finally {
      setBusy(null);
    }
  }

  async function approve(code: string) {
    setBusy(`approve-${code}`);
    try {
      const res = await apiFetch(`/api/discord/pairings/${code}/approve`, { method: 'POST' });
      if (!res.ok) throw new Error((await res.json()).error || 'Approval failed');
      flash('Pairing approved');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve');
    } finally {
      setBusy(null);
    }
  }

  async function revoke(userId: string) {
    setBusy(`revoke-${userId}`);
    try {
      const res = await apiFetch(`/api/discord/pairings/${userId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error((await res.json()).error || 'Revocation failed');
      flash('Access revoked');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke');
    } finally {
      setBusy(null);
    }
  }

  async function loadSettings() {
    try {
      const res = await apiFetch('/api/discord/settings');
      if (res.ok) {
        setSettings(await res.json());
        setSettingsDirty(false);
      }
    } catch {
      setError('Failed to load settings');
    }
  }

  async function saveSettings() {
    if (!settings) return;
    setSavingSettings(true);
    setError(null);
    try {
      const res = await apiFetch('/api/discord/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Save failed');
      setSettings(await res.json());
      setSettingsDirty(false);
      flash('Settings saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSavingSettings(false);
    }
  }

  function patchSettings(partial: Partial<DiscordSettings>) {
    setSettings((prev) => (prev ? { ...prev, ...partial } : prev));
    setSettingsDirty(true);
  }

  const card = cn('rounded-2xl border p-3 mb-3', colors.panelBg, colors.panelBorder);
  const sectionTitle = cn('text-[11px] font-bold uppercase tracking-[0.12em] mb-2', colors.textMuted);

  function toggle(on: boolean, onClick: () => void, disabled?: boolean) {
    return <Toggle on={on} onClick={onClick} disabled={disabled} colors={colors} />;
  }

  function numField(label: string, value: number, onChange: (n: number) => void, hint?: string) {
    return (
      <label className="flex flex-col gap-1">
        <span className={cn('text-[11px]', colors.textMuted)}>{label}</span>
        <input
          type="number"
          defaultValue={value}
          onBlur={(e) => {
            const n = parseFloat(e.target.value);
            if (!isNaN(n) && n !== value) onChange(n);
          }}
          className={cn('rounded-md border px-2 py-1 text-xs bg-transparent', colors.panelBorder, colors.textMain)}
        />
        {hint && <span className={cn('text-[10px] italic', colors.textMuted)}>{hint}</span>}
      </label>
    );
  }

  if (deskLookOn()) {
    const lands = settings ? landsValue(settings) : 'home';
    const pickRow = (id: string, name: string, note: string) => (
      <div className="dk-lpick" data-on={lands === id || undefined}>
        <button type="button" aria-pressed={lands === id} onClick={() => patchSettings({ routing: id as DiscordSettings['routing'], homeThreadId: null })}>
          <i aria-hidden /><span><b>{name}</b><small>{note}</small></span>
        </button>
      </div>
    );
    const num = (label: string, note: string | undefined, shown: string, value: number, step: number, min: number, set: (n: number) => void) => (
      <div className="dk-lrow">
        <span className="dk-ig-grow">{label}{note && <small>{note}</small>}</span>
        <Step label={label} value={shown} min={value <= min} onMinus={() => set(Math.max(min, value - step))} onPlus={() => set(value + step)} />
      </div>
    );
    const tokenRow = (placeholder: string, after?: () => void) => (
      <div className="dk-lrow">
        <input className="dk-lfield" type="password" autoComplete="off" value={tokenInput} placeholder={placeholder} aria-label="Bot token" onChange={(e) => setTokenInput(e.target.value)} />
        <button type="button" className="dk-lbig" disabled={!tokenInput.trim() || busy === 'token'} onClick={async () => { await saveToken(); after?.(); }}>{busy === 'token' ? '…' : 'SAVE'}</button>
        {after && <button type="button" className="dk-jbtn" onClick={() => { setReplacingToken(false); setTokenInput(''); }}>cancel</button>}
      </div>
    );
    return (
      <AppShell embedded={embedded} title="Discord" icon={Bot} onClose={onClose} themeConfig={themeConfig} themeMode={themeMode}>
        {menuSlot && createPortal(<button type="button" className="dk-jbtn" aria-label="Refresh" disabled={loading} onClick={() => load()}>↻</button>, menuSlot)}
        {message && <DeskWin title="done.txt" tilt={2} className="dk-bpop"><p className="dk-ig-note" role="status">{message}</p></DeskWin>}
        {error && <DeskWin title="uh_oh.txt" tilt={0} className="dk-bpop"><p className="dk-ig-note" data-bad="" role="alert">{error}</p></DeskWin>}

        <DeskWin title="gateway.sys" slot={2} lamp={!!status?.connected && enabled} right={!status?.hasToken && !loading ? 'no token yet' : undefined}>
          {loading ? <DeskWait what="the gateway" /> : !status?.hasToken ? (
            <>
              <p className="dk-bline">No bot token<small>Paste the one from discord.com/developers, under Bot, Reset Token.</small></p>
              {tokenRow('bot token')}
            </>
          ) : (
            <>
              <div className="dk-lrow">
                <span className="dk-ig-grow">{!enabled ? 'Gateway off' : status.connected ? `Online as ${status.username}` : 'Connecting…'}<small>{enabled ? 'Connected to Discord and listening.' : 'Switch it on to connect to Discord and hear messages.'}</small></span>
                <DeskSwitch on={enabled} onChange={() => { if (busy !== 'toggle') void toggleGateway(); }} label="Discord gateway" />
              </div>
              {enabled && status.connected && (
                <div className="dk-ig-odo">
                  <div><b>{status.guilds}</b>servers</div>
                  <div><b>{status.messagesReceived}</b>heard</div>
                  <div><b>{status.messagesProcessed}</b>answered</div>
                  <div><b>{status.deferred ?? 0}</b>held</div>
                  <div data-bad={status.errors > 0 || undefined}><b>{status.errors}</b>errors</div>
                </div>
              )}
              {replacingToken ? tokenRow('new bot token', () => setReplacingToken(false)) : (
                <div className="dk-wk-foot"><button type="button" className="dk-wk-more" onClick={() => setReplacingToken(true)}>replace bot token</button></div>
              )}
            </>
          )}
        </DeskWin>

        {!loading && pending.length > 0 && (
          <DeskWin title="knocking/" slot={1} right={`${pending.length} waiting`}>
            {pending.map((p) => (
              <div key={p.code} className="dk-sk-file">
                <span className="dk-sk-doc" data-c="2" aria-hidden>?</span>
                <span className="dk-sk-name"><b>{p.username || p.userId}</b><small>code {p.code} · expires {new Date(p.expiresAt).toLocaleString()}</small></span>
                <button type="button" className="dk-lbig" disabled={busy === `approve-${p.code}`} onClick={() => approve(p.code)}>APPROVE</button>
              </div>
            ))}
          </DeskWin>
        )}

        {!loading && approved.length > 0 && (
          <DeskWin title="guest_list/" slot={4} right={`${approved.length} approved`}>
            {approved.map((p) => (
              <div key={p.userId} className="dk-sk-file">
                <span className="dk-sk-doc" aria-hidden>{(p.username || p.userId).trim().charAt(0).toUpperCase()}</span>
                <span className="dk-sk-name"><b>{p.username || p.userId}</b><small>approved {p.approvedAt ? new Date(p.approvedAt).toLocaleDateString() : 'some time ago'}</small></span>
                <button type="button" className="dk-jbtn" disabled={busy === `revoke-${p.userId}`} onClick={() => revoke(p.userId)}>revoke</button>
              </div>
            ))}
          </DeskWin>
        )}

        {!loading && (
          <DeskWin title="gateway.cfg" slot={3} right={<button type="button" className="dk-wk-more" aria-expanded={showSettings} onClick={() => { const next = !showSettings; setShowSettings(next); if (next && !settings) loadSettings(); }}>{showSettings ? 'fold ▴' : 'open ▾'}</button>}>
            {!showSettings && <p className="dk-bline">Where Discord talk lands, who we hear, and the timing.</p>}
            {showSettings && !settings && <DeskWait what="the settings" />}
            {showSettings && settings && (
              <>
                <Strip name="where Discord talk lands" />
                <div className="dk-ig-picks">
                  {pickRow('home', 'Home', 'With everything else.')}
                  {pickRow('one', 'one Discord thread', 'Every room lands in one thread called Discord, made the first time it is needed.')}
                  {pickRow('per-room', 'each room its own thread', 'Named for its server and room. Direct messages get their own too.')}
                  <div className="dk-lpick" data-on={lands.startsWith('thread:') || undefined}>
                    <button type="button" aria-pressed={lands.startsWith('thread:')} disabled={threads.length === 0} onClick={() => { if (!lands.startsWith('thread:') && threads[0]) patchSettings({ routing: 'home', homeThreadId: threads[0].id }); }}>
                      <i aria-hidden /><span><b>a room I pick</b><small>{lands.startsWith('thread:') ? `All of it goes to ${threads.find((t) => t.id === settings.homeThreadId)?.name ?? 'a thread that is gone'}.` : 'All of it goes to one thread you choose.'}</small></span>
                    </button>
                  </div>
                  {lands.startsWith('thread:') && (
                    <select className="dk-lfield" aria-label="The thread Discord lands in" value={settings.homeThreadId ?? ''} onChange={(e) => patchSettings({ routing: 'home', homeThreadId: e.target.value })}>
                      {settings.homeThreadId && !threads.some((t) => t.id === settings.homeThreadId) && <option value={settings.homeThreadId}>A thread that's gone</option>}
                      {threads.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                  )}
                </div>
                {(settings.routing ?? 'home') !== 'per-room' && (
                  <NamePicker desk addWord="room" label="keep their own thread" value={settings.ownThreadChannels ?? []} options={channelOptions(directory)} onChange={(v) => patchSettings({ ownThreadChannels: v })} colors={colors} empty="None" noOptions="Turn the gateway on to see your rooms." />
                )}

                <Strip name="who we hear" />
                <NamePicker desk addWord="server" label="servers we listen in" value={settings.allowedGuilds} options={guildOptions(directory)} onChange={(v) => patchSettings({ allowedGuilds: v })} colors={colors} noOptions="Turn the gateway on to see your servers." />
                <NamePicker desk addWord="person" label="people we answer anywhere" value={settings.allowedUsers} options={userOptions(people)} onChange={(v) => patchSettings({ allowedUsers: v })} colors={colors} noOptions="People show up under rules, people, once they talk near us." />
                <div className="dk-lrow"><span className="dk-ig-grow">Only answer when tagged, in servers</span><DeskSwitch on={settings.requireMentionInGuilds} onChange={(v) => patchSettings({ requireMentionInGuilds: v })} label="Require a mention in servers" /></div>
                <div className="dk-lrow"><span className="dk-ig-grow">Tell me when I'm mentioned<small>Someone tags you, replies to you or says your name: your phone is told, and nobody answers for you.</small></span><DeskSwitch on={settings.ownerMentions ?? true} onChange={(v) => patchSettings({ ownerMentions: v })} label="Tell me when I'm mentioned" /></div>

                <Strip name="timing" note="the fiddly numbers" />
                <label className="dk-lrow"><span className="dk-ig-grow">Wait for a pause<small>milliseconds before we read a burst of messages</small></span>
                  <input className="dk-lfield dk-wk-num" type="number" inputMode="numeric" min={0} value={settings.debounceMs} aria-label="Wait for a pause, in milliseconds" onChange={(e) => { const n = parseFloat(e.target.value); if (!isNaN(n)) patchSettings({ debounceMs: n }); }} />
                </label>
                {num('Beat wait', 'chime-in rooms: how long to let everyone say their piece', `${Math.round((settings.judgeBeatMs ?? 60000) / 1000)} s`, (settings.judgeBeatMs ?? 60000) / 1000, 5, 5, (n) => patchSettings({ judgeBeatMs: n * 1000 }))}
                {num('Beat max wait', 'longest wait while someone is still typing', `${Math.round((settings.judgeMaxWaitMs ?? 180000) / 1000)} s`, (settings.judgeMaxWaitMs ?? 180000) / 1000, 10, 10, (n) => patchSettings({ judgeMaxWaitMs: n * 1000 }))}
                {num('You count as around for', undefined, `${settings.ownerActiveThresholdMin} min`, settings.ownerActiveThresholdMin, 1, 1, (n) => patchSettings({ ownerActiveThresholdMin: n }))}
                {num('Check held messages every', 'needs the gateway switched off and on', `${Math.round(settings.deferPollIntervalMs / 1000)} s`, settings.deferPollIntervalMs / 1000, 5, 5, (n) => patchSettings({ deferPollIntervalMs: n * 1000 }))}
                {num('Drop held messages after', undefined, `${Math.round(settings.deferMaxAgeMs / 60_000)} min`, settings.deferMaxAgeMs / 60_000, 5, 5, (n) => patchSettings({ deferMaxAgeMs: n * 60_000 }))}
                {num('A pairing code lasts', undefined, `${Math.round(settings.pairingExpiryMs / 3_600_000)} h`, settings.pairingExpiryMs / 3_600_000, 1, 1, (n) => patchSettings({ pairingExpiryMs: n * 3_600_000 }))}
                <div className="dk-ltools"><span>{settingsDirty ? 'unsaved changes' : 'nothing to save'}</span><button type="button" className="dk-lbig" disabled={!settingsDirty || savingSettings} onClick={saveSettings}>{savingSettings ? 'SAVING…' : 'SAVE SETTINGS ▸'}</button></div>
              </>
            )}
          </DeskWin>
        )}

        {!loading && <DiscordRules themeConfig={themeConfig} themeMode={themeMode} />}
      </AppShell>
    );
  }

  return (
    <AppShell
      embedded={embedded}
      title="Discord"
      icon={Bot}
      onClose={onClose}
      themeConfig={themeConfig}
      themeMode={themeMode}
      headerRight={
        <button
          onClick={() => load()}
          className={cn('rounded-full p-2 transition-colors hover:bg-black/10 dark:hover:bg-white/10', colors.textMuted)}
          title="Refresh"
        >
          {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
        </button>
      }
    >
      {loading ? (
        <div className={cn('text-xs py-6 text-center', colors.textMuted)}>Loading Discord status…</div>
      ) : (
        <>
          {/* Gateway toggle */}
          <div data-appearance-card="" className={card}>
            <div className={sectionTitle}>Discord Gateway</div>
            {!status?.hasToken ? (
              <div className="flex flex-col gap-2">
                <p className={cn('text-xs', colors.textMuted)}>
                  No bot token configured. Paste your bot token from{' '}
                  <span className={colors.textMain}>discord.com/developers</span> (Bot → Reset Token).
                </p>
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Bot token"
                    autoComplete="off"
                    className={cn('flex-1 rounded-md border px-2 py-1 text-xs bg-transparent', colors.panelBorder, colors.textMain)}
                  />
                  <button
                    onClick={saveToken}
                    disabled={!tokenInput.trim() || busy === 'token'}
                    className={cn(
                      'rounded-md border px-3 py-1 text-xs disabled:opacity-40',
                      colors.panelBorder, colors.textMain,
                    )}
                  >
                    {busy === 'token' ? <Loader2 size={12} className="animate-spin" /> : 'Save'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <div>
                    <div className={cn('text-sm', colors.textMain)}>{enabled ? 'Gateway active' : 'Gateway off'}</div>
                    <div className={cn('text-[11px]', colors.textMuted)}>Connect to Discord and receive messages</div>
                  </div>
                  {toggle(enabled, toggleGateway, busy === 'toggle')}
                </div>
                {replacingToken ? (
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={tokenInput}
                      onChange={(e) => setTokenInput(e.target.value)}
                      placeholder="New bot token"
                      autoComplete="off"
                      className={cn('flex-1 rounded-md border px-2 py-1 text-xs bg-transparent', colors.panelBorder, colors.textMain)}
                    />
                    <button
                      onClick={async () => { await saveToken(); setReplacingToken(false); }}
                      disabled={!tokenInput.trim() || busy === 'token'}
                      className={cn('rounded-md border px-3 py-1 text-xs disabled:opacity-40', colors.panelBorder, colors.textMain)}
                    >
                      {busy === 'token' ? <Loader2 size={12} className="animate-spin" /> : 'Save'}
                    </button>
                    <button
                      onClick={() => { setReplacingToken(false); setTokenInput(''); }}
                      className={cn('rounded-md border px-3 py-1 text-xs', colors.panelBorder, colors.textMuted)}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setReplacingToken(true)}
                    className={cn('self-start text-[11px] underline underline-offset-2', colors.textMuted)}
                  >
                    Replace bot token
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Connection */}
          {enabled && status && (
            <div data-appearance-card="" className={card}>
              <div className={sectionTitle}>Connection</div>
              <div className="flex items-center gap-2 mb-2">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ background: colors.accent, opacity: status.connected ? 1 : 0.4 }}
                />
                <span className={cn('text-xs', colors.textMain)}>
                  {status.connected ? `Online as ${status.username}` : 'Connecting…'}
                </span>
              </div>
              {status.connected && (
                <div className="grid grid-cols-3 gap-2">
                  {[
                    ['Guilds', status.guilds],
                    ['Received', status.messagesReceived],
                    ['Processed', status.messagesProcessed],
                    ['Deferred', status.deferred ?? 0],
                    ['Errors', status.errors],
                  ].map(([label, val]) => (
                    <div
                      key={label as string}
                      className={cn('rounded-lg border p-2 text-center', colors.panelBorder)}
                    >
                      <div className={cn('text-[10px] uppercase', colors.textMuted)}>{label}</div>
                      <div
                        className="text-sm font-mono"
                        style={{ color: label === 'Errors' && (val as number) > 0 ? colors.accent : undefined }}
                      >
                        {val as number}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Pending pairings */}
          {pending.length > 0 && (
            <div data-appearance-card="" className={card}>
              <div className={sectionTitle}>Pending Pairing Requests</div>
              {pending.map((p) => (
                <div key={p.code} className="flex items-center justify-between gap-2 py-1.5">
                  <div className="min-w-0">
                    <div className={cn('text-sm truncate', colors.textMain)}>{p.username || p.userId}</div>
                    <div className={cn('text-[11px]', colors.textMuted)}>
                      Code {p.code} · expires {new Date(p.expiresAt).toLocaleString()}
                    </div>
                  </div>
                  <button
                    onClick={() => approve(p.code)}
                    disabled={busy === `approve-${p.code}`}
                    className="rounded-lg px-2.5 py-1 text-[11px] font-semibold bytelight-on-accent shrink-0 disabled:opacity-50"
                    style={{ background: colors.accent }}
                  >
                    Approve
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Approved users */}
          {approved.length > 0 && (
            <div data-appearance-card="" className={card}>
              <div className={sectionTitle}>Approved Users</div>
              {approved.map((p) => (
                <div key={p.userId} className="flex items-center justify-between gap-2 py-1.5">
                  <div className="min-w-0">
                    <div className={cn('text-sm truncate', colors.textMain)}>{p.username || p.userId}</div>
                    <div className={cn('text-[11px]', colors.textMuted)}>
                      Approved {p.approvedAt ? new Date(p.approvedAt).toLocaleDateString() : 'unknown'}
                    </div>
                  </div>
                  <button
                    onClick={() => revoke(p.userId)}
                    disabled={busy === `revoke-${p.userId}`}
                    className="rounded-lg border px-2.5 py-1 text-[11px] font-semibold shrink-0 disabled:opacity-50"
                    style={{ color: colors.accent, borderColor: colors.accent }}
                  >
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Gateway settings */}
          <div data-appearance-card="" className={card}>
            <button
              onClick={() => {
                const next = !showSettings;
                setShowSettings(next);
                if (next && !settings) loadSettings();
              }}
              className="flex w-full items-center justify-between"
            >
              <span className={sectionTitle} style={{ marginBottom: 0 }}>Gateway Settings</span>
              <ChevronRight size={14} className={cn(colors.textMuted, showSettings && 'rotate-90')} />
            </button>
            {showSettings && settings && (
              <div className="mt-3 flex flex-col gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className={cn('text-[11px]', colors.textMuted)}>Where Discord talk lands</span>
                  <select
                    value={landsValue(settings)}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v.startsWith('thread:')) patchSettings({ routing: 'home', homeThreadId: v.slice(7) });
                      else patchSettings({ routing: v as DiscordSettings['routing'], homeThreadId: null });
                    }}
                    className={cn('rounded-md border px-2 py-1.5 text-xs bg-transparent', colors.panelBorder, colors.textMain)}
                  >
                    <option value="home">Home</option>
                    <option value="one">One Discord thread</option>
                    <option value="per-room">Each room its own thread</option>
                    <optgroup label="A room I pick">
                      {settings.homeThreadId && !threads.some((t) => t.id === settings.homeThreadId) && (
                        <option value={`thread:${settings.homeThreadId}`}>A thread that's gone</option>
                      )}
                      {threads.map((t) => (
                        <option key={t.id} value={`thread:${t.id}`}>{t.name}</option>
                      ))}
                    </optgroup>
                  </select>
                  <span className={cn('text-[10px] italic', colors.textMuted)}>
                    {landsValue(settings) === 'home'
                      ? 'Discord talk lands in Home with everything else.'
                      : landsValue(settings) === 'one'
                        ? 'Every room lands in one thread called Discord, made the first time it is needed.'
                        : landsValue(settings) === 'per-room'
                          ? 'Each room gets its own thread, named for its server and room. Direct messages get their own too.'
                          : `All Discord talk lands in ${threads.find((t) => t.id === settings.homeThreadId)?.name ?? 'the thread you picked'}.`}
                  </span>
                </label>
                {(settings.routing ?? 'home') !== 'per-room' && (
                  <NamePicker
                    label="Rooms that keep their own thread"
                    value={settings.ownThreadChannels ?? []}
                    options={channelOptions(directory)}
                    onChange={(v) => patchSettings({ ownThreadChannels: v })}
                    colors={colors}
                    empty="None"
                    noOptions="Turn the gateway on to see your channels."
                  />
                )}
                {numField('Debounce window (ms)', settings.debounceMs, (n) => patchSettings({ debounceMs: n }))}
                <div className="flex items-center justify-between">
                  <span className={cn('text-[11px]', colors.textMuted)}>Require @mention in guilds</span>
                  {toggle(settings.requireMentionInGuilds, () =>
                    patchSettings({ requireMentionInGuilds: !settings.requireMentionInGuilds }),
                  )}
                </div>
                {numField('Pairing expiry (hours)', settings.pairingExpiryMs / 3_600_000, (n) =>
                  patchSettings({ pairingExpiryMs: n * 3_600_000 }),
                )}
                <div className="flex items-center justify-between">
                  <span className={cn('text-[11px]', colors.textMuted)}>Tell me when I'm mentioned</span>
                  {toggle(settings.ownerMentions ?? true, () =>
                    patchSettings({ ownerMentions: !(settings.ownerMentions ?? true) }),
                  )}
                </div>
                <span className={cn('text-[10px] -mt-1.5', colors.textMuted)}>
                  Someone tags you, replies to you or says your name: your phone is told, and nobody answers for you.
                </span>
                {numField('Beat wait (sec)', (settings.judgeBeatMs ?? 60000) / 1000, (n) =>
                  patchSettings({ judgeBeatMs: n * 1000 }),
                  'Chime-in rooms: how long to let everyone say their piece',
                )}
                {numField('Beat max wait (sec)', (settings.judgeMaxWaitMs ?? 180000) / 1000, (n) =>
                  patchSettings({ judgeMaxWaitMs: n * 1000 }),
                  'Longest wait while someone is still typing',
                )}
                {numField('Owner active threshold (min)', settings.ownerActiveThresholdMin, (n) =>
                  patchSettings({ ownerActiveThresholdMin: n }),
                )}
                {numField('Defer poll interval (sec)', settings.deferPollIntervalMs / 1000, (n) =>
                  patchSettings({ deferPollIntervalMs: n * 1000 }),
                  'Requires gateway restart',
                )}
                {numField('Defer max age (min)', settings.deferMaxAgeMs / 60_000, (n) =>
                  patchSettings({ deferMaxAgeMs: n * 60_000 }),
                )}
                <NamePicker
                  label="Servers we listen in"
                  value={settings.allowedGuilds}
                  options={guildOptions(directory)}
                  onChange={(v) => patchSettings({ allowedGuilds: v })}
                  colors={colors}
                  noOptions="Turn the gateway on to see your servers."
                />
                <NamePicker
                  label="People we answer anywhere"
                  value={settings.allowedUsers}
                  options={userOptions(people)}
                  onChange={(v) => patchSettings({ allowedUsers: v })}
                  colors={colors}
                  noOptions="People show up in Rules › Users once they talk near us."
                />
                {settingsDirty && (
                  <button
                    onClick={saveSettings}
                    disabled={savingSettings}
                    className="rounded-lg px-3 py-2 text-xs font-semibold bytelight-on-accent disabled:opacity-50"
                    style={{ background: colors.accent }}
                  >
                    {savingSettings ? 'Saving…' : 'Save Settings'}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Server / channel / user rules */}
          <DiscordRules themeConfig={themeConfig} themeMode={themeMode} />

          {message && <p className="text-xs mt-1" style={{ color: colors.accent }}>{message}</p>}
          {error && <p className="text-xs mt-1" style={{ color: colors.accent, opacity: 0.8 }}>{error}</p>}
        </>
      )}
    </AppShell>
  );
}
