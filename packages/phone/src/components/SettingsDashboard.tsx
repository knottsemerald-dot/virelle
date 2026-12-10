import { makeLogo } from "../lib/nameplate";
import { SettingsGroup, DeskSettingsContext, type DeskSettings } from "./SettingsGroup";
import { motion, useIsPresent } from "motion/react";
import { DeskTaskbar } from "./DeskChrome";
import type { AppDef } from "../lib/apps";
import { AppWindow, Contrast, Grid3x3, Heart, Shapes, Sparkles as SparklesIcon, Monitor, Type as TypeIcon, MessageSquare, Home as HomeIcon } from "lucide-react";

/** What the desktop look needs from the house to draw its taskbar here. */
export interface SettingsDesk { dockApps: AppDef[]; onOpenApp: (app: AppDef) => void; onStart: () => void; onHome: () => void; badge?: number }

// The control panel's icons: the appearance groups that still do something
// while the Desktop look is on, in the order they stand on the page.
const DESK_GROUPS = [
  { id: "saved-looks", label: "saved looks", file: "saved_looks.cfg", Icon: Heart },
  { id: "desktop-look", label: "palette", file: "palette.cfg", Icon: Monitor },
  { id: "desk-colors", label: "colors", file: "colors.cfg", Icon: Contrast },
  { id: "desk-windows", label: "windows", file: "windows.cfg", Icon: AppWindow },
  { id: "desk-paper", label: "desk", file: "desk.cfg", Icon: Grid3x3, fresh: true },
  { id: "desk-icons", label: "icons", file: "icons.cfg", Icon: Shapes, fresh: true },
  { id: "desk-sparkle", label: "sparkle", file: "sparkle.cfg", Icon: SparklesIcon, fresh: true },
  { id: "fonts", label: "fonts", file: "fonts.cfg", Icon: TypeIcon },
  { id: "bubbles", label: "chat", file: "chat.cfg", Icon: MessageSquare },
  { id: "screens", label: "taskbar", file: "taskbar.cfg", Icon: HomeIcon },
] as ReadonlyArray<{ id: string; label: string; file: string; Icon: typeof Heart; fresh?: boolean }>;
const DESK_FILES: DeskSettings["files"] = Object.fromEntries(DESK_GROUPS.map((g, i) => [g.id, { file: g.file, slot: (i % 5) + 1 }]));
const DESK_OPEN_KEY = "virelle_desk_settings_open_v1";
const DeskDots = () => <span className="dk-dots" aria-hidden><i /><i /><i /></span>;

/** Settings' outer frame: the usual app shell, or grid paper with a taskbar. */
function SettingsShell({ desk, onClose, themeConfig, themeMode, children }: { desk: SettingsDesk | null; onClose: () => void; themeConfig: React.ComponentProps<typeof AppShell>["themeConfig"]; themeMode: "light" | "dark"; children: React.ReactNode }) {
  const present = useIsPresent();
  if (!desk) return <AppShell title="Settings" icon={SettingsIcon} onClose={onClose} themeConfig={themeConfig} themeMode={themeMode}>{children}</AppShell>;
  return (
    <motion.div
      className="dk dk-quests dk-set absolute inset-0 z-40 flex flex-col"
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.03, transition: { duration: 0.2 } }}
      style={{ pointerEvents: present ? undefined : "none" }}
    >
      <div className="dk-grid-paper" aria-hidden />
      <div className="dk-apps-scroll bytelight-app-body">{children}</div>
      <DeskTaskbar apps={desk.dockApps.slice(0, 4)} active="settings" onOpenApp={desk.onOpenApp} onStart={desk.onStart} onHome={desk.onHome} badge={desk.badge} />
    </motion.div>
  );
}
import { ClosetCard } from "./ClosetCard";
import { HouseRestartCard } from "./HouseRestartCard";
import { DesktopLookCard, DeskColorsCard, DeskWindowsCard, DeskChatCard } from "./DesktopLookCard";
import { DeskDeskCard } from "./DeskDeskCard";
import { DeskIconsCard } from "./DeskIconsCard";
import { DeskSparkleCard } from "./DeskSparkleCard";
import { DeskPreview } from "./DeskPreview";
import { DeskFontsCard } from "./DeskFontsCard";
import { DeskTaskbarCard } from "./DeskTaskbarCard";
import { GlassCard } from "./GlassCard";
import { TypeCard } from "./TypeCard";
import { MovingWallpaperRow } from "./MovingWallpaperRow";
import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  X,
  Moon,
  Sun,
  Palette,
  Image as ImageIcon,
  Upload,
  Check,
  Smartphone,
  Bell,
  Plus,
  Minus,
  Settings as SettingsIcon,
  Loader2,
  ExternalLink,
  LogOut,
  UserRound,
  Trash2,
} from "lucide-react";
import { AppShell } from "./AppShell";
import Cropper from "react-easy-crop";
import { PushNotifications } from "@capacitor/push-notifications";
import { Capacitor } from "@capacitor/core";
import { AppTheme, ThemeId, ThemeMode, AppSettings, type AppThemePreset, type AppearanceSaveResult } from "../types";
import { THEMES, themeRadiusPx, activeThemeFor, withAccentOverride, ACCENT_PALETTES, TYPOGRAPHY_PRESETS, fontStack } from "../lib/theme";
import { APPS, migrateAppIds } from "../lib/apps";
import { noteColorsForAccent } from '../lib/note-colors';
import { LockPreview } from "./LockClock";
import { HOME_WIDGETS, PICKABLE_WIDGETS, homeWidgetsOf, toggleWidget } from "../lib/home-widgets";
import { lockCardsOf, type LockCardChoice } from "../lib/lock-cards";
import { lockSpotifyOf } from "../lib/lock-spotify";
import { lockClockAtOf, lockFaceOf, lockHiddenOf, lockPositionOf, lockShortcutsOf, lockShowOf, lockSizeOf, lockWeatherAtOf, withClockAt, withHidden, type LockFace, type LockPiece, type LockShow, type LockSize } from "../lib/lock-clock";
import { cn } from "../lib/utils";
import getCroppedImg from "../lib/cropImage";
import { resizeDataUrl } from "../lib/image-resize";
import { WebUiPassword } from "./WebUiPassword";
import { ProfilesPanel } from "./ProfilesPanel";
import { SetupSync } from "./SetupSync";
import { AppUpdate } from "./AppUpdate";
import { SEND_ICONS, DEFAULT_SEND_ICON_ID } from "../lib/sendIcons";
import { Toggle } from "./Toggle";
import { apiFetch } from "../bytelight";
import { getProfiles, loadProfiles, saveProfiles } from '../bytelight/profiles';
import type { VoiceCompanion } from '../lib/voices';
import { AppearancePreview } from './AppearancePreview';
import { AssetCloset } from './AssetCloset';
import { AppearanceDetails } from './AppearanceDetails';
import { EarlierLooks } from './EarlierLooks';
import { PushNotificationsPanel } from './PushNotificationsPanel';
import { subscribeWebPush, unsubscribeWebPush, sendTestPush, webPushSupported } from "../bytelight/push";

// Determine if a hex color is near-white (needs black foreground for contrast)
// Only returns true for very light colors like mono's #FAFAFA — most accent colors get white text
function isNearWhite(hex: string): boolean {
  // Handle CSS variables or non-hex strings — can't compute, use white text
  if (!hex || !hex.startsWith('#') || hex.length < 7) return false;
  const c = hex.replace('#', '');
  const r = parseInt(c.substring(0, 2), 16);
  const g = parseInt(c.substring(2, 4), 16);
  const b = parseInt(c.substring(4, 6), 16);
  // Handle parse failures
  if (isNaN(r) || isNaN(g) || isNaN(b)) return false;
  // Only trigger for very light colors (luminance > 0.85)
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.85;
}

interface SettingsDashboardProps {
  theme: AppTheme;
  previewTheme?: AppTheme;
  onPreviewChange: (theme: AppTheme | undefined) => void;
  onDraftThemeReplace: (theme: AppTheme) => void;
  onThemeReplace: (theme: AppTheme) => Promise<AppearanceSaveResult>;
  onPresetsSave: (presets: AppThemePreset[]) => Promise<void>;
  validatePresets: (presets: AppThemePreset[]) => void;
  syncError?: string;
  settingsSaving: boolean;
  onRetrySync: () => Promise<void>;
  companions: VoiceCompanion[];
  ownerAvatar?: string;
  appSettings: Omit<AppSettings, "theme" | "contacts">;
  onThemeChange: (theme: Partial<AppTheme>) => void;
  onSettingsChange: (
    settings: Partial<Omit<AppSettings, "theme" | "contacts">>,
  ) => void;
  onClose: () => void;
  onApply?: () => void;
  /** Desktop look: draw Settings as a control panel with a taskbar. Null keeps the usual page. */
  desk?: SettingsDesk | null;
  /** There are changes that Apply would keep and Discard would undo. */
  dirty?: boolean;
  onDiscard?: () => void;
}

export const SettingsDashboard: React.FC<SettingsDashboardProps> = ({
  theme,
  previewTheme,
  onPreviewChange,
  onThemeReplace,
  onDraftThemeReplace,
  onPresetsSave,
  validatePresets,
  syncError,
  settingsSaving,
  onRetrySync,
  companions,
  ownerAvatar,
  appSettings,
  onThemeChange,
  onSettingsChange,
  onClose,
  onApply,
  desk = null,
  dirty = false,
  onDiscard,
}) => {
  // The control panel only while the look is really on in the draft she is editing.
  const deskOn = desk && theme.desktopLook?.on ? desk : null;
  const [deskOpen, setDeskOpenState] = useState<string | null>(() => {
    try { const v = localStorage.getItem(DESK_OPEN_KEY); return v === "" ? null : v && v in DESK_FILES ? v : "desktop-look"; } catch { return "desktop-look"; }
  });
  const setDeskOpen = useCallback((id: string | null) => {
    setDeskOpenState(id);
    try { localStorage.setItem(DESK_OPEN_KEY, id ?? ""); } catch { /* it still opens, it just won't remember */ }
    if (id) requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(`settings-group-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" })));
  }, []);
  const deskSettings = React.useMemo<DeskSettings | null>(() => (deskOn ? { open: deskOpen, setOpen: setDeskOpen, files: DESK_FILES } : null), [deskOn, deskOpen, setDeskOpen]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const displayTheme = previewTheme ?? theme;
  const activeTheme = activeThemeFor(displayTheme);
  const colors = activeTheme[displayTheme.mode];
  const [previewSection, setPreviewSection] = useState('settings');
  const [avatarError, setAvatarError] = useState('');
  const [avatarSaving, setAvatarSaving] = useState(false);
  const shownAvatar = ownerAvatar || appSettings.userAvatar;

  // These five used to be five pale hex values written into this file, saved on
  // her theme, and handed to the Notes app as the only source -- so the notes
  // were pale whatever theme was on, and one app-wide font colour melted the
  // writing into them. They come out of the theme's own accent now, and this
  // setting is an OVERRIDE rather than the source. Clearing it goes back to
  // whatever the theme says.
  const themeNoteColors = React.useMemo(() => {
    // On the Custom theme the accent is a CSS variable rather than a value, so
    // it has to come from her own picks instead -- otherwise Custom silently
    // falls back to the pale five and looks like nothing happened.
    const raw = theme.id === 'custom'
      ? theme.customColors?.[theme.mode]?.accent
      : colors.accent;
    const accent = typeof raw === 'string' ? raw.trim() : '';
    const generated = accent.startsWith('#') ? noteColorsForAccent(accent, theme.mode) : [];
    return generated.length ? generated : ['#fef08a', '#bfdbfe', '#bbf7d0', '#fbcfe8', '#e9d5ff'];
  }, [colors.accent, theme.mode, theme.id, theme.customColors]);
  const shownNoteColors = theme.stickyNoteColors && theme.stickyNoteColors.length
    ? theme.stickyNoteColors
    : themeNoteColors;
  // Resolve the actual hex accent color (custom uses CSS vars, need actual value)
  const resolvedAccent = theme.id === "custom"
    ? (theme.customColors?.[theme.mode]?.accent || "#888888")
    : colors.accent;
  const [activeTab, setActiveTab] = useState<"appearance" | "profiles" | "data">("appearance");
  // Desktop look: unsaved badges on the profiles tab ask before she walks away.
  const [badgesDirty, setBadgesDirty] = useState(false);
  const [badgesLeave, setBadgesLeave] = useState<(() => void) | null>(null);
  const leaveBadges = (go: () => void) => { if (activeTab === "profiles" && badgesDirty) setBadgesLeave(() => go); else go(); };
  const openAppearanceGroup = useCallback((id: string) => {
    window.dispatchEvent(new CustomEvent("bytelight-open-settings-group", { detail: id }));
  }, []);
  const hasKeys = (value: unknown) => Boolean(value && typeof value === 'object' && Object.keys(value as object).length);
  const appearance = theme.appearance;

  // Cropper state
  const [cropImageSrc, setCropImageSrc] = useState<string | null>(null);
  const [cropTarget, setCropTarget] = useState<
    "single" | "lockscreen" | "avatar" | number
  >("single");
  // Which lock screen corner the shortcut picker is setting: 0 left, 1 right.
  const [lockCorner, setLockCorner] = useState<0 | 1>(0);
  const [isSaving, setIsSaving] = useState(false);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);

  const [pushError, setPushError] = useState<string | null>(null);
  const [pushTestState, setPushTestState] = useState<"idle" | "sending" | "sent">("idle");
  const sendPushTest = async () => {
    setPushTestState("sending");
    setPushError(null);
    try {
      await sendTestPush();
      setPushTestState("sent");
      setTimeout(() => setPushTestState("idle"), 3000);
    } catch (err) {
      setPushError(err instanceof Error ? err.message : String(err));
      setPushTestState("idle");
    }
  };

  const handlePushToggle = async () => {
    const isEnabling = !appSettings.pushNotificationsEnabled;

    if (isEnabling) {
      if (Capacitor.isNativePlatform()) {
        try {
          let permStatus = await PushNotifications.checkPermissions();

          if (permStatus.receive !== "granted") {
            permStatus = await PushNotifications.requestPermissions();
          }

          if (permStatus.receive === "granted") {
            // LISTENERS FIRST, THEN register(). On a device that already holds a
            // cached token the "registration" event fires immediately — before
            // anything is listening if register() goes first — and the token is
            // never sent, so enabling push silently does nothing and there is no
            // error anywhere to find.
            await PushNotifications.addListener("registration", async (token) => {
              console.log("[Virelle] FCM token generated");

              // The house holds the Firebase credentials and does the sending,
              // so the token is registered here rather than with the old
              // Cloudflare worker the Constellation Phone used.
              try {
                const res = await fetch("/api/push/subscribe", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  credentials: "include",
                  body: JSON.stringify({
                    deviceToken: token.value,
                    deviceLabel: Capacitor.getPlatform(),
                  }),
                });
                // The house stores the token beside the browser's web-push
                // subscriptions and sends to both; say so if it refused.
                if (!res.ok) {
                  setPushError("The house couldn't register this phone for push. Check the Firebase service account in Secrets.");
                }
              } catch (e) {
                console.error("[Virelle] Failed to register push token:", e);
              }
            });

            await PushNotifications.addListener("registrationError", (error) => {
              console.error("Push Registration Error: " + error.error);
            });

            // Both listeners are attached; now ask for the token.
            await PushNotifications.register();
          } else {
            console.warn(
              "Push Notification permissions denied by user.",
            );
            return; // They denied, don't enable it internally
          }
        } catch (err: any) {
          if (err?.message?.includes('FirebaseApp is not initialized')) {
            console.error('Push Setup Failed: Missing google-services.json file for Android. Please check the Developer console documentation on initializing FirebaseApp for Capacitor Push Notifications.');
          } else {
            console.error("Push Setup Failed: " + (err?.message || String(err)));
          }
          return;
        }
      } else {
        // Web push on main's /api/push through the phone's own worker
        // (public/sw.js, scope /). That worker only shows notifications
        // and never messages the page — an earlier one was pulled
        // because the app misread its events as live activity.
        try {
          setPushError(null);
          await subscribeWebPush();
        } catch (err) {
          setPushError(err instanceof Error ? err.message : String(err));
          return;
        }
      }
    } else if (!Capacitor.isNativePlatform()) {
      // Drop this browser's subscription on main too, not just the flag.
      try { await unsubscribeWebPush(); } catch { /* the flag still flips */ }
    }

    onSettingsChange({ pushNotificationsEnabled: isEnabling });
  };

  // Center-crop to a square and downscale so the avatar stays a few KB in
  // the synced settings blob instead of a full camera-roll image.
  const downscaleAvatar = (dataUrl: string, size = 192): Promise<string> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const s = Math.min(img.width, img.height);
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(dataUrl);
        ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = reject;
      img.src = dataUrl;
    });

  const handleImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    target: "single" | "lockscreen" | "avatar" | number,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCropTarget(target);
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const result = reader.result as string;
      if (result && result.startsWith("data:image/")) {
        setCropImageSrc(result);
      }
    };
    // Reset input
    e.target.value = "";
  };

  const onCropComplete = useCallback(
    (croppedArea: any, croppedAreaPixels: any) => {
      setCroppedAreaPixels(croppedAreaPixels);
    },
    [],
  );

  const handleSaveCrop = async () => {
    if (!cropImageSrc || !croppedAreaPixels || isSaving) return;
    setIsSaving(true);
    try {
      const croppedImage = await getCroppedImg(
        cropImageSrc,
        croppedAreaPixels,
        0,
        { horizontal: false, vertical: false },
        2048,
      );
      saveImageResult(croppedImage);
      setCropImageSrc(null);
    } catch (e) {
      console.error("Failed to crop image:", e);
    } finally {
      setIsSaving(false);
    }
  };

  const handleUseOriginal = async () => {
    if (!cropImageSrc || isSaving) return;
    setIsSaving(true);
    try {
      const fitted = await resizeDataUrl(cropImageSrc, 2048, 0.88).catch(() => cropImageSrc);
      saveImageResult(fitted);
      setCropImageSrc(null);
    } finally {
      setIsSaving(false);
    }
  };

  const saveImageResult = (imageUrl: string) => {
    if (cropTarget === "avatar") {
      // Downscale after the crop so the synced settings blob stays light.
      downscaleAvatar(imageUrl)
        .catch(() => imageUrl)
        .then((image) => saveOwnerAvatar(image));
    } else if (cropTarget === "single") {
      onThemeChange({ wallpaper: imageUrl });
    } else if (cropTarget === "lockscreen") {
      onThemeChange({ lockScreenWallpaper: imageUrl });
    } else {
      const currentWallpapers = [...(theme.wallpapers || [])];
      currentWallpapers[cropTarget as number] = imageUrl;
      onThemeChange({ wallpapers: currentWallpapers.filter(Boolean) });
    }
  };

  const saveOwnerAvatar = async (image: string | null) => {
    setAvatarSaving(true);
    setAvatarError('');
    try {
      const profiles = getProfiles() ?? await loadProfiles();
      if (!profiles?.user) throw new Error('Could not load your profile. Your current avatar is unchanged.');
      if (!await saveProfiles({ user: { ...profiles.user, image } })) throw new Error('Could not save your profile photo. Please try again.');
      // Keep one authoritative photo store. The empty legacy mirror is an
      // explicit synced tombstone, not an omitted key that old caches revive.
      onSettingsChange({ userAvatar: '' });
    } catch (cause) {
      setAvatarError(cause instanceof Error ? cause.message : 'Could not save your avatar.');
    } finally { setAvatarSaving(false); }
  };

  const removeSlideshowImage = (index: number) => {
    const currentWallpapers = [...(theme.wallpapers || [])];
    currentWallpapers.splice(index, 1);
    onThemeChange({ wallpapers: currentWallpapers });
  };

  const handleColorSelect = (themeId: ThemeId) => {
    if (themeId === "custom" && !theme.customColors) {
      onThemeChange({
        id: themeId,
        customColors: {
          light: {
            pageBg: "#F4F4F5",
            panelBg: "#FFFFFF",
            panelBorder: "#E4E4E7",
            textMain: "#18181B",
            textMuted: "#71717A",
            userBubbleBg: "#A1A1AA99",
            userBubbleText: "#000000",
            compBubbleBg: "#E4E4E799",
            compBubbleText: "#000000",
            accent: "#18181B",
            accentText: "#18181B",
          },
          dark: {
            pageBg: "#09090B",
            panelBg: "#18181B",
            panelBorder: "#27272A",
            textMain: "#FAFAFA",
            textMuted: "#A1A1AA",
            userBubbleBg: "#52525B99",
            userBubbleText: "#FFFFFF",
            compBubbleBg: "#27272A99",
            compBubbleText: "#FFFFFF",
            accent: "#FAFAFA",
            accentText: "#FAFAFA",
          },
        },
      });
    } else {
      onThemeChange({ id: themeId });
    }
  };

  const isColorSelected = (themeId: ThemeId) => {
    return theme.id === themeId;
  };

  // One preview, drawn once: in its own window on the control panel, bare on the usual page.
  const appearancePreview = <AppearancePreview theme={displayTheme} companions={companions} section={previewSection} userAvatar={shownAvatar} userRing={appSettings.userAvatarColor} onNavigate={openAppearanceGroup} />;

  return (
    <SettingsShell desk={deskOn} onClose={onClose} themeConfig={activeTheme} themeMode={theme.mode}>
      <DeskSettingsContext.Provider value={deskSettings}>
      <div className={deskOn ? "dk-set-page" : undefined}>
        {cropImageSrc && (
          <div
            className="fixed left-0 right-0 bottom-0 z-[60] bg-black/95 backdrop-blur-xl flex items-center justify-center p-4"
            style={{ top: 'calc(var(--sat, 0px) + 3.25rem)' }}
          >
            <div
              className={cn(
                "w-full max-w-sm flex flex-col gap-4 overflow-hidden border shadow-2xl",
                activeTheme.radius,
                colors.panelBg,
                colors.panelBorder,
              )}
            >
              <div className={cn("p-4 border-b flex items-center justify-between", colors.panelBorder)}>
                <h3 className={cn("text-[10px] font-bold uppercase tracking-widest", colors.textMuted)}>
                  Position Image
                </h3>
                <button
                  onClick={() => setCropImageSrc(null)}
                  className={cn("p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10", colors.textMain)}
                >
                  <X size={16} />
                </button>
              </div>

              <div className="relative flex items-center justify-center bg-black/40 cursor-move h-96">
                <Cropper
                  image={cropImageSrc}
                  crop={crop}
                  zoom={zoom}
                  // minZoom=1 means the image always at least fills the crop
                  // area — preventing the empty white bars that appeared when
                  // you could zoom out smaller than the frame. Paired with
                  // restrictPosition=true so the image edge can't be dragged
                  // past the crop edge either.
                  minZoom={1}
                  maxZoom={10}
                  aspect={cropTarget === "avatar" ? 1 : 9 / 16}
                  cropShape={cropTarget === "avatar" ? "round" : "rect"}
                  onCropChange={setCrop}
                  onCropComplete={onCropComplete}
                  onZoomChange={setZoom}
                  showGrid={true}
                  restrictPosition={true}
                />
                <div className="absolute bottom-2 left-0 right-0 flex justify-center pointer-events-none">
                  <span className="text-[9px] font-bold uppercase tracking-widest text-white/80 bg-black/50 px-2 py-1 rounded-full">
                    Drag to Position • Pinch to Zoom
                  </span>
                </div>
              </div>

              <div className="p-5 flex flex-col gap-5">
                <div className="flex flex-col gap-2">
                  <div className="flex justify-between items-center px-1">
                    <span className={cn("text-[10px] font-bold uppercase tracking-wider", colors.textMuted)}>
                      Scale & Placement
                    </span>
                    <span className={cn("text-[10px] font-mono", colors.textMuted)}>
                      {Math.round(zoom * 100)}%
                    </span>
                  </div>
                  <div className="flex items-center gap-4 px-1">
                    <Minus size={14} className={colors.textMuted} />
                    <input
                      type="range"
                      value={zoom}
                      min={0.1}
                      max={10}
                      step={0.1}
                      aria-labelledby="Zoom"
                      onChange={(e) => setZoom(Number(e.target.value))}
                      className="flex-1 h-1 rounded-lg appearance-none cursor-pointer bg-black/10 dark:bg-white/10"
                      style={{ accentColor: colors.accent }}
                    />
                    <Plus size={14} className={colors.textMuted} />
                  </div>
                </div>

                <div className="flex justify-end gap-2 items-center">
                  <button
                    onClick={() => setCropImageSrc(null)}
                    className={cn("px-4 py-2 text-[10px] font-bold uppercase tracking-widest transition-colors opacity-60 hover:opacity-100", colors.textMuted)}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleUseOriginal}
                    disabled={isSaving}
                    className={cn(
                      "px-4 py-2 text-[10px] font-bold uppercase tracking-widest border rounded-full transition-all active:scale-95 hover:bg-black/5 dark:hover:bg-white/10",
                      colors.panelBorder,
                      colors.textMain,
                      isSaving && "opacity-50 pointer-events-none",
                    )}
                  >
                    Use Full Image
                  </button>
                  <button
                    onClick={handleSaveCrop}
                    disabled={isSaving}
                    className={cn(
                      "flex items-center gap-2 px-6 py-2.5 text-[10px] font-bold uppercase tracking-widest rounded-full transition-all active:scale-95 shadow-lg",
                      isSaving ? "opacity-50 cursor-not-allowed" : "hover:opacity-90",
                    )}
                    style={{
                      background: colors.accent,
                      color: 'var(--bytelight-on-accent)',
                    }}
                  >
                    {isSaving ? (
                      <Upload size={14} className="animate-pulse" />
                    ) : (
                      <Check size={14} />
                    )}
                    {isSaving ? "Processing..." : "Apply Crop"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Matches the pill-tab style used by Agent /
            Status / Packs so all wrapper apps share the same visual
            grammar for tab navigation. */}
        {deskOn ? (
          <>
            <div className="dk-qtabs" data-desk="" role="tablist" aria-label="Settings sections">
              {(["appearance", "profiles", "data"] as const).map((tab) => (
                <button key={tab} type="button" role="tab" aria-selected={activeTab === tab} className="dk-thread-tab" data-on={activeTab === tab} onClick={() => { if (tab !== activeTab) leaveBadges(() => setActiveTab(tab)); }}>{tab}</button>
              ))}
            </div>
            <section className="dk-win dk-swin dk-qfirst" data-desk="">
              <div className="dk-bar">
                <button type="button" className="dk-apps-back" aria-label="Back from Settings" onClick={() => leaveBadges(onClose)}>◂</button>
                <span className="dk-bar-title">control_panel.exe</span>
                <DeskDots />
              </div>
              <div className="dk-apps-menu dk-qmenu">
                <button type="button" className="dk-menu-word" onClick={() => {
                  if (!window.confirm('Reset appearance to factory defaults? Fonts, images, saved looks, chats and account settings stay safe. Nothing is saved until you press Apply; Discard undoes it.')) return;
                  onDraftThemeReplace({mode:'dark',id:'cobalt'});
                  onSettingsChange({fontFamily:'font-sans',fontSize:'medium'});
                }}>Reset</button>
                <button type="button" className="dk-menu-word" disabled={!dirty || !onDiscard} onClick={() => {
                  if (window.confirm('Discard every change since you opened Settings? This closes Settings and puts everything back.')) onDiscard?.();
                }}>Discard</button>
                {dirty && <em className="dk-set-unsaved">unsaved changes</em>}
                <button type="button" className="dk-qadv dk-set-apply" onClick={() => leaveBadges(onApply ?? onClose)}>APPLY ▸</button>
              </div>
            </section>
          </>
        ) : (
        <div className={cn("p-3 rounded-2xl border backdrop-blur-md mb-4 flex justify-center", colors.panelBg, colors.panelBorder)}>
          <div role="tablist" aria-label="Settings sections" className="flex gap-1.5 overflow-x-auto scrollbar-hide">
          {(["appearance", "profiles", "data"] as const).map((tab) => (
            <button
              key={tab}
              role="tab"
              aria-selected={activeTab === tab}
              data-appearance-tab=""
              onClick={() => setActiveTab(tab)}
              className={cn(
                "shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors border capitalize",
                colors.panelBorder,
                activeTab !== tab && cn(colors.panelBg, colors.textMain),
              )}
              style={
                activeTab === tab
                  ? {
                      background: resolvedAccent,
                      color: 'var(--bytelight-on-accent)',
                      borderColor: resolvedAccent
                    }
                  : undefined
              }
            >
              {tab}
            </button>
          ))}
          </div>
        </div>
        )}

        {/* No inner scroll container — AppShell already provides the
            scrollable body, so tabs scroll with content the way Agent /
            Agent / Status do, instead of being pinned. */}
        <div className={deskOn ? "dk-set-stack" : "space-y-8"}>
          {syncError && <div data-theme-editor="" role="alert" className={cn('flex flex-wrap items-center gap-2 rounded-xl border p-3', colors.panelBorder)}>
            <p className="min-w-0 flex-1 text-xs text-amber-400">{syncError}</p>
            <button type="button" disabled={settingsSaving} onClick={() => void onRetrySync()} className={cn('rounded-lg border px-3 py-2 text-xs disabled:opacity-40', colors.panelBorder, colors.textMain)}>{settingsSaving ? 'Saving…' : 'Retry sync'}</button>
          </div>}
          <HouseRestartCard />
          {activeTab === "appearance" && (
            <>
              <div className={deskOn ? "hidden" : "flex justify-end"} data-theme-editor="">
                <button type="button" className={cn('rounded-xl border px-3 py-2 text-xs',colors.panelBorder,colors.textMain)} onClick={()=>{
                  if (!window.confirm('Reset appearance to factory defaults? Fonts, images, saved looks, chats and account settings stay safe. Use Apply Settings to save or Discard to undo.')) return;
                  onDraftThemeReplace({mode:'dark',id:'cobalt'});
                  onSettingsChange({fontFamily:'font-sans',fontSize:'medium'});
                }}>Reset appearance</button>
              </div>
              {deskOn ? (
                <>
                  <section className="dk-win dk-swin" data-slot="1">
                    <div className="dk-bar" data-desk=""><span className="dk-bar-title">preview.png</span><span className="dk-apps-count">live</span><DeskDots /></div>
                    <div className="dk-sbody">
                      <DeskPreview companions={companions} userAvatar={shownAvatar} onNavigate={openAppearanceGroup} />
                      <p className="dk-set-hint" data-desk="">Changes show here first. Nothing is saved until you press APPLY.</p>
                    </div>
                  </section>
                  <section className="dk-win dk-swin" data-desk="" data-slot="2">
                    <div className="dk-bar"><span className="dk-bar-title">appearance/</span><span className="dk-apps-count">{DESK_GROUPS.length} items</span><DeskDots /></div>
                    <div className="dk-apps-grid">
                      {DESK_GROUPS.map((g) => (
                        <button key={g.id} type="button" className="dk-app" data-pinned={deskOpen === g.id ? 'true' : undefined} aria-pressed={deskOpen === g.id} onClick={() => setDeskOpen(deskOpen === g.id ? null : g.id)}>
                          <i aria-hidden><g.Icon size={23} /></i>
                          <span className="dk-app-name">{g.label}{g.fresh && <b className="dk-app-new">new</b>}</span>
                        </button>
                      ))}
                    </div>
                    <div className="dk-apps-foot dk-q-foot"><span>tap an icon to open it below</span><span>Virelle v3.2.5</span></div>
                    <p className="dk-set-credit">House emoji drawn by <a href="https://openmoji.org" target="_blank" rel="noreferrer">OpenMoji</a>, the open-source emoji project. License: CC BY-SA 4.0.</p>
                  </section>
                </>
              ) : appearancePreview}
              <SettingsGroup id="saved-looks" title="Saved looks" summary="Choose or save a look" colors={colors}>
                <ClosetCard theme={theme} onThemeChange={onThemeChange} colors={colors} accent={colors.accent} allowImport={!!appSettings.allowLookImport} onAllowImport={(allowLookImport) => onSettingsChange({allowLookImport})} desk={!!deskOn} />
                {!deskOn && <AssetCloset colors={colors} />}
                <details hidden={!!deskOn}><summary className={cn("cursor-pointer text-xs", colors.textMuted)}>Earlier saved looks & theme files</summary>
                  <EarlierLooks theme={theme} presets={appSettings.themePresets || []} onPresetsChange={onPresetsSave} validatePresets={validatePresets} onLoad={onDraftThemeReplace} colors={colors} />
                </details>
              </SettingsGroup>
              <SettingsGroup id="desktop-look" title="Desktop look" summary="Retro windows everywhere, your palette, shuffle" defaultOpen customized={Boolean(theme.desktopLook?.on)} colors={colors}>
                <DesktopLookCard theme={theme} onThemeChange={onThemeChange} colors={colors} desk={!!deskOn} />
                {!deskOn && <p className={cn("text-xs", colors.textMuted)}>This is the house's look. Your fonts, corner roundness, bubble layout, avatar and saved looks all apply to it.</p>}
              </SettingsGroup>
              <SettingsGroup id="desk-colors" hidden={!deskOn} title="Colors" summary="A color per job, locks and night mode" customized={Boolean(theme.desktopLook?.pins || theme.desktopLook?.night)} colors={colors}>
                <DeskColorsCard theme={theme} onThemeChange={onThemeChange} />
              </SettingsGroup>
              <SettingsGroup id="desk-windows" hidden={!deskOn} title="Windows" summary="Outline, shadow, corners, title buttons and paper" customized={Boolean(theme.desktopLook?.corners !== undefined || theme.desktopLook?.shadowSide || theme.desktopLook?.dots || theme.desktopLook?.texture)} colors={colors}>
                <DeskWindowsCard theme={theme} onThemeChange={onThemeChange} />
              </SettingsGroup>
              <SettingsGroup id="desk-paper" hidden={!deskOn} title="Desk" summary="The pattern behind every window, its color fade, or your own picture" customized={Boolean(theme.desktopLook?.desk)} colors={colors}>
                <DeskDeskCard theme={theme} onThemeChange={onThemeChange} />
              </SettingsGroup>
              <SettingsGroup id="desk-icons" hidden={!deskOn} title="Icons" summary="App sticker colors and shape, taskbar names and clock" customized={Boolean(theme.desktopLook?.icons)} colors={colors}>
                <DeskIconsCard theme={theme} onThemeChange={onThemeChange} />
              </SettingsGroup>
              <SettingsGroup id="desk-sparkle" hidden={!deskOn} title="Sparkle" summary="Title stars, how buttons press, quest fireworks" customized={Boolean(theme.desktopLook?.sparkle)} colors={colors}>
                <DeskSparkleCard theme={theme} onThemeChange={onThemeChange} />
              </SettingsGroup>
              <SettingsGroup id="fonts" title="Fonts & text" summary="Typefaces, sizing and text details" customized={hasKeys(theme.type) || hasKeys(appearance?.typography) || Boolean(theme.textOverride)} colors={colors}>
                {deskOn ? <DeskFontsCard theme={theme} legacySystemFont={appSettings.fontFamily} onThemeChange={onThemeChange} /> : <>
                <TypeCard theme={theme} legacySystemFont={appSettings.fontFamily} onThemeChange={onThemeChange} colors={colors} accent={colors.accent} />
                <details><summary className={cn("cursor-pointer text-xs", colors.textMuted)}>Text styling</summary><div className="pt-4"><AppearanceDetails category="type" theme={theme} colors={colors} companions={companions} onThemeChange={onThemeChange} /></div></details>
                </>}
              </SettingsGroup>
              <SettingsGroup id="surfaces" hidden={Boolean(theme.desktopLook?.on)} title="Cards & glass" summary="Transparency, layers and controls" customized={hasKeys(theme.glass) || hasKeys(appearance?.cards) || hasKeys(appearance?.sectionOverrides)} colors={colors}>
                <GlassCard theme={theme} onThemeChange={onThemeChange} colors={colors} accent={colors.accent} roundness={themeRadiusPx(activeTheme.radius)} />
                <AppearanceDetails category="surfaces" theme={theme} colors={colors} companions={companions} onThemeChange={onThemeChange} />
              </SettingsGroup>
              <SettingsGroup id="bubbles" title="Chat bubbles" summary="Your messages and each companion’s" customized={hasKeys(appearance?.chat)} colors={colors}>
                {deskOn ? <DeskChatCard theme={theme} onThemeChange={onThemeChange} speakers={companions} /> : <AppearanceDetails category="bubbles" theme={theme} colors={colors} companions={companions} onThemeChange={onThemeChange} />}
              </SettingsGroup>
              <SettingsGroup id="wallpaper-details" hidden={Boolean(theme.desktopLook?.on)} title="Wallpaper & motion" summary="Moving backgrounds, image styling and animations" customized={Boolean(theme.wallpaper || theme.wallpapers?.length || theme.movingWallpaper) || hasKeys(appearance?.wallpaper) || hasKeys(appearance?.motion)} colors={colors}>
                <MovingWallpaperRow theme={theme} onThemeChange={onThemeChange} colors={colors} accent={colors.accent} />
                <AppearanceDetails category="wallpaper" theme={theme} colors={colors} companions={companions} onThemeChange={onThemeChange} />
                <details><summary className={cn("cursor-pointer text-xs", colors.textMuted)}>Motion & accessibility</summary><div className="pt-4"><AppearanceDetails category="motion" theme={theme} colors={colors} companions={companions} onThemeChange={onThemeChange} /></div></details>
              </SettingsGroup>
              <SettingsGroup id="small-details" hidden={Boolean(theme.desktopLook?.on)} title="Icons & details" summary="Icons, dividers and highlights" customized={hasKeys(appearance?.controls) || hasKeys(appearance?.details)} colors={colors}>
                <AppearanceDetails category="details" theme={theme} colors={colors} companions={companions} onThemeChange={onThemeChange} />
              </SettingsGroup>

              <SettingsGroup id="foundation" hidden={Boolean(theme.desktopLook?.on)} title="Theme foundation" summary="Light or dark, palette, accent and atmosphere" customized={theme.id !== "cobalt" || theme.mode !== "dark" || Boolean(theme.skin && theme.skin !== "none") || Boolean(theme.accentOverride || theme.accentPalette || theme.fx)} colors={colors}>
              {/* Appearance Mode */}
              <section className={cn("space-y-4 p-4 rounded-2xl border backdrop-blur-md", colors.panelBg, colors.panelBorder)}>
                <div className="grid grid-cols-2 gap-4">
                  <button
                    onClick={() => onThemeChange({ mode: "light" })}
                    className={cn(
                      "flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl border transition-all duration-500",
                      theme.mode === "light"
                        ? `border-transparent scale-105`
                        : `${colors.panelBg} ${colors.panelBorder} ${colors.accentText} hover:opacity-80`,
                    )}
                    style={
                      theme.mode === "light"
                        ? {
                            backgroundColor:
                              theme.id === "monochrome" || theme.id === "custom"
                                ? "#000000"
                                : THEMES[theme.id].light.accent,
                            color: "#FFFFFF",
                          }
                        : undefined
                    }
                  >
                    <Sun size={16} strokeWidth={1.5} />
                    <span className="text-[11px] font-bold uppercase tracking-widest">
                      Daylight
                    </span>
                  </button>
                  <button
                    onClick={() => onThemeChange({ mode: "dark" })}
                    className={cn(
                      "flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl border transition-all duration-500",
                      theme.mode === "dark"
                        ? `border-transparent scale-105`
                        : `${colors.panelBg} ${colors.panelBorder} ${colors.accentText} hover:opacity-80`,
                    )}
                    style={
                      theme.mode === "dark"
                        ? {
                            backgroundColor:
                              theme.id === "monochrome" || theme.id === "custom"
                                ? "#FFFFFF"
                                : THEMES[theme.id].dark.accent,
                            color: "#000000",
                          }
                        : undefined
                    }
                  >
                    <Moon size={16} strokeWidth={1.5} />
                    <span className="text-[11px] font-bold uppercase tracking-widest">
                      Midnight
                    </span>
                  </button>
                </div>
              </section>

              {/* Skin — BL: the atmosphere layer, its own section */}
              <section className={cn("space-y-3 p-4 rounded-2xl border backdrop-blur-md", colors.panelBg, colors.panelBorder)}>
                <h3 className={cn("micro-label", colors.accentText)}>Skin</h3>
                <div className="flex gap-2">
                  {([
                    { id: "none", label: "Classic" },
                    { id: "cosmos", label: "Cosmos" },
                  ] as const).map((sk) => {
                    const active = (theme.skin ?? "none") === sk.id;
                    return (
                      <button
                        key={sk.id}
                        onClick={() => onThemeChange({ skin: sk.id })}
                        className={cn(
                          "rounded-full border px-4 py-2 text-[11px] font-bold uppercase tracking-widest transition-all duration-300",
                          colors.panelBorder,
                          active ? cn(colors.accentText, "shadow-md") : cn(colors.textMuted, "opacity-70 hover:opacity-100"),
                        )}
                        style={active ? { background: resolvedAccent + "33" } : undefined}
                      >
                        {sk.label}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Accent Color — BL's own section: Custom picker, Use palette,
                  and the sixteen named accents (ACCENT_PALETTES, verbatim). */}
              <section className={cn("space-y-3 p-4 rounded-2xl border backdrop-blur-md", colors.panelBg, colors.panelBorder)}>
                <h3 className={cn("micro-label", colors.accentText)}>Accent Color</h3>
                <div className="flex items-center gap-2">
                  <label className={cn("flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-semibold", colors.panelBorder, colors.textMain)}>
                    <span className="relative h-5 w-5 overflow-hidden rounded-md border border-white/20" style={{ background: theme.accentOverride || resolvedAccent }}>
                      <input
                        type="color"
                        value={theme.accentOverride || resolvedAccent}
                        onChange={(e) => onThemeChange({ accentOverride: e.target.value, accentPalette: null })}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      />
                    </span>
                    Custom
                  </label>
                  {(theme.accentOverride || theme.accentPalette) && (
                    <button
                      onClick={() => onThemeChange({ accentOverride: null, accentPalette: null })}
                      className={cn("rounded-full border px-3 py-1.5 text-[11px] font-semibold opacity-80 hover:opacity-100", colors.panelBorder, colors.textMuted)}
                    >
                      Use palette
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-3 pt-1">
                  {ACCENT_PALETTES.map((p) => {
                    const active = theme.accentPalette === p.name && !theme.accentOverride;
                    const swatch = p[theme.mode].main;
                    return (
                      <button
                        key={p.name}
                        onClick={() => onThemeChange({ accentPalette: p.name, accentOverride: null })}
                        className="flex flex-col items-center gap-1"
                        title={p.name}
                      >
                        <span
                          className={cn("h-9 w-9 rounded-full border-2 transition-all", active ? "scale-110 border-white/70" : "border-transparent opacity-85 hover:opacity-100")}
                          style={{ background: swatch, boxShadow: active ? `0 0 14px ${swatch}88` : undefined }}
                        />
                        <span className={cn("text-[9px] font-semibold uppercase tracking-wide", active ? colors.textMain : colors.textMuted)}>
                          {p.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Effects — BL: Aura & Glow shape the Cosmos skin; Motion
                  scales its transitions. 100% = default. */}
              <section className={cn("space-y-4 p-4 rounded-2xl border backdrop-blur-md", colors.panelBg, colors.panelBorder)}>
                <h3 className={cn("micro-label", colors.accentText)}>Effects</h3>
                <p className={cn("text-[11px]", colors.textMuted)}>
                  Aura &amp; Glow are Cosmos-only. For individual layers, open Cards &amp; glass or Chat bubbles.
                </p>
                {theme.skin !== 'cosmos' && <button type="button" onClick={() => onThemeChange({ skin: 'cosmos' })}
                  className={cn('rounded-xl border px-3 py-2 text-xs', colors.panelBorder, colors.textMain)}>Enable Cosmos atmosphere</button>}
                {([
                  { key: "aura", label: "Aura" },
                  { key: "glow", label: "Glow" },
                  { key: "motion", label: "Motion" },
                ] as const).map((fx) => (
                  <div key={fx.key} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className={cn("text-[12px] font-semibold", colors.textMain)}>{fx.label}</span>
                      <span className={cn("text-[11px]", colors.textMuted)}>{theme.fx?.[fx.key] ?? 100}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={200}
                      step={10}
                      value={theme.fx?.[fx.key] ?? 100}
                      disabled={fx.key !== 'motion' && theme.skin !== 'cosmos'}
                      onChange={(e) => onThemeChange({ fx: { ...theme.fx, [fx.key]: Number(e.target.value) } })}
                      className="w-full cursor-pointer"
                      style={{ accentColor: resolvedAccent }}
                    />
                  </div>
                ))}
                <button
                  onClick={() => onThemeChange({ fx: { aura: 100, glow: 100, motion: 100 } })}
                  className="text-[10px] font-bold uppercase tracking-widest opacity-80 transition-colors hover:opacity-100"
                  style={{ color: resolvedAccent }}
                >
                  Reset to defaults
                </button>
              </section>


              </SettingsGroup>

              <SettingsGroup id="personal" hidden={Boolean(deskOn)} title="Personal colors & avatar" summary="Your avatar, palette builder and note colors" customized={Boolean(shownAvatar || appSettings.userAvatarColor || theme.customColors || theme.stickyNoteColors)} colors={colors}>
              {/* Your Avatar — the owner's bubble face + ring color, the
                  user-side counterpart of the companion voice avatars */}
              <section className={cn("space-y-4 p-4 rounded-2xl border backdrop-blur-md", colors.panelBg, colors.panelBorder)}>
                <h3 className={cn("micro-label", colors.accentText)}>
                  Your Avatar
                </h3>
                <p className={cn('text-[11px]', colors.textMuted)}>Your photo is shared with Profiles. Ring styling stays here.</p>
                {avatarSaving && <p className={cn('text-xs', colors.textMuted)}>Saving profile photo…</p>}
                {avatarError && <p role="alert" className="text-xs text-rose-400">{avatarError}</p>}
                <div className="flex items-center gap-4">
                  <div
                    className="w-14 h-14 rounded-full overflow-hidden border-2 flex items-center justify-center shrink-0"
                    style={{
                      borderColor: appSettings.userAvatarColor || "transparent",
                      background: "rgba(127,127,127,0.15)",
                    }}
                  >
                    {shownAvatar ? (
                      <img src={shownAvatar} alt="Your avatar" className="w-full h-full object-cover" />
                    ) : (
                      <UserRound size={24} className="opacity-50" />
                    )}
                  </div>
                  <div className="flex flex-col gap-2 flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => avatarInputRef.current?.click()}
                        disabled={avatarSaving}
                        className={cn(
                          "flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-bold uppercase tracking-widest",
                          colors.panelBg, colors.panelBorder, colors.accentText, "hover:opacity-80",
                        )}
                      >
                        <Upload size={12} strokeWidth={2} />
                        Upload
                      </button>
                      {shownAvatar && (
                        <button
                          onClick={() => saveOwnerAvatar(null)}
                          disabled={avatarSaving}
                          className={cn(
                            "flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-bold uppercase tracking-widest opacity-70",
                            colors.panelBg, colors.panelBorder, colors.textMain, "hover:opacity-100",
                          )}
                        >
                          <Trash2 size={12} strokeWidth={2} />
                          Remove
                        </button>
                      )}
                    </div>
                    <label className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest cursor-pointer">
                      <span className={cn(colors.textMuted)}>Ring color</span>
                      <input
                        type="color"
                        value={appSettings.userAvatarColor || "#f97316"}
                        onChange={(e) => onSettingsChange({ userAvatarColor: e.target.value })}
                        className="h-6 w-10 cursor-pointer rounded border-0 bg-transparent p-0"
                      />
                    </label>
                  </div>
                </div>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleImageUpload(e, "avatar")}
                />
              </section>

              {/* Accent Color */}
              <section className={cn("space-y-6 p-4 rounded-2xl border backdrop-blur-md", colors.panelBg, colors.panelBorder)}>
                <h3 className={cn("micro-label", colors.accentText)}>
                  Palette
                </h3>
                <div className="flex flex-wrap justify-center gap-4 sm:gap-6">
                  {(
                    [
                      "burgundy",
                      "crimson",
                      "orange",
                      "forest",
                      "emerald",
                      "teal",
                      "ocean",
                      "sky",
                      "cobalt",
                      "sapphire",
                      "lavender",
                      "cosmos",
                      "plum",
                      "blush",
                      "rose",
                      "magenta",
                      "mocha",
                      "monochrome",
                      "custom",
                    ] as ThemeId[]
                  ).map((themeId, index) => {
                    const t = THEMES[themeId];
                    const isSelected = isColorSelected(themeId);
                    const swatchColor =
                      themeId === "custom"
                        ? theme.customColors?.[theme.mode]?.accent || "#888888"
                        : t[theme.mode].accent;

                    return (
                      <button
                        key={themeId}
                        onClick={() => handleColorSelect(themeId)}
                        className={cn(
                          "group relative flex flex-col items-center gap-3 transition-all duration-500 w-[calc(25%-12px)] sm:w-[calc(16.666%-20px)]",
                          isSelected
                            ? "scale-110"
                            : "opacity-60 hover:opacity-100",
                        )}
                      >
                        <div
                          className={cn(
                            "w-12 h-12 rounded-full border-2 transition-all duration-500 flex items-center justify-center",
                            isSelected
                              ? "border-current"
                              : "border-transparent",
                          )}
                          style={{
                            backgroundColor: swatchColor,
                            borderColor: isSelected
                              ? theme.mode === "light"
                                ? "#FFFFFF"
                                : "#000000"
                              : "transparent",
                            boxShadow: isSelected
                              ? `0 0 25px ${swatchColor}40`
                              : undefined,
                          }}
                        >
                          {isSelected && (
                            <Check
                              size={18}
                              strokeWidth={3}
                              className="bytelight-on-accent"
                            />
                          )}
                        </div>
                        <span
                          className={cn(
                            "text-[9px] font-bold uppercase tracking-widest transition-all duration-300",
                            isSelected
                              ? colors.accentText
                              : cn(
                                  colors.accentText,
                                  "brightness-75 opacity-70",
                                ),
                          )}
                        >
                          {t.name}
                        </span>
                      </button>
                    );
                  })}
                </div>

              </section>

              {/* Custom Theme Editor */}
              {theme.id === "custom" && (
                <section
                  className={cn(
                    "space-y-4 p-4 rounded-2xl border",
                    colors.panelBorder,
                    colors.panelBg,
                  )}
                >
                  <div className="flex items-center justify-between">
                    <h3 className={cn("micro-label", colors.accentText)}>
                      Custom Theme Builder ({theme.mode} mode)
                    </h3>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          onThemeChange({
                            customColors: {
                              light: {
                                pageBg: "#F4F4F5",
                                panelBg: "#FFFFFF",
                                panelBorder: "#E4E4E7",
                                textMain: "#18181B",
                                textMuted: "#71717A",
                                userBubbleBg: "#A1A1AA99",
                                userBubbleText: "#000000",
                                compBubbleBg: "#E4E4E799",
                                compBubbleText: "#000000",
                                accent: "#18181B",
                                accentText: "#18181B",
                              },
                              dark: {
                                pageBg: "#09090B",
                                panelBg: "#18181B",
                                panelBorder: "#27272A",
                                textMain: "#FAFAFA",
                                textMuted: "#A1A1AA",
                                userBubbleBg: "#52525B99",
                                userBubbleText: "#FFFFFF",
                                compBubbleBg: "#27272A99",
                                compBubbleText: "#FFFFFF",
                                accent: "#FAFAFA",
                                accentText: "#FAFAFA",
                              },
                            },
                          });
                        }}
                        className={cn(
                          "text-[10px] font-bold uppercase tracking-widest px-3 py-1.5 rounded-full border transition-colors",
                          colors.panelBorder,
                          colors.textMuted,
                          "hover:opacity-80",
                        )}
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {[
                      { key: "pageBg", label: "Page Background" },
                      { key: "panelBg", label: "Panel Background" },
                      { key: "panelBorder", label: "Panel Border" },
                      { key: "textMain", label: "Main Text" },
                      { key: "textMuted", label: "Muted Text" },
                      { key: "userBubbleBg", label: "User Bubble Background" },
                      { key: "userBubbleText", label: "User Bubble Text" },
                      {
                        key: "compBubbleBg",
                        label: "Companion Bubble Background",
                      },
                      { key: "compBubbleText", label: "Companion Bubble Text" },
                      { key: "accent", label: "Accent Background" },
                      { key: "accentText", label: "Accent Text Color" },
                    ].map(({ key, label }) => {
                      const currentColor =
                        theme.customColors?.[theme.mode]?.[key] || "#000000";
                      const isValidHex = /^#[0-9A-F]{6}$/i.test(currentColor);
                      const colorPickerValue = isValidHex
                        ? currentColor
                        : "#000000";

                      return (
                        <div
                          key={key}
                          className="flex items-center justify-between"
                        >
                          <span className={cn("text-xs", colors.textMain)}>
                            {label}
                          </span>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={currentColor}
                              onChange={(e) => {
                                const newColors = {
                                  ...theme.customColors,
                                  [theme.mode]: {
                                    ...(theme.customColors?.[theme.mode] || {}),
                                    [key]: e.target.value,
                                  },
                                };
                                if (!newColors.light) newColors.light = {};
                                if (!newColors.dark) newColors.dark = {};
                                onThemeChange({
                                  customColors: newColors as any,
                                });
                              }}
                              className={cn(
                                "text-[10px] font-mono bg-transparent border-none w-16 focus:outline-none text-center",
                                colors.textMuted,
                                colors.panelBorder,
                              )}
                            />
                            <input
                              type="color"
                              value={colorPickerValue}
                              onChange={(e) => {
                                const newColors = {
                                  ...theme.customColors,
                                  [theme.mode]: {
                                    ...(theme.customColors?.[theme.mode] || {}),
                                    [key]: e.target.value,
                                  },
                                };
                                // Ensure both modes exist
                                if (!newColors.light) newColors.light = {};
                                if (!newColors.dark) newColors.dark = {};
                                onThemeChange({
                                  customColors: newColors as any,
                                });
                              }}
                              className="w-8 h-8 rounded cursor-pointer border-0 p-0 bg-transparent"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Sticky Note Colors */}
              <section className={cn("space-y-4 p-4 rounded-2xl border backdrop-blur-md", colors.panelBg, colors.panelBorder)}>
                <div className="flex items-center justify-between">
                  <h3 className={cn("micro-label", colors.accentText)}>
                    Sticky Note Colors
                  </h3>
                  <button
                    onClick={() => {
                      // Clear the override rather than writing five fixed
                      // colours back over it, so the notes follow the theme.
                      onThemeChange({ stickyNoteColors: undefined });
                    }}
                    className={cn(
                      "text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded border opacity-70 hover:opacity-100 transition-opacity",
                      colors.textMain,
                      colors.panelBorder,
                    )}
                  >
                    Use theme colors
                  </button>
                </div>
                <div className="flex items-center justify-center gap-3">
                  {shownNoteColors.map((color, index) => (
                    <div key={index} className="relative group">
                      <div
                        className={cn(
                          "w-10 h-10 rounded-lg border flex items-center justify-center overflow-hidden",
                          colors.panelBorder,
                        )}
                        style={{ backgroundColor: color }}
                      >
                        <input
                          type="color"
                          value={color}
                          onChange={(e) => {
                            // Start from what is on screen, which is the
                            // theme's own set until she overrides one.
                            const newColors = [...shownNoteColors];
                            newColors[index] = e.target.value;
                            onThemeChange({ stickyNoteColors: newColors });
                          }}
                          className="absolute inset-0 w-[200%] h-[200%] -top-1/2 -left-1/2 cursor-pointer opacity-0"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              </SettingsGroup>

              <SettingsGroup id="branding" hidden={Boolean(deskOn)} title="App identity" summary="Logo, names and send button" customized={Boolean(appSettings.appLogo || appSettings.osName || appSettings.groupChatName || appSettings.sendIconId)} colors={colors}>
              {/* App Identity */}
                  <section className={cn("space-y-4 p-4 rounded-2xl border backdrop-blur-md", colors.panelBg, colors.panelBorder)}>
                    <h3 className={cn("micro-label", colors.accentText)}>
                      App Identity
                    </h3>
                    <div className="flex flex-col gap-6">
                      <div className="flex items-center gap-4 sm:gap-6">
                        {/* App Identity: tap the square to upload her logo
                            (centre-cropped, 512px). House setting, not a look. */}
                        <label
                          className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-[20px] sm:rounded-[24px] flex items-center justify-center overflow-hidden transition-all duration-500 shrink-0 cursor-pointer"
                          style={{ backgroundColor: appSettings.appLogo ? "transparent" : colors.accent }}
                          title={appSettings.appLogo ? "Replace your logo" : "Upload your logo"}
                        >
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = "";
                              if (!f) return;
                              const r = new FileReader();
                              r.onload = () => {
                                void makeLogo(typeof r.result === "string" ? r.result : "").then((logo) => {
                                  if (logo) onSettingsChange({ appLogo: logo });
                                });
                              };
                              r.readAsDataURL(f);
                            }}
                          />
                          {appSettings.appLogo ? (
                            <img src={appSettings.appLogo} alt="Your logo" className="h-full w-full object-cover" />
                          ) : (
                            <Smartphone
                              className="bytelight-on-accent w-8 h-8 sm:w-10 sm:h-10"
                              strokeWidth={1.5}
                            />
                          )}
                        </label>
                        <div className="flex-1 min-w-0">
                          <input
                            type="text"
                            value={appSettings.osName ?? ""}
                            onChange={(e) =>
                              onSettingsChange({ osName: e.target.value })
                            }
                            className={cn(
                              "bytelight-field w-full rounded-xl px-3 py-2 focus:outline-none text-lg italic tracking-tight mb-1",
                              colors.textMain,
                            )}
                            placeholder="e.g. Virelle OS"
                          />
                          <p
                            className={cn(
                              "text-[10px] sm:text-[11px] leading-relaxed font-medium break-words whitespace-normal text-left",
                              colors.textMuted,
                            )}
                          >
                            Your personal OS name.
                          </p>
                        </div>
                      </div>

                      {/* Nameplate on Home (top left) and under the lock-screen clock. */}
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-3">
                          <span className={cn("text-[12px] font-semibold", colors.textMain)}>Show logo</span>
                          <Toggle on={appSettings.nameplateLogo !== false} onClick={() => onSettingsChange({ nameplateLogo: appSettings.nameplateLogo === false })} colors={colors} ariaLabel="Show logo on Home and lock screen" />
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span className={cn("text-[12px] font-semibold", colors.textMain)}>Show name</span>
                          <Toggle on={appSettings.nameplateName === true} onClick={() => onSettingsChange({ nameplateName: appSettings.nameplateName !== true })} colors={colors} ariaLabel="Show name on Home and lock screen" />
                        </div>
                        <p className={cn("text-[11px]", colors.textMuted)}>
                          {appSettings.appLogo ? "Tap your logo to replace it. " : "Tap the square to upload your logo. "}
                          Shows on Home (top left) and under the lock screen clock.
                        </p>
                        {appSettings.appLogo && (
                          <button type="button" onClick={() => onSettingsChange({ appLogo: undefined })} className={cn("rounded-full border px-3 py-1 text-[11px] font-semibold", colors.panelBorder, colors.textMain)}>
                            Remove logo
                          </button>
                        )}
                      </div>

                      <div className="pt-4">
                        <h3 className={cn("micro-label mb-3", colors.accentText)}>
                          Group Chat Name
                        </h3>
                        <input
                          type="text"
                          value={appSettings.groupChatName ?? ""}
                          onChange={(e) =>
                            onSettingsChange({ groupChatName: e.target.value })
                          }
                          className={cn(
                            "bytelight-field w-full rounded-xl px-3 py-2 focus:outline-none text-sm",
                            colors.textMain,
                          )}
                          placeholder="Virelle"
                        />
                        <p
                          className={cn(
                            "text-[10px] sm:text-[11px] leading-relaxed font-medium mt-1",
                            colors.textMuted,
                          )}
                        >
                          Appears at the top of your chat interface.
                        </p>
                      </div>

                    </div>
                  </section>

              {/* Send button icon */}
              <section className={cn("space-y-4 p-4 rounded-2xl border backdrop-blur-md", colors.panelBg, colors.panelBorder)}>
                <h3 className={cn("micro-label", colors.accentText)}>
                  Send Button
                </h3>
                <div className="space-y-3">
                  <p
                    className={cn(
                      "text-[10px] leading-relaxed",
                      colors.textMuted,
                    )}
                  >
                    Choose the icon that sits on the send button in your chat composer.
                  </p>
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                    {SEND_ICONS.map(({ id, label, icon: Icon }) => {
                      const isActive =
                        (appSettings.sendIconId ?? DEFAULT_SEND_ICON_ID) === id;
                      return (
                        <button
                          key={id}
                          onClick={() => onSettingsChange({ sendIconId: id })}
                          className={cn(
                            "flex flex-col items-center justify-center gap-1 p-2.5 rounded-2xl border transition-all duration-300",
                            isActive
                              ? "scale-105"
                              : cn(colors.panelBg, colors.panelBorder, "opacity-70 hover:opacity-100"),
                          )}
                          style={
                            isActive
                              ? {
                                  background: colors.accent,
                                  borderColor: colors.accent,
                                  color: 'var(--bytelight-on-accent)',
                                }
                              : undefined
                          }
                          title={label}
                        >
                          <Icon size={18} strokeWidth={2} />
                          <span className="text-[8px] uppercase tracking-wider font-bold truncate w-full text-center">
                            {label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              </SettingsGroup>

              <SettingsGroup id="screens" title="Wallpaper, lock & Home" summary="Atmosphere, lock screen, widgets and dock" customized={Boolean(theme.wallpaper || theme.wallpapers?.length || theme.lockScreenWallpaper || theme.homeWidgets || appSettings.dockAppIds)} colors={colors}>
              {deskOn && <DeskTaskbarCard dockAppIds={appSettings.dockAppIds} onChange={(dockAppIds) => onSettingsChange({ dockAppIds })} />}
              {/* Wallpaper */}
              <section hidden={!!deskOn} className={cn("space-y-4 p-4 rounded-2xl border backdrop-blur-md", colors.panelBg, colors.panelBorder)}>
                <div className="flex items-center justify-between">
                  <h3 className={cn("micro-label", colors.accentText)}>
                    Atmosphere
                  </h3>
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "text-[10px] font-bold uppercase tracking-widest",
                        colors.textMuted,
                      )}
                    >
                      Slideshow
                    </span>
                    <Toggle
                      on={!!theme.slideshowEnabled}
                      onClick={() =>
                        onThemeChange({
                          slideshowEnabled: !theme.slideshowEnabled,
                        })
                      }
                      colors={colors}
                      ariaLabel="Toggle slideshow"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-6">
                  {!theme.slideshowEnabled ? (
                    <div className="flex gap-6 items-center">
                      <div
                        className={cn(
                          "w-24 h-32 shrink-0 rounded-[24px] border-2 border-dashed flex items-center justify-center overflow-hidden relative group transition-all duration-500",
                          colors.panelBg,
                          colors.panelBorder,
                          "hover:border-opacity-50",
                        )}
                      >
                        <label className="absolute inset-0 cursor-pointer z-10">
                          <input
                            type="file"
                            onChange={(e) => handleImageUpload(e, "single")}
                            className="hidden"
                            accept="image/*"
                          />
                        </label>
                        {theme.wallpaper ? (
                          <>
                            <img
                              src={theme.wallpaper}
                              className="w-full h-full object-cover opacity-60"
                              alt="Wallpaper"
                            />
                            <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity">
                              <Upload size={24} className="text-white" />
                            </div>
                          </>
                        ) : (
                          <ImageIcon
                            size={28}
                            className={colors.textMuted}
                            strokeWidth={1.5}
                          />
                        )}
                      </div>
                      <div className="flex-1 space-y-3">
                        <p
                          className={cn(
                            "text-xs leading-relaxed font-medium text-left",
                            colors.textMuted,
                          )}
                        >
                          Home Screen Background
                        </p>
                        {theme.wallpaper && (
                          <button
                            onClick={() =>
                              onThemeChange({ wallpaper: undefined })
                            }
                            className="text-[10px] font-bold uppercase tracking-widest transition-colors opacity-80 hover:opacity-100"
                            style={{ color: colors.accent }}
                          >
                            Reset Home Screen
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p
                        className={cn(
                          "text-xs leading-relaxed font-medium text-center",
                          colors.textMuted,
                        )}
                      >
                        Home Screen Slideshow (up to 10 images)
                      </p>
                      <div className="grid grid-cols-4 gap-3 pb-2">
                        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((index) => {
                          const wp = theme.wallpapers?.[index];
                          return (
                            <div
                              key={index}
                              className={cn(
                                "w-full h-28 rounded-[16px] border-2 border-dashed flex items-center justify-center overflow-hidden relative group transition-all duration-500",
                                colors.panelBg,
                                colors.panelBorder,
                                "hover:border-opacity-50",
                                index === 8 ? "col-start-2" : "",
                                index === 9 ? "col-start-3" : "",
                              )}
                            >
                              <label className="absolute inset-0 cursor-pointer z-10">
                                <input
                                  type="file"
                                  onChange={(e) => handleImageUpload(e, index)}
                                  className="hidden"
                                  accept="image/*"
                                />
                              </label>
                              {wp ? (
                                <>
                                  <img
                                    src={wp}
                                    className="w-full h-full object-cover opacity-60"
                                    alt={`Wallpaper ${index + 1}`}
                                  />
                                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity gap-2">
                                    <Upload size={16} className="text-white" />
                                    <button
                                      onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        removeSlideshowImage(index);
                                      }}
                                      className={cn(
                                        "bytelight-on-accent p-1 rounded-full relative z-20 hover:scale-110 transition-transform",
                                      )}
                                      style={{ backgroundColor: colors.accent }}
                                    >
                                      <X size={12} />
                                    </button>
                                  </div>
                                </>
                              ) : (
                                <ImageIcon
                                  size={20}
                                  className={colors.textMuted}
                                  strokeWidth={1.5}
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </section>

              {/* Lock screen retired 2026-12-06 (her call). Backup: /root/backups/lockscreen-retire-20261206. */}

              {/* Home widgets retired 2026-12-06: Home is one authored page now (VirelleHome). */}

              {/* Dock apps */}
              <section hidden={!!deskOn} className={cn("space-y-3 p-4 rounded-2xl border backdrop-blur-md", colors.panelBg, colors.panelBorder)}>
                <h3 className={cn("micro-label", colors.accentText)}>
                  Home dock
                </h3>
                <p className={cn("text-[10px] leading-relaxed", colors.textMuted)}>
                  Up to 4 apps. The App Drawer launcher is always last.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {[...APPS].filter((a) => a.id !== 'settings').sort((a, b) => a.name.localeCompare(b.name)).map((app) => {
                    const current = migrateAppIds(appSettings.dockAppIds ?? APPS.filter((x) => x.dock).map((x) => x.id));
                    const isOn = current.includes(app.id);
                    const atCap = !isOn && current.length >= 4;
                    return (
                      <button
                        key={`dock-${app.id}`}
                        onClick={() => {
                          if (atCap) return;
                          const next = isOn
                            ? current.filter((id) => id !== app.id)
                            : [...current, app.id];
                          onSettingsChange({ dockAppIds: next });
                        }}
                        disabled={atCap}
                        className={cn(
                          'flex items-center gap-2 px-3 py-2 rounded-xl border text-xs text-left disabled:opacity-40',
                          colors.panelBorder,
                          colors.textMain,
                        )}
                        style={isOn ? { background: colors.accent, color: 'var(--bytelight-on-accent)', borderColor: colors.accent } : undefined}
                      >
                        <app.icon size={14} />
                        <span className="flex-1 truncate">{app.name}</span>
                      </button>
                    );
                  })}
                </div>

              </section>
              </SettingsGroup>

              {/* Apply Settings stays outside every collapsed group. (The control panel keeps Apply at the top.) */}
              <section className={cn("space-y-3 p-4 rounded-2xl border backdrop-blur-md", colors.panelBg, colors.panelBorder, deskOn && "hidden")}>
                <div className="flex flex-col items-center gap-3">
                  <button
                    onClick={onApply ?? onClose}
                    className="w-full py-3 rounded-2xl font-bold text-sm transition-all duration-500 hover:scale-[1.02] active:scale-[0.98]"
                    style={{
                      backgroundColor: colors.accent,
                      color: 'var(--bytelight-on-accent)',
                    }}
                  >
                    Apply Settings
                  </button>
                  <div
                    className={cn(
                      "text-[10px] font-mono tracking-widest uppercase opacity-40",
                      colors.textMuted,
                    )}
                  >
                    Virelle v3.2.5
                  </div>
                </div>
              </section>
            </>
          )}



          {activeTab === "profiles" && (deskOn ? (
            <ProfilesPanel themeConfig={activeTheme} themeMode={theme.mode} onDirty={setBadgesDirty} leaving={badgesLeave} onLeaveDone={() => setBadgesLeave(null)} />
          ) : (
            <ProfilesPanel themeConfig={activeTheme} themeMode={theme.mode} />
          ))}

          {activeTab === "data" && (
            <div className={deskOn ? "dk-data" : "contents"} data-desk={deskOn ? "" : undefined}>
              <div className="contents">
              {/* Backend & Worker URLs */}
              {Capacitor.isNativePlatform() ? (
              <section className={deskOn ? "dk-win dk-bwin dk-oldform dk-data-native" : cn("space-y-4 p-4 rounded-2xl border backdrop-blur-md", colors.panelBg, colors.panelBorder)}>
                <h3 className={cn("micro-label", colors.accentText)}>
                  Notifications
                </h3>
                <div className="flex items-center justify-between">
                    <div className="text-left">
                      <span
                        className={cn(
                          "block text-sm font-medium",
                          colors.textMain,
                        )}
                      >
                        Push Notifications
                      </span>
                      <span className={cn("text-xs", colors.textMuted)}>
                        {Capacitor.isNativePlatform() || webPushSupported()
                          ? "Get a notification when they write and the app is closed"
                          : "This browser has no web push"}
                      </span>
                    </div>
                    <Toggle
                      on={!!appSettings.pushNotificationsEnabled}
                      onClick={handlePushToggle}
                      colors={colors}
                      ariaLabel="Toggle push notifications"
                    />
                </div>
                {appSettings.pushNotificationsEnabled && (
                  <button
                    onClick={sendPushTest}
                    disabled={pushTestState === "sending"}
                    className={cn("rounded-lg border px-3 py-1.5 text-xs font-medium disabled:opacity-60", colors.panelBorder, colors.textMain)}
                  >
                    {pushTestState === "sending" ? "Sending…" : pushTestState === "sent" ? "Push service accepted — receipt unconfirmed" : "Send a test notification"}
                  </button>
                )}
                {pushError && (
                  <p className="text-xs" style={{ color: resolvedAccent }}>{pushError}</p>
                )}
              </section>
              ) : <PushNotificationsPanel colors={colors} appSettings={appSettings} onSettingsChange={onSettingsChange} />}

              {/* Web UI Password — moved from Agent → Models since it's a
                  security setting, not an agent setting. Saves to YAML via
                  the same PUT /api/preferences endpoint PreferencesApp used. */}
              <WebUiPassword themeConfig={activeTheme} themeMode={theme.mode} />

              {/* Setup Sync — explicit send/bring of the whole device setup,
                  extras included. The passive sync covers the big three;
                  this is the deliberate lane for new browsers and the APK. */}
              <SetupSync themeConfig={activeTheme} themeMode={theme.mode} />

              {/* Android shell updates. The version/download routes shipped
                  with the shell and nothing ever called them, so installing a
                  new build meant typing the URL by hand. Stays silent unless
                  the native layer actually moved. */}
              <AppUpdate themeConfig={activeTheme} themeMode={theme.mode} />
              </div>
            </div>
          )}
        </div>
      </div>
      </DeskSettingsContext.Provider>
    </SettingsShell>
  );
};
