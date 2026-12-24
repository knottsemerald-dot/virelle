/**
 * The geometry of a peel. A sticker lifted from an edge rolls up round a cylinder lying on it: on
 * one side of the fold line it's still stuck down; past it, the sheet wraps half way round the
 * cylinder (its art facing in, then its back facing up) and the rest lies flat on top, back up,
 * turned over the line. Everything is in the sticker's own flat coordinates (pixels of its box,
 * y down); the shader works out the same layers for every pixel, and these are the same sums, so a
 * press can be tested against what's drawn. Pure: no DOM.
 */
import type { Point } from "./field.ts";
export type { Point };
/**
 * Where the sticker is folded: a point on the fold line (`x`, `y`), the direction across it toward
 * the lifted side (`nx`, `ny`, a unit vector) and the cylinder's radius. The line lies on the
 * sticker; everything at a distance `a` past it, measured flat, is lifted. A sheet pulled at a point
 * doesn't fold along a straight line, though: it lifts like a tent, most where it's held. So the
 * fold bends (`bendFor`): its front bows back toward the edge as it goes along the line from the
 * point held (`bow`, a pixel back for each pixel along, squared), and its curl tightens there as
 * a cone's does toward its tip (`cone`: the radius over 1 + cone · the pixels along), where less
 * is lifted. The line through the grabbed point is folded exactly as a straight fold would.
 */
export type Fold = {
    x: number;
    y: number;
    nx: number;
    ny: number;
    radius: number;
    bow?: number;
    cone?: number;
};
/** How tented a fold is, for the threshold: the larger, the flatter its front. */
export declare const BOW = 3;
/** How much tighter its curl grows along the line, over the depth lifted: half as wide, a depth along. */
export declare const CONE = 1;
/**
 * How a fold `depth` pixels deep at the point held (the curl `radius` round) bends: the front comes
 * back to the edge about √BOW times the depth along the line on either side, so a small lift is a
 * small tent and a deep one a broad curve, and the curl tightens by CONE over the depth.
 */
export declare function bendFor(depth: number, radius: number): {
    bow: number;
    cone: number;
};
/**
 * Where a flat point stands against a fold, bent: how far past its front it is (`s`, negative on the
 * stuck side) and the curl's radius there (`r`). Along the line through the point held, as straight.
 */
export declare function foldAt(fold: Fold, point: Point): {
    s: number;
    r: number;
};
/** A fold that lifts nothing: the line far off, past every sticker. */
export declare const FLAT: Fold;
/** How high the sheet stands at a flat distance `a` past the fold, and how far past the fold it's seen from above (negative: folded back over it). */
export declare function rolled(a: number, radius: number): {
    along: number;
    height: number;
};
/** How far a point `a` past the fold is drawn back from where it lies flat: `a` minus where it's seen. Grows from 0, strictly. */
export declare function travel(a: number, radius: number): number;
/** The distance past the fold of the point that has travelled `d` back toward it: `travel`'s inverse. */
export declare function reachFor(d: number, radius: number): number;
/**
 * The fold made by holding the sticker at `grab` (a point of it, flat) and drawing it to `pointer`,
 * the edge there facing `outward` (a unit vector). The grabbed point is carried over the pointer:
 * pulled straight back across the sticker, it lies exactly under it. A pull away from the sticker
 * can't fold it; only its part along the edge counts, and a small pull lifts the edge square to it,
 * turning toward the pull as it grows.
 */
export declare function foldFor(grab: Point, pointer: Point, outward: Point, radius: number): Fold;
/** How far a point lies past the fold's front, flat (negative: on the stuck side). */
export declare const pastFold: (fold: Fold, point: Point) => number;
/** Where a flat point of the sticker is seen from above once folded, and how high it stands. */
export declare function placeOf(fold: Fold, point: Point): Point & {
    height: number;
};
/** A box: its left, top, right and bottom. */
export type Reach = {
    left: number;
    top: number;
    right: number;
    bottom: number;
};
/**
 * Where a sheet folded as `fold` is drawn, seen from above, as a box in its own pixels: every point
 * of its `hull` where it lies once folded (a peel past half throws the sheet past the far edge), the
 * edges between them followed (a bent fold moves their middles further than their ends), and the
 * curl's crest a radius round.
 */
export declare function reachOf(fold: Fold, hull: readonly Point[]): Reach;
export type Layer = {
    /** The point of the sticker seen here, flat. */
    x: number;
    y: number;
    /** Which face is seen: the art, or the back. */
    face: "front" | "back";
    height: number;
};
/**
 * What could be seen at a point from above, top first: the part folded flat over the sticker, the
 * cylinder's far half (its back), its near half (the art, tilting away) and the part still stuck
 * down. Each is a point of the sticker; the first that's inside its shape is the one seen.
 */
export declare function layersAt(fold: Fold, point: Point): Layer[];
/**
 * How much of the sticker is lifted, 0 to 1, along the fold's direction: the share of its reach
 * (`extent`, from `extentAlong` in the fold's direction) past the line.
 */
export declare function liftedShare(fold: Fold, extent: {
    least: number;
    most: number;
}): number;
/**
 * How far to pull a grabbed point (`grab`, `along` its own reach in the fold's direction) for the
 * whole sticker to be lifted and lying folded flat: the line a cylinder's half round past its far
 * side.
 */
export declare function pullToLift(grabAlong: number, extent: {
    least: number;
    most: number;
}, radius: number): number;
