/**
 * What every sticker on a page shares: one frame loop, the pointer (the light they catch), whether
 * the page is dark, and whether its visitor wants less motion. Each is set up the first time
 * something asks for it.
 */
/** Something drawn on the page's frame loop: given the seconds since its last frame, it says whether it wants another. */
export type Animated = {
    frame(dt: number, now: number): boolean;
};
/** Puts `item` on the frame loop until it says it's done. */
export declare function animate(item: Animated): void;
export declare const stopAnimating: (item: Animated) => boolean;
/** Where the pointer last was, in the window, and whether it's a pointer that hovers (a mouse or a pen) or a finger, or gone. */
export type PointerNow = {
    x: number;
    y: number;
    hovers: boolean;
    present: boolean;
};
export declare const pointerNow: () => Readonly<PointerNow>;
/** Calls `change` whenever the pointer moves, comes or goes. Returns a function to stop. */
export declare function onPointer(change: () => void): () => void;
/**
 * Whether the page is dark, as most sites say it: a `dark` (or `light`) class on the root, a
 * `data-theme`, `data-mode` or `data-color-scheme` of `dark` (or `light`), a `color-scheme` set to
 * dark alone, and otherwise the system's own setting.
 */
export declare function pageIsDark(): boolean;
/** Calls `change` whenever the page may have turned dark or light. Returns a function to stop. */
export declare function onScheme(change: () => void): () => void;
/** Options with what's undefined left out, so an option not given (React passes every prop, given or not) keeps its default. */
export declare function given<T extends object>(options: T): Partial<T>;
/** Whether the visitor has asked for less motion. */
export declare const wantsLessMotion: () => boolean;
/** A CSS colour (any the browser reads, and `var(--…)` read on `element`) as red, green and blue, 0 to 1. */
export declare function colourOf(css: string, element: Element, fallback: [number, number, number]): [number, number, number];
