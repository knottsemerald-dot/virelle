/**
 * A puffy sticker: domed, as a sticker under a drop of clear epoxy or one padded with foam is. Its
 * face rises from the cut's edge over a rim and lies flat beyond it, steep at the edge but never
 * upright, so the light runs round its curve. The height is a function of how far in from the edge
 * a point is (the cut's depth, a distance field of its own); the shader works out the same curve
 * and its slope, so these are the sums it does. Pure: no DOM.
 */
/** How a sticker is domed: how high it stands in the middle and how far in from its edge it takes to get there, in box pixels. */
export type Dome = {
    height: number;
    rim: number;
};
/** How puffy a sticker is from its `puffy` option: 0 flat, 1 for `true`, otherwise the number given (2 twice as high). */
export declare function puffinessOf(puffy: boolean | number | undefined): number;
/** The dome a sticker in a box `box` big has at `puffiness`: flat at 0. */
export declare function domeOf(puffiness: number, box: {
    width: number;
    height: number;
}): Dome;
/** How high the face stands `depth` pixels in from the cut's edge. */
export declare function heightAt(depth: number, dome: Dome): number;
/** How steeply the face rises `depth` pixels in from the edge: height a pixel in. */
export declare function slopeAt(depth: number, dome: Dome): number;
