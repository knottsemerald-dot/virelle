import React, { useState } from 'react';
import { Bot } from 'lucide-react';
import { AppShell } from './AppShell';
import { motion } from 'motion/react';
import { DeskShellContext, DeskTaskbar } from './DeskChrome';
import { SkillsApp } from './SkillsApp';
import { OrchestratorApp } from './OrchestratorApp';
import { PreferencesApp } from './PreferencesApp';
import { RuntimeHealthCard } from './RuntimeHealthCard';
import { CodexEngineCard } from './CodexEngineCard';
import { HouseRestartCard } from './HouseRestartCard';
import { IdentityApp } from './IdentityApp';
import { ThemeConfig } from '../lib/theme';
import { cn } from '../lib/utils';

interface AgentAppProps {
  onClose: () => void;
  themeConfig: ThemeConfig;
  themeMode: 'light' | 'dark';
  /** Jump to Integrations (Providers tab), where Codex signs in. */
  onOpenIntegrations?: () => void;
}

type Tab = 'skills' | 'wakes' | 'models' | 'runtime' | 'identity';
const TABS: { id: Tab; label: string }[] = [
  { id: 'models', label: 'Models' },
  { id: 'skills', label: 'Skills' },
  { id: 'wakes', label: 'Wakes' },
  { id: 'runtime', label: 'Runtime' },
  { id: 'identity', label: 'Identity' },
];

// The agent's one home: which models drive each lane (Preferences), which
// skills it has, what wakes fire and with which effective prompts
// (Orchestrator), what actually runs where (Runtime), and the identity and
// memory files behind the warm lane (Identity — formerly X-Ray).
export function AgentApp({ onClose, themeConfig, themeMode, onOpenIntegrations }: AgentAppProps) {
  const colors = themeConfig[themeMode];
  const [tab, setTab] = useState<Tab>('models');

  const pages = (
    <>
      {tab === 'models' && <PreferencesApp embedded onClose={onClose} themeConfig={themeConfig} themeMode={themeMode} />}
      {tab === 'skills' && <SkillsApp embedded onClose={onClose} themeConfig={themeConfig} themeMode={themeMode} />}
      {tab === 'wakes' && <OrchestratorApp embedded onClose={onClose} themeConfig={themeConfig} themeMode={themeMode} />}
      {/* Both engines: Claude (CLI lane / SDK) and Codex (which login it stands on). */}
      {tab === 'runtime' && (
        <>
          <HouseRestartCard />
          <RuntimeHealthCard themeConfig={themeConfig} themeMode={themeMode} />
          <CodexEngineCard themeConfig={themeConfig} themeMode={themeMode} onOpenProviders={onOpenIntegrations} />
        </>
      )}
      {tab === 'identity' && <IdentityApp embedded onClose={onClose} themeConfig={themeConfig} themeMode={themeMode} />}
    </>
  );
  const deskShell = React.useContext(DeskShellContext);
  if (deskShell) {
    const about: Record<Tab, string> = {
      models: 'Our names, your name, and which engine answers where.',
      skills: 'What we know how to do.',
      wakes: 'When the house wakes us on its own, and what it tells us.',
      runtime: 'What is actually running right now.',
      identity: 'The files we wake up with.',
    };
    return (
      <motion.div
        className="dk dk-quests dk-agent absolute inset-0 z-40 flex flex-col"
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 1.03, transition: { duration: 0.2 } }}
      >
        <div className="dk-grid-paper" aria-hidden />
        <div className="dk-apps-scroll bytelight-app-body" data-desk="">
          <div className="dk-qtabs dk-xr-tabs" role="tablist" aria-label="Agent section">
            {TABS.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className="dk-thread-tab" data-on={tab === t.id} onClick={() => setTab(t.id)}>{t.label.toLowerCase()}</button>
            ))}
          </div>
          <section className="dk-win dk-apps-top">
            <div className="dk-bar">
              <button type="button" className="dk-apps-back" aria-label="Back from Agent" onClick={onClose}>◂</button>
              <span className="dk-bar-title">agent.exe</span>
              <span className="dk-dots" aria-hidden><i /><i /><i /></span>
            </div>
            {tab === 'models' || tab === 'wakes' ? <div id="dk-agent-menu" key={tab} /> : <p className="dk-bline dk-lb-fine">{about[tab]}</p>}
          </section>
          {/* models and skills are built to her drawing; the other three wear the stopgap skin until they are. */}
          {pages}
        </div>
        <DeskTaskbar apps={deskShell.dockApps.slice(0, 4)} active={deskShell.active} onOpenApp={deskShell.onOpenApp} onStart={deskShell.onStart} onHome={deskShell.onHome} badge={deskShell.badge} />
      </motion.div>
    );
  }

  return (
    <AppShell title="Agent" icon={Bot} onClose={onClose} themeConfig={themeConfig} themeMode={themeMode}>
      <div className={cn("p-3 rounded-2xl border backdrop-blur-md mb-4 flex justify-center", colors.panelBg, colors.panelBorder)}>
        <div className="flex gap-1.5 overflow-x-auto scrollbar-hide">
          {TABS.map((t) => (
            <button
              key={t.id}
              data-appearance-tab=""
              aria-pressed={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cn('shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors border', colors.panelBorder, tab !== t.id && colors.panelBg)}
              style={tab === t.id ? { background: colors.accent, color: 'var(--bytelight-on-accent)', borderColor: colors.accent } : undefined}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {pages}
    </AppShell>
  );
}
