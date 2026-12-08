import React, { useEffect, useState } from 'react';
import { apiFetch } from '../bytelight';
import { DeskWin } from './DeskBits';
import { LayoutDashboard } from 'lucide-react';
import { AppShell } from './AppShell';
import { motion } from 'motion/react';
import { DeskShellContext, DeskTaskbar } from './DeskChrome';
import { APPS } from '../lib/apps';
import { dayName, monthName } from '../lib/cc-desk';
import { todayYmd } from '../lib/local-date';
import { ThemeConfig } from '../lib/theme';
import { cn } from '../lib/utils';
import { CcLists } from './cc/CcLists';
import { CcCalendar } from './cc/CcCalendar';
import { CcCycle } from './cc/CcCycle';
import { CcOverview } from './cc/CcOverview';

interface CommandCenterAppProps {
  onClose: () => void;
  themeConfig: ThemeConfig;
  themeMode: 'light' | 'dark';
}

// Her call, 2026-12-07: Planner (Quests has her tasks), Care, Pets, Finances and Stats are out.
// Their pages stay in components/cc/ and everything she stored in them is untouched; they are only not shown.
type Tab = 'overview' | 'calendar' | 'lists' | 'cycle';
const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Today' },
  { id: 'calendar', label: 'Calendar' },
  { id: 'lists', label: 'Lists' },
  { id: 'cycle', label: 'Cycle' },
];

// Command Center — household management, ported from the Svelte cc/* routes.
// Sub-pages live in components/cc/; more are added as they are ported.
export function CommandCenterApp({ onClose, themeConfig, themeMode }: CommandCenterAppProps) {
  const colors = themeConfig[themeMode];
  const [tab, setTab] = useState<Tab>('overview');
  const [round, setRound] = useState(0);
  // The house can have the whole Command Center switched off (command_center.enabled in its config).
  // Then every call answers 404 and nothing can save, so say that plainly instead of drawing empty pages.
  const [off, setOff] = useState(false);
  useEffect(() => {
    let live = true;
    apiFetch('/api/cc/countdowns').then((r) => { if (live) setOff(r.status === 404); }).catch(() => {});
    return () => { live = false; };
  }, [round]);

  const deskShell = React.useContext(DeskShellContext);
  if (deskShell) {
    const today = todayYmd();
    const quests = APPS.find((a) => a.id === 'questing');
    const about: Record<Exclude<Tab, 'overview'>, string> = {
      calendar: 'Tap a day to turn to its page.',
      lists: 'A stack of notepads. Tap one to open it.',
      cycle: 'Where you are in the month.',
    };
    return (
      <motion.div
        className="dk dk-quests dk-cc absolute inset-0 z-40 flex flex-col"
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 1.03, transition: { duration: 0.2 } }}
      >
        <div className="dk-grid-paper" aria-hidden />
        <div className="dk-apps-scroll bytelight-app-body" data-desk="">
          <div className="dk-qtabs dk-xr-tabs" role="tablist" aria-label="Command Center section">
            {TABS.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className="dk-thread-tab" data-on={tab === t.id} onClick={() => setTab(t.id)}>{t.label.toLowerCase()}</button>
            ))}
          </div>
          <section className="dk-win dk-apps-top">
            <div className="dk-bar">
              <button type="button" className="dk-apps-back" aria-label="Back from Command Center" onClick={onClose}>◂</button>
              <span className="dk-bar-title">command_center.exe</span>
              <span className="dk-dots" aria-hidden><i /><i /><i /></span>
            </div>
            <div className="dk-cc-menu">
              <span>{tab === 'overview' ? `${dayName(today)}, ${monthName(today)} ${Number(today.slice(8))}` : about[tab]}</span>
              <button type="button" className="dk-jbtn" aria-label="Refresh" onClick={() => setRound(round + 1)}>↻</button>
            </div>
          </section>
          {off && (
            <DeskWin title="switched_off.txt" tilt={0} className="dk-bpop" style={{ ['--dk-bar' as string]: 'var(--dk-highlight)', ['--dk-on-bar' as string]: 'var(--dk-on-highlight,var(--dk-ink))' }}>
              <p className="dk-bline" role="alert">The Command Center is switched off in the house.<small>Nothing in here can load or save until it is switched on. The pages below are empty for that reason.</small></p>
            </DeskWin>
          )}
          <React.Fragment key={`${tab}-${round}`}>
            {tab === 'overview' && <CcOverview themeConfig={themeConfig} themeMode={themeMode} onOpenQuests={quests ? () => deskShell.onOpenApp(quests) : undefined} />}
            {tab === 'calendar' && <CcCalendar themeConfig={themeConfig} themeMode={themeMode} />}
            {tab === 'lists' && <CcLists themeConfig={themeConfig} themeMode={themeMode} />}
            {tab === 'cycle' && <CcCycle themeConfig={themeConfig} themeMode={themeMode} />}
          </React.Fragment>
        </div>
        <DeskTaskbar apps={deskShell.dockApps.slice(0, 4)} active={deskShell.active} onOpenApp={deskShell.onOpenApp} onStart={deskShell.onStart} onHome={deskShell.onHome} badge={deskShell.badge} />
      </motion.div>
    );
  }

  return (
    <AppShell title="Command Center" icon={LayoutDashboard} onClose={onClose} themeConfig={themeConfig} themeMode={themeMode}>
      <div className={cn("p-3 rounded-2xl border backdrop-blur-md mb-4 flex justify-center", colors.panelBg, colors.panelBorder)}>
        <div className="flex gap-1.5 overflow-x-auto scrollbar-hide">
          {TABS.map((t) => (
            <button
              key={t.id}
              data-appearance-tab=""
              aria-pressed={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cn('shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors border', colors.panelBorder, tab !== t.id && colors.panelBg)}
              style={tab === t.id ? { background: colors.accent, color: 'var(--bytelight-on-accent)' } : undefined}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'overview' && <CcOverview themeConfig={themeConfig} themeMode={themeMode} />}
      {tab === 'calendar' && <CcCalendar themeConfig={themeConfig} themeMode={themeMode} />}
      {tab === 'lists' && <CcLists themeConfig={themeConfig} themeMode={themeMode} />}
      {tab === 'cycle' && <CcCycle themeConfig={themeConfig} themeMode={themeMode} />}
    </AppShell>
  );
}
