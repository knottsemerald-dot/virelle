/**
 * What's said aloud as stickers are handled from the keyboard: one polite live region for the
 * page, out of sight, there from the first sticker (a region has to be in the page before what it
 * says changes, or it isn't read) and gone with the last.
 */
/** Keeps the page's region while a sticker needs it. Returns a function to let go of it. */
export declare function keepRegion(): () => void;
/** Says `words`: emptied first and written a moment later, so the same words twice are read twice. */
export declare function announce(words: string): void;
