import React, { useState } from 'react';
import { Activity } from 'lucide-react';
import { motion, useIsPresent } from 'motion/react';
import { AppShell } from './AppShell';
import { SystemApp } from './SystemApp';
import { SessionsApp } from './SessionsApp';
import { ErrorBoundary } from './ErrorBoundary';
import { UsageApp } from './UsageApp';
import { MaintenanceApp } from './MaintenanceApp';
import { DeskShellContext, DeskTaskbar } from './DeskChrome';
import { ThemeConfig } from '../lib/theme';
import { cn } from '../lib/utils';
import { useConnectionState, requestStatus } from '../bytelight';

interface StatusAppProps {
  onClose: () => void;
  themeConfig: ThemeConfig;
  themeMode: 'light' | 'dark';
}

type Tab = 'status' | 'sessions' | 'usage' | 'maintenance';
const TABS: { id: Tab; label: string }[] = [
  { id: 'status', label: 'Status' },
  { id: 'sessions', label: 'Sessions' },
  { id: 'usage', label: 'Usage' },
  { id: 'maintenance', label: 'Maintenance' },
];
const DESK_NOTE: Record<Tab, string> = {
  status: 'the house, right now',
  sessions: 'every sitting, newest first',
  usage: 'what the house has spent',
  maintenance: 'repairs, with receipts',
};

export function StatusApp({ onClose, themeConfig, themeMode }: StatusAppProps) {
  const colors = themeConfig[themeMode];
  const [tab, setTab] = useState<Tab>('status');
  const desk = React.useContext(DeskShellContext);
  const present = useIsPresent();
  const connection = useConnectionState();
  // Bumped by the one refresh button; the open tab remounts and loads again.
  const [round, setRound] = useState(0);
  const panes = (
    <>
      {tab === 'status' && <SystemApp key={round} embedded onClose={onClose} themeConfig={themeConfig} themeMode={themeMode} />}
      {tab === 'sessions' && <ErrorBoundary label="Sessions"><SessionsApp key={round} embedded onClose={onClose} themeConfig={themeConfig} themeMode={themeMode} /></ErrorBoundary>}
      {tab === 'usage' && <UsageApp key={round} embedded onClose={onClose} themeConfig={themeConfig} themeMode={themeMode} />}
      {tab === 'maintenance' && <MaintenanceApp key={round} themeConfig={themeConfig} themeMode={themeMode} />}
    </>
  );

  if (desk) {
    const online = connection === 'connected';
    return (
      <motion.div
        className="dk dk-quests dk-status absolute inset-0 z-40 flex flex-col"
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 1.03, transition: { duration: 0.2 } }}
        style={{ pointerEvents: present ? undefined : 'none' }}
      >
        <div className="dk-grid-paper" aria-hidden />
        <div className="dk-apps-scroll bytelight-app-body" data-desk="">
          <div className="dk-qtabs" data-desk="" role="tablist" aria-label="Status">
            {TABS.map((t) => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className="dk-thread-tab" data-on={tab === t.id} onClick={() => setTab(t.id)}>{t.label.toLowerCase()}</button>)}
          </div>
          <section className="dk-win dk-apps-top">
            <div className="dk-bar">
              <button type="button" className="dk-apps-back" aria-label="Back from Status" onClick={onClose}>◂</button>
              <span className="dk-bar-title">task_manager.exe</span>
              <span className="dk-apps-count"><i className="dk-lamp" data-on={online || undefined} aria-hidden />{online ? 'online' : connection}</span>
              <span className="dk-dots" aria-hidden><i /><i /><i /></span>
            </div>
            <div className="dk-apps-menu dk-qmenu">
              <span className="dk-jmind-note">{DESK_NOTE[tab]}</span>
              <button type="button" className="dk-qadv" onClick={() => { if (tab === 'status') requestStatus(); setRound((n) => n + 1); }}>↻ refresh</button>
            </div>
          </section>
          {panes}
        </div>
        <DeskTaskbar apps={desk.dockApps.slice(0, 4)} active={desk.active} onOpenApp={desk.onOpenApp} onStart={desk.onStart} onHome={desk.onHome} badge={desk.badge} />
      </motion.div>
    );
  }

  return (
    <AppShell title="Status" icon={Activity} onClose={onClose} themeConfig={themeConfig} themeMode={themeMode}>
      <div className={cn('p-3 rounded-2xl border backdrop-blur-md mb-4 flex justify-center', colors.panelBg, colors.panelBorder)}>
        <div className="flex gap-1.5 overflow-x-auto scrollbar-hide">
          {TABS.map(t => (
            <button key={t.id} data-appearance-tab="" aria-pressed={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cn('shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors border', colors.panelBorder, tab !== t.id && colors.panelBg)}
              style={tab === t.id ? { background: colors.accent, color: 'var(--bytelight-on-accent)', borderColor: colors.accent } : undefined}>
              {t.label}
            </button>
          ))}
        </div>
      </div>
      {panes}
    </AppShell>
  );
}
