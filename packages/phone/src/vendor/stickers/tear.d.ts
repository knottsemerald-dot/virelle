/**
 * A sticker that tears. Peeled slowly it comes up whole; yanked, faster than it can take, it rips
 * along the fold's front instead, the part lifted coming away in the hand with a ragged edge, the
 * rest staying stuck with one of its own, the paper inside showing white along both. The sheet is
 * kept as fields (the cut, its depth, and how far each point is from a torn edge), and a tear cuts
 * them in two. Pure: no DOM.
 */
import type { Point } from "./field.ts";
import { type Fold } from "./peel.ts";
/** How fast a peel has to be pulled to tear it, at `tear: true`: pixels a second. */
export declare const TEAR_SPEED = 1200;
/** How long the pointer's speed is measured over, in milliseconds. */
export declare const SPEED_WINDOW = 50;
/** How far from a torn edge a point is that isn't near one: no edge at all. */
export declare const NO_TEAR = 10000;
/** The least of a sticker a tear takes, or leaves: less, and it peels on rather than tearing. */
export declare const LEAST_PIECE = 0.03;
/** The speed a peel tears at from `tear`: never when it's off, TEAR_SPEED for `true`, otherwise the speed given. */
export declare function tearSpeedOf(tear: boolean | number | undefined): number;
/** Where the pointer was, and when (milliseconds). */
export type Sample = {
    x: number;
    y: number;
    time: number;
};
/** The samples worth keeping at `now`: those within the window, and the one just before it. */
export declare function keptSamples(samples: readonly Sample[], now: number, window?: number): Sample[];
/** How fast the pointer has been going, pixels a second, over the last `window` milliseconds of its moves. */
export declare function speedOf(samples: readonly Sample[], now: number, window?: number): number;
/**
 * How far the torn edge wanders from the fold's front, `t` pixels along it, for a sticker `size`
 * pixels across: rough at three scales, from `seed`, never more than `jagMost(size)` either way.
 */
export declare function jagAt(t: number, seed: number, size: number): number;
/** The most a torn edge wanders, for a sticker `size` pixels across. */
export declare const jagMost: (size: number) => number;
/** Where a point stands against a tear along `fold`: past it (positive) it comes away. */
export declare function pastTear(fold: Fold, point: Point, seed: number, size: number): number;
/** A sticker's sheet as fields, a pixel of the field each: the cut (negative inside), how deep each point is, and how far from a torn edge. */
export type Sheet = {
    field: Float32Array;
    depth: Float32Array;
    torn: Float32Array;
    width: number;
    height: number;
};
/** A sheet with no tear in it yet. */
export declare const whole: (field: Float32Array, depth: Float32Array, width: number, height: number) => Sheet;
/** The share of a sheet that's sheet: its pixels inside the cut. */
export declare const areaOf: (sheet: Sheet) => number;
/**
 * A sheet torn along a fold (in box pixels, the field `fieldScale` box pixels a pixel): what stays
 * stuck (`kept`) and what comes away (`piece`), each the sheet with the other side cut off along the
 * ragged edge, and that edge's distance kept in `torn`. A dome over it falls to the torn edge too.
 */
export declare function tearSheet(sheet: Sheet, fold: Fold, fieldScale: number, seed: number, size: number): {
    kept: Sheet;
    piece: Sheet;
};
