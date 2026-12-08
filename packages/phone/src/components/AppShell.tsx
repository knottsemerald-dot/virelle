import React from 'react';
import { motion, useIsPresent } from 'motion/react';
import { ChevronLeft } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { ThemeConfig } from '../lib/theme';
import { cn } from '../lib/utils';
import { NookNowPlaying } from './NookNowPlaying';
import { DeskShellContext, DeskTaskbar, deskProgramName } from './DeskChrome';

interface AppShellProps {
  title: string;
  icon?: LucideIcon;
  onClose: () => void;
  themeConfig: ThemeConfig;
  themeMode: 'light' | 'dark';
  headerRight?: React.ReactNode;
  bodyClassName?: string;
  children: React.ReactNode;
  /**
   * When true, render only the body content (no outer chrome, header, or
   * scroll container). Used by grouped wrapper apps (Status, Integrations,
   * Agent) that supply their own AppShell + tab strip and embed several
   * standalone apps inside.
   */
  embedded?: boolean;
  /** Hide the Reading Nook's now-playing bar here (the Reader carries its own player). */
  hideNowPlaying?: boolean;
  /** Keep the plain header even in the Desktop look (the Reader: a book is not a program). */
  plain?: boolean;
}

// Shared chrome for feature-apps: a back-button header and a scrollable body.
export function AppShell({ title, icon: Icon, onClose, themeConfig, themeMode, headerRight, bodyClassName, children, embedded, hideNowPlaying = false, plain = false }: AppShellProps) {
  const colors = themeConfig[themeMode];
  // False for the whole of the exit animation, while this is still mounted.
  const present = useIsPresent();
  const desk = React.useContext(DeskShellContext);

  if (embedded) {
    return <>{children}</>;
  }

  // Desktop look: the room is one window that fills the desk, with its name on
  // the title bar, its own controls beside it, and the taskbar underneath.
  if (desk && !plain) {
    return (
      <motion.div
        className="dk dk-quests dk-shell absolute inset-0 z-40 flex flex-col"
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 1.03, transition: { duration: 0.2 } }}
        style={{ pointerEvents: present ? undefined : 'none' }}
      >
        <div className="dk-grid-paper" aria-hidden />
        <section className="dk-win dk-shell-win">
          <div className="dk-bar" data-desk="">
            <button type="button" className="dk-apps-back" aria-label={`Back from ${title}`} onClick={onClose}>◂</button>
            {Icon && <Icon size={14} aria-hidden className="shrink-0" />}
            <span className="dk-bar-title">{deskProgramName(title)}</span>
            {headerRight ? <span className="dk-shell-tools">{headerRight}</span> : <span className="dk-dots" aria-hidden><i /><i /><i /></span>}
          </div>
          <NookNowPlaying hidden={hideNowPlaying} className="shrink-0 px-3 py-2" />
          <div className={cn('bytelight-app-body dk-shell-body min-h-0 flex-1 overflow-y-auto scrollbar-hide px-4 pt-3 pb-4', bodyClassName)}>{children}</div>
        </section>
        <DeskTaskbar apps={desk.dockApps.slice(0, 4)} active={desk.active} onOpenApp={desk.onOpenApp} onStart={desk.onStart} onHome={desk.onHome} badge={desk.badge} />
      </motion.div>
    );
  }

  return (
    // No opaque surface here — the wallpaper (App.tsx z-0) shows through
    // app bodies by design; only the drawer paints its own background.
    <motion.div
      className={cn('absolute inset-0 z-40 flex flex-col', colors.textMain)}
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.03, transition: { duration: 0.25 } }}
      // Still mounted at z-40 through the fade, over a Messages app at z-10
      // that is already painted and tappable. Leaving means leaving.
      style={{ pointerEvents: present ? undefined : 'none' }}
    >
      <header
        className={cn('bytelight-shell-header shrink-0 flex items-center gap-2 px-3 pb-2', colors.pageBg)}
        style={{ paddingTop: 'calc(var(--sat) + 0.5rem)' }}
      >
        <button
          onClick={onClose}
          aria-label={`Back from ${title}`}
          className={cn('bytelight-back-button rounded-full p-2 -ml-1 transition-colors hover:bg-black/10 dark:hover:bg-white/10', colors.textMuted)}
        >
          <ChevronLeft size={20} />
        </button>
        {Icon && <Icon size={18} className={colors.textMuted} />}
        <h1 className={cn('text-base font-semibold', colors.textMain)}>{title}</h1>
        <div className="ml-auto flex items-center gap-1">{headerRight}</div>
      </header>
      {/* The audiobook keeps reading app-wide; its bar takes its own row here,
          under the header, so it never covers the app's own controls. */}
      <NookNowPlaying hidden={hideNowPlaying} className={cn('shrink-0 px-3 pb-2', colors.pageBg)} />
      <div className={cn('bytelight-app-body min-h-0 flex-1 overflow-y-auto scrollbar-hide px-4 pt-3 pb-[calc(var(--sab)+1rem)]', bodyClassName)}>{children}</div>
    </motion.div>
  );
}
