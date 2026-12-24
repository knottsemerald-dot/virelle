/**
 * One WebGL 2 context for the page, however many stickers it has: each is drawn into it in turn and
 * copied onto its own canvas, so a page full of them never runs out of contexts (browsers allow
 * about sixteen). The shader is compiled without holding up the page: with
 * `KHR_parallel_shader_compile` the page asks each frame whether it's done, which never waits;
 * without it, it's compiled once the page is idle, behind a fence. Until then, and where there's
 * no WebGL 2, the stickers are drawn flat.
 */
/** The most device pixels across the shared canvas: a drawing bigger than this is drawn smaller and copied up. */
export declare const MOST = 2048;
type Program = {
    program: WebGLProgram;
    at: Map<string, WebGLUniformLocation | null>;
};
export type Stage = {
    gl: WebGL2RenderingContext;
    canvas: HTMLCanvasElement;
    sticker: Program;
    /** Counts the contexts made: textures made for an earlier one are gone. */
    generation: number;
    blank: WebGLTexture;
};
export type Readiness = "waiting" | "ready" | "unavailable";
/** Where the page's shader stands. */
export declare const readinessNow: () => Readiness;
/** Calls `change` whenever the shader's readiness changes, starting to make it ready if nothing has yet. Returns a function to stop. */
export declare function watchStage(change: () => void): () => void;
/** The stage, once it's ready and its context is alive. */
export declare function stageNow(): Stage | null;
export type Texture = {
    texture: WebGLTexture;
    generation: number;
    width: number;
    height: number;
};
/** A picture (premultiplied, top row first) as a texture, or `into` refilled with it. */
export declare function imageTexture(s: Stage, source: TexImageSource, into?: Texture | null): Texture;
/** Up to four fields of numbers (one a pixel each, top row first) as one half-float texture, in its red, green, blue and alpha, read between pixels. */
export declare function fieldTexture(s: Stage, fields: readonly Float32Array[], width: number, height: number, into?: Texture | null): Texture;
export declare function freeTexture(s: Stage | null, texture: Texture | null | undefined): void;
export type Uniform = number | boolean | readonly number[] | Float32Array;
/**
 * Draws a sticker into `target` (its own canvas, in device pixels): the uniforms set by name
 * (numbers, vectors, a 3×3 matrix as nine numbers), the textures bound in order to units 0 up.
 * The drawing is made at the shared canvas's bottom left and copied before the browser clears it.
 * Returns false when it couldn't be drawn.
 */
export declare function drawInto(s: Stage, target: HTMLCanvasElement, uniforms: Record<string, Uniform>, textures: Record<string, WebGLTexture | null>): boolean;
export {};
