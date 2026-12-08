// The Desktop look, house-wide (2026-12-06). Every screen already paints from
// one theme, so when the look is on the house RENDERS with a theme made from
// her palette: paper for every panel, ink for every word and outline, her
// dealt colors for her bubbles. This is render-only. Her saved theme is never
// rewritten, so switching the look off brings her old one straight back.
// Pure: tested in desktop-theme.test.ts.
import type { AppTheme } from '../types';
import type { AppearanceBubble, AppearanceText, ThemeAppearance } from '@bytelight/shared';
import { dealDesktop, desktopLine, readableOn } from './desktop-look';

function blend(a: string, b: string, t: number): string {
  const ch = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16);
  return '#' + [1, 3, 5].map((i) => Math.round(ch(a, i) * (1 - t) + ch(b, i) * t).toString(16).padStart(2, '0')).join('');
}

/** Fonts and sizes are hers to keep; colors belong to the look. */
function fontOnly(text?: AppearanceText): AppearanceText | undefined {
  if (!text) return undefined;
  const { color: _color, opacity: _opacity, ...rest } = text;
  return Object.keys(rest).length ? rest : undefined;
}
/** A bubble keeps how it is laid out and its avatar, never its old paint. */
function layoutOnly(bubble?: AppearanceBubble): AppearanceBubble | undefined {
  if (!bubble) return undefined;
  const out: AppearanceBubble = {};
  if (bubble.layout) out.layout = bubble.layout;
  if (bubble.avatar) { const { ringColor: _ring, ...avatar } = bubble.avatar; if (Object.keys(avatar).length) out.avatar = avatar; }
  const text = fontOnly(bubble.text);
  if (text) out.text = text;
  return Object.keys(out).length ? out : undefined;
}
function compact<T extends object>(value: T): T | undefined {
  const entries = Object.entries(value).filter(([, v]) => v !== undefined);
  return entries.length ? (Object.fromEntries(entries) as T) : undefined;
}

export function desktopAppearance(appearance?: ThemeAppearance): ThemeAppearance | undefined {
  if (!appearance) return undefined;
  // Sizes in this look come from its own Title size and Text size (desktopLook.titleScale /
  // textScale); a fixed pixel size here only reached a few elements and stretched line spacing.
  const face = (text?: AppearanceText) => { const kept = fontOnly(text); if (!kept) return undefined; const { size: _size, lineHeight: _lh, ...rest } = kept; return Object.keys(rest).length ? rest : undefined; };
  const typography = appearance.typography && compact({
    title: face(appearance.typography.title), heading: face(appearance.typography.heading),
    body: face(appearance.typography.body), mono: fontOnly(appearance.typography.mono),
  });
  const companions = appearance.chat?.companions && compact(Object.fromEntries(
    Object.entries(appearance.chat.companions).map(([slug, bubble]) => [slug, layoutOnly(bubble)]),
  ) as Record<string, AppearanceBubble>);
  const chat = appearance.chat && compact({ defaults: layoutOnly(appearance.chat.defaults), user: layoutOnly(appearance.chat.user), companions });
  return { version: 1, ...(typography ? { typography } : {}), ...(chat ? { chat } : {}), ...(appearance.motion ? { motion: appearance.motion } : {}) };
}

/** The Desktop look is the house's look now (her call, 2026-12-06): there is no
 *  off switch. Whatever theme arrives (a saved look from before, a reset, an old
 *  device) is given the look, keeping its palette if it has one. Returns the same
 *  object when the look is already on, so nothing re-saves for no reason. */
export function permanentDesktop(theme: AppTheme): AppTheme {
  if (theme.desktopLook?.on) return theme;
  return { ...theme, desktopLook: { ...theme.desktopLook, on: true } };
}

/** The theme the house renders with. Returns the same object when the look is off. */
export function desktopRenderTheme(theme: AppTheme): AppTheme {
  const look = theme.desktopLook;
  if (!look?.on) return theme;
  const d = dealDesktop(look);
  const colors: Record<string, string> = {
    pageBg: d.paper,
    panelBg: d.paper,
    panelBorder: d.ink,
    textMain: d.ink,
    textMuted: blend(d.ink, d.paper, 0.3),
    userBubbleBg: d.button,
    userBubbleText: readableOn(d.button, d.ink, d.paper),
    compBubbleBg: d.paper,
    compBubbleText: d.ink,
    accent: d.ink,
    accentText: d.ink,
    noteText: d.ink,
  };
  return {
    ...theme,
    // Night mode is a dark page, so the few places that still ask "light or dark?" answer correctly.
    mode: look.night ? 'dark' : 'light',
    id: 'custom',
    customColors: { light: colors, dark: colors },
    skin: 'none',
    fx: theme.fx?.motion !== undefined ? { motion: theme.fx.motion } : undefined,
    accentOverride: null,
    accentPalette: null,
    textOverride: null,
    // Solid paper with an ink edge instead of tinted, blurred glass.
    glass: { tint: d.paper, opacity: 100, blur: 0, borderColor: d.ink, borderWidth: Math.min(3, desktopLine(look)), borderStyle: 'solid', glow: 0, ink: 'theme', bubbleFrost: 'plain', mode: 'colour' },
    appearance: desktopAppearance(theme.appearance),
    wallpaper: undefined,
    wallpapers: undefined,
    slideshowEnabled: false,
    movingWallpaper: false,
    movingPoster: undefined,
  };
}
