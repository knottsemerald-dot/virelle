/**
 * A sticker on an element. The element is the sticker's box: its art is fitted inside, a die-cut
 * border is grown round it, and a canvas a little bigger than the box draws it in its finish, lit
 * by the pointer, with its shadow. Pressed by an edge it peels, and let go it lies back down; past
 * half way it comes off, into the hand when it can be moved (then it's dropped where it's let go)
 * and away when it can't. Held anywhere else, a sticker that can be moved lifts and follows,
 * turning about the point it's held by. With `tear`, yanked, it rips instead, and the part lifted
 * comes away in the hand as a piece of its own, the rest staying stuck.
 */
import { type Source } from "./art.ts";
import { type StickerWords } from "./keys.ts";
import { FINISHES, METALS, PATTERNS } from "./shaders.ts";
export type Finish = (typeof FINISHES)[number];
/** How a holographic foil's grooves are laid: one `smooth` wavering sheet (the default), or `lines`, `squares`, `dots` or `shards`, each grooved its own way. */
export type Pattern = (typeof PATTERNS)[number];
/** A chrome finish's metal: `silver` (the default) or `gold`. */
export type Metal = (typeof METALS)[number];
/** Where a sticker sits: moved `x` and `y` pixels from where the page laid it out, turned `angle` radians clockwise. */
export type Place = {
    x: number;
    y: number;
    angle: number;
};
export type { StickerWords };
export type StickerOptions = {
    /** How it takes the light: `paper`, `gloss` (the default), `holo` (holographic foil), `glitter`, `glow` (glow in the dark) or `chrome` (mirror foil, the art printed on it). */
    finish?: Finish;
    /** A holographic foil's pattern: `smooth` (the default), `lines`, `squares`, `dots` or `shards`. */
    pattern?: Pattern;
    /** A chrome finish's metal: `silver` (the default) or `gold`. */
    metal?: Metal;
    /** What it shows, in words, for assistive tech. */
    label?: string;
    /** How wide the border round the art is, in pixels. A sixteenth of the box's shorter side unless said; 0 cuts close to the art. */
    outline?: number;
    /** Gaps in the art narrower than this, in pixels, are closed by the border, and its inside corners rounded as much. Twice the outline unless said. */
    smooth?: number;
    /** The border's colour. White unless said. */
    border?: string;
    /** The back's colour, seen as it peels. */
    back?: string;
    /** Words printed across the back, as a sticker's backing has them. */
    print?: string;
    /** Whether it can be peeled from an edge. On unless said. */
    peel?: boolean;
    /** Whether it can be picked up and moved. Off unless said. */
    drag?: boolean;
    /** Whether it tears when it's yanked: peeled faster than `tear` pixels a second (1200 for `true`), it rips along the fold, the part lifted coming away in the hand and the rest staying stuck, a torn edge showing on both. Peeled slowly, it comes off whole. Off unless said. */
    tear?: boolean | number;
    /** Whether its face is domed, as a sticker under clear epoxy or padded with foam is, in any finish. `true`, or how high (2 twice as high). Flat unless said. */
    puffy?: boolean | number;
    /** How a finger takes it. `hold` (the default): a swipe over it scrolls the page, and held still a moment it's peeled or picked up. `press`: a finger takes it at once, and a swipe that starts on it doesn't scroll. */
    touch?: "hold" | "press";
    /** Where a moved sticker's middle may go: an element's box (its parent's unless said), or nowhere in particular (`null`). */
    bounds?: Element | null;
    /** Whether the lights are off: on a dark page, a glowing sticker glows and the rest are dimmer. `auto` (the default) follows the page. */
    dark?: boolean | "auto";
    /** The colour a glowing sticker glows. */
    glow?: string;
    /** How tightly it curls as it peels: the curl's radius, in pixels. */
    curl?: number;
    /** The share of it lifted (0 to 1) at which it comes off rather than lying back down. Half unless said. */
    comesOff?: number;
    /** Whether the pointer lights it. On unless said. */
    shine?: boolean;
    /** Where it sits, moved and turned from where the page laid it out. */
    place?: Place;
    /** Varies its glints: two stickers in the same finish and pattern with different seeds glint differently. */
    seed?: number;
    /** Whether to move less: no swing, no bounce. Follows the visitor's setting unless said. */
    reducedMotion?: boolean;
    /** Whether what the keys do to it is said aloud, to assistive tech: picked up, set down, put back, peeled off. On unless said. */
    announce?: boolean;
    /** The words said, and what its keys do, for another language: each one given replaces English's. */
    words?: Partial<StickerWords>;
    /** Called as it comes off: into the hand when it can be moved, or once it's peeled all the way off and gone when it can't (or by `peelOff()`). */
    onPeel?: () => void;
    /** Called as it tears, a piece of it coming away. */
    onTear?: () => void;
    /** Called as it's picked up. */
    onPick?: () => void;
    /** Called once it's set down, with where it now sits. */
    onDrop?: (place: Place) => void;
};
/** Where a sticker stands: its art still `loading`, `resting`, `peeling`, `held`, or `off` (peeled away). */
export type StickerState = "loading" | "resting" | "peeling" | "held" | "off";
export type Sticker = {
    readonly element: HTMLElement;
    /** Where it sits now. */
    readonly place: Place;
    readonly state: StickerState;
    /** Change what it's made of or how it behaves; what's not given stays as it was. */
    set(options: StickerOptions & {
        src?: Source;
    }): void;
    /** Peel it all the way off, from a corner, as a hand would. */
    peelOff(): void;
    /** Put a sticker that came off back where it was, or one torn whole again, pressed down as it was at first. */
    restore(): void;
    /** Lift it off the page for good: its canvas, listeners and textures, and what it set on its element. */
    destroy(): void;
};
/** Each metal a chrome finish comes in: what it shows of the room's dark, its middle and its light, as CSS colours. */
export declare const METAL_TONES: Record<Metal, readonly [string, string, string]>;
/** A metal's tones as the shader takes them: a matrix, its columns the dark, the middle and the light. */
export declare const metalOf: (metal: Metal | undefined) => number[];
/**
 * Makes `element` a sticker of `src`: an image's address, SVG markup or anything a canvas draws.
 * The element keeps its size and place in the layout; give it a width and a height.
 */
export declare function sticker(element: HTMLElement, src: Source, options?: StickerOptions): Sticker;
