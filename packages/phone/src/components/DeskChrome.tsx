// Desktop-look chrome shared by the rooms (her design, 2026-12-06): the
// taskbar that stands in for the dock, and the folder tabs that hold her
// threads at the top of Messages. Only rendered while the look is on.
import React, { createContext, useEffect, useRef, useState } from 'react';
import { Home, Plus, Sparkles } from 'lucide-react';
import type { AppDef } from '../lib/apps';
import { haptic } from '../lib/utils';

function useClock(): string {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 20_000); return () => clearInterval(t); }, []);
  return now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/i, '');
}

export function DeskTaskbar({ apps, active, onOpenApp, onStart, onHome, badge = 0, className, startOn = false }: {
  apps: AppDef[];
  /** The app id that is open now, or 'home'. */
  active: string;
  onOpenApp: (app: AppDef) => void;
  onStart: () => void;
  /** Shown as the first button when given (every room but Home itself). */
  onHome?: () => void;
  badge?: number;
  className?: string;
  /** The start button looks pressed in (the apps desktop is open). */
  startOn?: boolean;
}) {
  const clock = useClock();
  const tap = (fn: () => void) => () => { haptic(55); fn(); };
  return (
    <nav className={`dk-taskbar${className ? ` ${className}` : ''}`} data-desk="" aria-label="Taskbar">
      <button type="button" className="dk-start" data-on={startOn} onClick={tap(onStart)} aria-label={startOn ? 'Close apps' : 'All apps'}><Sparkles size={14} aria-hidden /> Virelle</button>
      <div className="dk-task-apps">
        {(onHome || active === 'home') && (
          <button type="button" className="dk-task" data-on={active === 'home'} onClick={onHome ? tap(onHome) : undefined} aria-label="Home"><Home size={15} aria-hidden /></button>
        )}
        {apps.map((app) => (
          <button key={app.id} type="button" className="dk-task" data-on={active === app.id} onClick={tap(() => onOpenApp(app))} aria-label={app.name}>
            <app.icon size={15} aria-hidden />
            <span>{app.name.toLowerCase()}</span>
            {app.id === 'messages' && badge > 0 && <b className="dk-task-badge">{badge}</b>}
          </button>
        ))}
      </div>
      {/* The sticker sheet: a sticker with its corner turned up. The string is STICKER_SHEET_EVENT in StickerDesk. */}
      <button type="button" className="dk-stk-key" onClick={tap(() => window.dispatchEvent(new Event('virelle:sticker-sheet')))} aria-label="Sticker sheet"><i aria-hidden /></button>
      <span className="dk-clock" aria-hidden>{clock}</span>
    </nav>
  );
}

export function DeskThreadTabs({ threads, activeId, onPick, onMore }: {
  threads: { id: string; name: string; archived_at?: string | null; unread_count?: number }[];
  activeId: string | null;
  onPick: (id: string) => void;
  onMore: () => void;
}) {
  const open = threads.filter((t) => !t.archived_at || t.id === activeId).slice(0, 12);
  const activeRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => { activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [activeId]);
  return (
    <div className="dk-thread-tabs" data-desk="" role="tablist" aria-label="Threads">
      {open.map((t) => (
        <button
          key={t.id}
          ref={t.id === activeId ? activeRef : undefined}
          type="button"
          role="tab"
          aria-selected={t.id === activeId}
          className="dk-thread-tab"
          data-on={t.id === activeId}
          onClick={() => { if (t.id !== activeId) { haptic(45); onPick(t.id); } }}
        >
          {t.name || 'untitled'}
          {t.id !== activeId && !!t.unread_count && <b className="dk-task-badge">{t.unread_count}</b>}
        </button>
      ))}
      <button type="button" className="dk-thread-tab dk-thread-more" onClick={() => { haptic(45); onMore(); }} aria-label="All threads"><Plus size={14} aria-hidden /></button>
    </div>
  );
}

/** What a room needs to draw the taskbar. Given by App.tsx while the Desktop look is on;
 *  AppShell reads it, so every room that uses the shared shell gets a window and the taskbar. */
export interface DeskShell {
  dockApps: AppDef[];
  onOpenApp: (app: AppDef) => void;
  onStart: () => void;
  onHome: () => void;
  badge: number;
  /** The room that is open now, to light its taskbar button. */
  active: string;
}
export const DeskShellContext = createContext<DeskShell | null>(null);

/** A room's title as a program name: "Pigeon Post" -> "pigeon_post.exe". */
export function deskProgramName(title: string): string {
  const slug = title.trim().toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return `${slug || 'room'}.exe`;
}
