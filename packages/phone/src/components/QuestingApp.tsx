import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { motion, useIsPresent } from 'motion/react';
import { AppShell } from './AppShell';
import { BossBattles } from './games/BossBattles';
import type { ThemeConfig } from '../lib/theme';
import { LifeQuesting } from './questing/LifeQuesting';
import { cn, haptic } from '../lib/utils';
import { DoublesDice } from './questing/DoublesDice';
import { DeskTaskbar } from './DeskChrome';
import { NookNowPlaying } from './NookNowPlaying';
import type { AppDef } from '../lib/apps';

type Room = 'life' | 'boss' | 'doubles';
const DESK_ROOMS: Array<{ id: Room; tab: string; file: string }> = [
  { id: 'life', tab: 'life quests', file: 'quest_log.exe' },
  { id: 'doubles', tab: 'doubles & dice', file: 'doubles_and_dice.exe' },
  { id: 'boss', tab: 'boss battles', file: 'boss_battles.exe' },
];

/** What the desktop look needs from the house to draw its taskbar here. */
export interface QuestingDesk { dockApps: AppDef[]; onOpenApp: (app: AppDef) => void; onStart: () => void; onHome: () => void; badge?: number }

export function QuestingApp({ onClose, themeConfig, themeMode, desk }: { onClose: () => void; themeConfig: ThemeConfig; themeMode: 'dark' | 'light'; desk?: QuestingDesk | null }) {
  const [room,setRoom]=useState<Room>('life'); const colors=themeConfig[themeMode];
  const present = useIsPresent();
  // Desktop look (her design, 2026-12-06): the three games are folder tabs over
  // one stack of windows, with the taskbar on the floor.
  if (desk) {
    const here = DESK_ROOMS.find((r) => r.id === room)!;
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
          <div className="dk-qtabs" data-desk="" role="tablist" aria-label="Games">
            {DESK_ROOMS.map((r) => (
              <button key={r.id} type="button" role="tab" aria-selected={room === r.id} className="dk-thread-tab" data-on={room === r.id} onClick={() => { if (room !== r.id) { haptic(45); setRoom(r.id); } }}>{r.tab}</button>
            ))}
          </div>
          {room === 'life' ? <LifeQuesting colors={colors} desk onBack={onClose} /> : (
            <>
              <section className="dk-win dk-qwin dk-qfirst">
                <div className="dk-bar" data-desk=""><button type="button" className="dk-apps-back" aria-label="Back from Questing" onClick={onClose}>◂</button><span className="dk-bar-title">{here.file}</span><span className="dk-dots" aria-hidden><i /><i /><i /></span></div>
              </section>
              {room === 'doubles' ? <DoublesDice colors={colors} desk /> : <BossBattles colors={colors} desk />}
            </>
          )}
        </div>
        <NookNowPlaying className="relative z-[1] shrink-0 px-3 pb-2" />
        <DeskTaskbar apps={desk.dockApps.slice(0, 4)} active="questing" onOpenApp={desk.onOpenApp} onStart={desk.onStart} onHome={desk.onHome} badge={desk.badge} />
      </motion.div>
    );
  }
  return <AppShell title="Questing" icon={Sparkles} onClose={onClose} themeConfig={themeConfig} themeMode={themeMode} bodyClassName="p-0">
    <div className={cn('flex gap-1 overflow-x-auto border-b px-4 py-2',colors.panelBorder)}><button onClick={()=>setRoom('life')} className="shrink-0 rounded-xl px-3 py-2 text-xs font-semibold" style={room==='life'?{background:colors.accent,color:'var(--bytelight-on-accent)'}:undefined}>Life Wheel</button><button onClick={()=>setRoom('doubles')} className="shrink-0 rounded-xl px-3 py-2 text-xs font-semibold" style={room==='doubles'?{background:colors.accent,color:'var(--bytelight-on-accent)'}:undefined}>Doubles & Dice</button><button onClick={()=>setRoom('boss')} className="shrink-0 rounded-xl px-3 py-2 text-xs font-semibold" style={room==='boss'?{background:colors.accent,color:'var(--bytelight-on-accent)'}:undefined}>Boss Battles</button></div>
    {room==='life'?<LifeQuesting colors={colors}/>:room==='doubles'?<DoublesDice colors={colors}/>:<BossBattles colors={colors}/>} 
  </AppShell>;
}
