import React, { useState } from 'react';
import { Plug } from 'lucide-react';
import { AppShell } from './AppShell';
import { ProvidersApp } from './ProvidersApp';
import { DiscordApp } from './DiscordApp';
import { McpApp } from './McpApp';
import { SecretsManager } from './SecretsManager';
import { IntegrationsToggles } from './IntegrationsToggles';
import { RoutingPanel } from './RoutingPanel';
import { GoogleDriveApp } from './GoogleDriveApp';
import { ThemeConfig } from '../lib/theme';
import { cn } from '../lib/utils';
import { motion } from 'motion/react';
import { DeskShellContext, DeskTaskbar } from './DeskChrome';

interface IntegrationsAppProps {
  onClose: () => void;
  themeConfig: ThemeConfig;
  themeMode: 'light' | 'dark';
}

type Tab = 'providers' | 'google' | 'discord' | 'routing' | 'mcp' | 'secrets';
const TABS: { id: Tab; label: string }[] = [
  { id: 'providers', label: 'Providers' },
  { id: 'google', label: 'Google' },
  { id: 'discord', label: 'Discord' },
  { id: 'routing', label: 'Routing' },
  { id: 'mcp', label: 'MCP' },
  { id: 'secrets', label: 'Secrets' },
];

// What the six tabs are called in the Desktop look, and the line under the title bar.
const DESK_TAB: Record<Tab, string> = { providers: 'engines', google: 'google', discord: 'discord', routing: 'routing', mcp: 'tools', secrets: 'vault' };
const DESK_ABOUT: Record<Tab, string> = {
  providers: 'what the house is plugged into',
  google: 'Drive and Docs',
  discord: 'the bot in your servers',
  routing: 'where things land',
  mcp: "what's in our hands",
  secrets: 'keys and tokens · changes take hold at once',
};

// Grouped wrapper for external-service plumbing: model provider API keys
// (incl. Codex auth), the Discord bot + rules, and the MCP server roster
// (SDK auto-detected + managed HTTP).
export function IntegrationsApp({ onClose, themeConfig, themeMode }: IntegrationsAppProps) {
  const colors = themeConfig[themeMode];
  const [tab, setTab] = useState<Tab>('providers');

  // Desktop look, built to her approved drawing (2026-12-07): six folder tabs behind integrations.exe.
  // The tab names are the drawing's; each tab draws its own windows and keeps every handler it had.
  const deskShell = React.useContext(DeskShellContext);
  if (deskShell) {
    return (
      <motion.div
        className="dk dk-quests dk-ig absolute inset-0 z-40 flex flex-col"
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 1.03, transition: { duration: 0.2 } }}
      >
        <div className="dk-grid-paper" aria-hidden />
        <div className="dk-apps-scroll bytelight-app-body" data-desk="">
          <div className="dk-qtabs dk-xr-tabs dk-ig-tabs" role="tablist" aria-label="Integrations section">
            {TABS.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className="dk-thread-tab" data-on={tab === t.id} onClick={() => setTab(t.id)}>{DESK_TAB[t.id]}</button>
            ))}
          </div>
          <section className="dk-win dk-apps-top">
            <div className="dk-bar">
              <button type="button" className="dk-apps-back" aria-label="Back from Integrations" onClick={onClose}>◂</button>
              <span className="dk-bar-title">integrations.exe</span>
              <span className="dk-dots" aria-hidden><i /><i /><i /></span>
            </div>
            <div className="dk-ig-menu" key={tab}><span>{DESK_ABOUT[tab]}</span><span id="dk-ig-menu" /></div>
          </section>
          {tab === 'providers' && <IntegrationsToggles themeConfig={themeConfig} themeMode={themeMode} />}
          {tab === 'providers' && <ProvidersApp embedded onClose={onClose} themeConfig={themeConfig} themeMode={themeMode} />}
          {tab === 'google' && <GoogleDriveApp themeConfig={themeConfig} themeMode={themeMode} />}
          {tab === 'discord' && <DiscordApp embedded onClose={onClose} themeConfig={themeConfig} themeMode={themeMode} />}
          {tab === 'routing' && <RoutingPanel themeConfig={themeConfig} themeMode={themeMode} />}
          {tab === 'mcp' && <McpApp embedded onClose={onClose} themeConfig={themeConfig} themeMode={themeMode} />}
          {tab === 'secrets' && <SecretsManager themeConfig={themeConfig} themeMode={themeMode} />}
        </div>
        <DeskTaskbar apps={deskShell.dockApps.slice(0, 4)} active={deskShell.active} onOpenApp={deskShell.onOpenApp} onStart={deskShell.onStart} onHome={deskShell.onHome} badge={deskShell.badge} />
      </motion.div>
    );
  }

  return (
    <AppShell title="Integrations" icon={Plug} onClose={onClose} themeConfig={themeConfig} themeMode={themeMode}>
      <IntegrationsToggles themeConfig={themeConfig} themeMode={themeMode} />

      <div className={cn("p-3 rounded-2xl border backdrop-blur-md mb-4 flex justify-center", colors.panelBg, colors.panelBorder)}>
        <div className="flex gap-1.5 overflow-x-auto scrollbar-hide">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn('shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors border', colors.panelBorder, tab !== t.id && colors.panelBg)}
              style={tab === t.id ? { background: colors.accent, color: 'var(--bytelight-on-accent)', borderColor: colors.accent } : undefined}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'providers' && <ProvidersApp embedded onClose={onClose} themeConfig={themeConfig} themeMode={themeMode} />}
      {tab === 'google' && <GoogleDriveApp themeConfig={themeConfig} themeMode={themeMode} />}
      {tab === 'discord' && <DiscordApp embedded onClose={onClose} themeConfig={themeConfig} themeMode={themeMode} />}
      {tab === 'routing' && <RoutingPanel themeConfig={themeConfig} themeMode={themeMode} />}
      {tab === 'mcp' && <McpApp embedded onClose={onClose} themeConfig={themeConfig} themeMode={themeMode} />}
      {tab === 'secrets' && (
        <SecretsManager themeConfig={themeConfig} themeMode={themeMode} />
      )}
    </AppShell>
  );
}
