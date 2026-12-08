import { useMemo, useRef, useState } from 'react';
import { motion, useIsPresent } from 'motion/react';
import { X, Search, ChevronLeft, Cog, ChevronRight, ChevronUp, ChevronDown, Pencil, Check, Pin } from 'lucide-react';
import { ThemeConfig } from '../lib/theme';
import { cn, haptic } from '../lib/utils';
import { APPS, CATEGORY_ORDER, DOCK_CAP, folderName, loadAppLayout, togglePin, type AppDef } from '../lib/apps';
import { DeskTaskbar } from './DeskChrome';
import { ENGINE_ROOM_ID, inEngineRoom, withEngineRoom } from '../lib/engine-room';

// The Engine Room is a folder tile, not an app: it lives only in the drawer and
// opens a small panel of the house's plumbing. Search still finds everything inside.
const ENGINE_ROOM: AppDef = { id: ENGINE_ROOM_ID, name: 'Engine Room', icon: Cog, category: 'System', kind: 'modal' };
const ENGINE_APPS = APPS.filter((app) => inEngineRoom(app.id));
const DRAWER_APPS: AppDef[] = [...APPS.filter((app) => !inEngineRoom(app.id)), ...(ENGINE_APPS.length ? [ENGINE_ROOM] : [])];

// Her call, 2026-12-06: the drawer is a list of solid bars (icon + name), easier on
// her eyes than a wall of glass tiles, sorted onto a few named shelves. The bars
// wear her Appearance (panel, border, accent, fonts), and the pencil lets her
// reorder each shelf; the order travels with her settings to the house.
const SHELF_NAMES: Record<AppDef['category'], string> = { Companion: 'Us', Tools: 'Making & Keeping', Fun: 'Play', System: 'The House' };
const ORDER_KEY = 'virelle_app_shelf_order_v1';
const VIEW_KEY = 'virelle_desk_apps_view_v1';
const FOLD_KEY = 'virelle_desk_apps_folded_v1';

function loadOrder(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(ORDER_KEY) || 'null');
    if (Array.isArray(raw)) return raw.filter((x): x is string => typeof x === 'string');
  } catch { /* fall through */ }
  // First run: start from her old tile layout, so the order she once dragged carries over.
  return (withEngineRoom(loadAppLayout()) ?? []).filter((x): x is string => typeof x === 'string');
}

function shelvesFor(order: string[]) {
  const rank = new Map(order.map((id, i) => [id, i]));
  return CATEGORY_ORDER.map((category) => ({
    category,
    title: SHELF_NAMES[category],
    apps: DRAWER_APPS.filter((a) => a.category === category).sort((a, b) => {
      const ra = rank.get(a.id), rb = rank.get(b.id);
      if (ra !== undefined && rb !== undefined) return ra - rb;
      if (ra !== undefined) return -1;
      if (rb !== undefined) return 1;
      return a.name.localeCompare(b.name);
    }),
  })).filter((shelf) => shelf.apps.length > 0);
}

function AppRow({ app, onOpen, editing, onUp, onDown }: { app: AppDef; onOpen: () => void; editing?: boolean; onUp?: () => void; onDown?: () => void }) {
  const icon = (
    <span className="virelle-app-row-icon" aria-hidden>
      {app.id === ENGINE_ROOM_ID ? <Cog className="h-[18px] w-[18px]" /> : <app.icon className="h-[18px] w-[18px]" />}
    </span>
  );
  if (editing) {
    return (
      <div className="virelle-app-row virelle-app-row-editing">
        {icon}
        <span className="virelle-app-row-name">{app.name}</span>
        <button type="button" aria-label={`Move ${app.name} up`} disabled={!onUp} onClick={onUp} className="virelle-app-row-move"><ChevronUp className="h-4 w-4" /></button>
        <button type="button" aria-label={`Move ${app.name} down`} disabled={!onDown} onClick={onDown} className="virelle-app-row-move"><ChevronDown className="h-4 w-4" /></button>
      </div>
    );
  }
  return (
    <button type="button" onClick={onOpen} className="virelle-app-row">
      {icon}
      <span className="virelle-app-row-name">{app.name}</span>
      <ChevronRight className="virelle-app-row-chevron h-4 w-4" aria-hidden />
    </button>
  );
}

interface AppDrawerProps {
  onClose: () => void;
  onOpenApp: (app: AppDef) => void;
  themeConfig: ThemeConfig;
  themeMode: 'light' | 'dark';
  /** Desktop look (her design, 2026-12-06): the drawer becomes a file explorer. */
  desk?: boolean;
  dockApps?: AppDef[];
  onDockChange?: (ids: string[]) => void;
  messagesBadge?: number;
}

// One sticker icon on the apps desktop. In arrange mode it grows two arrows;
// in pin mode a tap pins it to the taskbar instead of opening it.
function DeskIcon({ app, mode, pinned, onTap, onLeft, onRight, list }: {
  app: AppDef; mode: 'open' | 'arrange' | 'pin'; pinned?: boolean; onTap: () => void; onLeft?: () => void; onRight?: () => void; list?: boolean;
}) {
  const folder = app.id === ENGINE_ROOM_ID;
  const face = (
    <>
      <i aria-hidden>{folder ? <Cog size={22} /> : <app.icon size={23} />}{mode === 'pin' && pinned && <b className="dk-app-pin"><Pin size={10} /></b>}</i>
      <span className="dk-app-name">{app.name.toLowerCase()}</span>
    </>
  );
  if (mode === 'arrange') {
    return (
      <div className="dk-app" data-folder={folder || undefined}>
        {face}
        <span className="dk-app-move">
          <button type="button" aria-label={`Move ${app.name} ${list ? 'up' : 'left'}`} disabled={!onLeft} onClick={onLeft}>{list ? '▴' : '◂'}</button>
          <button type="button" aria-label={`Move ${app.name} ${list ? 'down' : 'right'}`} disabled={!onRight} onClick={onRight}>{list ? '▾' : '▸'}</button>
        </span>
      </div>
    );
  }
  return (
    <button type="button" className="dk-app" data-folder={folder || undefined} data-pinned={mode === 'pin' && pinned ? 'true' : undefined} aria-pressed={mode === 'pin' ? !!pinned : undefined} onClick={onTap}>
      {face}
    </button>
  );
}

export function AppDrawer({ onClose, onOpenApp, themeConfig, themeMode, desk, dockApps = [], onDockChange, messagesBadge = 0 }: AppDrawerProps) {
  const colors = themeConfig[themeMode];
  // False for the whole of the exit animation, while this is still mounted.
  const present = useIsPresent();

  const [order, setOrder] = useState<string[]>(loadOrder);
  const shelves = useMemo(() => shelvesFor(order), [order]);
  const [engineOpen, setEngineOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState('');
  const [pinning, setPinning] = useState(false);
  const [pinFull, setPinFull] = useState(false);
  const [denied, setDenied] = useState(false);
  // Desktop look: icons or a list, which folders are folded shut, which menu is open.
  const [view, setView] = useState<'icons' | 'list'>(() => { try { return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'icons'; } catch { return 'icons'; } });
  const [folded, setFolded] = useState<string[]>(() => { try { const raw = JSON.parse(localStorage.getItem(FOLD_KEY) || '[]'); return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []; } catch { return []; } });
  const [menu, setMenu] = useState<'view' | 'icons' | null>(null);
  const findRef = useRef<HTMLInputElement | null>(null);
  const pickView = (v: 'icons' | 'list') => { haptic(45); setMenu(null); setView(v); try { localStorage.setItem(VIEW_KEY, v); } catch { /* best effort */ } };
  const saveFolded = (next: string[]) => { setFolded(next); try { localStorage.setItem(FOLD_KEY, JSON.stringify(next)); } catch { /* best effort */ } };

  const filteredApps = useMemo(() => {
    if (!query.trim()) return null;
    const q = query.trim().toLowerCase();
    return APPS.filter((a) => a.name.toLowerCase().includes(q));
  }, [query]);

  function move(shelfApps: AppDef[], idx: number, delta: -1 | 1) {
    const ids = shelfApps.map((a) => a.id);
    const j = idx + delta;
    if (j < 0 || j >= ids.length) return;
    [ids[idx], ids[j]] = [ids[j], ids[idx]];
    haptic(35);
    // Every shelf's current order, with this shelf's swap applied.
    const next = shelves.flatMap((s) => (s.apps === shelfApps ? ids : s.apps.map((a) => a.id)));
    setOrder(next);
    try { localStorage.setItem(ORDER_KEY, JSON.stringify(next)); } catch { /* best effort */ }
  }

  if (desk) {
    const mode: 'open' | 'arrange' | 'pin' = editing ? 'arrange' : pinning ? 'pin' : 'open';
    const pinnedIds = dockApps.map((a) => a.id);
    const tapIcon = (app: AppDef) => {
      if (mode === 'pin') {
        if (app.id === ENGINE_ROOM_ID) return;
        const next = togglePin(pinnedIds, app.id);
        haptic(next ? 45 : 20);
        setPinFull(!next);
        if (next) onDockChange?.(next);
        return;
      }
      haptic(55);
      if (app.id === ENGINE_ROOM_ID) setEngineOpen(true); else onOpenApp(app);
    };
    const hint = mode === 'arrange' ? 'use the arrows to move an icon inside its folder'
      : mode === 'pin' ? (pinFull ? `taskbar is full (${DOCK_CAP}). unpin one first` : `tap an icon to pin or unpin it · ${pinnedIds.length} of ${DOCK_CAP} pinned`)
      : filteredApps ? `${filteredApps.length} found` : `${APPS.length} items in ${shelves.length} folders`;
    return (
      <motion.div
        key="appdrawer"
        className="dk dk-apps absolute inset-0 z-40 flex flex-col"
        data-desk=""
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 1.03, transition: { duration: 0.2 } }}
        style={{ pointerEvents: present ? undefined : 'none' }}
      >
        <div className="dk-grid-paper" aria-hidden />
        <div className="dk-apps-scroll">
          <section className="dk-win dk-apps-win dk-apps-top">
            <div className="dk-bar">
              <button type="button" className="dk-apps-back" aria-label="Back from Apps" onClick={() => { haptic(55); onClose(); }}>◂</button>
              <span className="dk-bar-title">my_virelle</span>
              <span className="dk-dots" aria-hidden><i /><i /><i /></span>
            </div>
            <div className="dk-apps-menu">
              {menu && <button type="button" className="dk-menu-scrim" aria-label="Close menu" onClick={() => setMenu(null)} />}
              <div className="dk-menu-host">
                <button type="button" className="dk-menu-word" data-on={menu === 'view'} aria-haspopup="menu" aria-expanded={menu === 'view'} onClick={() => { haptic(45); setMenu((m) => (m === 'view' ? null : 'view')); }}>View</button>
                {menu === 'view' && (
                  <div className="dk-menu-drop" role="menu">
                    <button type="button" role="menuitem" onClick={() => pickView('icons')}>{view === 'icons' ? '✓ ' : ''}As icons</button>
                    <button type="button" role="menuitem" onClick={() => pickView('list')}>{view === 'list' ? '✓ ' : ''}As a list</button>
                    <button type="button" role="menuitem" disabled={folded.length >= shelves.length} onClick={() => { haptic(45); setMenu(null); saveFolded(shelves.map((sh) => sh.category)); }}>Fold every folder</button>
                    <button type="button" role="menuitem" disabled={folded.length === 0} onClick={() => { haptic(45); setMenu(null); saveFolded([]); }}>Open every folder</button>
                  </div>
                )}
              </div>
              <button type="button" className="dk-menu-word" data-on={mode === 'arrange'} onClick={() => { haptic(45); setMenu(null); setQuery(''); setPinning(false); setEditing((e) => !e); }}>{mode === 'arrange' ? 'Done' : 'Arrange'}</button>
              {onDockChange && (
                <button type="button" className="dk-menu-word" data-on={mode === 'pin'} onClick={() => { haptic(45); setMenu(null); setEditing(false); setPinFull(false); setPinning((p) => !p); }}>{mode === 'pin' ? 'Done' : 'Pin to taskbar'}</button>
              )}
              <div className="dk-menu-host dk-apps-viewpick">
                <button type="button" className="dk-apps-viewbtn" aria-haspopup="menu" aria-expanded={menu === 'icons'} onClick={() => { haptic(45); setMenu((m) => (m === 'icons' ? null : 'icons')); }}>{view} ▾</button>
                {menu === 'icons' && (
                  <div className="dk-menu-drop" role="menu">
                    <button type="button" role="menuitem" onClick={() => pickView('icons')}>{view === 'icons' ? '✓ ' : ''}icons</button>
                    <button type="button" role="menuitem" onClick={() => pickView('list')}>{view === 'list' ? '✓ ' : ''}list</button>
                  </div>
                )}
              </div>
            </div>
            <form className="dk-apps-addr" onSubmit={(e) => {
              e.preventDefault();
              const first = filteredApps?.[0];
              if (!first) { findRef.current?.focus(); return; }
              findRef.current?.blur();
              if (mode === 'open') { haptic(55); onOpenApp(first); }
            }}>
              <span aria-hidden>C:\virelle\</span>
              <input ref={findRef} type="text" enterKeyHint="go" value={query} onChange={(e) => { setQuery(e.target.value); if (editing) setEditing(false); }} placeholder="find an app…" aria-label="Find an app" autoCapitalize="none" autoCorrect="off" />
              <button type="submit" className="dk-apps-go">GO</button>
            </form>
            {mode !== 'open' && <div className="dk-apps-foot">{hint}</div>}
          </section>

          {filteredApps && mode !== 'arrange' ? (
            <section className="dk-win dk-apps-win" data-slot="1">
              <div className="dk-bar"><span className="dk-bar-title">search_results/</span><span className="dk-apps-count">{filteredApps.length} {filteredApps.length === 1 ? 'item' : 'items'}</span></div>
              {filteredApps.length === 0
                ? <p className="dk-apps-empty">nothing called "{query}" lives here</p>
                : <div className="dk-apps-grid" data-view={view}>{filteredApps.map((app) => <DeskIcon key={`s-${app.id}`} app={app} mode={mode} list={view === 'list'} pinned={pinnedIds.includes(app.id)} onTap={() => tapIcon(app)} />)}</div>}
            </section>
          ) : shelves.map((shelf, si) => {
            const shut = folded.includes(shelf.category) && mode === 'open';
            return (
            <section key={shelf.category} className="dk-win dk-apps-win" data-slot={(si + 1) % 6} data-shut={shut || undefined}>
              <button type="button" className="dk-bar dk-apps-foldbar" aria-expanded={!shut} aria-label={`${shut ? 'Open' : 'Fold'} ${shelf.title}`} onClick={() => { haptic(35); saveFolded(folded.includes(shelf.category) ? folded.filter((c) => c !== shelf.category) : [...folded, shelf.category]); }}>
                <span className="dk-bar-title">{folderName(shelf.title)}</span>
                <span className="dk-apps-count">{shelf.apps.length} {shelf.apps.length === 1 ? 'item' : 'items'}</span>
                <span className="dk-dots" aria-hidden><i /><i /><i /></span>
              </button>
              {!shut && <div className="dk-apps-grid" data-view={view}>
                {shelf.apps.map((app, idx) => (
                  <DeskIcon
                    key={app.id}
                    app={app}
                    mode={mode}
                    pinned={pinnedIds.includes(app.id)}
                    onTap={() => tapIcon(app)}
                    list={view === 'list'}
                    onLeft={idx > 0 ? () => move(shelf.apps, idx, -1) : undefined}
                    onRight={idx < shelf.apps.length - 1 ? () => move(shelf.apps, idx, 1) : undefined}
                  />
                ))}
                {shelf.category === 'Fun' && mode === 'open' && (
                  <button type="button" className="dk-app dk-app-ghost" onClick={() => { haptic(20); setDenied(true); }}>
                    <i aria-hidden>🦆</i>
                    <span className="dk-app-name">secret.txt</span>
                  </button>
                )}
              </div>}
            </section>
            );
          })}
        </div>

        <DeskTaskbar apps={dockApps.slice(0, DOCK_CAP)} active="appdrawer" onOpenApp={onOpenApp} onStart={onClose} onHome={onClose} badge={messagesBadge} startOn />

        {engineOpen && (
          <div className="dk-apps-veil" onClick={() => setEngineOpen(false)}>
            <div role="dialog" aria-label="Engine Room" className="dk-win dk-apps-pop" onClick={(e) => e.stopPropagation()}>
              <div className="dk-bar">
                <span className="dk-bar-title">engine_room/</span>
                <button type="button" className="dk-apps-back" aria-label="Close Engine Room" onClick={() => setEngineOpen(false)}>✕</button>
              </div>
              <p className="dk-apps-note">The house's pipes and gauges. Nothing in here needs you day to day.</p>
              <div className="dk-apps-grid" data-cols="3">
                {ENGINE_APPS.map((app) => <DeskIcon key={app.id} app={app} mode="open" onTap={() => { haptic(55); setEngineOpen(false); onOpenApp(app); }} />)}
              </div>
            </div>
          </div>
        )}

        {denied && (
          <div className="dk-apps-veil" onClick={() => setDenied(false)}>
            <div role="alertdialog" aria-label="Access denied" className="dk-win dk-apps-pop dk-apps-error" onClick={(e) => e.stopPropagation()}>
              <div className="dk-bar"><span className="dk-bar-title">ERROR</span><span className="dk-dots" aria-hidden><i /></span></div>
              <p className="dk-apps-error-text">ACCESS DENIED<br /><small>secret.txt won't open. it has never opened.</small></p>
              <button type="button" className="dk-apps-ok" onClick={() => setDenied(false)}>OK</button>
            </div>
          </div>
        )}
      </motion.div>
    );
  }

  return (
    // Transparent like the home screen — the wallpaper shows through and
    // the tiles carry their own glass (owner's call, Jul 12 2026).
    <motion.div
      key="appdrawer"
      className={cn('absolute inset-0 z-40 flex flex-col', colors.textMain)}
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.05, transition: { duration: 0.25 } }}
      // Still mounted at z-40 through the fade, over a Messages app at z-10
      // that is already painted and tappable. Leaving means leaving.
      style={{ pointerEvents: present ? undefined : 'none' }}
    >
      <header
        className={cn('bytelight-shell-header flex items-center gap-2 px-3 pb-3', colors.pageBg)}
        style={{ paddingTop: 'calc(var(--sat) + 0.75rem)' }}
      >
        {/* Back to home — a normal header back arrow like every other app.
            The X is reserved for exiting edit mode, never for closing the
            drawer itself (owner's call, Jul 13 2026). */}
        <button
          onClick={() => { haptic(55); onClose(); }}
          aria-label="Back from Apps"
          className={cn('bytelight-back-button rounded-full p-2 -ml-1 transition-colors hover:bg-black/10 dark:hover:bg-white/10', colors.textMuted)}
          title="Back to home"
        >
          <ChevronLeft size={20} />
        </button>
        <h1 className={cn('text-base font-semibold', colors.textMain)}>Apps</h1>
        <button
          onClick={() => { haptic(55); setQuery(''); setEditing((e) => !e); }}
          className={cn('ml-auto rounded-full p-2 border transition-colors hover:bg-black/10 dark:hover:bg-white/10', colors.panelBorder, !editing && colors.textMuted)}
          style={editing ? { color: colors.accent, borderColor: colors.accent } : undefined}
          aria-label={editing ? 'Done reordering' : 'Reorder apps'}
          title={editing ? 'Done' : 'Reorder apps'}
        >
          {editing ? <Check size={18} /> : <Pencil size={18} />}
        </button>
      </header>

      {editing && (
        <div className={cn('mx-5 mt-1 mb-2 px-3 py-2 rounded-xl border backdrop-blur-md', colors.panelBg, colors.panelBorder)}>
          <p className="text-[11px]" style={{ color: colors.accent }}>
            Use the arrows to move apps up and down their shelf. Tap the check when you're done.
          </p>
        </div>
      )}

      {!editing && (
        <div className="px-5 pb-2">
          <div data-appearance-card="" className={cn('bytelight-field flex items-center gap-2 rounded-full px-3 py-2', colors.textMain)}>
            <Search size={14} className={colors.textMuted} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search apps"
              className={cn('flex-1 bg-transparent border-none outline-none text-sm', colors.textMain)}
            />
            {query && (
              <button onClick={() => setQuery('')} className={cn('opacity-60 hover:opacity-100', colors.textMuted)}>
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      )}

      <div className="bytelight-app-body flex-1 overflow-y-auto scrollbar-hide px-5 py-4">
        {filteredApps ? (
          filteredApps.length === 0 ? (
            <p className={cn('text-center py-12 text-xs', colors.textMuted)}>No apps match "{query}"</p>
          ) : (
            <div className="virelle-app-list">
              {filteredApps.map((app) => <AppRow key={`search-${app.id}`} app={app} onOpen={() => { haptic(55); onOpenApp(app); }} />)}
            </div>
          )
        ) : (
          shelves.map((shelf) => (
            <section key={shelf.category} className="virelle-app-shelf">
              <h2 className="virelle-app-shelf-title"><span aria-hidden>✦</span>{shelf.title}</h2>
              <div className="virelle-app-list">
                {shelf.apps.map((app, idx) => (
                  <AppRow
                    key={app.id}
                    app={app}
                    editing={editing}
                    onUp={idx > 0 ? () => move(shelf.apps, idx, -1) : undefined}
                    onDown={idx < shelf.apps.length - 1 ? () => move(shelf.apps, idx, 1) : undefined}
                    onOpen={() => { haptic(55); if (app.id === ENGINE_ROOM_ID) setEngineOpen(true); else onOpenApp(app); }}
                  />
                ))}
              </div>
            </section>
          ))
        )}
      </div>

      {/* The Engine Room folder, opened: the plumbing apps, out of the way until wanted. */}
      {engineOpen && (
        <div className="absolute inset-0 z-50 flex items-center justify-center p-6" style={{ background: 'rgba(0,0,0,.45)' }} onClick={() => setEngineOpen(false)}>
          <div
            role="dialog"
            aria-label="Engine Room"
            data-appearance-card=""
            className={cn('w-full max-w-sm rounded-3xl border p-5 backdrop-blur-xl', colors.panelBg, colors.panelBorder)}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-1 flex items-center gap-2">
              <Cog className="h-4 w-4" style={{ color: colors.accent }} />
              <h2 className="flex-1 text-sm font-semibold">Engine Room</h2>
              <button aria-label="Close Engine Room" onClick={() => setEngineOpen(false)} className="rounded-full p-1.5"><X className="h-4 w-4" /></button>
            </div>
            <p className={cn('mb-4 text-[11px]', colors.textMuted)}>The house's pipes and gauges. Nothing in here needs you day to day.</p>
            <div className="grid grid-cols-3 gap-x-3 gap-y-4">
              {ENGINE_APPS.map((app) => (
                <button key={app.id} onClick={() => { haptic(55); setEngineOpen(false); onOpenApp(app); }} className="flex flex-col items-center gap-1 select-none">
                  <div data-appearance-card="" className="bytelight-app-tile flex h-11 w-11 items-center justify-center rounded-xl"><app.icon className="h-5 w-5" /></div>
                  <span className={cn('bytelight-app-label text-[10px] font-medium tracking-wide text-center', colors.textMain)}>{app.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

    </motion.div>
  );
}
