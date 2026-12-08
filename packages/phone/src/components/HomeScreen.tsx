import React, { useState } from 'react';
import type { Nameplate as NameplateData } from '../lib/nameplate';
import { motion, useIsPresent } from 'motion/react';
import { ChevronLeft, LayoutGrid } from 'lucide-react';
import { ThemeConfig } from '../lib/theme';
import { cn, haptic } from '../lib/utils';
import { APPS, type AppDef } from '../lib/apps';
import type { AppTheme } from '../types';
import type { HomeWidget, Layout } from '../lib/home-widgets';
import type { WidgetCompanion } from './HomeWidgets';
import { NookNowPlaying } from './NookNowPlaying';
import { useNookPlayerMaybe } from '../lib/nook-player';
import { VirellePostHome } from './VirellePostHome';
import { deskOn } from './mind/parts';
import { VirelleHome } from './VirelleHome';
import { desktopVars, type DesktopLook } from '../lib/desktop-look';
import { DeskTaskbar } from './DeskChrome';

interface HomeScreenProps {
  onOpenApp: (app: AppDef) => void;
  onOpenDrawer: () => void;
  onLock: () => void;
  nameplate?: NameplateData | null;
  wallpaper?: string;
  themeConfig: ThemeConfig;
  themeMode: 'light' | 'dark';
  messagesBadge?: number;
  // Resolved AppDef list to show on the dock. App.tsx maps the user's
  // saved dockAppIds against the registry and passes the result here.
  dockApps: AppDef[];
  // The owner's widgets and the quiet line (lib/home-widgets.ts).
  widgets: HomeWidget[];
  // Where each one sits, once any has been moved (lib/home-widgets.ts).
  widgetSpots: Layout;
  quietLine: boolean;
  companions: WidgetCompanion[];
  stickyNoteColors?: string[];
  // The custom theme's accent, the one the Notes app paints from.
  themeAccent?: string;
  onThemeChange: (updates: Partial<AppTheme>) => void;
  // The Desktop look (lib/desktop-look.ts): Home as little windows on grid paper.
  desktopLook?: DesktopLook | null;
  /** Her own profile picture, for her row in the status window. */
  ownerAvatar?: string | null;
  ownerName?: string;
}

export function HomeScreen({
  onOpenApp,
  onOpenDrawer,
  onLock,
  nameplate,
  themeConfig,
  themeMode,
  messagesBadge = 0,
  dockApps,
  companions,
  desktopLook,
  ownerAvatar,
  ownerName,
}: HomeScreenProps) {
  const desk = !!desktopLook?.on;
  const [postOpen, setPostOpen] = useState(false);
  const colors = themeConfig[themeMode];
  // The audiobook's bar rides just above the dock while a book is loaded; the
  // widgets sit up by its height so it never covers one.
  const nookBar = useNookPlayerMaybe()?.book ? 52 : 0;
  const [pressedAppId, setPressedAppId] = useState<string | null>(null);
  const openById = (id: string) => { const app = APPS.find((a) => a.id === id); if (app) onOpenApp(app); };
  // False for the whole of the exit animation, while this is still mounted.
  const present = useIsPresent();

  // Press-and-hold shows the tile's accent glow for as long as the finger
  // stays down; the app opens on RELEASE. Click can't do this — Android
  // suppresses the click event after a long-press, which showed the glow
  // and then never opened the app. Pointer events fire regardless of hold
  // duration; sliding off the tile cancels instead of opening.
  const pressHandlers = (id: string, action: () => void) => ({
    // Press tick comes from the global button listener in App.tsx.
    onPointerDown: () => setPressedAppId(id),
    onPointerUp: () => {
      setPressedAppId((current) => {
        if (current === id) {
          haptic(55); // firmer pulse as the app opens
          window.setTimeout(action, 90);
        }
        return current;
      });
    },
    onPointerLeave: () => setPressedAppId((current) => (current === id ? null : current)),
    onPointerCancel: () => setPressedAppId((current) => (current === id ? null : current)),
    // Android long-press otherwise opens the context menu mid-hold.
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  return (
    <motion.div
      className={cn('absolute inset-0 z-40 flex flex-col overflow-hidden', colors.textMain, desk && 'dk-root')}
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.05, transition: { duration: 0.3 } }}
      // On the way out this stays mounted for the length of its fade, at z-40,
      // over a Messages app that lives at z-10 and is already fully painted and
      // tappable. Without this, a tap into the chat input during those 300ms
      // lands on whichever icon happens to sit at those coordinates and opens
      // that app instead. Leaving means leaving: stop taking taps immediately.
      style={{ pointerEvents: present ? undefined : 'none', ...(desk ? (desktopVars(desktopLook) as React.CSSProperties) : {}) }}
    >
      {desk && <div className="dk-grid-paper" aria-hidden />}
      {/* Header */}
      <div
        className="pointer-events-none absolute left-0 right-0 top-0 z-20 flex min-h-[64px] w-full items-center justify-end px-6 py-2 gap-3 [&>button]:pointer-events-auto"
        style={{ paddingTop: 'calc(var(--sat) + 1.5rem)' }}
      >
      </div>

      {/* Home is one authored page (VirelleHome, 2026-12-06): the month's
          painted world, the door into the chat, statuses, right now, the
          day's dispatch. The full Post opens from its card. */}
      {/* Her nameplate star: pinned to the bottom of the screen, behind every
          card, still while the page scrolls over it (her ask, 2026-12-06). */}
      {nameplate?.logo && (
        <div className="vh-floor-logo" style={{ bottom: nookBar - 350 }} aria-hidden>
          <img src={nameplate.logo} alt="" />
        </div>
      )}
      <div
        className="relative z-[1] min-h-0 flex-1 overflow-y-auto overscroll-y-contain"
        style={{ paddingBottom: 106 + nookBar, WebkitOverflowScrolling: 'touch' }}
      >
        <VirelleHome companions={companions} onOpenAppId={openById} onOpenPost={() => setPostOpen(true)} desktop={desktopLook} ownerAvatar={ownerAvatar} ownerName={ownerName} />
      </div>

      {postOpen && deskOn() && (
        <div className="vh-post-sheet dk-vp-sheet">
          <VirellePostHome companions={companions} onClose={() => { haptic(55); setPostOpen(false); }} onOpenAppId={(id) => { setPostOpen(false); openById(id); }} />
        </div>
      )}
      {postOpen && !deskOn() && (
        <div className="vh-post-sheet">
          <div className="vh-post-sheet-bar">
            <button onClick={() => { haptic(55); setPostOpen(false); }} aria-label="Back to Home" className="bytelight-back-button rounded-full p-2"><ChevronLeft size={20} /></button>
            <span className="text-sm font-semibold">The Virelle Post</span>
          </div>
          <div className="vh-post-sheet-body"><VirellePostHome onOpenAppId={(id) => { setPostOpen(false); openById(id); }} /></div>
        </div>
      )}

      {/* Dock — each button gets a fixed width so swapping the theme font
          (sans/serif/mono) can't make the labels widen the row and push
          the dock past the viewport. Long labels truncate; the icon is
          the primary affordance. */}
      <div className="absolute bottom-4 left-0 right-0 z-[3] flex flex-col items-center gap-2 px-4">
        <NookNowPlaying className="max-w-[380px]" />
        {desk ? (
          <DeskTaskbar apps={dockApps.slice(0, 4)} active="home" onOpenApp={onOpenApp} onStart={onOpenDrawer} badge={messagesBadge} className="dk-taskbar-home" />
        ) : <div data-appearance-card="" className="bytelight-dock flex items-center gap-2 rounded-[1.4rem] px-3 py-2 max-w-full overflow-hidden">
          {/* Quick picks scroll sideways when there are more than fit;
              the Apps launcher stays pinned on the right. */}
          <div
            className="bytelight-dock-scroll flex min-w-0 snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain pt-1"
            style={{ scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch' }}
          >
          {dockApps.map((app) => (
            <motion.button
              key={`dock-${app.id}`}
              whileHover={{ y: -2 }}
              {...pressHandlers(app.id, () => onOpenApp(app))}
              className="bytelight-dock-button relative flex w-12 shrink-0 snap-start flex-col items-center gap-1"
              data-pressed={pressedAppId === app.id}
              aria-pressed={pressedAppId === app.id}
            >
              <div
                className="bytelight-dock-tile flex h-10 w-10 items-center justify-center rounded-xl"
                data-pressed={pressedAppId === app.id}
              >
                <app.icon className="h-5 w-5" />
              </div>
              {app.id === 'messages' && messagesBadge > 0 && (
                <span
                  className="absolute top-0 -right-0.5 min-w-[16px] h-[16px] rounded-full text-[10px] font-bold flex items-center justify-center px-1 border-2"
                  style={{
                    backgroundColor: colors.accent,
                    color: '#090807',
                    borderColor: 'var(--bytelight-surface-strong)',
                  }}
                >
                  {messagesBadge}
                </span>
              )}
              <span className="bytelight-dock-label w-full truncate text-center text-[8px] font-medium tracking-[0.1em] uppercase opacity-80">{app.name}</span>
            </motion.button>
          ))}
          </div>

          {/* App drawer launcher */}
          <motion.button
            whileHover={{ y: -2 }}
            {...pressHandlers('apps', onOpenDrawer)}
            className="bytelight-dock-button flex w-12 shrink-0 flex-col items-center gap-1 pt-1"
            data-pressed={pressedAppId === 'apps'}
            aria-pressed={pressedAppId === 'apps'}
          >
            <div
              className="bytelight-dock-tile flex h-10 w-10 items-center justify-center rounded-xl"
              data-pressed={pressedAppId === 'apps'}
            >
              <LayoutGrid className="h-5 w-5" />
            </div>
            <span className="bytelight-dock-label w-full truncate text-center text-[8px] font-medium tracking-[0.1em] uppercase opacity-80">Apps</span>
          </motion.button>
        </div>}
      </div>
    </motion.div>
  );
}
