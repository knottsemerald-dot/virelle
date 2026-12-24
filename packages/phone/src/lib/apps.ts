// App registry — the single source of truth for the phone's launchable apps.
// Consumed by the home-screen dock and the app drawer.

import type { LucideIcon } from 'lucide-react';
import { Hammer, MoonStar, Stamp, Store, WashingMachine, Bird, Library, MessageSquare, StickyNote, Settings, Activity, Sticker, LayoutDashboard, Plug, FileText, Bot, Users, Brain, Paintbrush, Box, FolderOpen, BookOpen, Inbox, Mail, ScanSearch, Telescope, Music, TreePine, Clapperboard, Sparkles, Film, Scissors, WalletCards, Gift, Compass } from 'lucide-react';
import { SPOTIFY_APP_ID } from './spotify';
import { ENGINE_ROOM_ID } from './engine-room';
import type { OsScreen } from '../App';

export interface AppDef {
  id: string;
  name: string;
  icon: LucideIcon;
  category: 'Companion' | 'Tools' | 'System' | 'Fun';
  // 'screen' apps swap the OS into a full-screen view; 'modal' apps open an overlay.
  kind: 'screen' | 'modal';
  screen?: OsScreen;
  // Shown on the home-screen dock (the curated quick-access row).
  dock?: boolean;
  // Opens another app on the phone instead of a screen here (a link the
  // other app registered, e.g. mygame://open; see docs/GAME-DOOR.md).
  link?: string;
}

export const APPS: AppDef[] = [
  { id: 'messages', name: 'Messages', icon: MessageSquare, category: 'Companion', kind: 'screen', screen: 'messages', dock: true },
  { id: 'status', name: 'Status', icon: Activity, category: 'System', kind: 'screen', screen: 'status' },
  { id: 'integrations', name: 'Integrations', icon: Plug, category: 'System', kind: 'screen', screen: 'integrations' },
  { id: 'agent', name: 'Agent', icon: Bot, category: 'System', kind: 'screen', screen: 'agent' },
  { id: 'packs', name: 'Packs', icon: Sticker, category: 'System', kind: 'screen', screen: 'packs' },
  { id: 'commandcenter', name: 'Command Center', icon: LayoutDashboard, category: 'Companion', kind: 'screen', screen: 'commandcenter' },
  { id: 'allowance', name: 'Allowance', icon: WalletCards, category: 'Companion', kind: 'screen', screen: 'allowance' },
  { id: 'canvas', name: 'Canvas', icon: FileText, category: 'Companion', kind: 'screen', screen: 'canvas' },
  { id: 'companions', name: 'Companion Editor', icon: Users, category: 'Companion', kind: 'screen', screen: 'companions' },
  { id: 'memory', name: 'Memory', icon: Brain, category: 'Companion', kind: 'screen', screen: 'memory' },
  { id: 'journal', name: 'Journal', icon: BookOpen, category: 'Companion', kind: 'screen', screen: 'journal' },
  { id: 'letters', name: 'Letters', icon: Mail, category: 'Companion', kind: 'screen', screen: 'letters' },
  { id: 'library', name: 'Reading Observatory', icon: Library, category: 'Companion', kind: 'screen', screen: 'library' },
  // The Theater: the couch for whatever's on the TV.
  { id: 'theater', name: 'Theater', icon: Clapperboard, category: 'Companion', kind: 'screen', screen: 'theater' },
  { id: 'fieldnotes', name: 'Field Notes', icon: Telescope, category: 'Companion', kind: 'screen', screen: 'fieldnotes' },
  // Spotify (ported from Aerie): the operator's listening, played through her Spotify MCP server.
  { id: SPOTIFY_APP_ID, name: 'Spotify', icon: Music, category: 'Tools', kind: 'screen', screen: 'spotify' },
  // The companions' read-only room (ported from Aerie).
  { id: 'treehouse', name: 'Treehouse', icon: TreePine, category: 'Companion', kind: 'screen', screen: 'treehouse' },
  { id: 'questing', name: 'Questing', icon: Sparkles, category: 'Fun', kind: 'screen', screen: 'questing' },
  // Adventure: its own room since 2026-12-07 (it used to open from a button inside Questing).
  { id: 'adventure', name: 'Adventure', icon: Compass, category: 'Fun', kind: 'screen', screen: 'adventure' },
  // Pigeon Post: slow mail between paired houses, carried by adopted birds.
  { id: 'pigeonpost', name: 'Pigeon Post', icon: Bird, category: 'Fun', kind: 'screen', screen: 'pigeonpost' },
  { id: 'gif', name: 'GIF Lab', icon: Film, category: 'Tools', kind: 'screen', screen: 'gif' },
  { id: 'cutout', name: 'Cut Out', icon: Scissors, category: 'Tools', kind: 'screen', screen: 'cutout' },
  { id: 'studio', name: 'Studio', icon: Paintbrush, category: 'Tools', kind: 'screen', screen: 'studio' },
  // The Workbench: full-size pieces set down for the companions to build with, and the plan board beside it.
  { id: 'workbench', name: 'Workbench', icon: Hammer, category: 'Tools', kind: 'screen', screen: 'workbench' },
  // The Shopkeeper: the back room for an Etsy shop.
  { id: 'shopkeeper', name: 'Shopkeeper', icon: Store, category: 'Tools', kind: 'screen', screen: 'shopkeeper' },
  // The Observatory: an astrology planner, with the tarot table inside it.
  { id: 'observatory', name: 'The Observatory', icon: MoonStar, category: 'Tools', kind: 'screen', screen: 'observatory' },
  // Dirty Laundry: a fill-in-the-blank party game. The cards are yours to write.
  { id: 'laundry', name: 'Dirty Laundry', icon: WashingMachine, category: 'Fun', kind: 'screen', screen: 'laundry' },
  { id: 'postcards', name: 'Postcards', icon: Stamp, category: 'Fun', kind: 'screen', screen: 'postcards' },
  { id: 'files', name: 'Files', icon: FolderOpen, category: 'Tools', kind: 'screen', screen: 'files' },
  { id: 'inbox', name: 'Inbox', icon: Inbox, category: 'Tools', kind: 'screen', screen: 'inbox' },
  { id: 'artifacts', name: 'Artifacts', icon: Box, category: 'Tools', kind: 'screen', screen: 'artifacts' },
  { id: 'xray', name: 'X-Ray', icon: ScanSearch, category: 'System', kind: 'screen', screen: 'xray' },
  { id: 'settings', name: 'Settings', icon: Settings, category: 'System', kind: 'modal' },
  { id: 'notes', name: 'Notes', icon: StickyNote, category: 'Tools', kind: 'screen', screen: 'notes', dock: true },
];

export const DOCK_APPS = APPS.filter((a) => a.dock);

/** How many apps the dock / taskbar holds. */
export const DOCK_CAP = 4;

/** Pin or unpin one app. Returns null when the taskbar is full and the app is not on it. */
export function togglePin(current: string[], id: string, cap = DOCK_CAP): string[] | null {
  if (current.includes(id)) return current.filter((x) => x !== id);
  if (current.length >= cap) return null;
  return [...current, id];
}

/** A shelf title as a folder name: "Making & Keeping" becomes "making_and_keeping/". */
export function folderName(title: string): string {
  const slug = title.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return `${slug || 'folder'}/`;
}

// Every full-screen phone surface that Advanced Appearance can paint. Keep
// app-owned screens derived from the launcher registry so adding an app also
// adds its customization target; the shell-only surfaces are named here.
export const APPEARANCE_SECTIONS: Array<{ id: string; name: string }> = [
  { id: 'settings', name: 'Settings' },
  { id: 'home', name: 'Home' },
  { id: 'appdrawer', name: 'App drawer' },
  ...APPS.filter((app) => app.screen).map((app) => ({ id: app.screen!, name: app.name })),
].filter((section, index, all) => all.findIndex((candidate) => candidate.id === section.id) === index);

export const CATEGORY_ORDER: AppDef['category'][] = ['Companion', 'Tools', 'Fun', 'System'];

export function appsByCategory(): Array<{ category: AppDef['category']; apps: AppDef[] }> {
  return CATEGORY_ORDER.map((category) => ({
    category,
    apps: APPS.filter((a) => a.category === category),
  })).filter((g) => g.apps.length > 0);
}

// --- Custom drawer layout, persisted in localStorage. ----------------------
//
// The drawer is a sparse grid: each slot holds either an app id or null
// (an empty cell). Storage matches that shape — a positional array
// where indexes are grid slots and nulls are gaps. Lets the user place
// apps wherever they want (e.g. centering an odd row) instead of being
// forced into a left-to-right fill.

const LAYOUT_STORAGE_KEY = 'bytelight_app_layout_v1';
const LEGACY_ORDER_STORAGE_KEY = 'bytelight_app_order_v1';

export type AppSlot = string | null;

// Keep legacy hub aliases while restoring every upstream launcher.
export function migrateAppIds(ids: string[]): string[] {
  const allowed = new Set(APPS.map(app => app.id));
  const aliases: Record<string, string> = { cortex: 'memory', memoryblocks: 'memory', selfknowledge: 'memory' };
  return [...new Set(ids.map(id => aliases[id] ?? id).filter(id => allowed.has(id)))];
}

function migrateLayoutSlots(slots: AppSlot[]): AppSlot[] {
  // The Engine Room folder is a drawer tile of its own, so its place is remembered too.
  const allowed = new Set([...APPS.map(app => app.id), ENGINE_ROOM_ID]);
  const seen = new Set<string>();
  const aliases: Record<string, string> = { cortex: 'memory', memoryblocks: 'memory', selfknowledge: 'memory' };
  return slots.map(original => {
    const slot = original ? aliases[original] ?? original : original;
    if (!slot || !allowed.has(slot) || seen.has(slot)) return null;
    seen.add(slot);
    return slot;
  });
}

export function loadAppLayout(): AppSlot[] | null {
  try {
    const raw = localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.every((v) => v === null || typeof v === 'string')) {
        const migrated = migrateLayoutSlots(parsed as AppSlot[]);
        if (JSON.stringify(migrated) !== JSON.stringify(parsed)) saveAppLayout(migrated);
        return migrated;
      }
    }
    // One-time migration from the older v1 ordered-list format. Empty
    // layout (no gaps), apps in saved order.
    const legacy = localStorage.getItem(LEGACY_ORDER_STORAGE_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy);
      if (Array.isArray(parsed) && parsed.every((v) => typeof v === 'string')) {
        return migrateLayoutSlots(parsed as AppSlot[]);
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function saveAppLayout(slots: AppSlot[]): void {
  try {
    localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(slots));
  } catch {
    /* localStorage unavailable — ignore */
  }
}

// Resolve a sparse layout against the canonical APPS list. Slots that
// reference unknown ids become empty; apps not yet placed (e.g. newly
// added in a later build) are appended at the end so the user doesn't
// silently lose access. Returns an array of (AppDef | null) the drawer
// can render directly.
export function applyAppLayout(
  apps: AppDef[],
  layout: AppSlot[] | null,
): Array<AppDef | null> {
  if (!layout) return [...apps].sort((a, b) => a.name.localeCompare(b.name));
  const byId = new Map(apps.map((a) => [a.id, a]));
  const placed = new Set<string>();
  const resolved: Array<AppDef | null> = [];
  for (const slot of layout) {
    if (slot && byId.has(slot) && !placed.has(slot)) {
      resolved.push(byId.get(slot) || null);
      placed.add(slot);
    } else {
      resolved.push(null);
    }
  }
  // Insert unplaced apps alphabetically rather than appending at the end,
  // so new apps land where the user would expect them.
  const unplaced = apps.filter((a) => !placed.has(a.id)).sort((a, b) => a.name.localeCompare(b.name));
  for (const app of unplaced) {
    // Find the right alphabetical position among already-placed apps
    let insertIdx = resolved.length;
    for (let i = 0; i < resolved.length; i++) {
      const slot = resolved[i];
      if (slot && app.name.localeCompare(slot.name) < 0) {
        insertIdx = i;
        break;
      }
    }
    resolved.splice(insertIdx, 0, app);
  }
  return resolved;
}

/** Unknown and retired paths deliberately leave the shell at home. */
export function appForPath(path: string): AppDef | null {
  const segment = path.split('/').filter(Boolean)[0]?.toLowerCase();
  const aliases: Record<string, string> = { chat: 'messages', cc: 'commandcenter', 'command-center': 'commandcenter' };
  return APPS.find(app => app.id === (aliases[segment] ?? segment)) ?? null;
}
