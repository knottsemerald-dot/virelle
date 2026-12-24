/**
 * Stickers for the web. Any picture, die-cut with a border; peeled from any edge on a curl and
 * laid back down, or peeled off and stuck down elsewhere, or torn when it's yanked; picked up and
 * moved; domed or flat; and lit by the pointer in its finish: paper, gloss, holographic foil in
 * five patterns, glitter, phosphor that glows when the page goes dark, or chrome in silver or gold.
 *
 *   import { sticker } from "@cesarvenzac/stickers";
 *
 *   sticker(document.querySelector(".heart"), "/heart.svg", { finish: "holo" });
 *
 * React's component is `@cesarvenzac/stickers/react`; `/element` defines `<sticker-image>`,
 * `/svelte` is an action and `/vue` a directive.
 */
export type { Source } from "./art.ts";
export { FINISHES, METALS, PATTERNS } from "./shaders.ts";
export { type Finish, type Metal, type Pattern, type Place, sticker, type Sticker, type StickerOptions, type StickerState, type StickerWords, } from "./sticker.ts";
/** Virelle patch: light every sticker from one side, x and y from -1 to 1. */
export declare function setTilt(x: number, y: number, on?: boolean): void;
