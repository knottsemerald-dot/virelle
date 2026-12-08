import React, { useState } from 'react';
import { Brain } from 'lucide-react';
import { AppShell } from './AppShell';
import { motion, useIsPresent } from 'motion/react';
import { DeskShellContext, DeskTaskbar } from './DeskChrome';
import { MindApp } from './MindApp';
import { MemoryBlocksApp } from './MemoryBlocksApp';
import { SelfKnowledgeApp } from './SelfKnowledgeApp';
import { ReceiptsApp } from './ReceiptsApp';
import { CompactionsApp } from './CompactionsApp';
import { ThemeConfig } from '../lib/theme';
import { cn } from '../lib/utils';

interface MemoryAppProps {
  onClose: () => void;
  themeConfig: ThemeConfig;
  themeMode: 'light' | 'dark';
}

type Tab = 'mind' | 'blocks' | 'selfknowledge' | 'receipts' | 'compactions';
const TABS: { id: Tab; label: string }[] = [
  { id: 'mind', label: 'Mind' },
  { id: 'blocks', label: 'Blocks' },
  { id: 'selfknowledge', label: 'Becoming' },
  { id: 'receipts', label: 'Receipts' },
  { id: 'compactions', label: 'Compactions' },
];

// One roof over everything the house remembers: the native Mind,
// live core-memory Blocks, receipts, compactions, and the
// Self-Knowledge drawers. Each keeps its full flow — this shell only holds
// the doors. Journal deliberately stays its own app.
export function MemoryApp({ onClose, themeConfig, themeMode }: MemoryAppProps) {
  const colors = themeConfig[themeMode];
  const [tab, setTab] = useState<Tab>('mind');
  const desk = React.useContext(DeskShellContext);
  const present = useIsPresent();
  const panes = (
    <>
      {tab === 'mind' && <MindApp themeConfig={themeConfig} themeMode={themeMode} />}
      {tab === 'blocks' && <MemoryBlocksApp embedded onClose={onClose} themeConfig={themeConfig} themeMode={themeMode} />}
      {tab === 'receipts' && <ReceiptsApp themeConfig={themeConfig} themeMode={themeMode} />}
      {tab === 'selfknowledge' && <SelfKnowledgeApp embedded onClose={onClose} themeConfig={themeConfig} themeMode={themeMode} />}
      {tab === 'compactions' && <CompactionsApp themeConfig={themeConfig} themeMode={themeMode} />}
    </>
  );
  if (desk) {
    const note: Record<Tab, string> = { mind: 'what is on our minds', blocks: 'what we carry every session', selfknowledge: 'what has proved true of us', receipts: 'every write and recall, signed', compactions: 'every time a conversation was squashed' };
    return (
      <motion.div
        className="dk dk-quests dk-memory absolute inset-0 z-40 flex flex-col"
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 1.03, transition: { duration: 0.2 } }}
        style={{ pointerEvents: present ? undefined : 'none' }}
      >
        <div className="dk-grid-paper" aria-hidden />
        <div className="dk-apps-scroll bytelight-app-body" data-desk="">
          <div className="dk-qtabs" data-desk="" role="tablist" aria-label="Memory">
            {TABS.map((t) => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className="dk-thread-tab" data-on={tab === t.id} onClick={() => setTab(t.id)}>{t.label.toLowerCase()}</button>)}
          </div>
          <section className="dk-win dk-apps-top">
            <div className="dk-bar">
              <button type="button" className="dk-apps-back" aria-label="Back from Memory" onClick={onClose}>◂</button>
              <span className="dk-bar-title">memory.exe</span>
              <span className="dk-apps-count">{note[tab]}</span>
              <span className="dk-dots" aria-hidden><i /><i /><i /></span>
            </div>
          </section>
          {panes}
        </div>
        <DeskTaskbar apps={desk.dockApps.slice(0, 4)} active={desk.active} onOpenApp={desk.onOpenApp} onStart={desk.onStart} onHome={desk.onHome} badge={desk.badge} />
      </motion.div>
    );
  }

  return (
    <AppShell title="Memory" icon={Brain} onClose={onClose} themeConfig={themeConfig} themeMode={themeMode}>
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

      {panes}
    </AppShell>
  );
}
