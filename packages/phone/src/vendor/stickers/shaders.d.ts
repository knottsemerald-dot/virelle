/**
 * The shader. Every pixel is worked back to the point of the sheet seen there (through the sheet's
 * lift and tilt in perspective, then through the peel's curl, as `peel.ts` works it out), shaded in
 * its finish, edged by its die-cut, over the shadow it casts. The finishes are how paper, gloss,
 * holographic foil (in its patterns), glitter, glow-in-the-dark phosphor and chrome take the light.
 *
 * Coordinates are the box's own: pixels, x right and y down from its top left corner, z up toward
 * the viewer. The light is a point above the pointer; shadows fall from a fixed light above and a
 * little behind, as a page's shadows do.
 */
export declare const VERTEX: string;
/** Every finish, as `finish` takes them (and, by its place here, as the shader numbers them). */
export declare const FINISHES: readonly ["paper", "gloss", "holo", "glitter", "glow", "chrome"];
/** How a holographic foil's grooves are laid, as `pattern` takes them (numbered by their place here). */
export declare const PATTERNS: readonly ["smooth", "lines", "squares", "dots", "shards"];
/** A chrome finish's metals, as `metal` takes them. */
export declare const METALS: readonly ["silver", "gold"];
export declare const STICKER_FRAGMENT: string;
