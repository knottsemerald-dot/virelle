/**
 * A finger on a sticker, under `touch: "hold"`: the page scrolls as it always does, and a sticker
 * takes the finger only once it's been held still a moment. A press waits; moving more than a
 * little before then lets it go to the page (a swipe); held still long enough, it's the sticker's.
 * Pure: the clock and the moves are given.
 */
/** How long a finger is held still before the sticker takes it, in milliseconds. */
export const HOLD_MS = 280;
/** How far a finger may wander while it's held, in pixels, before it's a swipe. */
export const SLOP = 8;
export const pressed = (id, at, now) => ({ id, from: at, at, since: now });
/** What a waiting finger does as it moves to `at`: still waiting, or a swipe the page takes. */
export function movedTo(waiting, at) {
    if (Math.hypot(at.x - waiting.from.x, at.y - waiting.from.y) > SLOP)
        return "swipe";
    return { ...waiting, at };
}
/** Whether a waiting finger has been held long enough for the sticker to take it. */
export const heldLongEnough = (waiting, now, hold = HOLD_MS) => now - waiting.since >= hold;
