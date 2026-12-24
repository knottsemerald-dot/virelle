# @cesarvenzac/stickers 1.1.2, vendored

MIT, (c) 2026 César Venzac. https://github.com/cesarvenzac/stickers  (LICENSE beside this file.)

Copied from the published package's `dist/` on 2026-12-20, without its React, Svelte, Vue and
custom-element wrappers. Vendored rather than installed because the house's node_modules are
links that must not be rewritten.

## Changed here (search for "Virelle patch")
- `page.js`: `setTilt(x, y, on)` and `tiltNow()`, a light that is not a pointer.
- `sticker.js`: with no pointer lighting it, a sticker is lit by that tilt from its own middle,
  redraws when the tilt changes, and keeps drawing until its shine has come up.
- `index.js` / `index.d.ts`: export `setTilt`.

To update: copy the new dist over this folder and reapply those three patches.
