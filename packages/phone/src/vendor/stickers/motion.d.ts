/**
 * What moves a sticker, frame by frame on any clock: springs for what settles (a lift, a peel let
 * go, a sticker pressed down), and a body for one held in the hand, which follows the point it's
 * held by and turns about it as a card dragged across a table does. Pure: no DOM.
 */
import type { Point } from "./field.ts";
export type Spring = {
    /** Seconds, near enough: its period, as SwiftUI's and Motion's springs say it. */
    duration: number;
    /** 0 to 1: how far past it goes and comes back. 0 stops dead on. */
    bounce: number;
};
/** Where a spring is and how fast it's going, `t` seconds after leaving `from` at `velocity` for `to`. Exact: stepping it in frames of any length lands where one long step does. */
export declare function springAt({ duration, bounce }: Spring, from: number, to: number, velocity: number, t: number): {
    value: number;
    velocity: number;
};
/** A value on its way somewhere on a spring. */
export type Sprung = {
    value: number;
    velocity: number;
    target: number;
};
export declare const sprung: (value: number) => Sprung;
/** `sprung` moved on by `dt` seconds. */
export declare function stepSpring(spring: Spring, state: Sprung, dt: number): Sprung;
/** Whether a spring has come to rest within `within` of its target (and is moving slower than that a frame). */
export declare const atRest: (state: Sprung, within: number) => boolean;
/**
 * A sticker held in the hand, flat on the page: its middle (`x`, `y`, pixels from where it was laid
 * out), how far it's turned (`angle`, radians, clockwise on the page) and how fast each is changing.
 */
export type Body = {
    x: number;
    y: number;
    angle: number;
    vx: number;
    vy: number;
    spin: number;
};
export declare const still: (x?: number, y?: number, angle?: number) => Body;
/** How a held sticker follows: how stiffly the point held follows the hand, how quickly the sticker slows and stops turning, and how far it may turn. */
export type Handling = {
    /** Seconds: how long the held point takes to come to the hand, near enough. */
    follow: number;
    /** How much the air (or the table) drags at its middle, a second: what swings it round behind the hand. */
    drag: number;
    /** How quickly a turn dies away, a second. */
    settle: number;
    /** 0 to 1: how much it turns at all (0 keeps it square, as under reduced motion). */
    turn: number;
    /** The fastest it may turn, radians a second. */
    most: number;
};
export declare const HANDLING: Handling;
/**
 * The body moved on by `dt` seconds, held at `grip` (a point of the sticker, from its middle, as
 * laid out: unturned) by a hand at `hand`. A spring and its damper join the grip to the hand; drag
 * at the middle swings it round behind, so a sticker held by a corner trails from it and one held
 * by its middle only slides. `size` is the sticker's box, for how hard it is to turn.
 */
export declare function follow(body: Body, grip: Point, hand: Point, size: {
    width: number;
    height: number;
}, dt: number, handling?: Handling): Body;
/** The body let go: it slows to a stop over `dt` seconds, as a sticker pressed down does, turning no further. */
export declare function settle(body: Body, dt: number, rate?: number): Body;
/** Where the grip is on the page: the body's middle plus the grip turned with it. */
export declare function gripAt(body: Body, grip: Point): Point;
/** A page point in the sticker's own frame (from its middle, unturned), given where its middle is and how it's turned. */
export declare function toLocal(point: Point, middle: Point, angle: number): Point;
/** An angle brought within half a turn of 0. */
export declare const wrapAngle: (angle: number) => number;
