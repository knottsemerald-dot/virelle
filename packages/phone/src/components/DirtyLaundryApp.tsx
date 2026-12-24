import { WashingMachine } from 'lucide-react';
import { motion, useIsPresent } from 'motion/react';
import { AppShell } from './AppShell';
import { DirtyLaundry } from './questing/DirtyLaundry';
import { DeskTaskbar } from './DeskChrome';
import { NookNowPlaying } from './NookNowPlaying';
import type { ThemeConfig } from '../lib/theme';
import type { QuestingDesk } from './QuestingApp';

// Dirty Laundry has its own button on the Apps page.
export function DirtyLaundryApp({ onClose, themeConfig, themeMode, desk }: { onClose: () => void; themeConfig: ThemeConfig; themeMode: 'dark' | 'light'; desk?: QuestingDesk | null }) {
  const present = useIsPresent();
  if (desk) {
    return (
      <motion.div
        className="dk dk-quests absolute inset-0 z-40 flex flex-col"
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 1.03, transition: { duration: 0.2 } }}
        style={{ pointerEvents: present ? undefined : 'none' }}
      >
        <div className="dk-grid-paper" aria-hidden />
        <div className="dk-apps-scroll">
          <section className="dk-win dk-qwin dk-qfirst">
            <div className="dk-bar" data-desk=""><button type="button" className="dk-apps-back" aria-label="Back from Dirty Laundry" onClick={onClose}>◂</button><span className="dk-bar-title">dirty_laundry.exe</span><span className="dk-dots" aria-hidden><i /><i /><i /></span></div>
          </section>
          <DirtyLaundry desk />
        </div>
        <NookNowPlaying className="relative z-[1] shrink-0 px-3 pb-2" />
        <DeskTaskbar apps={desk.dockApps.slice(0, 4)} active="laundry" onOpenApp={desk.onOpenApp} onStart={desk.onStart} onHome={desk.onHome} badge={desk.badge} />
      </motion.div>
    );
  }
  return <AppShell title="Dirty Laundry" icon={WashingMachine} onClose={onClose} themeConfig={themeConfig} themeMode={themeMode} bodyClassName="p-0"><DirtyLaundry /></AppShell>;
}
