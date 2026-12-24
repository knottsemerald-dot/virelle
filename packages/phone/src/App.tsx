import { buildRerollCounts } from './lib/reroll-counts';
import { ColorWheelHost } from './components/ColorWheel';
import React, { useState, useEffect, useRef, useMemo, lazy, Suspense } from 'react';
import { isBackSwipe } from './lib/edge-swipe';
import { runBackHandler } from './lib/back-stack';
import localforage from 'localforage';
import { MessageBubble } from './components/MessageBubble';
import { TypingIndicator } from './components/TypingIndicator';
import { ChatInput } from './components/ChatInput';
import { Message, AppTheme, ContactProfile, AppSettings, CustomEmoji, type AppThemePreset, type AppearanceSaveResult } from './types';
import { fetchServerSettings, pushServerSettingsDetailed, serializeSettingsSnapshot, type ServerSettingsBlob } from './bytelight/settings-sync';
import { normalizeThemeAppearance } from '@bytelight/shared';
import { Loader2, Smartphone, Search, X, Star, Settings, ChevronLeft, ChevronDown, Download, Square, Wifi, WifiOff, Menu, WalletCards } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion, MotionGlobalConfig } from 'motion/react';
import { AppearanceRuntime } from './components/AppearanceRuntime';
import { AppBackground as ThemedAppBackground } from './components/ThemedAppBackground';
import { desktopRenderTheme, permanentDesktop } from './lib/desktop-theme';
import { dealDesktop, desktopExtraAttrs, desktopVars, desktopDots, desktopFill, desktopRun, desktopStraight, desktopTextScale, glassMode, overlayIds, chatBgId, chatBgFit, winBgFit, winBgMix, winBgCount } from './lib/desktop-look';
import './components/DesktopSkin.css';
import './components/StickerDesk.css';
import { StickerDesk } from './components/StickerDesk';
import { DeskShellContext, DeskTaskbar, DeskThreadTabs } from './components/DeskChrome';
import { installClickSounds } from './lib/house-sounds';
import { installHouseEmoji } from './lib/house-emoji';
import { reconcileThemeSnapshot, themeFirstPaintCache } from './lib/theme-state';
import { cn, haptic } from './lib/utils';
// Settings, the contact page and voice mode are heavy and rarely the first thing
// opened, so they arrive when asked for instead of riding in with Home (2026-12-09).
const LazySettingsDashboard = lazy(() => import('./components/SettingsDashboard').then(m => ({default: m.SettingsDashboard})));
function SettingsDashboard(props: React.ComponentProps<typeof LazySettingsDashboard>) { return <Suspense fallback={null}><LazySettingsDashboard {...props} /></Suspense>; }
const LazyContactInfo = lazy(() => import('./components/ContactInfo').then(m => ({default: m.ContactInfo})));
function ContactInfo(props: React.ComponentProps<typeof LazyContactInfo>) { return <Suspense fallback={null}><LazyContactInfo {...props} /></Suspense>; }
import { HomeScreen } from './components/HomeScreen';
const LazyNotesApp = lazy(() => import('./components/NotesApp').then(m => ({default: m.NotesApp})));
function NotesApp(props: React.ComponentProps<typeof LazyNotesApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyNotesApp {...props} /></Suspense>; }
const LazyJournalApp = lazy(() => import('./components/JournalApp').then(m => ({default: m.JournalApp})));
function JournalApp(props: React.ComponentProps<typeof LazyJournalApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyJournalApp {...props} /></Suspense>; }
const LazyLibraryApp = lazy(() => import('./components/LibraryApp').then(m => ({default: m.LibraryApp})));
function LibraryApp(props: React.ComponentProps<typeof LazyLibraryApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyLibraryApp {...props} /></Suspense>; }
const LazyLettersApp = lazy(() => import('./components/LettersApp').then(m => ({default: m.LettersApp})));
function LettersApp(props: React.ComponentProps<typeof LazyLettersApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyLettersApp {...props} /></Suspense>; }
const LazyTreehouseApp = lazy(() => import('./components/TreehouseApp').then(m => ({default: m.TreehouseApp})));
function TreehouseApp(props: React.ComponentProps<typeof LazyTreehouseApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyTreehouseApp {...props} /></Suspense>; }
const LazyTheaterApp = lazy(() => import('./components/TheaterApp').then(m => ({default: m.TheaterApp})));
function TheaterApp(props: React.ComponentProps<typeof LazyTheaterApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyTheaterApp {...props} /></Suspense>; }
const LazyFieldNotesApp = lazy(() => import('./components/FieldNotesApp').then(m => ({default: m.FieldNotesApp})));
function FieldNotesApp(props: React.ComponentProps<typeof LazyFieldNotesApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyFieldNotesApp {...props} /></Suspense>; }
const LazyStudioApp = lazy(() => import('./components/StudioApp').then(m => ({default: m.StudioApp})));
function StudioApp(props: React.ComponentProps<typeof LazyStudioApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyStudioApp {...props} /></Suspense>; }
import { ThreadSwitcher } from './components/ThreadSwitcher';
import { AppDrawer } from './components/AppDrawer';
const LazyStatusApp = lazy(() => import('./components/StatusApp').then(m => ({default: m.StatusApp})));
function StatusApp(props: React.ComponentProps<typeof LazyStatusApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyStatusApp {...props} /></Suspense>; }
const LazyIntegrationsApp = lazy(() => import('./components/IntegrationsApp').then(m => ({default: m.IntegrationsApp})));
function IntegrationsApp(props: React.ComponentProps<typeof LazyIntegrationsApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyIntegrationsApp {...props} /></Suspense>; }
const LazyAgentApp = lazy(() => import('./components/AgentApp').then(m => ({default: m.AgentApp})));
function AgentApp(props: React.ComponentProps<typeof LazyAgentApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyAgentApp {...props} /></Suspense>; }
const LazyPacksApp = lazy(() => import('./components/PacksApp').then(m => ({default: m.PacksApp})));
function PacksApp(props: React.ComponentProps<typeof LazyPacksApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyPacksApp {...props} /></Suspense>; }
const LazyCommandCenterApp = lazy(() => import('./components/CommandCenterApp').then(m => ({default: m.CommandCenterApp})));
function CommandCenterApp(props: React.ComponentProps<typeof LazyCommandCenterApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyCommandCenterApp {...props} /></Suspense>; }
import { ModelPill } from './components/ModelPill';
const LazyCanvasApp = lazy(() => import('./components/CanvasApp').then(m => ({default: m.CanvasApp})));
function CanvasApp(props: React.ComponentProps<typeof LazyCanvasApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyCanvasApp {...props} /></Suspense>; }
const LazyXRayApp = lazy(() => import('./components/XRayApp').then(m => ({default: m.XRayApp})));
function XRayApp(props: React.ComponentProps<typeof LazyXRayApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyXRayApp {...props} /></Suspense>; }
const LazyQuestingApp = lazy(() => import('./components/QuestingApp').then(m => ({default: m.QuestingApp})));
const LazyAdventureApp = lazy(() => import('./components/AdventureApp').then(m => ({default: m.AdventureApp})));
function AdventureApp(props: React.ComponentProps<typeof LazyAdventureApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyAdventureApp {...props} /></Suspense>; }
function QuestingApp(props: React.ComponentProps<typeof LazyQuestingApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyQuestingApp {...props} /></Suspense>; }
const LazyWorkbenchApp = lazy(() => import('./components/WorkbenchApp').then(m => ({default: m.WorkbenchApp})));
function WorkbenchApp(props: React.ComponentProps<typeof LazyWorkbenchApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyWorkbenchApp {...props} /></Suspense>; }
const LazyShopkeeperApp = lazy(() => import('./components/ShopkeeperApp').then(m => ({default: m.ShopkeeperApp})));
function ShopkeeperApp(props: React.ComponentProps<typeof LazyShopkeeperApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyShopkeeperApp {...props} /></Suspense>; }
const ObservatoryApp = lazy(() => import('./observatory/Room'));
const LazyPostcardsApp = lazy(() => import('./components/PostcardsApp').then(m => ({default: m.PostcardsApp})));
function PostcardsApp(props: React.ComponentProps<typeof LazyPostcardsApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyPostcardsApp {...props} /></Suspense>; }
const LazyDirtyLaundryApp = lazy(() => import('./components/DirtyLaundryApp').then(m => ({default: m.DirtyLaundryApp})));
function DirtyLaundryApp(props: React.ComponentProps<typeof LazyDirtyLaundryApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyDirtyLaundryApp {...props} /></Suspense>; }
const LazyPigeonPostApp = lazy(() => import('./components/PigeonPostApp').then(m => ({default: m.PigeonPostApp})));
function PigeonPostApp(props: React.ComponentProps<typeof LazyPigeonPostApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyPigeonPostApp {...props} /></Suspense>; }
const LazyGifApp = lazy(() => import('./components/GifApp').then(m => ({default: m.GifApp})));
function GifApp(props: React.ComponentProps<typeof LazyGifApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyGifApp {...props} /></Suspense>; }
const LazyCutoutApp = lazy(() => import('./components/CutoutApp').then(m => ({default: m.CutoutApp})));
function CutoutApp(props: React.ComponentProps<typeof LazyCutoutApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyCutoutApp {...props} /></Suspense>; }
import { AppShell } from './components/AppShell';
import { Scissors } from 'lucide-react';
const LazyCompanionsApp = lazy(() => import('./components/CompanionsApp').then(m => ({default: m.CompanionsApp})));
function CompanionsApp(props: React.ComponentProps<typeof LazyCompanionsApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyCompanionsApp {...props} /></Suspense>; }
const LazySpotifyApp = lazy(() => import('./components/SpotifyApp').then(m => ({default: m.SpotifyApp})));
function SpotifyApp(props: React.ComponentProps<typeof LazySpotifyApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazySpotifyApp {...props} /></Suspense>; }
const LazyAllowanceApp = lazy(() => import('./components/AllowanceApp').then(m => ({default: m.AllowanceApp})));
function AllowanceApp(props: React.ComponentProps<typeof LazyAllowanceApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyAllowanceApp {...props} /></Suspense>; }

interface DBCompanion {
  id: string;
  slug: string;
  display_name: string;
  avatar_url: string | null;
  color: string | null;
  emoji: string | null;
}

// Companion rows from main are normalised in one place (lib/companion-row).
function toDbCompanion(c: Record<string, unknown>): DBCompanion {
  const { id, slug, display_name, avatar_url, color, emoji } = normalizeCompanionRow(c);
  return { id, slug, display_name, avatar_url, color, emoji };
}
const LazyMemoryApp = lazy(() => import('./components/MemoryApp').then(m => ({default: m.MemoryApp})));
function MemoryApp(props: React.ComponentProps<typeof LazyMemoryApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyMemoryApp {...props} /></Suspense>; }
const LazyArtifactsApp = lazy(() => import('./components/ArtifactsApp').then(m => ({default: m.ArtifactsApp})));
function ArtifactsApp(props: React.ComponentProps<typeof LazyArtifactsApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyArtifactsApp {...props} /></Suspense>; }
const LazyFilesApp = lazy(() => import('./components/FilesApp').then(m => ({default: m.FilesApp})));
function FilesApp(props: React.ComponentProps<typeof LazyFilesApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyFilesApp {...props} /></Suspense>; }
const LazyInboxApp = lazy(() => import('./components/InboxApp').then(m => ({default: m.InboxApp})));
function InboxApp(props: React.ComponentProps<typeof LazyInboxApp>) { return <Suspense fallback={<div role="status" className="p-6">Loading…</div>}><LazyInboxApp {...props} /></Suspense>; }
const LazyVoiceModeOverlay = lazy(() => import('./components/VoiceModeOverlay').then(m => ({default: m.VoiceModeOverlay})));
// Mounted from the first call onward, so a minimized or closing call keeps its state.
function VoiceModeOverlay(props: React.ComponentProps<typeof LazyVoiceModeOverlay>) {
  const [wanted, setWanted] = useState(false);
  useEffect(() => { if (props.open) setWanted(true); }, [props.open]);
  if (!wanted && !props.open) return null;
  return <Suspense fallback={null}><LazyVoiceModeOverlay {...props} /></Suspense>;
}
import { StudioJobTray } from './components/StudioJobTray';
import { APPS, DOCK_APPS, migrateAppIds, type AppDef } from './lib/apps';
import { lockCardsOf } from './lib/lock-cards';
import { lockSpotifyOf } from './lib/lock-spotify';
import { lockClockAtOf, lockFaceOf, lockHiddenOf, lockPositionOf, lockShortcutsOf, lockShowOf, lockSizeOf, lockWeatherAtOf, withClockAt, withHidden } from './lib/lock-clock';
import { useLockUnread } from './bytelight/lock-unread';
import { RETIRED_WIDGETS, homeSpotsOf, homeWidgetsOf } from './lib/home-widgets';

import { Share } from '@capacitor/share';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';

import { THEMES, contrastTextColor, resolveThemeColors, themeRadiusPx, shapeVarsFor, activeThemeFor, textOverrideColors, TYPOGRAPHY_PRESETS, fontStack, monoStack } from './lib/theme';
import { glassVars } from './lib/glass';
import { effectiveType, typeVars } from './lib/fonts';
import { loadUserFonts } from './lib/font-store';
import { nameplateOf } from './lib/nameplate';
import { hasUnapplied, type SettingsSnapshot } from './lib/apply';
import { beginMovingDraft, commitMovingDraft, discardMovingDraft } from './lib/moving-wallpaper';
import { fetchMissingFonts, pullSetup, pushSetup, registerSyncHandlers, type Pulled } from './lib/sync';
import { libraryDirty } from './lib/sync-local';
import {
  BytelightLoginGate,
  useMessages,
  useStreaming,
  usePresence,
  useConnectionState,
  useLoadingThread,
  useThreads,
  useActiveThreadId,
  useTotalUnread,
  useIsStreaming,
  sendUserMessage,
  sendUserMessageToThread,
  deleteMessage as ksDeleteMessage,
  editMessage,
  regenerateMessage,
  RerollChangedError,
  addReaction,
  removeReaction,
  toPhoneMessage,
  fetchWholeThread,
  stopGeneration,
  syncEmojis,
  listEmojiPacks,
  loadStickers,
  apiFetch,
  switchThread,
  loadThread,
  loadThreadAround,
  loadOlderMessages,
  useBytelight,
  markRead,
  unlockVoicePlayback,
  proveAliveOrReconnect,
  useLimitWarning,
  useStarredBy,
  isStarredByMe,
  toggleStar,
  loadMyStars,
  loadProfiles,
  useProfiles,
} from './bytelight';
import { subscribeStickers } from './bytelight/stickers';
import { fetchOwnerFromPreferences, ownerFromCompanionsPayload } from './lib/owner';
import { StreamingReply } from './components/StreamingReply';
import { applyLocalExtras, collectLocalExtras } from './components/SetupSync';
import { ContextIndicator } from './components/ContextIndicator';
import { CompactionBanner } from './components/CompactionBanner';
import { RateLimitBanner } from './components/RateLimitBanner';
import { SearchResults, type SearchResult } from './components/SearchResults';
import { StarredSheet } from './components/StarredSheet';
import { DateDivider } from './components/DateDivider';
import { RoomDivider } from './components/RoomDivider';
import { roomBreaks } from './lib/discord-rooms';
import { useDiscordDirectory } from './components/DiscordPickers';
import { splitMessageVoices } from './lib/voices';
import { deliverLastCrashReport } from './bytelight/pocket-voice';
import { normalizeCompanionRow } from './lib/companion-row';
import { buildSearchRequest, parseSearchPage, searchDelayMs, type SearchMode } from './lib/search-domain';
import { pushJumpFromMessage, pushJumpFromSearch, stripPushJumpParams, type PushJump } from './bytelight/push-target';
import { NookPlayerProvider } from './lib/nook-player';
import { nookReturnTo } from './lib/library-audiobook';
import { NookNowPlaying } from './components/NookNowPlaying';

// A push tap that cold-started the app carries its target in the URL. Read
// once at load and strip it, so a later reload doesn't jump again.
const launchPushJump: PushJump | null = (() => {
  if (typeof window === 'undefined') return null;
  const jump = pushJumpFromSearch(window.location.search);
  if (jump) window.history.replaceState(window.history.state, '', stripPushJumpParams(window.location.href));
  return jump;
})();

// A page address (/settings, /memory, an old /chat link) opens that screen.
// The app has no router: read the first path segment once at load, match it
// to an app id (plus the old classic names), and put the address back to /
// so the bar never shows a screen the app has since left.
const PATH_APP_ALIASES: Record<string, string> = {
  chat: 'messages',
  cc: 'commandcenter',
  'command-center': 'commandcenter',
};
const launchPathApp: AppDef | null = (() => {
  if (typeof window === 'undefined') return null;
  const segment = window.location.pathname.split('/').filter(Boolean)[0]?.toLowerCase();
  if (!segment) return null;
  const id = PATH_APP_ALIASES[segment] ?? segment;
  const app = APPS.find((entry) => entry.id === id) ?? null;
  window.history.replaceState(window.history.state, '', '/' + window.location.search + window.location.hash);
  return app;
})();

const DEFAULT_THEME: AppTheme = {
  mode: 'dark',
  id: 'cobalt',
};

const DEFAULT_CONTACTS: Record<string, ContactProfile> = {
  companion1: {
    name: 'Companion',
    image: 'https://picsum.photos/seed/companion/800/800',
    bio: 'Your AI companion.',
    status: 'Online',
    phone: '(555) 000-0000',
  }
};

export type OsScreen =
  | 'home'
  | 'appdrawer'
  | 'messages'
  | 'notes'
  | 'status'
  | 'integrations'
  | 'agent'
  | 'packs'
  | 'commandcenter'
  | 'canvas'
  | 'xray'
  | 'companions'
  | 'memory'
  | 'journal'
  | 'letters'
  | 'fieldnotes'
  | 'spotify'
  | 'treehouse'
  | 'studio'
  | 'files'
  | 'artifacts'
  | 'inbox'
  | 'gif'
  | 'cutout'
  | 'questing'
  | 'adventure'
  | 'pigeonpost'
  | 'workbench'
  | 'shopkeeper'
  | 'observatory'
  | 'laundry'
  | 'postcards'
  | 'allowance'
  | 'library'
  | 'theater';

export default function App() {
  // Virelle opens on home as it always has; the lock button on home (or
  // (The lock screen was retired 2026-12-06.)
  const [osState, setOsState] = useState<OsScreen>('home');
  // Where the Messages chat header back button returns to — 'home' unless
  // Messages was launched from the app drawer.
  const [messagesReturnTo, setMessagesReturnTo] = useState<'home' | 'appdrawer' | 'library'>('home');
  // The Observatory's permanent Book Club thread is intentionally archived
  // out of the general thread drawer. Keep its identity while it is open so
  // the ordinary Messages header still renders its real room name.
  const [observatoryThreadId, setObservatoryThreadId] = useState<string | null>(null);
  const [observatoryPreviousThreadId, setObservatoryPreviousThreadId] = useState<string | null>(null);
  // Where the current full-screen app's back button returns to — set at
  // launch time so back always goes to wherever the app was opened from
  // (home shortcut vs app drawer), no per-app hardcoding. Also carries
  // 'messages' when a screen is opened from inside a thread (e.g. tapping
  // the chat-header avatars), so back drops you into the conversation you
  // came from rather than out to home.
  const [appReturnTo, setAppReturnTo] = useState<'home' | 'appdrawer' | 'messages'>('appdrawer');
  // A tapped canvas chip in the thread opens the Canvas app on that document.
  const [canvasOpenId, setCanvasOpenId] = useState<string | null>(null);
  useEffect(() => {
    const h = (e: Event) => {
      const id = (e as CustomEvent).detail?.canvasId;
      if (id) { setCanvasOpenId(id); setAppReturnTo('messages'); setOsState('canvas'); }
    };
    window.addEventListener('bytelight:open-canvas', h);
    return () => window.removeEventListener('bytelight:open-canvas', h);
  }, []);
  const [showThreadSwitcher, setShowThreadSwitcher] = useState(false);
  const [voiceSession, setVoiceSession] = useState<{ threadId: string; threadName: string } | null>(null);
  const [voiceMinimized, setVoiceMinimized] = useState(false);

  // Safe-area insets come from the index.css env() defaults on all platforms.
  // The Android shell needs no special floor since APK v1.2: it opted out of
  // edge-to-edge, so the WebView already sits below the system bars.

  // Global button haptics — one listener so every tappable control in the
  // house ticks (composer icons, pickers, headers, future buttons included)
  // without per-component wiring. Tiles layer their own firmer open-pulse
  // on top of this press tick.
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const el = e.target as Element | null;
      if (el?.closest?.('button, [role="button"]')) haptic(55);
    };
    document.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);
  // Messages stream live from the Virelle backend over WebSocket.
  const ksMessages = useMessages();
  const ksStreaming = useStreaming();
  const ksIsStreaming = useIsStreaming();
  const ksPresence = usePresence();
  const ksConnection = useConnectionState();
  const ksLoadingThread = useLoadingThread();
  const ksThreads = useThreads();
  const ksActiveThreadId = useActiveThreadId();
  // The lock screen's message card counts our unread words, read off the rows
  // of each room with something waiting, never the room's counter, which
  // counts everybody a listening room says (bytelight/lock-unread.ts).
  const lockThreads = useBytelight((s) => s.threads);
  const ksIsViewingAround = useBytelight((s) => s.isViewingAround);
  const totalUnread = useTotalUnread();

  const activeThread = useMemo(
    () => ksThreads.find((t) => t.id === ksActiveThreadId) || (ksActiveThreadId && ksActiveThreadId === observatoryThreadId ? {
      id: observatoryThreadId,
      name: 'Book Club',
      type: 'named' as const,
      unread_count: 0,
      last_activity_at: null,
      last_message_preview: null,
      pinned_at: null,
    } : null),
    [ksThreads, ksActiveThreadId, observatoryThreadId],
  );

  function leaveMessages() {
    const destination = messagesReturnTo;
    // Book Club is a hidden Observatory room, so it must never become the
    // ordinary Messages button's remembered room after we leave it.
    if (destination === 'library' && ksActiveThreadId === observatoryThreadId && observatoryPreviousThreadId) {
      switchThread(observatoryPreviousThreadId);
      setObservatoryPreviousThreadId(null);
    }
    setOsState(destination);
    setMessagesReturnTo('home');
  }

  const messages = useMemo<Message[]>(
    () =>
      ksMessages
        .filter((m) => !m.deleted_at && !(m.role === 'companion' && m.content === '[No response]'))
        .map(toPhoneMessage),
    [ksMessages],
  );

  // What main's reroll will soft-delete: every live stored message from the
  // target onward (services/db/messages.ts getRerollPreview). Counted from the
  // raw list, not `messages` — that hides "[No response]" rows the server
  // still counts, and carries local-only command notices it never stored.
  const rerollCounts = useMemo(() => buildRerollCounts(ksMessages), [ksMessages]);
  const rerollCount = (id: string): number => rerollCounts.get(id) ?? 0;


  const isLoading = ksLoadingThread || (ksConnection !== 'connected' && ksMessages.length === 0);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Main's limit_warning frame: a subscription lane crossed a usage
  // threshold. Shown in the same pill as errors, held for two minutes like
  // the Svelte toast it mirrors.
  // Seed the viewer's stars each time the socket (re)connects; frames keep
  // them live in between.
  useEffect(() => {
    if (ksConnection === 'connected') {
      void loadMyStars();
      void loadProfiles();
    }
  }, [ksConnection]);
  // Main's profiles: live photos/emoji for every identity, the owner included.
  const ksProfiles = useProfiles();

  const limitWarning = useLimitWarning();
  useEffect(() => {
    if (!limitWarning) return;
    const reset = limitWarning.resetsAt ? new Date(limitWarning.resetsAt) : null;
    const resetNote = reset && !Number.isNaN(reset.getTime())
      ? ` · resets ${reset.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`
      : '';
    setError(`${limitWarning.label} at ${limitWarning.percent}%${resetNote}`);
    const t = setTimeout(() => setError(null), 120_000);
    return () => clearTimeout(t);
  }, [limitWarning]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMode, setSearchMode] = useState<SearchMode>('keyword');
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  // Header star opens main's Starred sheet (every thread, every actor).
  const [showStarred, setShowStarred] = useState(false);
  // Desktop look: the File menu in the chat window's menu bar.
  const [deskFileMenu, setDeskFileMenu] = useState(false);

  // Server-side search — debounced fetch against /api/search. Results render
  // in a panel below the header; clicking jumps to the message (loading the
  // target thread first if needed).
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searchTotal, setSearchTotal] = useState(0);
  const [searchLoading, setSearchLoading] = useState(false);
  const searchGenerationRef = useRef(0);
  const lastSearchModeRef = useRef<SearchMode>(searchMode);
  useEffect(() => {
    const generation = ++searchGenerationRef.current;
    const delay = searchDelayMs(lastSearchModeRef.current, searchMode);
    lastSearchModeRef.current = searchMode;
    if (!isSearching) return;
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      setSearchTotal(0);
      setSearchLoading(false);
      return;
    }
    setSearchLoading(true);
    const handle = setTimeout(async () => {
      try {
        const res = await apiFetch(buildSearchRequest(q, searchMode));
        if (!res.ok) throw new Error(`Search failed: ${res.status}`);
        const data = parseSearchPage(await res.json());
        if (generation !== searchGenerationRef.current) return;
        setSearchResults(data.results);
        setSearchTotal(data.total);
      } catch (err) {
        if (generation !== searchGenerationRef.current) return;
        console.warn('[Virelle] Search failed:', err);
        setSearchResults([]);
        setSearchTotal(0);
      } finally {
        if (generation === searchGenerationRef.current) setSearchLoading(false);
      }
    }, delay);
    return () => clearTimeout(handle);
  }, [searchQuery, searchMode, isSearching]);
  
  // Modals
  const [showSettings, setShowSettings] = useState(false);
  // Slice 7 (Apply = real save): what she had when Settings opened, and a
  // pending "leave Settings" waiting on Apply / Discard / Keep editing.
  const settingsSnap = useRef<SettingsSnapshot<AppTheme, AppSettings> | null>(null);
  const [pendingClose, setPendingClose] = useState<null | { then?: () => void }>(null);
  const [showContactInfo, setShowContactInfo] = useState(false);

  // Theme State
  const [storedThemeRaw, setTheme] = useState<AppTheme>(() => {
    const saved = localStorage.getItem('bytelight_theme');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // Handle legacy theme migration
        if (parsed.accentColor) {
          return { mode: parsed.mode || 'dark', id: 'monochrome' };
        }
        
        // Handle theme name migrations
        if (parsed.id === 'light-orange') parsed.id = 'peach';
        if (parsed.id === 'light-yellow') parsed.id = 'lemon';
        if (parsed.id === 'light-blue') parsed.id = 'sky';

        // Strip wallpapers from localStorage load to prevent flashing old cached wallpapers
        // that failed to update due to quota limits
        delete parsed.wallpaper;
        delete parsed.lockScreenWallpaper;
        delete parsed.movingPoster;
        delete parsed.wallpapers;
        return themeFirstPaintCache(parsed);
      } catch (e) {}
    }
    return DEFAULT_THEME;
  });
  // Render-only previews must never enter persistence or cross-device sync.
  const [previewThemeRaw, setPreviewTheme] = useState<AppTheme | undefined>();
  // The Desktop look renders the whole house from her palette. Render-only:
  // storedTheme (what is saved and synced) is never replaced by it.
  // The look is permanent (2026-12-06): every theme that arrives wears it.
  const storedTheme = useMemo(() => permanentDesktop(storedThemeRaw), [storedThemeRaw]);
  const previewTheme = useMemo(() => previewThemeRaw && permanentDesktop(previewThemeRaw), [previewThemeRaw]);
  const baseTheme = previewTheme ?? storedTheme;
  const theme = useMemo(() => desktopRenderTheme(baseTheme), [baseTheme]);
  useEffect(() => {
    const root = document.documentElement;
    const on = !!theme.desktopLook?.on;
    root.classList.toggle('dk-on', on);
    if (on) root.dataset.dkDots = desktopDots(theme.desktopLook); else delete root.dataset.dkDots;
    if (on && desktopFill(theme.desktopLook) === 'paper') root.dataset.dkFill = 'paper'; else delete root.dataset.dkFill;
    if (on && desktopRun(theme.desktopLook) === 'first') root.dataset.dkRun = 'first'; else delete root.dataset.dkRun;
    if (on && desktopStraight(theme.desktopLook)) root.dataset.dkStraight = 'true'; else delete root.dataset.dkStraight;
    const glass = on ? glassMode(theme.desktopLook) : null;
    if (glass) root.dataset.dkGlass = glass; else delete root.dataset.dkGlass;
    if (on && overlayIds(theme.desktopLook?.barOverlay).length) root.dataset.dkBarov = 'true'; else delete root.dataset.dkBarov;
    if (on && overlayIds(theme.desktopLook?.borderOverlay).length) root.dataset.dkBdov = 'true'; else delete root.dataset.dkBdov;
    if (on && chatBgId(theme.desktopLook)) root.dataset.dkChatbg = chatBgFit(theme.desktopLook); else delete root.dataset.dkChatbg;
    if (on && overlayIds(theme.desktopLook?.winBg).length) root.dataset.dkWinbg = winBgFit(theme.desktopLook); else delete root.dataset.dkWinbg;
    const winMix = on ? winBgMix(theme.desktopLook) : null;
    if (winMix !== null) root.dataset.dkWinmix = `${winMix}${winBgCount(theme.desktopLook) === 2 ? 'b' : 'a'}`; else delete root.dataset.dkWinmix;
    for (const [k, v] of Object.entries(desktopExtraAttrs(theme.desktopLook))) {
      if (on && v) root.dataset[k] = v; else delete root.dataset[k];
    }
    for (const [k, v] of Object.entries(desktopVars(theme.desktopLook))) {
      if (on) root.style.setProperty(k, v); else root.style.removeProperty(k);
    }
  }, [theme.desktopLook]);
  useEffect(() => { if (!showSettings) setPreviewTheme(undefined); }, [showSettings]);
  // A small click on every button press (her ask). One listener for the whole house.
  useEffect(() => installClickSounds(), []);
  useEffect(() => installHouseEmoji(), []);
  // Read only while the lock screen is up and its message card can show.
  const lockUnread = useLockUnread(lockThreads, false);

  // Update theme-color meta tag, Native Status Bar, and Body Background
  useEffect(() => {
    const activeTheme = activeThemeFor(theme);
    const colors = activeTheme[theme.mode];
    const resolved = resolveThemeColors(colors);
    const pageBgColor = theme.id === 'custom'
      ? (theme.customColors?.[theme.mode]?.pageBg || (theme.mode === 'light' ? '#FFFFFF' : '#000000'))
      : resolved.pageBg;

    // Use black for the home screen (when wallpaper is active),
    // otherwise use pageBgColor so status bar matches opaque headers.
    // When Settings is open (showSettings), always use pageBgColor since
    // Settings has an opaque header that needs the status bar to match.
    let themeColor = pageBgColor;
    if (!showSettings && osState === 'home' && (theme.wallpaper || (theme.movingWallpaper && theme.movingPoster))) {
      themeColor = '#000000';
    } else if (theme.mode === 'light') {
      // Daylight status bar stays clean white (owner's call, Jul 2026) —
      // tinted light pageBg hexes read as off-colors up there (teal's
      // mint came out bluish against the status icons).
      themeColor = '#FFFFFF';
    }

    // Desktop look: the strips of the page that show past the app (status bar,
    // the bar under the home indicator) wear the grid paper's own colors
    // instead of plain white, top color on top and bottom color below.
    const deskDeal = theme.desktopLook?.on ? dealDesktop(theme.desktopLook) : null;
    const pageEdge = deskDeal ? deskDeal.gridBottom : themeColor;
    if (deskDeal) themeColor = deskDeal.gridTop;

    // Replace the meta node instead of mutating it — Chrome-on-Android
    // PWAs often skip repainting the status bar when only the content
    // attribute changes, which left the previous mode's color up top
    // until the app was fully relaunched.
    document.querySelector('meta[name="theme-color"]')?.remove();
    const metaThemeColor = document.createElement('meta');
    metaThemeColor.setAttribute('name', 'theme-color');
    metaThemeColor.setAttribute('content', themeColor);
    document.head.appendChild(metaThemeColor);
    
    // Set the body color so iOS overscroll and safe-areas match perfectly
    document.body.style.backgroundColor = pageEdge;
    document.documentElement.style.backgroundColor = pageEdge;

    // Update Native Capacitor / Cordova properties
    const cap = (window as any).Capacitor;
    if (cap && cap.isNativePlatform && cap.isNativePlatform()) {
      const syncNativeBars = async () => {
        try {
          if (cap.Plugins && cap.Plugins.StatusBar) {
            await cap.Plugins.StatusBar.setBackgroundColor({ color: themeColor });
            await cap.Plugins.StatusBar.setStyle({
              style: theme.mode === 'dark' ? 'DARK' : 'LIGHT'
            });
          }
        } catch (e) {}
        
        try {
          if ((window as any).NavigationBar) {
            (window as any).NavigationBar.backgroundColorByHexString(pageEdge, theme.mode !== 'dark');
          }
        } catch (e) {}
      };
      syncNativeBars();
    }
  }, [theme, osState, showSettings]);

  const customThemeStyles = useMemo(() => {
    if (theme.id !== 'custom' || !theme.customColors) return null;
    const modeColors = theme.customColors[theme.mode];
    
    // Default to monochrome logic if custom colors are missing
    const isDark = theme.mode === 'dark';
    
    return `
      :root {
        --custom-pageBg: ${modeColors.pageBg || (isDark ? '#09090B' : '#F4F4F5')};
        --custom-panelBg: ${modeColors.panelBg || (isDark ? '#18181B' : '#ffffff')};
        --custom-panelBorder: ${modeColors.panelBorder || (isDark ? '#FAFAFA' : '#18181B')};
        --custom-textMain: ${modeColors.textMain || (isDark ? '#FAFAFA' : '#18181B')};
        --custom-textMuted: ${modeColors.textMuted || (isDark ? '#FAFAFA' : '#18181B')};
        --custom-userBubbleBg: ${modeColors.userBubbleBg || (isDark ? '#FAFAFA' : '#18181B')};
        --custom-userBubbleText: ${modeColors.userBubbleText || (isDark ? '#09090B' : '#ffffff')};
        --custom-compBubbleBg: ${modeColors.compBubbleBg || (isDark ? '#FAFAFA' : '#18181B')};
        --custom-compBubbleText: ${modeColors.compBubbleText || (isDark ? '#FAFAFA' : '#18181B')};
        --custom-accent: ${modeColors.accent || (isDark ? '#FAFAFA' : '#18181B')};
        --custom-accentText: ${modeColors.accentText || modeColors.accent || (isDark ? '#FAFAFA' : '#18181B')};
      }
    `;
  }, [theme]);

  // Contacts State
  const [contacts, setContacts] = useState<Record<string, ContactProfile>>(() => {
    const saved = localStorage.getItem('bytelight_contacts');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return DEFAULT_CONTACTS;
  });

  // DB Companions (for header display)
  const [dbCompanions, setDbCompanions] = useState<DBCompanion[]>([]);
  // The same call reports who owns the house, so views that show the owner's
  // name next to ours read it from the server instead of carrying one inside.
  const [ownerName, setOwnerName] = useState('You');
  useEffect(() => {
    apiFetch('/api/companions')
      .then(res => res.ok ? res.json() : null)
      .then(async data => {
        if (data?.companions) setDbCompanions(data.companions.map(toDbCompanion));
        const owner = ownerFromCompanionsPayload(data) ?? await fetchOwnerFromPreferences();
        if (owner?.name) setOwnerName(owner.name);
      })
      .catch(() => {});
    // Re-read once main's profiles land so the rows pick up the live photos.
  }, [ksProfiles]);

  // Companions assigned to the active thread — the chat header shows only
  // these avatars. Threads with no explicit assignments fall back to all
  // companions.
  const [threadCompanions, setThreadCompanions] = useState<DBCompanion[]>([]);
  useEffect(() => {
    if (!ksActiveThreadId) { setThreadCompanions([]); return; }
    let stale = false;
    apiFetch(`/api/threads/${ksActiveThreadId}/roster`)
      .then(res => res.ok ? res.json() : null)
      .then(data => { if (!stale) setThreadCompanions((data?.roster ?? []).map(toDbCompanion)); })
      .catch(() => { if (!stale) setThreadCompanions([]); });
    return () => { stale = true; };
  }, [ksActiveThreadId, ksProfiles]);

  const beginVoiceConversation = () => {
    if (!ksActiveThreadId || !activeThread) return;
    // Prime the shared AudioContext inside the actual tap. The overlay does
    // its own preflight, but iOS will not let a later async TTS response
    // become the first sound-producing action on the page.
    void unlockVoicePlayback().catch(() => {
      /* The overlay leaves a tap-to-retry surface if the WebView insists. */
    });
    setVoiceMinimized(false);
    setVoiceSession({ threadId: ksActiveThreadId, threadName: activeThread.name });
  };

  const closeVoiceConversation = () => {
    setVoiceMinimized(false);
    setVoiceSession(null);
  };

  const sendVoiceConversationTurn = (text: string, metadata: Record<string, unknown>) => {
    const session = voiceSession;
    if (!session) throw new Error('The voice conversation has ended');
    if (ksConnection !== 'connected') throw new Error('Virelle is reconnecting');
    sendUserMessageToThread(session.threadId, text, 'text', metadata);
  };

  // A conversation belongs to its thread, not to the Messages screen. Moving
  // through Studio, GIF Lab, or a game collapses it into the global dock;
  // changing threads still ends it so a late transcript can never land in a
  // different room.
  useEffect(() => {
    if (!voiceSession) return;
    if (ksActiveThreadId !== voiceSession.threadId) {
      closeVoiceConversation();
    } else if (osState !== 'messages') {
      setVoiceMinimized(true);
    }
  }, [osState, ksActiveThreadId, voiceSession]);

  const forceScrollWindow = useRef<number>(Date.now() + 3000);
  // Holds a message id while a search-jump is in flight. The auto-scroll
  // effect that fires on thread switch checks this and bails out, so the
  // 4 staggered scrollToBottom timeouts (10ms / 100ms / 500ms / 1200ms)
  // don't yank the view back to the bottom after we've scrolled to the
  // search target.
  const pendingJumpMessageId = useRef<string | null>(null);

  // App Settings State
  const [appSettings, setAppSettings] = useState<AppSettings>(() => {
    const saved = localStorage.getItem('bytelight_settings');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.dockAppIds)) parsed.dockAppIds = migrateAppIds(parsed.dockAppIds);
        return { groupChatName: 'Virelle', osName: 'Virelle OS', fontFamily: 'font-sans', workerUrl: '', giphyApiKey: '', elevenLabsApiKey: '', customEmojis: [], ...parsed };
      } catch (e) {}
    }
    return { theme: DEFAULT_THEME, contacts: DEFAULT_CONTACTS, groupChatName: 'Virelle', osName: 'Virelle OS', fontFamily: 'font-sans', workerUrl: '', giphyApiKey: '', elevenLabsApiKey: '', customEmojis: [] };
  });
  // The owner's photo is shared with the Svelte client through profiles.user;
  // a phone-only avatar from older settings is the fallback.
  const ownerAvatar = ksProfiles?.user?.image || appSettings.userAvatar;

  // Update document title
  useEffect(() => {
    document.title = appSettings.osName || 'Virelle OS';
  }, [appSettings.osName]);

  // Her logo as the browser tab icon only. The Home Screen icon (apple-touch-icon)
  // stays the stock full-star art: her call, 2026-12-06, she wants the icon
  // distinct from the front-page nameplate logo, never centre-cropped from it.
  useEffect(() => {
    const links = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]'));
    for (const l of links) {
      if (!l.dataset.stock) l.dataset.stock = l.getAttribute('href') || '';
      l.href = appSettings.appLogo || l.dataset.stock;
      if (l.rel === 'icon') l.type = appSettings.appLogo ? '' : 'image/png';
    }
  }, [appSettings.appLogo]);

  // Sync System Bars removed, merged into theme-color effect above

  // The phone is served same-origin with the Virelle backend.
  const apiBase = '/api';

  // Server-stored BYOK secrets fetched after connect (see effect below).
  // Fall back to legacy localStorage values for first boot before the
  // migration runs. import.meta.env still wins as the dev fallback.
  const [serverSecrets, setServerSecrets] = useState<{ elevenLabsApiKey?: string; giphyApiKey?: string }>({});
  const giphyApiKey = serverSecrets.giphyApiKey || appSettings.giphyApiKey || import.meta.env.VITE_GIPHY_API_KEY || '';
  const elevenLabsApiKey = serverSecrets.elevenLabsApiKey || appSettings.elevenLabsApiKey || '';

  // Resolve the user's chosen dock apps from saved ids, with a sensible
  // fallback to the registry's defaults. Missing/renamed ids are dropped.
  const dockApps = useMemo<AppDef[]>(() => {
    const ids = appSettings.dockAppIds;
    if (!ids || ids.length === 0) return DOCK_APPS;
    const byId = new Map(APPS.map((a) => [a.id, a]));
    return migrateAppIds(ids).map((id) => byId.get(id)).filter((a): a is AppDef => !!a);
  }, [appSettings.dockAppIds]);

  const [isLoaded, setIsLoaded] = useState(false);
  // Goes true once we've reconciled local state with whatever the server
  // had stored. Until then, we don't push changes back — would race the
  // initial fetch and risk overwriting newer server state with stale
  // localStorage from a different browser.
  const serverSettingsHydrated = useRef(false);
  const settingsSnapshot = useRef<ServerSettingsBlob>({ theme: storedTheme, contacts, appSettings });
  settingsSnapshot.current = { theme: storedTheme, contacts, appSettings };
  const settingsSyncTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const settingsSaveInFlight = useRef(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsSyncError, setSettingsSyncError] = useState<string | undefined>();
  const [settingsCacheErrors, setSettingsCacheErrors] = useState<Record<string, string>>({});
  const settingsEnvelope = (updates: Partial<ServerSettingsBlob> = {}): ServerSettingsBlob => ({
    ...settingsSnapshot.current, ...updates, extras: collectLocalExtras(),
  });

  // Load from localforage on mount (for large data like base64 images)
  useEffect(() => {
    const loadPersistedData = async () => {
      try {
        const savedTheme = await localforage.getItem<AppTheme>('bytelight_theme');
        if (savedTheme) {
          setTheme(savedTheme);
        }

        const savedContacts = await localforage.getItem<any>('bytelight_contacts');
        if (savedContacts) {
          setContacts(savedContacts);
        }

        const savedSettings = await localforage.getItem<any>('bytelight_settings');
        if (savedSettings) {
          const migrated = {
            ...savedSettings,
            ...(Array.isArray(savedSettings.dockAppIds) ? { dockAppIds: migrateAppIds(savedSettings.dockAppIds) } : {}),
          };
          setAppSettings(prev => ({ ...prev, ...migrated }));
        }
      } catch (e) {
        console.error('Failed to load data from localforage:', e);
      } finally {
        setIsLoaded(true);
      }
    };
    loadPersistedData();
  }, []);

  // After local cache is loaded + we're authenticated, reconcile against
  // the server blob so theme/contacts/appSettings follow the user across
  // browsers. Server wins for keys it knows about; if the server is
  // empty, the next push effect will seed it from whatever loaded
  // locally. Guarded by serverSettingsHydrated so we don't re-fire on
  // every state change.
  const authenticated = useBytelight((s) => s.auth.authenticated);

  // A native crash cannot report itself — the session cookie is HttpOnly, so
  // the dying process has nothing to authenticate with. The shell leaves the
  // report on the device and this hands it over once we are logged in again.
  useEffect(() => {
    if (!authenticated) return;
    void deliverLastCrashReport();
  }, [authenticated]);

  // Sync (Slice 8): take the house's setup when the app opens, and again
  // when she comes back to it, if it's newer than what this device has.
  // Never while Settings is open (that's her draft). See lib/sync.ts.
  const applyPulled = (p: Pulled) => {
    setTheme((prev) => ({ ...prev, ...p.themePatch }));
    setAppSettings((prev) => ({ ...prev, ...p.settingsPatch }));
    if (p.contacts) setContacts((prev) => ({ ...prev, ...p.contacts! }));
  };
  const lastPullTry = useRef(0);
  const showSettingsRef = useRef(showSettings);
  showSettingsRef.current = showSettings;
  useEffect(() => {
    if (!isLoaded || !authenticated) return;
    let cancelled = false;
    const tryPull = async () => {
      if (showSettingsRef.current || Date.now() - lastPullTry.current < 30000) return;
      lastPullTry.current = Date.now();
      try {
        const blob = await fetchServerSettings();
        if (cancelled) return;
        if (blob) {
          if (blob.theme) setTheme((prev) => reconcileThemeSnapshot(prev, blob.theme!, DEFAULT_THEME));
          if (blob.contacts) setContacts((prev) => ({ ...prev, ...blob.contacts! }));
          if (blob.appSettings) {
            const serverAppSettings = {
              ...blob.appSettings,
              ...(Array.isArray(blob.appSettings.dockAppIds)
                ? { dockAppIds: migrateAppIds(blob.appSettings.dockAppIds) }
                : {}),
            };
            setAppSettings((prev) => ({ ...prev, ...serverAppSettings }));
          }
        }
        // Only mark hydration complete when the fetch SUCCEEDED. A null
        // blob here means the server confirmed it has no stored settings
        // — safe to mark hydrated so the push effect seeds the server
        // with our local state. Errors (network / auth / parse) throw
        // and land in the catch below, leaving hydration false so the
        // push effect stays blocked and CAN'T overwrite the real
        // server-side data with local defaults.
        serverSettingsHydrated.current = true;
      } catch (err) {
        console.warn('[Sync] pull failed:', err);
      }
    };
    void tryPull();
    const onVisible = () => { if (document.visibilityState === 'visible') void tryPull(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { cancelled = true; document.removeEventListener('visibilitychange', onVisible); };
  }, [isLoaded, authenticated]);

  // Local metadata for reactions and bookmarks (persisted in localStorage)
  const [localMetadata, setLocalMetadata] = useState<Record<string, { reactions?: string[], isBookmarked?: boolean }>>(() => {
    const saved = localStorage.getItem('bytelight_metadata');
    return saved ? JSON.parse(saved) : {};
  });

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const messageEndRef = useRef<HTMLDivElement>(null);
  const [isAtBottom, setIsAtBottom] = useState(true);

  const isNearBottom = () => {
    const container = scrollContainerRef.current;
    if (!container) return true;
    // Allow a 400px threshold for reading
    return container.scrollHeight - container.scrollTop - container.clientHeight < 400;
  };

  // Scroll a specific message into view and flash a ring around it. Used by
  // search-result jumps. The element is rendered with data-msg-id below.
  // Retries a few times if the element isn't in the DOM yet (React may still
  // be rendering the new messages after loadThreadAround).
  const scrollToMessageId = (messageId: string, retries = 5) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const el = container.querySelector<HTMLElement>(`[data-msg-id="${messageId}"]`);
    if (!el) {
      if (retries > 0) {
        setTimeout(() => scrollToMessageId(messageId, retries - 1), 100);
      }
      return;
    }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('msg-flash');
    el.style.color = colors.accent;
    setTimeout(() => {
      el.classList.remove('msg-flash');
      el.style.color = '';
    }, 1800);
  };

  const handleSearchSelect = async (result: SearchResult) => {
    setIsSearching(false);
    setSearchQuery('');
    if (osState !== 'messages') setOsState('messages');
    // Suppresses the thread-switch auto-scroll-to-bottom timeouts so they
    // don't override our scrollToMessageId. Held for ~1.5s — slightly longer
    // than the latest staggered scrollToBottom (1200ms) — then released so
    // normal auto-scroll on new messages can resume.
    pendingJumpMessageId.current = result.messageId;
    const release = () => {
      pendingJumpMessageId.current = null;
    };

    const alreadyLoaded = ksMessages.some((m) => m.id === result.messageId);
    if (alreadyLoaded && result.threadId === ksActiveThreadId) {
      // No thread switch — scroll to the message, but keep the guard up
      // for a bit so other scroll effects don't override us.
      setTimeout(() => {
        scrollToMessageId(result.messageId);
        setTimeout(release, 1500);
      }, 50);
      return;
    }

    await loadThreadAround(result.threadId, result.messageId);
    // Two paints so React has mounted the bubbles with data-msg-id, then
    // scroll. Outlasts the 1200ms scrollToBottom timeouts so the page
    // stays put after we've placed it.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        scrollToMessageId(result.messageId);
        setTimeout(release, 1500);
      });
    });
  };

  // Push taps: the service worker hands over a thread (and the message, when
  // the push was a reply), in the launch URL or as a message to this window.
  // Held until the socket is connected, then landed with the same jump
  // Starred and search use; a thread-only push just opens the thread.
  const [pushJump, setPushJump] = useState<PushJump | null>(launchPushJump);
  const handleSearchSelectRef = useRef(handleSearchSelect);
  handleSearchSelectRef.current = handleSearchSelect;
  useEffect(() => {
    const container = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
    if (!container) return;
    const onMessage = (event: MessageEvent) => {
      const jump = pushJumpFromMessage(event.data);
      if (jump) setPushJump(jump);
    };
    container.addEventListener('message', onMessage);
    container.startMessages();
    return () => container.removeEventListener('message', onMessage);
  }, []);
  useEffect(() => {
    if (!pushJump || ksConnection !== 'connected') return;
    setPushJump(null);
    if (pushJump.messageId) {
      void handleSearchSelectRef.current({ threadId: pushJump.threadId, messageId: pushJump.messageId } as SearchResult);
      return;
    }
    setIsSearching(false);
    setSearchQuery('');
    if (osState !== 'messages') setOsState('messages');
    switchThread(pushJump.threadId);
  }, [pushJump, ksConnection]);

  // Track scroll position so the floating "jump to latest" button can show
  // once the user has scrolled up out of the auto-scroll window.
  // Also: when the user scrolls near the top, page in the previous 50 messages
  // so threads with thousands of rows aren't capped at the first slice.
  const scrollEpoch = useRef(0);
  const loadingOlderRef = useRef(false);
  const hasMoreOlderRef = useRef(true);
  useEffect(() => {
    // Reset paging guards whenever the active thread changes.
    loadingOlderRef.current = false;
    hasMoreOlderRef.current = true;
    return () => { scrollEpoch.current++; };
  }, [ksActiveThreadId, osState]);
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const epoch = scrollEpoch.current;
    const onScroll = (event?: Event) => {
      const marker = messageEndRef.current;
      if (marker) {
        const overshoot = container.getBoundingClientRect().bottom - marker.getBoundingClientRect().bottom;
        if (overshoot > 1 && container.scrollTop > 0) {
          container.scrollTop = Math.max(0, container.scrollTop - overshoot);
        }
      }
      const endGap = marker
        ? Math.abs(container.getBoundingClientRect().bottom - marker.getBoundingClientRect().bottom)
        : container.scrollHeight - container.scrollTop - container.clientHeight;
      const atBottom = endGap < 80;
      setIsAtBottom(atBottom);

      // Within 200px of the top — fire a load-older page (once at a time).
      if (
        event && container.scrollTop < 200 &&
        !loadingOlderRef.current &&
        hasMoreOlderRef.current &&
        ksActiveThreadId &&
        messages.length > 0
      ) {
        loadingOlderRef.current = true;
        const prevHeight = container.scrollHeight;
        const prevTop = container.scrollTop;
        loadOlderMessages(ksActiveThreadId)
          .then((hasMore) => {
            if (scrollEpoch.current !== epoch) return;
            hasMoreOlderRef.current = hasMore;
            // Preserve scroll position so the user doesn't snap up after prepend.
            requestAnimationFrame(() => {
              const c = scrollContainerRef.current;
              if (scrollEpoch.current === epoch && c === container) c.scrollTop = prevTop + (c.scrollHeight - prevHeight);
            });
          })
          .finally(() => {
            if (scrollEpoch.current === epoch) loadingOlderRef.current = false;
          });
      }
    };
    onScroll();
    container.addEventListener('scroll', onScroll, { passive: true });
    return () => container.removeEventListener('scroll', onScroll);
  }, [osState, ksActiveThreadId, messages.length]);

  const scrollToBottom = (instant?: boolean, force?: boolean) => {
    // A search-jump is mid-flight — its target scroll has priority over
    // the thread-switch auto-scroll-to-bottom that fired alongside it.
    if (pendingJumpMessageId.current) return;
    const isForced = force || Date.now() < forceScrollWindow.current;
    if (!isForced && !isNearBottom()) return;
    
    // Safely scroll the specific container to avoid full-page body jumping
    const marker = messageEndRef.current;
    if (marker) {
      marker.scrollIntoView({ block: 'end', behavior: instant ? 'auto' : 'smooth' });
      return;
    }
    const container = scrollContainerRef.current;
    if (container) container.scrollTo({ top: container.scrollHeight, behavior: instant ? 'auto' : 'smooth' });
  };

  // Auto-scroll on tab switch or app open
  useEffect(() => {
    forceScrollWindow.current = Date.now() + 3000;
    if (osState === 'messages' && isLoaded) {
      const timers = [10, 100, 500, 1200].map(ms => window.setTimeout(() => {
        if (forceScrollWindow.current > Date.now()) scrollToBottom(true, true);
      }, ms));
      const release = () => { forceScrollWindow.current = 0; };
      const c = scrollContainerRef.current;
      c?.addEventListener('touchstart', release, { passive: true });
      c?.addEventListener('wheel', release, { passive: true });
      return () => {
        timers.forEach(id => window.clearTimeout(id));
        c?.removeEventListener('touchstart', release);
        c?.removeEventListener('wheel', release);
      };
    }
  }, [ksActiveThreadId, osState, isLoaded]); // Explicitly do NOT depend on message lengths here to avoid fighting the user scroll

  // Keep the thread pinned to the newest message as it streams in.
  useEffect(() => {
    if (osState === 'messages') scrollToBottom(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [osState, messages.length, ksStreaming.tokens]);

  // Guarantee we land at the newest message when a thread's messages first
  // arrive — independent of the 3s force-scroll window above. On a slow load
  // (weak network) the staggered timeouts all fire against an empty/stale
  // container and expire before the messages render, so the fallback scroll
  // sees "not near bottom" and gives up, parking the view mid-thread. This
  // fires once per thread the moment its messages populate, so opening the
  // app always drops you at the bottom. Same-thread paging/streaming don't
  // re-trigger it (ref already matches); leaving messages re-arms it.
  const loadScrollThreadRef = useRef<string | null>(null);
  useEffect(() => {
    if (osState !== 'messages') { loadScrollThreadRef.current = null; return; }
    if (!ksActiveThreadId || messages.length === 0) return;
    if (loadScrollThreadRef.current === ksActiveThreadId) return;
    // Don't override a search-jump in progress
    if (pendingJumpMessageId.current) return;
    loadScrollThreadRef.current = ksActiveThreadId;
    requestAnimationFrame(() => scrollToBottom(true, true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [osState, ksActiveThreadId, messages.length]);

  // Auto-mark the active thread read whenever the user is actually looking
  // at it. Without this, the backend keeps bumping unread_count on every
  // companion reply (agent.ts:917 / pulse path :678) and the badge sticks
  // around even though the messages are right there on screen. Conditions
  // mirror what counts as "viewing": on the messages screen, with an
  // active thread, and the tab is in the foreground.
  const latestMessageId = ksMessages.length > 0 ? ksMessages[ksMessages.length - 1].id : null;
  useEffect(() => {
    if (osState !== 'messages') return;
    if (!ksActiveThreadId) return;
    if (!latestMessageId) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    markRead(ksActiveThreadId, latestMessageId);
  }, [osState, ksActiveThreadId, latestMessageId]);

  // Re-mark on tab refocus so messages that arrived while the tab was
  // backgrounded (visibility-gated effect above skipped them) clear the
  // moment the user looks again.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (osState !== 'messages' || !ksActiveThreadId || !latestMessageId) return;
      markRead(ksActiveThreadId, latestMessageId);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [osState, ksActiveThreadId, latestMessageId]);
  useEffect(() => {
    if (theme.mode === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme.mode]);

  // Persist Theme (Local). Slice 7: held while Settings is open; Apply (or
  // closing with nothing changed) lets it through.
  useEffect(() => {
    if (!isLoaded || showSettings) return;
    localforage.setItem('bytelight_theme', storedTheme).catch(e => {
      console.error('Failed to save theme to localforage:', e);
      setSettingsCacheErrors((previous) => ({ ...previous, theme: 'The theme could not be cached on this device. Retry saving before relying on offline access.' }));
    });
    try {
      const themeForLocalStorage = themeFirstPaintCache(storedTheme);
      delete themeForLocalStorage.wallpaper;
      delete themeForLocalStorage.lockScreenWallpaper;
      delete themeForLocalStorage.wallpapers;
      delete themeForLocalStorage.movingPoster;
      // Her glass texture is an image too: the full theme (localforage) keeps it.
      if (themeForLocalStorage.glass?.texture || themeForLocalStorage.glass?.borderTexture) themeForLocalStorage.glass = { ...themeForLocalStorage.glass, texture: undefined, borderTexture: undefined };
      localStorage.setItem('bytelight_theme', JSON.stringify(themeForLocalStorage));
    } catch (e) {}
  }, [storedTheme, isLoaded, showSettings]);

  // Persist Contacts
  useEffect(() => {
    if (!isLoaded) return;
    localforage.setItem('bytelight_contacts', contacts).catch(e => {
      console.error('Failed to save contacts to localforage:', e);
      setError('Failed to save contact image. The image might be too large.');
      setTimeout(() => setError(null), 5000);
    });
    try {
      localStorage.setItem('bytelight_contacts', JSON.stringify(contacts));
    } catch (e) {}
  }, [contacts, isLoaded]);

  useEffect(() => {
    if (!isLoaded) return;
    if (showSettings) return; // Slice 7: held until Apply
    localforage.setItem('bytelight_settings', appSettings).catch(e => {
      console.error('Failed to save settings to localforage:', e);
      setSettingsCacheErrors((previous) => ({ ...previous, settings: 'Settings could not be cached on this device. Retry saving before relying on offline access.' }));
    });
    try {
      // Her logo is an image: the full copy (localforage) keeps it.
      const { appLogo: _logo, ...settingsForLocalStorage } = appSettings;
      localStorage.setItem('bytelight_settings', JSON.stringify(settingsForLocalStorage));
    } catch (e) {}
  }, [appSettings, isLoaded, showSettings]);

  // Sync (Slice 8): nothing is sent on every change any more. Apply sends
  // (finishSettings), and Setup Sync's Send button sends on purpose.
  // Setup Sync's buttons reach this state through registerSyncHandlers.
  const syncStateRef = useRef({ theme, appSettings, contacts });
  syncStateRef.current = { theme: storedTheme, appSettings, contacts };
  useEffect(() => {
    registerSyncHandlers({
      send: () => pushSetup(syncStateRef.current, collectLocalExtras()),
      bring: async () => {
        try {
          const pulled = await pullSetup(true);
          if (pulled) {
            applyPulled(pulled);
            if (pulled.extras) applyLocalExtras(pulled.extras);
          }
          return {ok: true};
        } catch (error) {
          return {ok: false, reason: error instanceof Error ? error.message : 'Could not bring your setup'};
        }
      },
    });
    return () => registerSyncHandlers(null);
  }, []);

  useEffect(() => {
    if (!isLoaded || !authenticated) return;
    if (!serverSettingsHydrated.current) return;
    if (settingsSaveInFlight.current || showSettings) return;
    const t = setTimeout(() => {
      void pushServerSettingsDetailed(settingsEnvelope()).then((result) => {
        setSettingsSyncError('error' in result ? result.error : undefined);
      });
    }, 1000);
    settingsSyncTimer.current = t;
    return () => { clearTimeout(t); if (settingsSyncTimer.current === t) settingsSyncTimer.current = undefined; };
  }, [storedTheme, contacts, appSettings, isLoaded, authenticated, settingsSaving, showSettings]);

  // Reconcile custom emojis with the backend on first successful connect:
  // upload any legacy base64 entries, pull anything new, and write the
  // merged set back. Idempotent — gated to run once per session.
  // Sticker refs can render before the async catalog has arrived. The catalog
  // is module state, so without this signal those already-mounted bubbles keep
  // showing literal ::pack_sticker:: text until some unrelated render happens.
  const [stickerCatalogRevision, bumpStickerCatalogRevision] = useState(0);
  useEffect(
    () => subscribeStickers(() => bumpStickerCatalogRevision((revision) => revision + 1)),
    [],
  );

  const emojiSyncRan = useRef(false);
  // Pack list — used by the chat-input emoji picker to render one tab
  // per pack. Refreshed alongside customEmojis on boot and whenever
  // the user changes packs via the Packs app.
  const [emojiPacks, setEmojiPacks] = useState<{ id: string; name: string }[]>([]);
  async function refreshEmojiPacks() {
    try {
      setEmojiPacks(await listEmojiPacks());
    } catch {
      /* non-fatal — picker just falls back to a single Custom view */
    }
  }
  useEffect(() => {
    if (!isLoaded) return;
    if (ksConnection !== 'connected') return;
    if (emojiSyncRan.current) return;
    emojiSyncRan.current = true;
    void (async () => {
      try {
        const merged = await syncEmojis(appSettings.customEmojis || []);
        setAppSettings((prev) => ({ ...prev, customEmojis: merged }));
        void refreshEmojiPacks();
      } catch (err) {
        console.warn('[Virelle] Emoji sync failed:', err);
      }
    })();
    // Prime the sticker cache so the picker opens fast and bubbles can
    // render inline ::pack_sticker:: refs without a per-message fetch.
    void loadStickers();
  }, [isLoaded, ksConnection]);

  // BYOK secrets bootstrap. Migrate any legacy localStorage keys to the
  // server-stored secrets store on first connect, then pull the canonical
  // values back into local state so client-side TTS / GIF search can use
  // them. After migration the localStorage copies are cleared.
  const secretsBootstrapRan = useRef(false);
  useEffect(() => {
    if (!isLoaded) return;
    if (ksConnection !== 'connected') return;
    if (secretsBootstrapRan.current) return;
    secretsBootstrapRan.current = true;
    void (async () => {
      const migrations: Array<[keyof AppSettings, string]> = [
        ['elevenLabsApiKey', 'elevenlabs_api_key'],
        ['giphyApiKey', 'giphy_api_key'],
      ];
      for (const [appKey, serverName] of migrations) {
        const localValue = (appSettings as unknown as Record<string, unknown>)[appKey];
        if (typeof localValue !== 'string' || !localValue.trim()) continue;
        try {
          const check = await apiFetch(`/api/secrets/${serverName}`);
          if (check.status === 404) {
            await apiFetch(`/api/secrets/${serverName}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ value: localValue }),
            });
          }
          // Clear the local copy regardless — the server now owns it.
          setAppSettings((prev) => ({ ...prev, [appKey]: '' }));
        } catch (err) {
          console.warn(`[Virelle] Secret migration ${serverName} failed:`, err);
        }
      }
      // Fetch canonical values for client-side use.
      try {
        const [el, gp] = await Promise.all([
          apiFetch('/api/secrets/elevenlabs_api_key'),
          apiFetch('/api/secrets/giphy_api_key'),
        ]);
        const next: typeof serverSecrets = {};
        if (el.ok) next.elevenLabsApiKey = (await el.json()).value;
        if (gp.ok) next.giphyApiKey = (await gp.json()).value;
        setServerSecrets(next);
      } catch (err) {
        console.warn('[Virelle] Secret fetch failed:', err);
      }

      // Sync any contact voice IDs to the backend secrets store so the
      // companion's own sc.mjs voice tool can find them. PUT only when
      // the server doesn't already have a value — we don't want this
      // boot-time loop to clobber a value the user just typed elsewhere.
      for (const [contactId, contact] of Object.entries(contacts)) {
        const vid = contact?.voiceId?.trim();
        if (!vid) continue;
        const slug = contactId.toLowerCase();
        try {
          const check = await apiFetch(`/api/secrets/elevenlabs_voice_id:${encodeURIComponent(slug)}`);
          if (check.status === 404) {
            await apiFetch(`/api/secrets/elevenlabs_voice_id:${encodeURIComponent(slug)}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ value: vid }),
            });
          }
        } catch (err) {
          console.warn(`[Virelle] Voice-ID sync ${slug} failed:`, err);
        }
      }
    })();
  }, [isLoaded, ksConnection]);

  // Slice 7: take the snapshot the moment Settings opens.
  useEffect(() => {
    if (!showSettings) return;
    settingsSnap.current = { theme: storedTheme, settings: appSettings };
    void beginMovingDraft();
    // Only on opening: later edits must not move the snapshot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showSettings]);

  // Leave Settings, then run `then` (where she was going).
  const finishSettings = (how: 'apply' | 'discard', then?: () => void) => {
    const snap = settingsSnap.current;
    // Sync (Slice 8): an Apply that changed something (or touched the Fonts /
    // Closet library) goes to the house. Closing with no changes sends nothing,
    // so an untouched device can never overwrite a newer setup.
    if (how === 'apply' && (hasUnapplied(snap, storedTheme, appSettings) || libraryDirty())) {
      const state = { theme: storedTheme, appSettings, contacts };
      setTimeout(() => { void pushSetup(state, collectLocalExtras()).then((r) => { if (!r.ok) setSettingsSyncError('reason' in r ? r.reason : 'Look sync failed. Your local settings are preserved.'); }); }, 0);
    }
    if (how === 'discard' && snap) {
      setTheme(snap.theme);
      setAppSettings(snap.settings);
      void discardMovingDraft();
    } else {
      commitMovingDraft();
    }
    settingsSnap.current = null;
    setPendingClose(null);
    setShowSettings(false); // the persistence effects run now, with what's kept
    then?.();
  };

  // Every way out of Settings except Apply comes through here.
  const requestCloseSettings = (then?: () => void) => {
    if (hasUnapplied(settingsSnap.current, storedTheme, appSettings)) setPendingClose({ then });
    else finishSettings('apply', then);
  };

  const updateTheme = (updates: Partial<AppTheme>) => {
    setTheme(prev => ({ ...prev, ...updates }));
  };

  const updateContact = (id: string, updates: Partial<ContactProfile> | null) => {
    setContacts(prev => {
      const prevContact = prev[id];
      if (updates === null) {
        const newContacts = { ...prev };
        delete newContacts[id];
        // If this contact had a voice ID, also drop the backend secret so
        // sc.mjs voice doesn't keep trying to use a stale ID.
        if (prevContact?.voiceId) {
          void apiFetch(`/api/secrets/elevenlabs_voice_id:${encodeURIComponent(id.toLowerCase())}`, { method: 'DELETE' }).catch(() => {});
        }
        return newContacts;
      }
      // Push voice-ID changes into the backend secrets store. Slug = the
      // contact id, lowercased — VoiceService.listSecretsByPrefix picks
      // these up regardless of whether the contact is registered as a
      // companion in the DB.
      if ('voiceId' in updates && updates.voiceId !== prevContact?.voiceId) {
        const slug = id.toLowerCase();
        const v = updates.voiceId;
        if (v && v.trim()) {
          void apiFetch(`/api/secrets/elevenlabs_voice_id:${encodeURIComponent(slug)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ value: v.trim() }),
          }).catch(() => {});
        } else {
          void apiFetch(`/api/secrets/elevenlabs_voice_id:${encodeURIComponent(slug)}`, { method: 'DELETE' }).catch(() => {});
        }
      }
      return {
        ...prev,
        [id]: { ...prev[id], ...updates }
      };
    });
  };

  const updateAppSettings = (updates: Partial<typeof appSettings>) => {
    setAppSettings(prev => ({ ...prev, ...updates }));
  };

  const assertSettingsReady = () => {
    if (!isLoaded || !authenticated || !serverSettingsHydrated.current) throw new Error('Wait for your saved setup to load before saving. Your draft is preserved.');
  };
  const startSettingsSave = () => {
    assertSettingsReady();
    if (settingsSaveInFlight.current) throw new Error('Another settings save is still running. Your draft is preserved.');
    settingsSaveInFlight.current = true;
    clearTimeout(settingsSyncTimer.current);
    settingsSyncTimer.current = undefined;
    setSettingsSaving(true);
  };
  const finishSettingsSave = () => { settingsSaveInFlight.current = false; setSettingsSaving(false); };
  const applyThemeDurably = async (next: AppTheme): Promise<AppearanceSaveResult> => {
    assertSettingsReady();
    serializeSettingsSnapshot(settingsEnvelope({ theme: next }));
    startSettingsSave();
    try {
      // Failed IndexedDB writes leave both the real theme and editor history
      // untouched. A preview is never mistaken for durable storage.
      try { await localforage.setItem('bytelight_theme', next); }
      catch { throw new Error('This device could not save the theme. Your draft is preserved; free browser storage and retry.'); }
      setSettingsCacheErrors((previous) => { const copy = { ...previous }; delete copy.theme; return copy; });
      setTheme(next);
      if (settingsSnap.current) settingsSnap.current.theme = next;
      const result = await pushServerSettingsDetailed(settingsEnvelope({ theme: next }));
      const message = 'error' in result ? `Applied on this device. ${result.error}` : 'Applied and synced.';
      setSettingsSyncError('error' in result ? message : undefined);
      return { synced: result.ok, message };
    } finally { finishSettingsSave(); }
  };
  const validatePresets = (themePresets: AppThemePreset[]) => {
    assertSettingsReady();
    serializeSettingsSnapshot(settingsEnvelope({ appSettings: { ...settingsSnapshot.current.appSettings, themePresets } }));
  };
  const savePresetsDurably = async (themePresets: AppThemePreset[]): Promise<void> => {
    validatePresets(themePresets);
    startSettingsSave();
    try {
      const next = { ...settingsSnapshot.current.appSettings, themePresets };
      try { await localforage.setItem('bytelight_settings', next); }
      catch { throw new Error('This device could not save the preset library. Existing presets are unchanged.'); }
      setSettingsCacheErrors((previous) => { const copy = { ...previous }; delete copy.settings; return copy; });
      setAppSettings((previous) => ({ ...previous, themePresets }));
      if (settingsSnap.current) settingsSnap.current.settings = { ...settingsSnap.current.settings, themePresets };
      const result = await pushServerSettingsDetailed(settingsEnvelope({ appSettings: { ...settingsSnapshot.current.appSettings, themePresets } }));
      setSettingsSyncError('error' in result ? `Presets saved on this device. ${result.error}` : undefined);
    } finally { finishSettingsSave(); }
  };
  const retrySettingsSync = async (): Promise<void> => {
    let started = false;
    try {
      startSettingsSave();
      started = true;
      const current = settingsEnvelope();
      serializeSettingsSnapshot(current);
      await localforage.setItem('bytelight_theme', current.theme);
      await localforage.setItem('bytelight_settings', current.appSettings);
      setSettingsCacheErrors({});
      const result = await pushServerSettingsDetailed(current);
      setSettingsSyncError('error' in result ? result.error : undefined);
    } catch (cause) {
      setSettingsSyncError(cause instanceof Error ? cause.message : 'Could not retry settings sync.');
    } finally {
      if (started) finishSettingsSave();
    }
  };

  const exportChat = async (_type: 'main' | 'private' = 'main') => {
    // The screen only holds the pages scrolled into view; export the whole
    // thread from the house instead. If that fails, say so rather than save
    // a fragment that looks like the full conversation.
    let sourceMessages = messages;
    if (ksActiveThreadId) {
      try {
        const whole = await fetchWholeThread(ksActiveThreadId);
        sourceMessages = whole
          .filter((m) => !m.deleted_at && !(m.role === 'companion' && m.content === '[No response]'))
          .map(toPhoneMessage);
      } catch (e) {
        console.error('Failed to fetch the thread for export:', e);
        setError('Could not fetch the whole conversation to export. Please try again.');
        setTimeout(() => setError(null), 5000);
        return;
      }
    }
    const formattedText = sourceMessages.map(msg => {
      const date = new Date(msg.timestamp).toLocaleString();
      const sender = msg.direction === 'inbound' ? 'You' : (msg.sender || Object.values(contacts).map(c => c.name).join(' & '));
      
      let content = msg.content.trim();
      
      // Handle Voice Notes
      if (content.startsWith('[VOICE]:')) {
        const voiceContent = content.replace('[VOICE]:', '').trim();
        const firstColon = voiceContent.indexOf(': ');
        if (firstColon !== -1 && firstColon < 20) {
          const speaker = voiceContent.substring(0, firstColon).trim();
          const text = voiceContent.substring(firstColon + 2).trim();
          content = `[Voice Note from ${speaker}]: ${text}`;
        } else {
          content = `[Voice Note]: ${voiceContent}`;
        }
      } else if (msg.type === 'voice') {
        content = `[Voice Note]: ${content}`;
      }
      
      // Handle GIFs
      if (content.includes('[GIF]:')) {
        const parts = content.split('[GIF]:');
        const textPart = parts[0].trim();
        const urlPart = parts[1].trim();
        content = textPart ? `${textPart}\n[GIF sent]: ${urlPart}` : `[GIF sent]: ${urlPart}`;
      } else if (msg.type === 'gif') {
        content = `[GIF sent]: ${content}`;
      }
      
      // Handle Images
      if (content.includes('[IMG]:')) {
        const parts = content.split('[IMG]:');
        const textPart = parts[0].trim();
        const urlPart = parts[1] ? parts[1].trim() : '';
        
        if (msg.direction === 'inbound') {
          content = textPart ? `${textPart}\n[Image sent]` : '[Image sent]';
        } else {
          if (/^data:/i.test(urlPart)) {
            content = textPart ? `${textPart}\n[Image sent]` : '[Image sent]';
          } else {
            content = textPart ? `${textPart}\n[Image sent]: ${urlPart}` : `[Image sent]: ${urlPart}`;
          }
        }
      }

      // Handle Files
      if (content.includes('[FILE:')) {
        const fileMatch = content.match(/\[FILE:(.*?)\]:?/);
        if (fileMatch) {
          const fileName = fileMatch[1] || 'document.pdf';
          const parts = content.split(fileMatch[0]);
          const textPart = parts[0].trim();
          content = textPart ? `${textPart}\n[File sent: ${fileName}]` : `[File sent: ${fileName}]`;
        }
      }
      
      // Handle JSON GIFs (fallback)
      if (content.startsWith('{') && content.endsWith('}')) {
        try {
          const parsed = JSON.parse(content);
          if (parsed.type === 'gif' && parsed.url) {
            content = `[GIF sent]: ${parsed.url}`;
          }
        } catch (e) {}
      }
      
      // Handle raw URLs that are media
      try {
        const url = new URL(content);
        const pathname = url.pathname.toLowerCase();
        const isTrustedDomain = (hostname: string, domain: string) => {
          return hostname === domain || hostname.endsWith('.' + domain);
        };
        if (pathname.match(/\.(gif)$/) || 
            (isTrustedDomain(url.hostname, 'giphy.com') && pathname.includes('/media/')) ||
            isTrustedDomain(url.hostname, 'media.tenor.com')) {
          content = `[GIF sent]: ${content}`;
        } else if (pathname.match(/\.(jpeg|jpg|png|webp)$/) || 
            isTrustedDomain(url.hostname, 'firebasestorage.googleapis.com')) {
          if (msg.direction === 'inbound') {
            content = '[Image sent]';
          } else {
            content = `[Image sent]: ${content}`;
          }
        }
      } catch (e) {}
      
      return `[${date}] ${sender}:\n${content}\n`;
    }).join('\n----------------------------------------\n\n');

    const fileName = `bytelight-chat-export-${new Date().toISOString().split('T')[0]}.txt`;

    try {
      try {
        const fileResult = await Filesystem.writeFile({
          path: fileName,
          data: formattedText,
          directory: Directory.Cache,
          encoding: Encoding.UTF8
        });

        await Share.share({
          title: 'Exported Chat',
          text: 'Here is the exported chat history.',
          url: fileResult.uri,
          dialogTitle: 'Share Chat Export'
        });
        return;
      } catch (capacitorErr) {
        // Fallback for web
        const blob = new Blob([formattedText], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        }, 100);
      }
    } catch (e) {
      console.error('Failed to export chat:', e);
      setError('Failed to export chat. Please try again.');
      setTimeout(() => setError(null), 5000);
    }
  };

  // Persist metadata
  useEffect(() => {
    try {
      localStorage.setItem('bytelight_metadata', JSON.stringify(localMetadata));
    } catch (e) {
      console.error('Failed to save metadata to localStorage:', e);
    }
  }, [localMetadata]);


  const sendMessage = (content: string | unknown, _type: 'text' | 'gif' | 'voice' = 'text') => {
    // ChatInput sends an { text, attachments } object when media is attached —
    // the files are already uploaded to /api/files, so only a small reference
    // rides the WebSocket. Plain messages are still passed as a string.
    const isObjPayload = !!content && typeof content === 'object';
    const objPayload = isObjPayload ? (content as { text?: string; attachments?: unknown[]; metadata?: Record<string, unknown> }) : null;
    const hasAttachments = !!objPayload && Array.isArray(objPayload.attachments) && objPayload.attachments.length > 0;
    const hasMetadata = !!objPayload?.metadata && Object.keys(objPayload.metadata).length > 0;
    const replyId = replyTo?.id;
    // On a fresh install there is no thread yet and the send creates one
    // first; if that fails, say so — never let the message vanish quietly.
    const onSendFailed = (err: unknown) => {
      console.error('[Virelle] Send error:', err);
      const why = err instanceof Error && err.message ? ` ${err.message}` : '';
      setError(`That message did not send.${why}`);
      setTimeout(() => setError(null), 8000);
    };
    setIsSending(true);
    try {
      if (hasAttachments || hasMetadata) {
        // Merge attachments and metadata into the single metadata blob
        // sendUserMessage forwards to the server. Backend keys we care
        // about: `attachments` (image refs) and `prosody` (Hume tone
        // scores, prepended to the agent prompt by the message hook).
        const metadata: Record<string, unknown> = { ...(objPayload?.metadata ?? {}) };
        if (hasAttachments) metadata.attachments = objPayload!.attachments;
        sendUserMessage(objPayload!.text || '', 'text', metadata, replyId).catch(onSendFailed);
      } else {
        const text = typeof content === 'string' ? content : String(content ?? '');
        if (!text.trim()) {
          setIsSending(false);
          return;
        }
        sendUserMessage(text, 'text', undefined, replyId).catch(onSendFailed);
      }
      setReplyTo(null);
    } catch (err) {
      console.error('[Virelle] Send error:', err);
      setError('Failed to send. Check connection.');
      setTimeout(() => setError(null), 5000);
    } finally {
      setTimeout(() => setIsSending(false), 300);
    }
  };

  const deleteMessage = (id: string) => {
    ksDeleteMessage(id).catch((err) => {
      console.error('[Virelle] Delete failed:', err);
      setError('Failed to delete. Try again.');
      setTimeout(() => setError(null), 5000);
    });
  };

  const handleReact = (messageId: string, emoji: string) => {
    const target = messages.find((m) => m.id === messageId);
    if (target?.reactions?.includes(emoji)) {
      removeReaction(messageId, emoji);
    } else {
      addReaction(messageId, emoji);
    }
  };

  // The bubble star is main's star for the human actor — shared with the
  // Svelte client and live across devices via message_starred/unstarred.
  const handleBookmark = (messageId: string) => {
    toggleStar(messageId).catch((err) => {
      console.error('[Virelle] Star failed:', err);
      setError('Could not star that message.');
      setTimeout(() => setError(null), 5000);
    });
  };

  // Routes an app-registry entry to either a full-screen view or a modal.
  // Settings is the only modal-style app; everything else swaps the OS
  // into a full-screen view and closes back to its launch origin (closeApp).
  const openApp = (app: AppDef) => {
    if (app.link) {
      // Another app on the phone (see docs/GAME-DOOR.md): hand the link to the OS.
      window.location.href = app.link;
      return;
    }
    if (app.kind === 'modal') {
      if (app.id === 'settings') {
        setShowSettings(true);
        // Switch to home so app drawer doesn't bleed through the modal
        setOsState('home');
      }
    } else if (app.screen) {
      const origin = osState === 'appdrawer' ? 'appdrawer' : 'home';
      // Remember where the app was opened from so its back button can
      // return there — apps live on the home grid or in the drawer and
      // the owner rearranges them freely.
      setAppReturnTo(origin);
      if (app.screen === 'messages') setMessagesReturnTo(origin);
      setOsState(app.screen);
    }
  };

  // Open the screen a page address asked for (launchPathApp), once.
  const launchPathOpened = useRef(false);
  useEffect(() => {
    if (!launchPathApp || launchPathOpened.current) return;
    launchPathOpened.current = true;
    openApp(launchPathApp);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Back returns to wherever the app was launched from (home vs drawer).
  // Apps entered outside openApp() fall back to the last recorded origin.
  const closeApp = () => setOsState(appReturnTo);

  // The Android back gesture and the back button are the same event, and it is
  // the one that actually reaches her: gesture navigation owns BOTH screen edges
  // and hands the app a back event rather than a swipe. Without a listener here
  // Capacitor falls back to browser history, which this phone does not use for
  // navigation — so back did nothing, whichever edge she came in from.
  //
  // The native half of this is already inside the installed APK (capacitor-app
  // ships in it), so this is a web change and needs no new build.
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let remove: (() => void) | undefined;
    void CapacitorApp.addListener('backButton', () => {
      if (showSettings) { requestCloseSettings(); return; }
      if (osState === 'appdrawer') { setOsState('home'); return; }
      // Ask the innermost screen first. An app three pages deep gets to step
      // back one page instead of the whole thing shutting — see back-stack.
      if (runBackHandler()) return;
      if (osState !== 'home') { closeApp(); return; }
      // Nothing behind the home screen. Put the app away rather than closing it,
      // because a back press that quits is how a conversation gets lost.
      void CapacitorApp.minimizeApp();
    }).then((handle) => { remove = () => { void handle.remove(); }; });
    return () => { remove?.(); };
  }, [osState, showSettings, appReturnTo]);

  // Swipe in from the left edge to go back, as well as tapping the button.
  //
  // Navigation here is state rather than history, so there is nothing for a
  // browser gesture to walk — this listens for the shape of the gesture and
  // then does exactly what the back button does. It never calls preventDefault
  // and never captures, so a gesture it misreads still does whatever it was
  // always going to do; the worst case is a swipe that also closes an app,
  // rather than an app whose own scrolling has been taken away from it.
  //
  // Home and the drawer have nothing behind them, so the listener only
  // arms inside an app, and never while Settings is up — that modal has its own
  // way out and closing the app underneath it would be answering the wrong door.
  useEffect(() => {
    const insideApp = osState !== 'home' && osState !== 'appdrawer';
    // In the APK the SYSTEM takes an edge swipe before the WebView ever sees a
    // pointer — Android's gesture navigation owns both edges and turns the swipe
    // into a back event, which the listener below answers. So this one is for a
    // browser, where no such gesture exists. Running both would mean two things
    // answering one swipe.
    if (Capacitor.isNativePlatform()) return;
    if (!insideApp || showSettings) return;
    let start: { x: number; y: number; at: number } | null = null;
    const down = (e: PointerEvent) => {
      start = e.isPrimary ? { x: e.clientX, y: e.clientY, at: Date.now() } : null;
    };
    const up = (e: PointerEvent) => {
      const from = start;
      start = null;
      if (!from) return;
      if (isBackSwipe({
        startX: from.x,
        dx: e.clientX - from.x,
        dy: e.clientY - from.y,
        elapsedMs: Date.now() - from.at,
      })) {
        if (!runBackHandler()) closeApp();
      }
    };
    window.addEventListener('pointerdown', down, { passive: true });
    window.addEventListener('pointerup', up, { passive: true });
    const cancel = () => { start = null; };
    window.addEventListener('pointercancel', cancel, { passive: true });
    return () => {
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
    };
  }, [osState, showSettings, appReturnTo]);


  // Slideshow Effect moved to AppBackground component

  // Local reactions overlay plus main's stars. Starred messages across
  // threads live in the Starred sheet, not an in-place filter.
  const starredBy = useStarredBy();
  const filteredMessages = useMemo(() => {
    return messages.map(msg => ({
      ...msg,
      ...localMetadata[msg.id],
      isBookmarked: isStarredByMe(starredBy, msg.id),
      status: (msg.direction === 'outbound' ? 'read' : (msg.read ? 'read' : 'delivered')) as 'read' | 'sent' | 'delivered'
    }));
  }, [messages, localMetadata, starredBy]);

  // The router broadcasts presence 'active' for the whole turn and 'dormant'
  // when it ends, so that — not the presence of a streaming placeholder — is the
  // authority on whether anyone is working. Without it, a mid-turn reply landing
  // as its own message cleared the placeholder and the room went silent-looking
  // while a build carried on underneath: no indicator, no stop button.
  const awaitingResponse = ksPresence === 'waking' || ksPresence === 'active'
    || (!!ksStreaming.messageId && !ksStreaming.tokens);
  const generating = ksIsStreaming || awaitingResponse;

  // Esc stops an in-progress generation.
  useEffect(() => {
    if (!generating) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') stopGeneration();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [generating]);

  const activeTheme = useMemo(() => activeThemeFor(theme), [theme]);
  const colors = activeTheme[theme.mode];
  // The Type card (Slice 4) drives fonts through CSS variables now. The old
  // System Font class only stays while she hasn't touched the Type card (it
  // maps across in effectiveType); after that the root is always font-sans,
  // whose stack is her Text font.
  const activeFontFamily = theme.type ? 'font-sans' : (appSettings.fontFamily === 'font-serif' || appSettings.fontFamily === 'font-mono' ? 'font-sans' : (appSettings.fontFamily || activeTheme.fontFamily));

  // Bubble handlers read through a ref at call time so the memoized bubble
  // list below never holds stale closures (handleReact closes over messages,
  // scrollToMessageId over the accent color, etc.).
  const bubbleHandlersRef = useRef({ handleReact, handleBookmark, deleteMessage, setReplyTo, setError, scrollToMessageId, scrollToBottom });
  bubbleHandlersRef.current = { handleReact, handleBookmark, deleteMessage, setReplyTo, setError, scrollToMessageId, scrollToBottom };

  // The rendered bubble list is memoized so App re-renders that don't touch
  // message data (scroll-position state, streaming ticks, typing indicator,
  // toasts) skip re-splitting voices and re-parsing markdown for the whole
  // history — unchanged element references let React bail out of each
  // bubble's subtree entirely.
  const motionPreference = useMemo(() => normalizeThemeAppearance(theme.appearance).motion, [theme.appearance]);
  const systemReducedMotion = useReducedMotion();
  const animationsOff = !!systemReducedMotion || motionPreference?.enabled === false || motionPreference?.reduceMotion === true || motionPreference?.duration === 0 || (motionPreference?.scale ?? theme.fx?.motion ?? 100) === 0;
  useEffect(() => {
    const previous = MotionGlobalConfig.skipAnimations;
    MotionGlobalConfig.skipAnimations = animationsOff;
    return () => { MotionGlobalConfig.skipAnimations = previous; };
  }, [animationsOff]);
  const entranceEnabled = !systemReducedMotion && motionPreference?.enabled !== false && motionPreference?.reduceMotion !== true && motionPreference?.entrance !== false;
  const entranceDuration = entranceEnabled ? ((motionPreference?.duration ?? 200) / 1000) * ((motionPreference?.scale ?? theme.fx?.motion ?? 100) / 100) : 0;
  // Room names for older Discord messages that didn't keep them.
  const discordDirectory = useDiscordDirectory();
  const discordNames = useMemo(() => {
    const channels = new Map<string, string>();
    const guilds = new Map<string, string>();
    for (const g of discordDirectory) {
      guilds.set(g.id, g.name);
      for (const c of g.channels) channels.set(c.id, c.name);
    }
    return { channel: (id: string) => channels.get(id), guild: (id: string) => guilds.get(id) };
  }, [discordDirectory]);

  const renderedMessages = useMemo(() => {
    const voiceRoster = threadCompanions.length > 0 ? threadCompanions : dbCompanions;
    // Where Discord talk moved to, one quiet line per room change.
    const rooms = roomBreaks(filteredMessages, discordNames);
    return filteredMessages.flatMap((msg, index) => {
      const prev = index > 0 ? filteredMessages[index - 1] : null;
      const showDate =
        !prev ||
        new Date(prev.timestamp).toDateString() !== new Date(msg.timestamp).toDateString();
      const nodes: React.ReactNode[] = [];
      if (showDate) {
        nodes.push(
          <DateDivider
            key={`date-${msg.id}`}
            timestamp={msg.timestamp}
            themeConfig={activeTheme}
            themeMode={theme.mode}
          />,
        );
      }
      if (rooms[index]) {
        nodes.push(
          <RoomDivider key={`room-${msg.id}`} label={rooms[index]!} themeConfig={activeTheme} themeMode={theme.mode} />,
        );
      }
      // Multi-voice companion replies split into one bubble per
      // speaking companion, each with its avatar. Headerless
      // messages (and all user messages) render as one bubble.
      const voiceSections = splitMessageVoices(msg, voiceRoster);
      // Segment-backed replies keep their rendered speech in text segments
      // rather than message.content. Copy the complete spoken reply while
      // deliberately excluding thought cards, tool pills, and recycle seams.
      const copyText = Array.isArray(msg.segments) && msg.segments.length > 0
        ? msg.segments
          .filter((segment) => segment.type === 'text')
          .map((segment) => segment.content)
          .join('')
          .trim()
        : (msg.content || '');
      const bubbleFor = (m: typeof msg, voice: any, pos: 'only' | 'first' | 'middle' | 'last', centered?: boolean) => (
        <MessageBubble
          message={m}
          voice={voice}
          voiceRoster={voiceRoster}
          groupPos={pos}
          centered={centered}
          onReact={(emoji) => bubbleHandlersRef.current.handleReact(msg.id, emoji)}
          onBookmark={() => bubbleHandlersRef.current.handleBookmark(msg.id)}
          onDelete={() => bubbleHandlersRef.current.deleteMessage(msg.id)}
          onEdit={async (newContent, rerun) => {
            try {
              await editMessage(msg.id, newContent, rerun);
            } catch (err) {
              console.error('[Virelle] Edit failed:', err);
              bubbleHandlersRef.current.setError('Could not edit message.');
              setTimeout(() => bubbleHandlersRef.current.setError(null), 5000);
            }
          }}
          // How much a reroll would take with it. It soft-deletes from the
          // target message onward, so rerolling something from hours ago
          // clears the whole rest of the conversation — the number is the
          // difference between a confident tap and a mild panic attack.
          rerollRemoves={rerollCount(msg.id)}
          onReroll={async () => {
            try {
              await regenerateMessage(msg.id, rerollCount(msg.id));
            } catch (err) {
              console.error('[Virelle] Regenerate failed:', err);
              bubbleHandlersRef.current.setError(
                err instanceof RerollChangedError ? err.message : 'Could not regenerate.',
              );
              setTimeout(() => bubbleHandlersRef.current.setError(null), 5000);
            }
          }}
          onReply={() => bubbleHandlersRef.current.setReplyTo(msg)}
          copyText={copyText}
          onJumpToReply={(id) => bubbleHandlersRef.current.scrollToMessageId(id)}
          themeConfig={activeTheme}
          themeMode={theme.mode}
          elevenLabsApiKey={elevenLabsApiKey}
          isPrivateTab={false}
          onMediaLoad={() => bubbleHandlersRef.current.scrollToBottom(true)}
          customEmojis={appSettings.customEmojis}
          userAvatar={ownerAvatar}
          userAvatarColor={appSettings.userAvatarColor}
        />
      );
      if (voiceSections && voiceSections.length > 0) {
        voiceSections.forEach((sec, vi) => {
          const pos = voiceSections.length === 1
            ? 'only'
            : vi === 0 ? 'first' : vi === voiceSections.length - 1 ? 'last' : 'middle';
          nodes.push(
            <motion.div
              key={`${msg.id}-${index}-v${vi}`}
              data-msg-id={vi === 0 ? msg.id : undefined}
              initial={entranceEnabled ? { opacity: 0, y: 10, scale: 0.95 } : false}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: entranceDuration }}
            >
              {bubbleFor(
                { ...msg, content: sec.content, segments: sec.segments },
                sec.voice,
                pos,
                // Leading meta-only section (thinking/tool badges
                // before the first voice) → centered, no tail.
                sec.voice === null && !sec.content.trim(),
              )}
            </motion.div>,
          );
        });
      } else {
        nodes.push(
          <motion.div
            key={`${msg.id}-${index}`}
            data-msg-id={msg.id}
            initial={entranceEnabled ? { opacity: 0, y: 10, scale: 0.95 } : false}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: entranceDuration }}
          >
            {bubbleFor(msg, undefined, 'only')}
          </motion.div>,
        );
      }
      return nodes;
    });
  }, [
    stickerCatalogRevision,
    rerollCounts,
    filteredMessages,
    threadCompanions,
    dbCompanions,
    activeTheme,
    theme.mode,
    elevenLabsApiKey,
    appSettings.customEmojis,
    ownerAvatar,
    appSettings.userAvatarColor,
    entranceEnabled,
    entranceDuration,
    discordNames,
  ]);

  useEffect(() => {
    // Root font size drives every rem-based size in the UI. 16px is the
    // browser default Tailwind is designed against; the font-size setting
    // nudges it. Forcing 14px shrank the whole UI ~13% on every device.
    const sizeMap: Record<string, number> = { small: 14, medium: 16, large: 18 };
    // The Desktop look's Text size slider scales the same root, so messages and every
    // rem-sized page grow with the windows.
    const scale = theme.desktopLook?.on ? desktopTextScale(theme.desktopLook) / 100 : 1;
    document.documentElement.style.fontSize = `${Math.round((sizeMap[appSettings.fontSize || 'medium'] || 16) * scale * 10) / 10}px`;
  }, [appSettings.fontSize, theme.desktopLook]);

  // One semantic palette feeds every screen. Components still consume the
  // legacy utility-class contract, while shared surfaces/bubbles and loose
  // wallpaper text read these resolved values directly.
  useEffect(() => {
    const root = document.documentElement;
    const resolved = resolveThemeColors(colors);
    // Her Text color pick: the screens' classes read these two vars, and the
    // resolved palette carries the real colors so color-mix() stays valid.
    if (theme.textOverride) {
      const ink = textOverrideColors(theme.textOverride);
      root.style.setProperty('--bl-text-override', ink.main);
      root.style.setProperty('--bl-text-override-muted', ink.muted);
      resolved.textMain = ink.main;
      resolved.textMuted = ink.muted;
    } else {
      root.style.removeProperty('--bl-text-override');
      root.style.removeProperty('--bl-text-override-muted');
    }
    const customMode = theme.id === 'custom' ? theme.customColors?.[theme.mode] : undefined;
    const accentForContrast = customMode?.accent || resolved.accent;
    const userBubbleText = theme.id === 'custom'
      ? resolved.userBubbleText
      : contrastTextColor(resolved.userBubbleBg, theme.mode === 'dark' ? '#ffffff' : '#090807', resolved.pageBg);
    const compBubbleText = theme.id === 'custom'
      ? resolved.compBubbleText
      : contrastTextColor(resolved.compBubbleBg, theme.mode === 'dark' ? '#ffffff' : '#090807', resolved.pageBg);
    const gradientPoleForInk = (ink: string, fallbackInk: string) => {
      const resolvedInk = ink.startsWith('var(') ? fallbackInk : ink;
      const inkIsLight = contrastTextColor(resolvedInk, '#ffffff') === '#090807';
      return inkIsLight ? '#000000' : '#ffffff';
    };
    const customUserInk = customMode?.userBubbleText || (theme.mode === 'dark' ? '#09090B' : '#ffffff');
    const customCompInk = customMode?.compBubbleText || (theme.mode === 'dark' ? '#FAFAFA' : '#18181B');
    // On the custom theme, resolveThemeColors hands back `var(--custom-*)`
    // indirections rather than colours. That is fine for a plain background,
    // but color-mix() is invalid-at-computed-value-time if its colour argument
    // hasn't resolved yet — and an invalid color-mix drops the WHOLE
    // declaration, so a tile paints with no fill and no text. Feed the real
    // value through when we have it; same trick gradientPoleForInk already
    // uses on the ink side.
    const solid = (value: string, real?: string) =>
      real && value.startsWith('var(') ? real : value;

    root.style.setProperty('--scrollbar-thumb', solid(resolved.accent, customMode?.accent));
    root.style.setProperty('--scrollbar-track', theme.mode === 'dark' ? 'rgba(0,0,0,0.3)' : 'rgba(0,0,0,0.1)');
    root.style.setProperty('--bytelight-accent', solid(resolved.accent, customMode?.accent));
    // The filled-button color rooms ported from Aerie paint with (Story Shelf,
    // Theater, …). Never defined here, so those buttons came out unpainted:
    // dark on dark. It is the theme's own accent.
    root.style.setProperty('--bytelight-selected-fill', solid(resolved.accent, customMode?.accent));
    root.style.setProperty('--bytelight-on-accent', contrastTextColor(accentForContrast, theme.mode === 'dark' ? '#090807' : '#ffffff'));
    root.style.setProperty('--bytelight-page', solid(resolved.pageBg, customMode?.pageBg));
    root.style.setProperty('--bytelight-header', theme.mode === 'light' ? '#ffffff' : solid(resolved.pageBg, customMode?.pageBg));
    root.style.setProperty('--bytelight-panel-base', solid(resolved.panelBg, customMode?.panelBg));
    root.style.setProperty('--bytelight-border', solid(resolved.panelBorder, customMode?.panelBorder));
    root.style.setProperty('--bytelight-text', resolved.textMain);
    root.style.setProperty('--bytelight-text-muted', resolved.textMuted);
    root.style.setProperty('--bytelight-user-bubble', solid(resolved.userBubbleBg, customMode?.userBubbleBg));
    root.style.setProperty('--bytelight-user-bubble-text', userBubbleText);
    root.style.setProperty('--bytelight-user-bubble-pole', gradientPoleForInk(
      theme.id === 'custom' ? customUserInk : userBubbleText,
      customUserInk,
    ));
    root.style.setProperty('--bytelight-comp-bubble', solid(resolved.compBubbleBg, customMode?.compBubbleBg));
    root.style.setProperty('--bytelight-comp-bubble-text', compBubbleText);
    root.style.setProperty('--bytelight-comp-bubble-pole', gradientPoleForInk(
      theme.id === 'custom' ? customCompInk : compBubbleText,
      customCompInk,
    ));
    // ONE GLASS. Every surface in the house (panels, cards, bubbles, dock,
    // app tiles and labels, widgets, fields, composer) used to mix its own
    // recipe (72%, 86%, 90%, +7/9/10/11% accent, Cosmos' own 3-13% violet), so
    // one theme read purple in Settings, navy in the drawer and clear in chat.
    // Now the material is defined here, once, and index.css points every
    // surface at it. Tint = the theme's panel colour made opaque over the page;
    // opacity is one number for the whole house.
    // Her Glass card drives the numbers (lib/glass.ts); untouched = Slice 1.
    const glassOut = glassVars(theme.glass, {
      panel: solid(resolved.panelBg, customMode?.panelBg),
      page: solid(resolved.pageBg, customMode?.pageBg),
      hairline: resolved.panelBorder,
      text: resolved.textMain,
      accent: solid(resolved.accent, customMode?.accent),
    });
    for (const [k, v] of Object.entries(glassOut)) root.style.setProperty(k, v);
    const glass = glassOut['--bl-glass'];
    root.classList.toggle('bl-frost-painted', theme.glass?.bubbleFrost === 'painted');
    // The legacy surface names now ARE the glass, so the ~55 inline uses in
    // screens follow without touching each call site.
    root.style.setProperty('--bytelight-surface', glass);
    root.style.setProperty('--bytelight-surface-strong', glass);
    // Her glass border colour is the house's hairline too, so every edge matches.
    root.style.setProperty('--bytelight-hairline', glassOut['--bl-glass-border']);
    root.style.setProperty('--bytelight-icon', `color-mix(in srgb, ${resolved.textMain} 90%, transparent)`);
    root.style.setProperty('--bytelight-label', `color-mix(in srgb, ${resolved.textMain} 82%, transparent)`);
    root.style.setProperty('--bytelight-loose-shadow', theme.mode === 'dark' ? 'rgba(0, 0, 0, 0.96)' : 'rgba(255, 255, 255, 0.96)');
    // Shape: the theme's radius class is the default, her slider overrides.
    // --shape-scale drives every rounded-* utility via the @theme tokens in
    // index.css, so the whole phone slides, not just the chat chrome.
    const shapeBase = theme.shapeRadius ?? themeRadiusPx((THEMES[theme.id] || THEMES.monochrome).radius);
    root.style.setProperty('--shape-scale', String(shapeBase / 16));
    for (const [k, v] of Object.entries(shapeVarsFor(shapeBase))) root.style.setProperty(k, v);
    // Skins layer atmosphere (aura, glow, glass) over ANY palette — the
    // BL model: the accent stays whatever she picked, the skin is the room.
    root.classList.toggle('skin-cosmos', theme.skin === 'cosmos');
    root.style.setProperty('--fx-aura', String((theme.fx?.aura ?? 100) / 100));
    // The Cosmos violet haze keeps its default strength; its slider merged
    // into the one Glow on the Glass card (Nov 20).
    root.style.setProperty('--fx-glow', '1');
    root.style.setProperty('--fx-motion', String((theme.fx?.motion ?? 100) / 100));
    // Type (Slice 4): a font per role, pinned inline on <html> so it wins over
    // the skin's class-level heading. Unset roles hand back to the skin.
    // The old preset / System Font still carry over until she uses the card.
    const type = effectiveType(theme.type, theme.typography, appSettings.fontFamily);
    for (const [k, v] of Object.entries(typeVars(type))) {
      if (v) root.style.setProperty(k, v);
      else root.style.removeProperty(k);
    }
  }, [colors, theme.mode, theme.id, theme.customColors, theme.shapeRadius, theme.skin, theme.fx, theme.accentOverride, theme.accentPalette, theme.typography, theme.textOverride, theme.glass, theme.type, appSettings.fontFamily]);

  // Her uploaded fonts: load from the device and register once at start.
  useEffect(() => { void loadUserFonts(); }, []);
  // A new Home Screen icon is a new install with an empty font shelf: fetch
  // just the fonts her look names from the house, once signed in.
  useEffect(() => {
    if (!isLoaded || !authenticated) return;
    const t = theme.type;
    if (!t) return;
    void fetchMissingFonts([t.title, t.text, t.userMsg, t.compMsg, t.code]).catch(() => {});
  }, [isLoaded, authenticated, theme.type]);

  // The audiobook's now-playing bar opens the Reading Nook on the book being
  // read; back from there returns to the thread or drawer she tapped it in.
  const openNookFromBar = () => {
    if (osState === 'library') return;
    const go = () => {
      setAppReturnTo(nookReturnTo(osState));
      setOsState('library');
    };
    if (showSettings) requestCloseSettings(go);
    else go();
  };

  return (
    // The Reading Nook's audiobook player belongs to the whole phone, so the
    // voice keeps reading when she leaves the Nook (lib/nook-player.tsx).
    <NookPlayerProvider onOpenNook={openNookFromBar}>
    <div
      className={cn(
        // Installed iOS can resolve fixed bottom:0 against a layout viewport
        // shorter than the screen, leaving a strip of page colour under the
        // app (she saw it, 2026-12-09). Pinned to the top and sized with the
        // dynamic viewport height, the root follows the visible screen. Not
        // 100svh: that kept the keyboard-up height after the keyboard closed.
        "bytelight-root fixed inset-x-0 top-0 h-[100dvh] flex flex-col overflow-hidden transition-colors duration-500",
        colors.pageBg,
        colors.textMain,
        activeFontFamily
      )}
      data-theme-mode={theme.mode}
    >
      {customThemeStyles && <style>{customThemeStyles}</style>}
      {/* color.wheel: the house's own color picker replaces the phone's grid in the Desktop look. */}
      <ColorWheelHost />
      {/* Global Wallpaper Layer */}
      {authenticated && <AppearanceRuntime glass={theme.glass} appearance={theme.appearance} section={showSettings ? 'settings' : osState} legacyMotion={theme.fx?.motion} />}
      {authenticated && <ThemedAppBackground theme={theme} />}
      {/* Stickers stuck anywhere, and the tap arrow. */}
      {authenticated && theme.desktopLook?.on && <StickerDesk room={showSettings ? 'settings' : osState} onOpenPacks={() => { setShowSettings(false); setOsState('packs'); }} />}
      {authenticated && <div className="global-snow" aria-hidden="true">
        {Array.from({ length: 30 }, (_, index) => <i key={index} style={{ '--snow': index, left: `${(index * 37 + 7) % 101}%` } as React.CSSProperties} />)}
      </div>}

      {/* Virelle auth gate — overlays everything when a passcode is required */}
      <BytelightLoginGate />

      {/* Mounted above every screen, so it only ever gets to draw a status dot
          out here. The failure text is hers to read inside the Studio — her
          call, Sep 1 2026, after an uncapped one covered the app drawer AND a
          thread AND the composer under it. */}
      <StudioJobTray onOpen={() => setOsState('studio')} inStudio={osState === 'studio'} />

      <DeskShellContext.Provider value={theme.desktopLook?.on ? { dockApps, onOpenApp: openApp, onStart: () => setOsState('appdrawer'), onHome: () => setOsState('home'), badge: totalUnread, active: osState } : null}>
      <AnimatePresence initial={false}>
        {osState === 'home' && !showSettings && (
          <HomeScreen
            ownerName={ownerName}
            key="home"
            onOpenApp={openApp}
            onOpenDrawer={() => setOsState('appdrawer')}
            onLock={() => {}}
            nameplate={nameplateOf(appSettings)}
            wallpaper={(theme.movingWallpaper && theme.movingPoster) || theme.wallpaper}
            themeConfig={activeTheme}
            themeMode={theme.mode}
            messagesBadge={totalUnread}
            dockApps={dockApps}
            widgets={homeWidgetsOf(theme.homeWidgets).filter((w) => !RETIRED_WIDGETS.has(w))}
            widgetSpots={homeSpotsOf(theme.homeWidgetSpots)}
            quietLine={!!theme.homeQuietLine}
            companions={dbCompanions.map((c) => ({ slug: c.slug, name: c.display_name, avatar: c.avatar_url, color: c.color }))}
            stickyNoteColors={theme.stickyNoteColors}
            themeAccent={theme.id === 'custom' ? theme.customColors?.[theme.mode]?.accent : undefined}
            onThemeChange={updateTheme}
            desktopLook={theme.desktopLook}
            ownerAvatar={ownerAvatar}
          />
        )}
        {osState === 'appdrawer' && (
          <AppDrawer
            key="appdrawer"
            onClose={() => setOsState('home')}
            onOpenApp={openApp}
            themeConfig={activeTheme}
            themeMode={theme.mode}
            desk={!!theme.desktopLook?.on}
            dockApps={dockApps}
            onDockChange={(ids) => updateAppSettings({ dockAppIds: ids })}
            messagesBadge={totalUnread}
          />
        )}
        {osState === 'adventure' && <AdventureApp key="adventure" onClose={closeApp} />}
        {osState === 'workbench' && <WorkbenchApp key="workbench" onClose={closeApp} ownerName={ownerName} />}
        {osState === 'shopkeeper' && <ShopkeeperApp key="shopkeeper" onClose={closeApp} />}
        {osState === 'observatory' && authenticated && (
          <Suspense fallback={<div role="status">Opening the Observatory…</div>}>
            <ObservatoryApp onClose={closeApp} />
          </Suspense>
        )}
        {osState === 'allowance' && (theme.desktopLook?.on ? (
          <AllowanceApp onClose={closeApp} themeConfig={activeTheme} themeMode={theme.mode} />
        ) : (
          <AppShell title="Allowance" icon={WalletCards} onClose={closeApp} themeConfig={activeTheme} themeMode={theme.mode}>
            <AllowanceApp themeConfig={activeTheme} themeMode={theme.mode} />
          </AppShell>
        ))}
        {osState === 'status' && (
          <StatusApp
            key="status"
            onClose={closeApp}
            themeConfig={activeTheme}
            themeMode={theme.mode}
          />
        )}
        {osState === 'memory' && (
          <MemoryApp
            key="memory"
            onClose={closeApp}
            themeConfig={activeTheme}
            themeMode={theme.mode}
          />
        )}
        {osState === 'integrations' && (
          <IntegrationsApp
            key="integrations"
            onClose={closeApp}
            themeConfig={activeTheme}
            themeMode={theme.mode}
          />
        )}
        {osState === 'agent' && (
          <AgentApp
            key="agent"
            onClose={closeApp}
            // Integrations opens on Providers; back still returns to where Agent was opened from.
            onOpenIntegrations={() => setOsState('integrations')}
            themeConfig={activeTheme}
            themeMode={theme.mode}
          />
        )}
        {osState === 'packs' && (
          <PacksApp
            key="packs"
            onClose={closeApp}
            themeConfig={activeTheme}
            themeMode={theme.mode}
            onEmojisChanged={async () => {
              const merged = await syncEmojis(appSettings.customEmojis || []);
              setAppSettings((prev) => ({ ...prev, customEmojis: merged }));
              void refreshEmojiPacks();
            }}
          />
        )}
        {osState === 'commandcenter' && (
          <CommandCenterApp
            key="commandcenter"
            onClose={closeApp}
            themeConfig={activeTheme}
            themeMode={theme.mode}
          />
        )}
        {osState === 'xray' && (
          <XRayApp
            key="xray"
            onClose={closeApp}
            themeConfig={activeTheme}
            themeMode={theme.mode}
          />
        )}
        {osState === 'canvas' && (
          <CanvasApp
            key="canvas"
            onClose={() => { setCanvasOpenId(null); closeApp(); }}
            themeConfig={activeTheme}
            themeMode={theme.mode}
            openId={canvasOpenId}
            onSentToChat={() => { setCanvasOpenId(null); setOsState('messages'); }}
          />
        )}
        {osState === 'companions' && (
          <CompanionsApp
            key="companions"
            onClose={closeApp}
            themeConfig={activeTheme}
            themeMode={theme.mode}
          />
        )}
        {osState === 'journal' && (
          <JournalApp
            key="journal"
            onClose={closeApp}
            themeConfig={activeTheme}
            themeMode={theme.mode}
          />
        )}
        {osState === 'library' && (
          <LibraryApp
            key="library"
            onClose={closeApp}
            themeConfig={activeTheme}
            themeMode={theme.mode}
            desk={theme.desktopLook?.on ? { dockApps, onOpenApp: openApp, onStart: () => setOsState('appdrawer'), onHome: () => setOsState('home'), badge: totalUnread } : null}
          />
        )}
        {osState === 'letters' && (
          <LettersApp
            key="letters"
            onClose={closeApp}
            themeConfig={activeTheme}
            themeMode={theme.mode}
          />
        )}
        {osState === 'gif' && <GifApp onClose={closeApp} themeConfig={activeTheme} themeMode={theme.mode} />}
        {osState === 'cutout' && <AppShell title="Cut Out" icon={Scissors} onClose={closeApp} themeConfig={activeTheme} themeMode={theme.mode}><CutoutApp themeConfig={activeTheme} themeMode={theme.mode} /></AppShell>}
        {osState === 'questing' && <QuestingApp key="questing" onClose={closeApp} themeConfig={activeTheme} themeMode={theme.mode} desk={theme.desktopLook?.on ? { dockApps, onOpenApp: openApp, onStart: () => setOsState('appdrawer'), onHome: () => setOsState('home'), badge: totalUnread } : null} />}
        {osState === 'laundry' && <DirtyLaundryApp key="laundry" onClose={closeApp} themeConfig={activeTheme} themeMode={theme.mode} desk={theme.desktopLook?.on ? { dockApps, onOpenApp: openApp, onStart: () => setOsState('appdrawer'), onHome: () => setOsState('home'), badge: totalUnread } : null} />}
        {osState === 'postcards' && <PostcardsApp key="postcards" onClose={closeApp} themeConfig={activeTheme} themeMode={theme.mode} desk={theme.desktopLook?.on ? { dockApps, onOpenApp: openApp, onStart: () => setOsState('appdrawer'), onHome: () => setOsState('home'), badge: totalUnread } : null} />}
        {osState === 'pigeonpost' && <PigeonPostApp key="pigeonpost" onClose={closeApp} themeConfig={activeTheme} themeMode={theme.mode} />}
        {osState === 'treehouse' && (
          <TreehouseApp
            key="treehouse"
            onClose={closeApp}
            themeConfig={activeTheme}
            themeMode={theme.mode}
            userAvatar={ownerAvatar}
            userAvatarColor={appSettings.userAvatarColor}
            ownerName={ownerName}
          />
        )}
        {osState === 'theater' && (
          <TheaterApp
            key="theater"
            onClose={closeApp}
            themeConfig={activeTheme}
            themeMode={theme.mode}
          />
        )}
        {osState === 'fieldnotes' && (
          <FieldNotesApp
            key="fieldnotes"
            onClose={closeApp}
            themeConfig={activeTheme}
            themeMode={theme.mode}
          />
        )}
        {osState === 'spotify' && (
          <SpotifyApp
            key="spotify"
            onClose={closeApp}
            themeConfig={activeTheme}
            themeMode={theme.mode}
          />
        )}
        {osState === 'notes' && (
          <NotesApp
            key="notes"
            onClose={closeApp}
            themeConfig={activeTheme}
            themeMode={theme.mode}
            stickyNoteColors={theme.stickyNoteColors}
            themeAccent={theme.id === 'custom' ? theme.customColors?.[theme.mode]?.accent : undefined}
            apiBase={apiBase}
            companionNames={[...Object.values(contacts).map(c => c.name), ...dbCompanions.flatMap((c) => [c.display_name, c.slug])]}
            desk={theme.desktopLook?.on ? { dockApps, onOpenApp: openApp, onStart: () => setOsState('appdrawer'), onHome: () => setOsState('home'), badge: totalUnread, look: theme.desktopLook, faces: dbCompanions.map((c) => ({ name: c.display_name, avatar: c.avatar_url, emoji: c.emoji })) } : null}
          />
        )}
        {osState === 'studio' && (
          <StudioApp
            key="studio"
            onClose={closeApp}
            // Same jump as Starred and search: leaves Studio for the message.
            onJumpToMessage={(threadId, messageId) => {
              void handleSearchSelect({ threadId, messageId } as SearchResult);
            }}
            themeConfig={activeTheme}
            themeMode={theme.mode}
          />
        )}
        {osState === 'artifacts' && (
          <ArtifactsApp
            key="artifacts"
            onClose={closeApp}
            themeConfig={activeTheme}
            themeMode={theme.mode}
          />
        )}
        {osState === 'files' && (
          <FilesApp
            key="files"
            onClose={closeApp}
            themeConfig={activeTheme}
            themeMode={theme.mode}
          />
        )}
        {osState === 'inbox' && (
          <InboxApp
            key="inbox"
            onClose={closeApp}
            themeConfig={activeTheme}
            themeMode={theme.mode}
          />
        )}
      </AnimatePresence>
      </DeskShellContext.Provider>

      {/* Messages App (Always rendered but hidden if not active to preserve state) */}
      <div className={cn(
        "bytelight-messages-shell absolute inset-0 z-10 transition-opacity duration-300",
        osState === 'messages' ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
      )}>
        {/* Header */}
        <header
          className={cn(
            "bytelight-shell-header relative flex flex-col z-10 transition-all duration-500",
            // Daylight chrome is clean white so the header fuses with the
            // white status bar (original design); midnight keeps pageBg,
            // which matches the theme-color meta exactly.
            theme.mode === 'light' ? 'bg-white' : colors.pageBg
          )}
          style={{ paddingTop: 'var(--sat)' }}
        >
          {theme.desktopLook?.on && (
            <DeskThreadTabs threads={ksThreads} activeId={ksActiveThreadId} onPick={switchThread} onMore={() => setShowThreadSwitcher(true)} />
          )}
          {/* Desktop look: the chat window's own title bar and word menu (her
              pick from the mockup, 2026-12-06). The old header rows below are
              hidden by DesktopSkin.css while the look is on. */}
          {theme.desktopLook?.on && (
            <div className="dk-chatbar" data-desk="">
              <div className="dk-chatbar-title">
                <button type="button" onClick={leaveMessages} aria-label="Back from Messages" className="dk-chatbar-back">◂</button>
                <button type="button" className="dk-chatbar-name" onClick={() => setShowContactInfo(true)} title="Who's in this room">
                  {`${(activeThread?.name || appSettings.groupChatName || 'virelle').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'virelle'}.chat`}
                </button>
                <span className="dk-dots" aria-hidden="true"><i /><i /><i /></span>
              </div>
              <div className="dk-chatbar-menu">
                {isSearching ? (
                  <div className="dk-chatbar-search">
                    <input
                      autoFocus
                      type="text"
                      placeholder={searchMode === 'semantic' ? 'search by meaning…' : 'search by keyword…'}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    <button type="button" data-on={searchMode === 'semantic'} onClick={() => setSearchMode((mode) => mode === 'keyword' ? 'semantic' : 'keyword')} aria-label="Toggle search mode" title={searchMode === 'semantic' ? 'Searching by meaning. Tap for keyword.' : 'Searching by keyword. Tap for meaning.'}>{searchMode === 'semantic' ? '✦' : '#'}</button>
                    <button type="button" onClick={() => { setIsSearching(false); setSearchQuery(''); }} aria-label="Close search">✕</button>
                  </div>
                ) : (
                  <>
                    <div className="dk-menu-host">
                      <button type="button" className="dk-menu-word" data-on={deskFileMenu} aria-expanded={deskFileMenu} onClick={() => setDeskFileMenu((v) => !v)}>File</button>
                      {deskFileMenu && (
                        <>
                          <button type="button" className="dk-menu-scrim" aria-label="Close menu" onClick={() => setDeskFileMenu(false)} />
                          <div className="dk-menu-drop" role="menu">
                            <button type="button" role="menuitem" onClick={() => { setDeskFileMenu(false); setShowThreadSwitcher(true); }}>Open thread…</button>
                            <button type="button" role="menuitem" onClick={() => { setDeskFileMenu(false); setShowContactInfo(true); }}>Who’s here</button>
                            <button type="button" role="menuitem" disabled={!activeThread || messages.length === 0} onClick={() => { setDeskFileMenu(false); void exportChat('main'); }}>Export this thread</button>
                          </div>
                        </>
                      )}
                    </div>
                    <button type="button" className="dk-menu-word" onClick={() => setIsSearching(true)}>Search</button>
                    <button type="button" className="dk-menu-word" data-on={showStarred} onClick={() => setShowStarred(!showStarred)}>Starred</button>
                    <button type="button" className="dk-menu-word" disabled={!ksActiveThreadId} onClick={beginVoiceConversation}>Voice</button>
                    {ksConnection !== 'connected' && (
                      <button type="button" className="dk-menu-word dk-menu-offline" onClick={() => proveAliveOrReconnect()} title={`Connection: ${ksConnection}. Tap to reconnect now.`}>
                        {ksConnection === 'reconnecting' ? '…' : 'offline'}
                      </button>
                    )}
                    <div className="dk-menu-model"><ModelPill themeConfig={activeTheme} themeMode={theme.mode} /></div>
                  </>
                )}
              </div>
            </div>
          )}
          <div className="bytelight-chat-header-main flex flex-col px-3 sm:px-6 py-2 sm:py-4 gap-1.5 sm:gap-3">
            <div className="flex items-center justify-between">
              <div className="flex min-w-0 items-center gap-1 sm:gap-2">
                <button
                  onClick={leaveMessages}
                  aria-label="Back from Messages"
                  className={cn(
                    "bytelight-back-button p-2 -ml-2 rounded-full transition-colors hover:bg-black/10 dark:hover:bg-white/10",
                    colors.textMuted
                  )}
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                {/* BL's thread door: three lines, left side, opens the left
                    drawer. The centered name-pill trigger is gone. */}
                <button
                  onClick={() => setShowThreadSwitcher(true)}
                  className={cn(
                    "p-2 rounded-full transition-colors hover:bg-black/10 dark:hover:bg-white/10",
                    colors.textMuted
                  )}
                  aria-label="Threads"
                  title="Threads"
                >
                  <Menu className="h-5 w-5" />
                </button>
            </div>

            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              {isSearching ? (
                <motion.div 
                  initial={{ width: 0, opacity: 0 }} 
                  animate={{ width: 'auto', opacity: 1 }}
                  className={cn(
                    "flex items-center rounded-full px-4 py-2 border transition-all duration-300",
                    colors.panelBg,
                    colors.panelBorder
                  )}
                >
                  <Search size={16} className={cn("mr-2", colors.textMuted)} />
                  <input 
                    autoFocus
                    type="text"
                    placeholder={searchMode === 'semantic' ? 'Search by meaning...' : 'Search by keyword...'}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className={cn("bg-transparent border-none outline-none text-sm w-32 sm:w-56 font-medium", colors.textMain)}
                  />
                  <button
                    onClick={() => setSearchMode((mode) => mode === 'keyword' ? 'semantic' : 'keyword')}
                    className={cn('mx-2 h-7 w-7 rounded-full text-sm font-semibold', colors.textMuted)}
                    style={searchMode === 'semantic' ? { background: colors.accent, color: 'var(--bytelight-on-accent)' } : undefined}
                    title={searchMode === 'semantic' ? 'Semantic search. Switch to keyword.' : 'Keyword search. Switch to semantic.'}
                    aria-label="Toggle search mode"
                  >
                    {searchMode === 'semantic' ? '✦' : '#'}
                  </button>
                  <button onClick={() => { setIsSearching(false); setSearchQuery(''); }}>
                    <X size={16} className={cn("hover:opacity-100 transition-colors opacity-60", colors.textMain)} />
                  </button>
                </motion.div>
              ) : (
                <>
                  <button 
                    onClick={() => setIsSearching(true)}
                    className={cn("p-2 sm:p-2.5 rounded-full transition-all opacity-60 hover:opacity-100", colors.textMuted)}
                    title="Search"
                  >
                    <Search size={20} strokeWidth={1.5} />
                  </button>
                  <button 
                    onClick={() => setShowStarred(!showStarred)}
                    className={cn("p-2 sm:p-2.5 rounded-full transition-all flex items-center justify-center", showStarred ? `opacity-100 ${colors.accentText}` : `opacity-60 hover:opacity-100 ${colors.textMuted}`)}
                    style={{ color: showStarred ? (theme.id === 'monochrome' ? (theme.mode === 'light' ? '#000000' : '#ffffff') : colors.accent) : undefined }}
                    title="Starred"
                  >
                    <Star size={20} strokeWidth={1.5} fill={showStarred ? "currentColor" : "none"} />
                  </button>
                  <button
                    onClick={() => exportChat('main')}
                    disabled={!activeThread || messages.length === 0}
                    className={cn("p-2 sm:p-2.5 rounded-full transition-all opacity-60 hover:opacity-100 disabled:opacity-30", colors.textMuted)}
                    title="Export this thread"
                  >
                    <Download size={20} strokeWidth={1.5} />
                  </button>
                  {ksConnection !== 'connected' && (
                    // Tappable on purpose: when this pill is on screen she is
                    // already waiting behind it, and closing the whole app was
                    // the only way to ask for a retry sooner than the backoff.
                    <button
                      onClick={() => proveAliveOrReconnect()}
                      className={cn(
                        'flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-bold uppercase tracking-wider transition-opacity active:opacity-60',
                        colors.panelBorder,
                      )}
                      style={{ color: colors.accent }}
                      title={`WebSocket: ${ksConnection} — tap to reconnect now`}
                    >
                      <WifiOff size={11} />
                      {ksConnection === 'reconnecting' ? '…' : 'offline'}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
                {/* Faces and the room's name get their own row, left-aligned.
                    The card's only door. Repointed to the Companions screen on Jun 9 2026
                    during the header overhaul, which left ContactInfo rendered behind a
                    switch nothing could turn on — unreachable for eleven weeks. It belongs
                    here: the faces at the top of a conversation open the people in it. The
                    Companions screen is still in the app drawer. */}
                <div className="bytelight-chat-identity flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center justify-start gap-3 sm:gap-4 cursor-pointer group" onClick={() => setShowContactInfo(true)}>
              <div className="relative flex shrink-0 -space-x-2 sm:-space-x-3">
                {(threadCompanions.length > 0 ? threadCompanions : dbCompanions.length > 0 ? dbCompanions : Object.values(contacts)).map((c: any, index: number) => (
                  <div 
                    key={c.id || c.slug || index}
                    className="w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center overflow-hidden transition-all duration-500 group-hover:scale-110 border-2"
                    style={{ 
                      backgroundColor: (c.color || colors.accent) + '22',
                      borderColor: c.color || colors.accent,
                      zIndex: 10 - index,
                      transform: `rotate(${index % 2 === 0 ? 3 : -3}deg)`
                    }}
                  >
                    {c.avatar_url || c.image ? (
                      <img src={c.avatar_url || c.image} className="w-full h-full object-cover" alt={c.display_name || c.name} />
                    ) : (
                      <span className="text-sm">{c.emoji || '💬'}</span>
                    )}
                  </div>
                ))}
                <span 
                  className={cn(
                    "absolute bottom-0 right-0 w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full border-2 z-20",
                    theme.id === 'monochrome' && theme.mode === 'light' ? "border-black" : "border-white dark:border-neutral-900"
                  )} 
                  style={{ backgroundColor: theme.id === 'monochrome' && theme.mode === 'light' ? 'white' : colors.accent }}
                />
              </div>
              {!isSearching && (
                <motion.div className="min-w-0" initial={{ opacity: 0, x: -5 }} animate={{ opacity: 1, x: 0 }}>
                  <h1
                    className="text-xl sm:text-2xl italic tracking-tight leading-none truncate"
                    style={{ color: 'var(--bytelight-accent)', fontFamily: 'var(--font-heading, inherit)' }}
                  >
                    {activeThread?.name || appSettings.groupChatName || 'Virelle'}
                  </h1>
                </motion.div>
              )}
            </div>
                </div>
        </div>
        
        {!isSearching && (
          <div className="bytelight-chat-meta w-full flex flex-col gap-1 pb-2 sm:pb-4 px-3">
            {/* Statuses live on Home now (2026-12-06). */}
            <div className="flex w-full min-w-0 items-center justify-end gap-2">
              <div className="shrink-0 max-w-[45%]">
                <ModelPill themeConfig={activeTheme} themeMode={theme.mode} />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 empty:hidden">
              <RateLimitBanner themeConfig={activeTheme} themeMode={theme.mode} />
              <ContextIndicator themeConfig={activeTheme} themeMode={theme.mode} />
            </div>
          </div>
        )}
        {showStarred && !isSearching && (
          <StarredSheet
            onSelect={(threadId, messageId) => {
              setShowStarred(false);
              void handleSearchSelect({ threadId, messageId } as SearchResult);
            }}
            onClose={() => setShowStarred(false)}
            themeConfig={activeTheme}
            themeMode={theme.mode}
          />
        )}
        {isSearching && searchQuery.trim() && (
          <SearchResults
            query={searchQuery}
            results={searchResults}
            total={searchTotal}
            loading={searchLoading}
            onSelect={handleSearchSelect}
            themeConfig={activeTheme}
            themeMode={theme.mode}
          />
        )}
      </header>

      {/* The audiobook's now-playing bar: its own row under the header, so it
          never covers the thread or the composer. */}
      <div className="bytelight-reading-row min-h-0">
        <NookNowPlaying className="relative z-10 shrink-0 px-4 pb-2 pt-1" />
      </div>

      <div className="bytelight-compaction-row min-h-0">
        <CompactionBanner themeConfig={activeTheme} themeMode={theme.mode} />
      </div>

      {/* Message Thread */}
      <main ref={scrollContainerRef} className="bytelight-wallpaper-text flex-1 overflow-y-auto overflow-x-hidden px-4 py-3 sm:py-6 scrollbar-hide relative z-1">
        <div className="max-w-4xl mx-auto min-h-full flex flex-col">
          {isLoading && messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center flex-1 py-20 opacity-40">
              <Loader2 className="animate-spin mb-2" size={32} />
              <p className="text-sm">Connecting to Virelle...</p>
            </div>
          ) : filteredMessages.length === 0 ? (
            <div className="flex flex-col items-center justify-end flex-1 pb-4 text-center px-10">
              <div className={cn(
                "w-16 h-16 rounded-full flex items-center justify-center mb-4",
                theme.mode === 'dark' ? "bg-[#2A2A2A]" : "bg-black/5"
              )}>
                {searchQuery ? <Search className="text-gray-500" size={32} /> : <Smartphone className="text-gray-500" size={32} />}
              </div>
              <h2 className={cn("text-xl font-medium mb-2", colors.textMain)}>{searchQuery ? 'No results found' : 'No messages yet'}</h2>
              {searchQuery && (
                <p className={cn("text-sm max-w-xs mb-8", colors.textMuted)}>
                  We couldn't find any messages matching "{searchQuery}"
                </p>
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-end">
              <AnimatePresence initial={false}>
                {renderedMessages}


                <StreamingReply themeConfig={activeTheme} themeMode={theme.mode} />

                {(ksIsStreaming || awaitingResponse) && !isSending && (
                  <TypingIndicator
                    key="typing-indicator"
                    themeConfig={activeTheme}
                    themeMode={theme.mode}
                  />
                )}
              </AnimatePresence>
              <div ref={messageEndRef} data-message-end aria-hidden="true" className="h-0 shrink-0" />
            </div>
          )}
        </div>
      </main>

      {/* Error Toast */}
      {error && (
        <div 
          className={cn("fixed bottom-24 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full text-xs font-medium z-50 backdrop-blur-sm opacity-90", colors.userBubbleText)}
          style={{ backgroundColor: colors.accent }}
        >
          {error}
        </div>
      )}

      {/* Input Area */}
      <ChatInput
        onSend={sendMessage}
        onError={(err) => {
          setError(err);
          setTimeout(() => setError(null), 5000);
        }}
        giphyApiKey={giphyApiKey}
        disabled={isSending}
        themeConfig={activeTheme}
        themeMode={theme.mode}
        customEmojis={appSettings.customEmojis}
        emojiPacks={emojiPacks}
        sendIconId={appSettings.sendIconId}
        replyTo={replyTo}
        onCancelReply={() => setReplyTo(null)}
        threadId={ksActiveThreadId}
        isAtBottom={isAtBottom}
        onJumpToLatest={() => {
          if (ksIsViewingAround && ksActiveThreadId) {
            // We're viewing a search-around window — reload the thread to get
            // the actual latest messages, then scroll to bottom.
            loadThread(ksActiveThreadId).then(() => scrollToBottom(true, true));
          } else {
            scrollToBottom(false, true);
          }
        }}
        generating={generating}
        onStopGeneration={() => stopGeneration()}
        voiceConversationActive={!!voiceSession}
        onStartVoiceConversation={ksActiveThreadId ? beginVoiceConversation : undefined}
      />
      {/* Desktop look: the taskbar rides under the notepad, and steps aside
          while she is typing so the keyboard has the room. */}
      {theme.desktopLook?.on && (
        <DeskTaskbar apps={dockApps.filter((app) => app.id !== 'messages').slice(0, 3)} active="messages" onOpenApp={openApp} onStart={() => setOsState('appdrawer')} onHome={leaveMessages} />
      )}

      </div>

      {/* Thread switcher — slides in over the Messages app */}
      <ThreadSwitcher
        isOpen={showThreadSwitcher}
        onClose={() => setShowThreadSwitcher(false)}
        themeConfig={activeTheme}
        themeMode={theme.mode}
        companions={dbCompanions}
      />

      {/* Voice belongs to the whole phone, not only the Messages screen.
          When minimized it can ride above Studio and every other
          Virelle room; restoring returns her to the thread that owns the call. */}
      <VoiceModeOverlay
        open={!!voiceSession}
        minimized={voiceMinimized}
        threadId={voiceSession?.threadId ?? null}
        threadName={voiceSession?.threadName}
        companions={threadCompanions.length > 0 ? threadCompanions : dbCompanions}
        themeConfig={activeTheme}
        themeMode={theme.mode}
        onSend={sendVoiceConversationTurn}
        onClose={closeVoiceConversation}
        onMinimize={() => setVoiceMinimized(true)}
        onRestore={() => {
          setOsState('messages');
          setVoiceMinimized(false);
        }}
      />

      {/* Modals (Moved outside so they overlay the entire OS) */}
      <AnimatePresence>
        {showSettings && (
          <SettingsDashboard
            theme={storedTheme}
            previewTheme={previewTheme}
            onPreviewChange={setPreviewTheme}
            onThemeReplace={applyThemeDurably}
            onDraftThemeReplace={setTheme}
            onPresetsSave={savePresetsDurably}
            validatePresets={validatePresets}
            syncError={[...Object.values(settingsCacheErrors), settingsSyncError].filter(Boolean).join(' ')}
            settingsSaving={settingsSaving}
            onRetrySync={retrySettingsSync}
            companions={dbCompanions}
            ownerAvatar={ownerAvatar}
            appSettings={appSettings}
            onThemeChange={updateTheme}
            onSettingsChange={updateAppSettings}
            onClose={() => requestCloseSettings(() => setOsState('appdrawer'))}
            onApply={() => finishSettings('apply', () => setOsState('appdrawer'))}
            desk={storedTheme.desktopLook?.on ? { dockApps, onOpenApp: (app) => requestCloseSettings(() => openApp(app)), onStart: () => requestCloseSettings(() => setOsState('appdrawer')), onHome: () => requestCloseSettings(() => setOsState('home')), badge: totalUnread } : null}
            dirty={hasUnapplied(settingsSnap.current, storedTheme, appSettings)}
            onDiscard={() => finishSettings('discard', () => setOsState('appdrawer'))}
          />
        )}
        {/* Slice 7: leaving Settings with changes that aren't applied. */}
        {/* In the Desktop look the question is a window like every other (2026-12-09). */}
        {showSettings && pendingClose && storedTheme.desktopLook?.on && (
          <div className="fixed inset-0 z-[200]">
            <div className="dk-gover dk-mover dk-lb-over" data-desk="" onClick={() => setPendingClose(null)}>
              <section className="dk-win dk-bwin dk-lb-sheet" role="alertdialog" aria-modal="true" aria-labelledby="unapplied-title-desk" onClick={(e) => e.stopPropagation()} style={{ ['--dk-bar' as string]: 'var(--dk-highlight)', ['--dk-on-bar' as string]: 'var(--dk-on-highlight,var(--dk-ink))' }}>
                <div className="dk-bar"><span className="dk-bar-title">unsaved.txt</span>
                  <button type="button" className="dk-apps-back" aria-label="Keep editing" onClick={() => setPendingClose(null)}>✕</button></div>
                <p className="dk-bline"><b id="unapplied-title-desk">You have unsaved changes</b><small>Apply keeps them. Discard puts everything back the way it was when you opened Settings.</small></p>
                <div className="dk-ltools dk-ltools-top">
                  <button type="button" className="dk-jbtn" onClick={() => setPendingClose(null)}>keep editing</button>
                  <span className="dk-lrow">
                    <button type="button" className="dk-jbtn" onClick={() => finishSettings('discard', pendingClose.then)}>discard</button>
                    <button type="button" className="dk-lbig" onClick={() => finishSettings('apply', pendingClose.then)}>APPLY ▸</button>
                  </span>
                </div>
              </section>
            </div>
          </div>
        )}
        {showSettings && pendingClose && !storedTheme.desktopLook?.on && (
          <div className="fixed inset-0 z-[200] flex items-end justify-center bg-black/50 p-4 sm:items-center" style={{ paddingBottom: 'calc(var(--sab, 0px) + 1rem)' }}>
            <div role="alertdialog" aria-modal="true" aria-labelledby="unapplied-title" className={cn('bytelight-theme-panel w-full max-w-sm space-y-4 rounded-2xl border p-5', colors.panelBorder)}>
              <div className="space-y-1">
                <h2 id="unapplied-title" className={cn('text-[15px] font-semibold', colors.textMain)}>You have unsaved changes</h2>
                <p className={cn('text-[12px]', colors.textMuted)}>Apply keeps them. Discard puts everything back the way it was when you opened Settings.</p>
              </div>
              <div className="flex flex-col gap-2">
                <button type="button" onClick={() => finishSettings('apply', pendingClose.then)} className="w-full rounded-xl py-2.5 text-sm font-bold" style={{ backgroundColor: colors.accent, color: 'var(--bytelight-on-accent)' }}>Apply</button>
                <button type="button" onClick={() => finishSettings('discard', pendingClose.then)} className={cn('w-full rounded-xl border py-2.5 text-sm font-semibold', colors.panelBorder, colors.textMain)}>Discard</button>
                <button type="button" onClick={() => setPendingClose(null)} className={cn('w-full rounded-xl py-2 text-sm', colors.textMuted)}>Keep editing</button>
              </div>
            </div>
          </div>
        )}
        {showContactInfo && (
          <ContactInfo 
            themeConfig={activeTheme} 
            themeMode={theme.mode}  contacts={contacts} onUpdateContact={updateContact}
            initialRows={dbCompanions}
            userAvatar={ownerAvatar}
            userAvatarColor={appSettings.userAvatarColor}
            onClose={() => setShowContactInfo(false)} 
          />
        )}
      </AnimatePresence>
    </div>
    </NookPlayerProvider>
  );
}
