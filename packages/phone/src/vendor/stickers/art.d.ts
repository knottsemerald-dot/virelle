/**
 * A sticker's art, made ready to draw: loaded from whatever it was given, fitted inside its box
 * within the border, drawn at the screen's resolution, and its die-cut worked out from its alpha.
 */
import { type Cut, type Point } from "./field.ts";
/**
 * What a sticker can be made from: an image's address, SVG markup (`<svg …>`, whose `var(--…)` and
 * `currentColor` are read from the sticker's element, so it can be painted in a page's tokens), or
 * anything a canvas can draw (an image, a canvas, an ImageBitmap, a video's frame).
 */
export type Source = string | CanvasImageSource;
/** SVG markup with the page's custom properties and current colour written in, as read on `element`. */
export declare function resolveColours(markup: string, element: Element): string;
/**
 * What a source draws as on `element`: SVG markup with its colours read there (so it changes when
 * the page's tokens do), and anything else as it is. Two sources with the same key draw the same.
 */
export declare const keyOf: (source: Source, element: Element) => Source;
/** The source as something to draw, once it's loaded. Rejects when it can't be. */
export declare function load(source: Source, element: Element): Promise<CanvasImageSource>;
/** A source's own size, as it would be drawn. */
export declare function sizeOf(source: CanvasImageSource): {
    width: number;
    height: number;
};
/** Where the art goes in a box: as large as it fits inside the border, in the middle, its own shape kept. */
export declare function fitIn(art: {
    width: number;
    height: number;
}, box: {
    width: number;
    height: number;
}, inset: number): {
    x: number;
    y: number;
    width: number;
    height: number;
};
export type Prepared = {
    /** The box it was drawn for, in CSS pixels. */
    box: {
        width: number;
        height: number;
    };
    /** The art as drawn over the box, at `scale` device pixels a box pixel. */
    art: HTMLCanvasElement;
    cut: Cut;
    /** Box pixels a pixel of the field. */
    fieldScale: number;
    /** The cut's convex hull, in box pixels. */
    hull: Point[];
};
/**
 * The art drawn into a box `box` big (CSS pixels) at `scale` device pixels each, inside a border
 * `outline` wide, and the die-cut round it, its narrow gaps closed by `smooth`. The art's alpha
 * has to be readable: an image from elsewhere needs CORS.
 */
export declare function prepare(source: CanvasImageSource, box: {
    width: number;
    height: number;
}, outline: number, smooth: number, scale: number): Prepared;
/**
 * The sticker drawn flat, as a printer would: its border and art, and a soft shadow under it. What
 * shows before the shader is ready, and where there's no WebGL 2. Drawn into `target` (device
 * pixels), the box `margin` CSS pixels in from its edges. Chrome is given its `metal`'s tones.
 */
export declare function drawFlat(target: HTMLCanvasElement, prepared: Prepared, border: string, margin: number, scale: number, metal?: readonly [string, string, string]): void;
