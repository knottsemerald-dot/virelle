// The Desktop look (2026-12-06): Home drawn as little retro
// windows on grid paper. She picks a palette; the house deals those colors
// out to every spot that needs one, and Shuffle deals the same colors to
// different spots. Ink (outlines and lettering) and paper (the inside of a
// window) are chosen once and never shuffle, so the page stays readable.
// Pure: tested in desktop-look.test.ts.

export interface DesktopLook {
  on?: boolean;
  palette?: string[];
  /** A permutation of palette indexes: which color is dealt first, second… */
  order?: number[];
  ink?: string;
  paper?: string;
  /** Outline thickness in px (1–6). */
  line?: number;
  /** How far the hard shadow drops, in px (0–12). */
  shadow?: number;
  /** Grid paper square size in px (16–64); 0 hides the grid lines. */
  grid?: number;
  /** Colors she locked to a job. Shuffle never moves these. */
  pins?: Partial<Record<DeskJob, string>>;
  /** Night mode: the same windows on midnight paper with pale ink. */
  night?: boolean;
  /** Corner roundness of a window in px (0–26), before her roundness slider scales it. */
  corners?: number;
  /** Which side the hard shadow falls on. */
  shadowSide?: DeskShadowSide;
  /** The three little buttons on a title bar. */
  dots?: DeskDots;
  /** What is drawn on the paper inside a window. */
  texture?: DeskTexture;
  /** See-through windows: how much of the desk shows through, and on which windows. */
  glass?: DeskGlass;
  /** A picture laid over the title bars. */
  barOverlay?: DeskOverlay;
  /** A picture laid over the window outlines. */
  borderOverlay?: DeskOverlay;
  /** Text size across the house, in percent (80–140). */
  textScale?: number;
  /** Title size (window names, headings, buttons in the title font), in percent (80–160). */
  titleScale?: number;
  /** The message files: strip colors, her message color, when strips show, crooked popups. */
  chat?: DeskChat;
  /** Her own color for the grid lines on the desk. Unset = pale paper lines. */
  gridColor?: string;
  /** A picture behind the messages in the Messages window. */
  chatBg?: DeskChatBg;
  /** A picture inside every window (or dealt around them), behind what the window holds. */
  winBg?: DeskOverlay;
  /** The desk itself, behind every window: its pattern, whether its color fades, or her own picture. */
  desk?: DeskPaper;
  /** App stickers and the taskbar: one color or the dealt rainbow, square or round, names and clock. */
  icons?: DeskIcons;
  /** Small delights: a star on every title bar, how a pressed button moves, quest fireworks. */
  sparkle?: DeskSparkle;
}
export type DeskBgFit = 'fill' | 'tile';
export interface DeskChatBg {
  /** One picture from her library, by asset id. */
  id?: string;
  /** One picture covering the window, or repeated as a pattern. */
  fit?: DeskBgFit;
  /** Pattern tile width in px (24-240). */
  size?: number;
  /** How much paper is washed over the picture so messages stay easy to read, in percent (0-80). */
  soften?: number;
}
export interface DeskGlass {
  /** How see-through, in percent (0 = solid paper, up to 70). */
  amount?: number;
  /** Only some windows are glass; the rest stay solid. */
  mix?: boolean;
  /** Which windows the mix lands on. Shuffle changes it. */
  seed?: number;
}
export interface DeskOverlay {
  /** Up to three pictures from her library, by asset id. */
  ids?: string[];
  /** Deal the pictures around the windows instead of one on all of them. */
  mix?: boolean;
  seed?: number;
  /** How strongly the picture shows, in percent (10–100). Title bars only. */
  strength?: number;
  /** The picture repeats as a pattern; this is the width of one tile in px (16–160). */
  size?: number;
  /** Window pictures only: repeated as a pattern (default) or one picture covering the window. */
  fit?: DeskBgFit;
  /** Window pictures in mix: how many windows on a page wear one (1 or 2). */
  count?: number;
}
export const DESK_OVERLAY_MAX = 3;
const ASSET_ID = /^[A-Za-z0-9_-]{1,80}$/;
export const desktopGlass = (look?: DesktopLook | null) => clampNum(look?.glass?.amount, 0, 70, 0);
export const overlayIds = (o?: DeskOverlay | null): string[] => (Array.isArray(o?.ids) ? o!.ids!.filter((id) => typeof id === 'string' && ASSET_ID.test(id)).slice(0, DESK_OVERLAY_MAX) : []);
export const chatBgId = (look?: DesktopLook | null) => (typeof look?.chatBg?.id === 'string' && look.chatBg.id ? look.chatBg.id : null);
export const chatBgFit = (look?: DesktopLook | null): DeskBgFit => (look?.chatBg?.fit === 'tile' ? 'tile' : 'fill');
export const chatBgTile = (look?: DesktopLook | null) => clampNum(look?.chatBg?.size, 24, 240, 96);
export const chatBgSoften = (look?: DesktopLook | null) => clampNum(look?.chatBg?.soften, 0, 80, 20);
/** Window pictures can tile much larger than the bar and border overlays (16-600px). */
export const winBgTile = (look?: DesktopLook | null) => clampNum(look?.winBg?.size, 16, 600, 48);
/** In mix, a window picture lands on one window per page, or two. */
export const winBgCount = (look?: DesktopLook | null): 1 | 2 => (look?.winBg?.count === 2 ? 2 : 1);
/** Which window(s) the mix lands on: 0-2, or null when the picture is on every window. */
export const winBgMix = (look?: DesktopLook | null): 0 | 1 | 2 | null => (look?.winBg?.mix && overlayIds(look.winBg).length ? (seedOf(look.winBg.seed) as 0 | 1 | 2) : null);
export const winBgFit = (look?: DesktopLook | null): DeskBgFit => (look?.winBg?.fit === 'fill' ? 'fill' : 'tile');
/** How strongly a window picture shows through the paper, in percent (10-100). */
export const winBgStrength = (look?: DesktopLook | null) => clampNum(look?.winBg?.strength, 10, 100, 35);
export const overlayTile = (o?: DeskOverlay | null) => clampNum(o?.size, 16, 160, 48);
export const overlayStrength = (o?: DeskOverlay | null) => clampNum(o?.strength, 10, 100, 55);
const seedOf = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.abs(Math.round(v)) % 3 : 0);
/** Which windows are glass: 'all', one of three mixes, or null for solid. */
export function glassMode(look?: DesktopLook | null): 'all' | 'mix0' | 'mix1' | 'mix2' | null {
  if (desktopGlass(look) === 0) return null;
  return look?.glass?.mix ? (`mix${seedOf(look.glass.seed)}` as 'mix0' | 'mix1' | 'mix2') : 'all';
}
/** The picture each of the three window groups wears (null = none). One on all, or dealt around. */
export function overlaySlots(o?: DeskOverlay | null): Array<string | null> {
  const ids = overlayIds(o);
  if (!ids.length) return [null, null, null];
  if (!o?.mix) return [ids[0], ids[0], ids[0]];
  const base = ids.length === 1 ? [ids[0], null, ids[0]] : ids.length === 2 ? [ids[0], ids[1], null] : ids;
  const turn = seedOf(o.seed);
  return [0, 1, 2].map((i) => base[(i + turn) % 3]);
}
/** A different seed than the one in use, so Shuffle always changes something. */
export const nextSeed = (seed?: number, random: () => number = Math.random) => (seedOf(seed) + 1 + Math.floor(random() * 2)) % 3;

/** Whose title strip: a companion by roster position ('0'–'3'), or hers. */
export type DeskStripKey = '0' | '1' | '2' | '3' | 'user';
export const DESK_STRIP_KEYS: DeskStripKey[] = ['0', '1', '2', '3', 'user'];
export type DeskFill = 'color' | 'paper';
export type DeskRun = 'every' | 'first';
export interface DeskChat {
  /** An exact strip color per speaker. Unset = the dealt color. */
  strips?: Partial<Record<DeskStripKey, string>>;
  /** Her own messages: filled with the button color, or plain paper. */
  fill?: DeskFill;
  /** A title strip on every message, or only the first of a run. */
  run?: DeskRun;
  /** Popups sit straight instead of a little crooked. */
  straight?: boolean;
}
export type DeskShadowSide = 'right' | 'left' | 'none';
export type DeskDots = 'round' | 'square' | 'hide';
export type DeskTexture = 'plain' | 'dots' | 'lines';
export const DESKTOP_DEFAULT_CORNERS = 14;
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);
export const desktopCorners = (look?: DesktopLook | null) => clampNum(look?.corners, 0, 26, DESKTOP_DEFAULT_CORNERS);
export const desktopShadowSide = (look?: DesktopLook | null) => oneOf<DeskShadowSide>(look?.shadowSide, ['right', 'left', 'none'], 'right');
export const desktopDots = (look?: DesktopLook | null) => oneOf<DeskDots>(look?.dots, ['round', 'square', 'hide'], 'round');
export const desktopTexture = (look?: DesktopLook | null) => oneOf<DeskTexture>(look?.texture, ['plain', 'dots', 'lines'], 'plain');
export const desktopFill = (look?: DesktopLook | null) => oneOf<DeskFill>(look?.chat?.fill, ['color', 'paper'], 'color');
export const desktopRun = (look?: DesktopLook | null) => oneOf<DeskRun>(look?.chat?.run, ['every', 'first'], 'every');
export const desktopStraight = (look?: DesktopLook | null) => look?.chat?.straight === true;

/** The spots that can be given an exact color and locked. */
export type DeskJob = 'button' | 'highlight' | 'gridTop' | 'gridBottom';
export const DESK_JOBS: DeskJob[] = ['button', 'highlight', 'gridTop', 'gridBottom'];
export const DESKTOP_NIGHT_INK = '#f1e9ff';
export const DESKTOP_NIGHT_PAPER = '#241b3a';

export const DESKTOP_MIN_COLORS = 2;
export const DESKTOP_MAX_COLORS = 10;
export const DESKTOP_DEFAULT_PALETTE = ['#f7b6d2', '#a9b8f5', '#cdb8f2', '#bfe3c6', '#ffe9a3', '#ffcfb0'];
export const DESKTOP_DEFAULT_INK = '#3b2a55';
export const DESKTOP_DEFAULT_PAPER = '#fffaf3';

export const DESKTOP_DEFAULT_LINE = 3;
export const DESKTOP_DEFAULT_SHADOW = 5;
export const DESKTOP_DEFAULT_GRID = 34;
const clampNum = (v: unknown, min: number, max: number, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback);
export const desktopLine = (look?: DesktopLook | null) => clampNum(look?.line, 1, 6, DESKTOP_DEFAULT_LINE);
export const desktopShadow = (look?: DesktopLook | null) => clampNum(look?.shadow, 0, 12, DESKTOP_DEFAULT_SHADOW);
export const desktopTextScale = (look?: DesktopLook | null) => clampNum(look?.textScale, 80, 140, 100);
export const desktopTitleScale = (look?: DesktopLook | null) => clampNum(look?.titleScale, 80, 160, 100);
export const desktopGrid = (look?: DesktopLook | null) => (look?.grid === 0 ? 0 : clampNum(look?.grid, 16, 64, DESKTOP_DEFAULT_GRID));

/** How many window title bars get their own dealt color before repeating. */
export const DESKTOP_BAR_SLOTS = 8;

const HEX = /^#[0-9a-f]{6}$/i;
const isHex = (v: unknown): v is string => typeof v === 'string' && HEX.test(v);

export function desktopPalette(look?: DesktopLook | null): string[] {
  const p = (look?.palette ?? []).filter(isHex).slice(0, DESKTOP_MAX_COLORS);
  return p.length >= DESKTOP_MIN_COLORS ? p : DESKTOP_DEFAULT_PALETTE;
}

/** The saved order if it is a real permutation of this palette, else 0,1,2… */
export function desktopOrder(look?: DesktopLook | null): number[] {
  const n = desktopPalette(look).length;
  const o = look?.order;
  const ok = Array.isArray(o) && o.length === n && new Set(o).size === n && o.every((i) => Number.isInteger(i) && i >= 0 && i < n);
  return ok ? o! : Array.from({ length: n }, (_, i) => i);
}

/** A new deal of the same colors, never the one already on the table. */
export function shuffleOrder(current: number[], random: () => number = Math.random): number[] {
  if (current.length < 2) return current.slice();
  for (let attempt = 0; attempt < 12; attempt++) {
    const next = current.slice();
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    if (next.some((v, i) => v !== current[i])) return next;
  }
  // A stubborn random source: rotating by one is always a different deal.
  return [...current.slice(1), current[0]];
}

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
/** Lettering for a colored spot: ink, unless paper reads better on it. */
export function readableOn(bg: string, ink: string, paper: string): string {
  return contrast(bg, ink) >= contrast(bg, paper) ? ink : paper;
}

/** `amount` of b mixed into a (0 = all a, 1 = all b). */
export function mixHex(a: string, b: string, amount: number): string {
  const ch = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16);
  return '#' + [1, 3, 5].map((i) => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * amount).toString(16).padStart(2, '0')).join('');
}

export interface DesktopDeal {
  ink: string;
  paper: string;
  /** The brightest surface: fields, menu rows, chips. White by day, a lifted midnight by night. */
  white: string;
  gridTop: string;
  gridBottom: string;
  button: string;
  highlight: string;
  bars: string[];
}

export function dealDesktop(look?: DesktopLook | null): DesktopDeal {
  const palette = desktopPalette(look);
  const dealt = desktopOrder(look).map((i) => palette[i]);
  const at = (i: number) => dealt[i % dealt.length];
  const pin = (job: DeskJob, dealtColor: string) => (isHex(look?.pins?.[job]) ? look!.pins![job]! : dealtColor);
  const night = look?.night === true;
  const ink = night ? DESKTOP_NIGHT_INK : isHex(look?.ink) ? look!.ink! : DESKTOP_DEFAULT_INK;
  const paper = night ? DESKTOP_NIGHT_PAPER : isHex(look?.paper) ? look!.paper! : DESKTOP_DEFAULT_PAPER;
  return {
    ink,
    paper,
    white: night ? mixHex(paper, ink, 0.1) : '#ffffff',
    gridTop: pin('gridTop', at(0)),
    gridBottom: pin('gridBottom', at(1)),
    button: pin('button', at(2)),
    highlight: pin('highlight', at(3)),
    bars: Array.from({ length: DESKTOP_BAR_SLOTS }, (_, i) => at(i + 1)),
  };
}

function textureImage(texture: DeskTexture, ink: string): string {
  const faint = `color-mix(in srgb, ${ink} 14%, transparent)`;
  if (texture === 'dots') return `radial-gradient(${faint} 1.2px, transparent 1.5px)`;
  if (texture === 'lines') return `linear-gradient(transparent 24px, ${faint} 24px, ${faint} 26px)`;
  return 'none';
}

/** The deal as CSS variables for the page. */
export function desktopVars(look?: DesktopLook | null): Record<string, string> {
  const d = dealDesktop(look);
  const vars: Record<string, string> = {
    '--dk-ink': d.ink,
    '--dk-paper': d.paper,
    '--dk-white': d.white,
    '--dk-grid-top': d.gridTop,
    '--dk-grid-bottom': d.gridBottom,
    '--dk-button': d.button,
    '--dk-on-button': readableOn(d.button, d.ink, d.paper),
    '--dk-highlight': d.highlight,
    '--dk-on-highlight': readableOn(d.highlight, d.ink, d.paper),
    '--dk-ts': String(desktopTextScale(look) / 100),
    '--dk-hs': String(desktopTitleScale(look) / 100),
    '--dk-line': `${desktopLine(look)}px`,
    '--dk-shadow': `${desktopShadowSide(look) === 'none' ? 0 : desktopShadow(look)}px`,
    '--dk-sx': desktopShadowSide(look) === 'left' ? '-1' : '1',
    '--dk-corner': `${desktopCorners(look)}px`,
    '--dk-tex': textureImage(desktopTexture(look), d.ink),
    '--dk-tex-size': desktopTexture(look) === 'lines' ? '100% 26px' : '16px 16px',
    '--dk-grid': `${desktopGrid(look) || DESKTOP_DEFAULT_GRID}px`,
    '--dk-grid-line': desktopGrid(look) === 0 ? 'transparent' : isHex(look?.gridColor) ? look!.gridColor! : `color-mix(in srgb, ${d.paper} 70%, transparent)`,
  };
  d.bars.forEach((c, i) => {
    vars[`--dk-bar-${i}`] = c;
    vars[`--dk-on-bar-${i}`] = readableOn(c, d.ink, d.paper);
  });
  const glass = desktopGlass(look);
  vars['--dk-glass-bg'] = glass ? `color-mix(in srgb, ${d.paper} ${100 - glass}%, transparent)` : '';
  const url = (id: string | null) => (id ? `url("/api/theme-assets/${encodeURIComponent(id)}/file")` : 'none');
  overlaySlots(look?.barOverlay).forEach((id, i) => { vars[`--dk-bar-ov-${i}`] = url(id); });
  overlaySlots(look?.borderOverlay).forEach((id, i) => { vars[`--dk-bd-ov-${i}`] = url(id); });
  // Window pictures: one per window group, a wash of paper over each, and a see-through
  // 'white' for the rows inside so the picture is not hidden behind solid strips.
  const wash = 100 - winBgStrength(look);
  // All: the first picture in every window. Mix: slot 0 goes on one window and slot 1 on a
  // second (her rule: a picture on one or two windows, never a bunch), so both must be filled.
  const winIds = overlayIds(look?.winBg);
  const winSlots: Array<string | null> = !winIds.length ? [null, null, null]
    : look?.winBg?.mix ? [winIds[0], winIds[1] ?? winIds[0], winIds[2] ?? winIds[0]]
      : [winIds[0], winIds[0], winIds[0]];
  winSlots.forEach((id, i) => {
    vars[`--dk-wb-${i}`] = url(id);
    vars[`--dk-wv-${i}`] = id ? `color-mix(in srgb, ${d.white} ${Math.round(wash * 0.6)}%, transparent)` : d.white;
    vars[`--dk-ww-${i}`] = id ? `color-mix(in srgb, ${d.paper} ${wash}%, transparent)` : 'transparent';
  });
  vars['--dk-wb-size'] = `${winBgTile(look)}px`;
  vars['--dk-desk-bg'] = deskBackground(look);
  const one = iconOneColor(look);
  vars['--dk-icon-one'] = one ?? '';
  vars['--dk-on-icon-one'] = one ? readableOn(one, d.ink, d.paper) : '';
  vars['--dk-chat-bg'] = url(chatBgId(look));
  vars['--dk-chat-bg-size'] = `${chatBgTile(look)}px`;
  vars['--dk-chat-bg-wash'] = `color-mix(in srgb, ${d.paper} ${chatBgSoften(look)}%, transparent)`;
  vars['--dk-bar-ov-a'] = String(overlayStrength(look?.barOverlay) / 100);
  vars['--dk-bar-ov-size'] = `${overlayTile(look?.barOverlay)}px`;
  vars['--dk-bd-ov-size'] = `${overlayTile(look?.borderOverlay)}px`;
  // A strip she chose by hand. Empty = not set, so the stylesheet falls back to the deal.
  for (const key of DESK_STRIP_KEYS) {
    const c = look?.chat?.strips?.[key];
    vars[`--dk-strip-${key}`] = isHex(c) ? c : '';
    vars[`--dk-on-strip-${key}`] = isHex(c) ? readableOn(c, d.ink, d.paper) : '';
  }
  return vars;
}

/** The strip color a speaker wears right now: her pick, or the dealt one. */
export function stripColor(look: DesktopLook | null | undefined, key: DeskStripKey): string {
  const picked = look?.chat?.strips?.[key];
  if (isHex(picked)) return picked;
  const d = dealDesktop(look);
  return key === 'user' ? d.highlight : d.bars[Number(key) + 1];
}

/** Give a speaker's strip an exact color, or hand it back to the deal with null. */
export function withStrip(look: DesktopLook | undefined, key: DeskStripKey, color: string | null): DesktopLook {
  const strips = { ...look?.chat?.strips };
  if (color === null) delete strips[key];
  else if (isHex(color)) strips[key] = color;
  else return { ...look };
  return { ...look, chat: { ...look?.chat, strips: Object.keys(strips).length ? strips : undefined } };
}

/** Add or drop a color; the order resets only as much as it has to. */
export function withPalette(look: DesktopLook | undefined, palette: string[]): DesktopLook {
  const next = palette.filter(isHex).slice(0, DESKTOP_MAX_COLORS);
  const sameLength = next.length === desktopPalette(look).length;
  return { ...look, palette: next, order: sameLength ? desktopOrder(look) : undefined };
}

/** Lock a job to an exact color. */
export function withPin(look: DesktopLook | undefined, job: DeskJob, color: string): DesktopLook {
  if (!isHex(color)) return { ...look };
  return { ...look, pins: { ...look?.pins, [job]: color } };
}

/** Lock a job to the color it is wearing right now, or let it go back to the deal. */
export function togglePin(look: DesktopLook | undefined, job: DeskJob): DesktopLook {
  const pins = { ...look?.pins };
  if (isHex(pins[job])) delete pins[job];
  else pins[job] = dealDesktop(look)[job];
  return { ...look, pins: Object.keys(pins).length ? pins : undefined };
}

export const isPinned = (look: DesktopLook | undefined | null, job: DeskJob) => isHex(look?.pins?.[job]);

// ── The desk (desk.cfg): what is drawn behind every window ───────────────────
export type DeskPattern = 'grid' | 'dots' | 'stripes' | 'checkers' | 'plain' | 'picture';
export const DESK_PATTERNS: DeskPattern[] = ['grid', 'dots', 'stripes', 'checkers', 'plain', 'picture'];
export interface DeskPaper {
  pattern?: DeskPattern;
  /** false = one flat color; anything else = the two dealt desk colors fading top to bottom. */
  fade?: boolean;
  /** Her own picture (a theme-asset id), shown when the pattern is 'picture'. */
  picture?: string;
  fit?: DeskBgFit;
  /** Tile width in px when the picture repeats (24–400). */
  size?: number;
  /** How much paper is washed over the picture, in percent (0–80). */
  soften?: number;
}
/** The pattern she chose. An older look with the grid switched off reads as plain. */
export const desktopPattern = (look?: DesktopLook | null): DeskPattern => oneOf<DeskPattern>(look?.desk?.pattern, DESK_PATTERNS, look?.grid === 0 ? 'plain' : 'grid');
export const deskFade = (look?: DesktopLook | null) => look?.desk?.fade !== false;
export const deskPictureId = (look?: DesktopLook | null) => (typeof look?.desk?.picture === 'string' && ASSET_ID.test(look.desk.picture) ? look.desk.picture : null);
export const deskPictureFit = (look?: DesktopLook | null): DeskBgFit => (look?.desk?.fit === 'tile' ? 'tile' : 'fill');
export const deskPictureTile = (look?: DesktopLook | null) => clampNum(look?.desk?.size, 24, 400, 120);
export const deskPictureSoften = (look?: DesktopLook | null) => clampNum(look?.desk?.soften, 0, 80, 0);

/** One pattern as CSS background layers, drawn in `line` on squares of `size` px. Plain and picture draw none. */
export function patternLayers(pattern: DeskPattern, line: string, size: number): string[] {
  const s = Math.max(8, Math.round(size));
  if (pattern === 'grid') return [`linear-gradient(${line} 2px, transparent 2px) 0 0/${s}px ${s}px`, `linear-gradient(90deg, ${line} 2px, transparent 2px) 0 0/${s}px ${s}px`];
  if (pattern === 'dots') { const r = Math.max(2, Math.round(s / 10)); return [`radial-gradient(${line} ${r}px, transparent ${r + 0.5}px) 0 0/${s}px ${s}px`]; }
  if (pattern === 'stripes') { const w = Math.max(2, Math.round(s / 8)); return [`repeating-linear-gradient(45deg, ${line} 0 ${w}px, transparent ${w}px ${Math.round(s / 2)}px)`]; }
  if (pattern === 'checkers') return [`conic-gradient(${line} 25%, transparent 0 50%, ${line} 0 75%, transparent 0) 0 0/${s}px ${s}px`];
  return [];
}

/** The whole desk as one CSS `background` value: pattern or picture on top, her desk color underneath. */
/**
 * Hand-inked desk stars (2026-12-09): a wobbly six-point, a scratchy burst and a fat
 * twinkle, each still wobbling the way it was drawn. Each copy sits once in its own padded tile, and the
 * seven tiles repeat at different sizes, so the stars land scattered but evenly spread
 * instead of in rows. Drawn at four times the size, so they stay crisp when she makes them big.
 */
export const DESK_STAR_TILES = [
  { url: '/images/desk-stars/wobble-1.gif', w: 310, h: 280 },
  { url: '/images/desk-stars/wobble-2.gif', w: 430, h: 370 },
  { url: '/images/desk-stars/burst-1.gif', w: 350, h: 330 },
  { url: '/images/desk-stars/burst-2.gif', w: 470, h: 410 },
  { url: '/images/desk-stars/twinkle-1.gif', w: 270, h: 300 },
  { url: '/images/desk-stars/twinkle-2.gif', w: 390, h: 350 },
  { url: '/images/desk-stars/twinkle-3.gif', w: 230, h: 250 },
] as const;
/** Star size as a percent of how they were drawn (50-400, default 100). The tiles are drawn at 4x, so even the biggest stays crisp. */
export const sparkleDeskStarSize = (look?: DesktopLook | null) => clampNum(look?.sparkle?.deskSize, 50, 400, 100);
const deskStarLayers = (look?: DesktopLook | null) => {
  const k = sparkleDeskStarSize(look) / 100;
  return DESK_STAR_TILES.map((t) => `url("${t.url}") 0 0/${Math.round(t.w * k)}px ${Math.round(t.h * k)}px repeat`);
};

/**
 * (2026-12-10): the desk's designs (grid, dots, stripes, checkers, the desk stars)
 * fade away over the bottom 15% of the desk. A veil in the desk's own bottom color sits
 * over them, clear down to 85% and solid at the very bottom, so they melt into the
 * color underneath. Her own desk picture is a picture, not a design, and is left whole.
 */
export const DESK_FADE_FROM = 85;
export function deskDesignVeil(look?: DesktopLook | null): string {
  const d = dealDesktop(look);
  const floor = deskFade(look) ? d.gridBottom : d.gridTop;
  return `linear-gradient(180deg, transparent ${DESK_FADE_FROM}%, ${floor})`;
}

export function deskBackground(look?: DesktopLook | null): string {
  const under = deskBackgroundUnder(look);
  const stars = sparkleDeskStars(look) ? deskStarLayers(look) : [];
  const pattern = desktopPattern(look);
  // Plain desks have nothing to fade; a veil on a picture desk would fade her picture, so it skips those too.
  if (pattern === 'plain' || pattern === 'picture') return stars.length ? [...stars, under].join(', ') : under;
  return [...stars, deskDesignVeil(look), under].join(', ');
}

function deskBackgroundUnder(look?: DesktopLook | null): string {
  const d = dealDesktop(look);
  const base = deskFade(look) ? `linear-gradient(180deg, ${d.gridTop}, ${d.gridBottom})` : `linear-gradient(${d.gridTop}, ${d.gridTop})`;
  const pattern = desktopPattern(look);
  if (pattern === 'picture') {
    const id = deskPictureId(look);
    if (!id) return base;
    const file = `url("/api/theme-assets/${encodeURIComponent(id)}/file")`;
    const soften = deskPictureSoften(look);
    const wash = `color-mix(in srgb, ${d.paper} ${soften}%, transparent)`;
    const layers = soften ? [`linear-gradient(${wash}, ${wash})`] : [];
    layers.push(deskPictureFit(look) === 'tile' ? `${file} 0 0/${deskPictureTile(look)}px auto repeat` : `${file} center/cover no-repeat`);
    return [...layers, base].join(', ');
  }
  const line = isHex(look?.gridColor) ? look!.gridColor! : `color-mix(in srgb, ${d.paper} 70%, transparent)`;
  return [...patternLayers(pattern, line, desktopGrid(look) || DESKTOP_DEFAULT_GRID), base].join(', ');
}

// ── App stickers and the taskbar (icons.cfg) ─────────────────────────────────
export type DeskIconColors = 'rainbow' | 'one';
export type DeskIconShape = 'square' | 'round';
export interface DeskIcons {
  colors?: DeskIconColors;
  /** The one color every sticker wears when colors is 'one'. Unset = the dealt button color. */
  one?: string;
  shape?: DeskIconShape;
  /** false hides the app names on the taskbar (icons only). */
  names?: boolean;
  /** false hides the taskbar clock. */
  clock?: boolean;
}
export const iconColors = (look?: DesktopLook | null) => oneOf<DeskIconColors>(look?.icons?.colors, ['rainbow', 'one'], 'rainbow');
export const iconShape = (look?: DesktopLook | null) => oneOf<DeskIconShape>(look?.icons?.shape, ['square', 'round'], 'square');
export const taskbarNames = (look?: DesktopLook | null) => look?.icons?.names !== false;
export const taskbarClock = (look?: DesktopLook | null) => look?.icons?.clock !== false;
/** The single sticker color, or null while the stickers are dealt as a rainbow. */
export const iconOneColor = (look?: DesktopLook | null): string | null => (iconColors(look) !== 'one' ? null : isHex(look?.icons?.one) ? look!.icons!.one! : dealDesktop(look).button);
/** Page attributes (dataset keys) for the switches CSS reads. null = leave the attribute off. */
export function desktopExtraAttrs(look?: DesktopLook | null): Record<string, string | null> {
  return {
    dkIcons: iconColors(look) === 'one' ? 'one' : null,
    dkIconshape: iconShape(look) === 'round' ? 'round' : null,
    dkTasknames: taskbarNames(look) ? null : 'off',
    dkClock: taskbarClock(look) ? null : 'off',
    dkStars: sparkleStars(look) === 'off' ? null : sparkleStars(look),
    dkPress: sparklePress(look) === 'sink' ? null : sparklePress(look),
    dkFireworks: sparkleFireworks(look) ? null : 'off',
    dkGhost: sparkleGhost(look) ? null : 'off',
  };
}

// ── Small delights (sparkle.cfg) ─────────────────────────────────────────────
export type DeskStars = 'off' | 'on' | 'twinkle';
/** sink: the button drops onto its shadow. squish: it shrinks in place. soft: it stays put and only loses its shadow. */
export type DeskPress = 'sink' | 'squish' | 'soft';
export interface DeskSparkle {
  stars?: DeskStars;
  press?: DeskPress;
  /** false = finishing a quest shows the XP banner only: no fireworks, no bangs. */
  fireworks?: boolean;
  /** true = the hand-inked stars scattered over the desk, on top of its pattern. */
  desk?: boolean;
  /** Desk star size, percent of the drawing (50-400). */
  deskSize?: number;
  /** false = no classic arrow under a tap. On unless she turns it off. */
  ghost?: boolean;
}
export const sparkleGhost = (look?: DesktopLook | null) => look?.sparkle?.ghost !== false;
export const sparkleStars = (look?: DesktopLook | null) => oneOf<DeskStars>(look?.sparkle?.stars, ['off', 'on', 'twinkle'], 'off');
export const sparklePress = (look?: DesktopLook | null) => oneOf<DeskPress>(look?.sparkle?.press, ['sink', 'squish', 'soft'], 'sink');
export const sparkleFireworks = (look?: DesktopLook | null) => look?.sparkle?.fireworks !== false;
export const sparkleDeskStars = (look?: DesktopLook | null) => look?.sparkle?.desk === true;
