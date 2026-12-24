/**
 * A sticker's shape, as a die-cutter makes it: the art's own outline grown by a border, its narrow
 * gaps closed and its holes filled, the way a kiss-cut follows a drawing with one smooth contour.
 * Kept as a signed distance field (negative inside, in pixels of the field): the shader draws the
 * edge sharp at any size from it, softens shadows by it and finds the cut's slope in it, and a
 * press finds the nearest edge and which way is out. Pure: no DOM.
 */
/** Each pixel's distance to the nearest pixel that's in `set` (0 for those that are), in pixels. */
export declare function distanceTo(set: Uint8Array, width: number, height: number): Float32Array;
/**
 * The signed distance to the edge of `inside`: negative inside, positive outside, the edge itself
 * half way between a pixel in and a pixel out (so either side of it is ±0.5).
 */
export declare function signedField(inside: Uint8Array, width: number, height: number): Float32Array;
/** `shape` with every hole in it filled: whatever isn't in it and can't be reached from the picture's edge. In place. */
export declare function fillHoles(shape: Uint8Array, width: number, height: number): void;
export type Cut = {
    /** The signed distance to the cut's edge, a pixel of the field each, row by row from the top. */
    field: Float32Array;
    /** How far in from the cut's outer edge each pixel is (0 outside): a filled hole is as deep as what's round it, so a dome over it doesn't dip. */
    depth: Float32Array;
    width: number;
    height: number;
    /** Whether the art had anything in it to cut round. */
    empty: boolean;
};
/**
 * The die-cut round a drawing, from its alpha (0 to 255, a pixel each): its outline (half opaque),
 * grown by `outline` pixels, its gaps narrower than `smooth` closed and its concave corners
 * rounded as much (a closing: grown by `smooth` more, then shrunk by it), and its holes filled.
 * Measured to a fraction of a pixel from the drawing's own anti-aliased edge.
 */
export declare function cutOf(alpha: ArrayLike<number>, width: number, height: number, outline: number, smooth?: number): Cut;
/** The field's value at a point (in pixels of the field, 0 to `width` across), read between pixels as a texture is, clamped at its edges. */
export declare function fieldAt(cut: Pick<Cut, "field" | "width" | "height">, x: number, y: number): number;
/**
 * Where a point stands against the cut's edge: how far from it (negative inside), which way is out
 * (the field's slope, a unit vector), and the nearest point on the edge.
 */
export declare function edgeAt(cut: Pick<Cut, "field" | "width" | "height">, x: number, y: number): {
    distance: number;
    normal: {
        x: number;
        y: number;
    };
    nearest: {
        x: number;
        y: number;
    };
};
export type Point = {
    x: number;
    y: number;
};
/** The convex hull of what's inside the cut (the corners of its pixels), anticlockwise on the page: what the shape reaches toward any side. */
export declare function hullOf(cut: Pick<Cut, "field" | "width" | "height">): Point[];
/** How far the hull reaches along a direction (a unit vector), each way: the least and the most of `point · direction`. */
export declare function extentAlong(hull: readonly Point[], direction: Point): {
    least: number;
    most: number;
};
