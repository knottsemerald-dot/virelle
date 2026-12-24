import test from 'node:test';
import assert from 'node:assert/strict';
import { BOTTOM_BASE, inPage, scrollOffset, cleanLook, cleanPlaced, engineLook, moveTo, nextFinish, nextPattern, outlineFor, onGlass, PATTERNS, PLAIN_LOOK, placeNew, resize, settle, stickerAt, turn, FINISHES, SIZE_MAX, SIZE_MIN, type PlacedSticker } from './sticker-desk';

const s = (over: Partial<PlacedSticker> = {}): PlacedSticker => ({ id: 'abcd1', url: '/stickers/p1/a.png', room: 'quests', x: 0.5, y: 900, size: 100, tilt: 0, ...PLAIN_LOOK, ...over });
const view = { width: 400, height: 800, scrollY: 600 };

test('a sticker scrolls with its page, Home included', () => {
  assert.deepEqual(onGlass(s(), view), { cx: 200, cy: 300 });
  assert.deepEqual(onGlass(s({ room: 'home', y: 720 }), view), { cx: 200, cy: 120 });
});

test('inside the page a sticker sits at its own spot in the content, chat measured from the bottom', () => {
  assert.deepEqual(inPage(s(), { scrollHeight: 3000, clientHeight: 800, left: 10 }, 400), { left: 190, top: 900 });
  assert.equal(inPage(s({ room: 'messages', y: BOTTOM_BASE + 300 }), { scrollHeight: 5000, clientHeight: 800, left: 0 }, 400).top, 4500);
  assert.equal(inPage(s(), { scrollHeight: 3000, clientHeight: 800, left: 0, top: 60 }, 400).top, 840, 'a page that starts below a header');
});

test('in chat a sticker rides the conversation, measured from the newest message', () => {
  const el = { scrollTop: 4200, scrollHeight: 5000, clientHeight: 800 };
  const atBottom = { ...view, scrollY: scrollOffset('messages', el) };
  assert.equal(atBottom.scrollY, BOTTOM_BASE);
  const p = moveTo(s({ room: 'messages' }), 200, 300, atBottom);
  assert.deepEqual(onGlass(p, atBottom), { cx: 200, cy: 300 });
  const up = { ...view, scrollY: scrollOffset('messages', { ...el, scrollTop: 3900 }) };
  assert.equal(onGlass(p, up).cy, 600, 'scrolled up 300, it slides down 300 with the messages');
  assert.equal(scrollOffset('quests', el), 4200);
  assert.equal(scrollOffset('home', el), 4200);
  const [old] = cleanPlaced([{ ...s({ room: 'messages' }), y: 300 }]);
  assert.equal(old.y, BOTTOM_BASE + 300, 'an old chat sticker keeps its spot when the chat is at the bottom');
});

test('a finger finds the top sticker in this room only', () => {
  const under = s({ id: 'under' }), top = s({ id: 'ontop' }), other = s({ id: 'other', room: 'tarot' });
  assert.equal(stickerAt([under, top, other], 'quests', 210, 310, view)?.id, 'ontop');
  assert.equal(stickerAt([under, top, other], 'quests', 10, 10, view), null);
  assert.equal(stickerAt([other], 'quests', 200, 300, view), null);
  assert.equal(stickerAt([s()], 'quests', 200, 900, view), null, 'where it was before the page scrolled');
});

test('moving puts it back in page coordinates', () => {
  const m = moveTo(s(), 100, 50, view);
  assert.equal(m.x, 0.25); assert.equal(m.y, 650);
  assert.deepEqual(onGlass(m, view), { cx: 100, cy: 50 });
  assert.equal(moveTo(s(), -40, -900, view).x, 0);
});

test('a new one lands in view, with the finish she picked', () => {
  const p = placeNew('/stickers/p1/a.png', 'quests', view, { ...PLAIN_LOOK, finish: 'holo', pattern: 'dots', puffy: true }, 4);
  assert.equal(p.finish, 'holo'); assert.equal(p.pattern, 'dots'); assert.equal(p.puffy, true); assert.equal(p.tilt, 4);
  const { cy } = onGlass(p, view);
  assert.ok(cy > 100 && cy < 700);
});

test('size and tilt stay in bounds, and finishes go round', () => {
  assert.equal(resize(s({ size: SIZE_MAX }), 16).size, SIZE_MAX);
  assert.equal(resize(s({ size: SIZE_MIN }), -16).size, SIZE_MIN);
  assert.equal(turn(s({ tilt: 176 }), 8).tilt, -176);
  let f: (typeof FINISHES)[number] = FINISHES[0]; for (let i = 0; i < FINISHES.length; i++) f = nextFinish(f);
  assert.equal(f, FINISHES[0]);
  let p: (typeof PATTERNS)[number] = PATTERNS[0]; for (let i = 0; i < PATTERNS.length; i++) p = nextPattern(p);
  assert.equal(p, PATTERNS[0]);
});

test('a look: the old puffy finish becomes gloss, domed, and junk falls back to plain and smooth', () => {
  assert.deepEqual(cleanLook({ finish: 'puffy' }), { finish: 'gloss', pattern: 'smooth', puffy: true, gold: false });
  assert.deepEqual(cleanLook({ finish: 'lava', pattern: 'zigzag', puffy: 'yes', gold: 1 }), PLAIN_LOOK);
  assert.deepEqual(cleanLook({ finish: 'chrome', gold: true, pattern: 'shards' }), { finish: 'chrome', pattern: 'shards', puffy: false, gold: true });
  assert.deepEqual(cleanPlaced([{ id: 'abcd1', url: '/stickers/p1/a.png', room: 'quests', x: 0.5, y: 900, size: 100, tilt: 0, finish: 'holo' }])[0].pattern, 'smooth', 'a placement saved before patterns existed');
});

test('the engine is told plain as paper, and its lights are never off', () => {
  assert.deepEqual(engineLook(PLAIN_LOOK), { finish: 'paper', pattern: 'smooth', puffy: false, metal: 'silver', dark: false });
  assert.deepEqual(engineLook({ finish: 'chrome', pattern: 'dots', puffy: true, gold: true }), { finish: 'chrome', pattern: 'dots', puffy: true, metal: 'gold', dark: false });
  assert.equal(outlineFor(96), 4); assert.equal(outlineFor(40), 3); assert.equal(outlineFor(260), 12);
});

test('bad saved placements are dropped', () => {
  assert.deepEqual(cleanPlaced([s(), s(), { ...s(), id: 'x2x2x', url: 'https://elsewhere/x.png' }, null, 'no']), [s()]);
  assert.equal(cleanPlaced([{ ...s(), finish: 'lava', size: 9999 }])[0].finish, 'plain');
  assert.equal(cleanPlaced([{ ...s(), finish: 'lava', size: 9999 }])[0].size, SIZE_MAX);
});

test('the house wins, except when it has nothing and the phone has some', () => {
  assert.deepEqual(settle(null, [s()]), { use: [s()], send: false });
  assert.deepEqual(settle([], [s()]), { use: [s()], send: true });
  assert.deepEqual(settle([s({ id: 'house' })], [s()]), { use: [s({ id: 'house' })], send: false });
  assert.deepEqual(settle([], []), { use: [], send: false });
});
