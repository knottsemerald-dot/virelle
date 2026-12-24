import { test } from 'node:test';
import assert from 'node:assert/strict';
import { winBgFit, winBgStrength, winBgMix, winBgCount, winBgTile, chatBgFit, chatBgId, chatBgSoften, chatBgTile, desktopGrid, desktopLine, desktopShadow, dealDesktop, desktopOrder, desktopPalette, desktopVars, readableOn, shuffleOrder, withPalette, DESKTOP_DEFAULT_PALETTE, DESKTOP_DEFAULT_INK, DESKTOP_DEFAULT_PAPER, isPinned, mixHex, togglePin, withPin, DESKTOP_NIGHT_INK, DESKTOP_NIGHT_PAPER, desktopCorners, desktopDots, desktopShadowSide, desktopTexture, desktopFill, desktopRun, desktopStraight, stripColor, withStrip, desktopTextScale, desktopTitleScale, desktopGlass, glassMode, overlaySlots, overlayIds, nextSeed, type DesktopLook } from './desktop-look';

test('an unset look deals the default pastel palette in order', () => {
  const d = dealDesktop(undefined);
  assert.equal(d.ink, DESKTOP_DEFAULT_INK);
  assert.equal(d.paper, DESKTOP_DEFAULT_PAPER);
  assert.equal(d.gridTop, DESKTOP_DEFAULT_PALETTE[0]);
  assert.equal(d.gridBottom, DESKTOP_DEFAULT_PALETTE[1]);
  assert.equal(d.button, DESKTOP_DEFAULT_PALETTE[2]);
});

test('her palette is used, and junk colors are dropped', () => {
  assert.deepEqual(desktopPalette({ palette: ['#111111', 'nope', '#222222', '#333333'] }), ['#111111', '#222222', '#333333']);
  assert.deepEqual(desktopPalette({ palette: ['#111111'] }), DESKTOP_DEFAULT_PALETTE);
});

test('a saved order that does not fit the palette falls back to 0,1,2', () => {
  const palette = ['#111111', '#222222', '#333333'];
  assert.deepEqual(desktopOrder({ palette, order: [2, 0, 1] }), [2, 0, 1]);
  assert.deepEqual(desktopOrder({ palette, order: [0, 0, 1] }), [0, 1, 2]);
  assert.deepEqual(desktopOrder({ palette, order: [0, 1] }), [0, 1, 2]);
  assert.deepEqual(desktopOrder({ palette, order: [0, 1, 7] }), [0, 1, 2]);
});

test('shuffle keeps the same colors and always changes the deal', () => {
  const start = [0, 1, 2, 3, 4, 5];
  for (let i = 0; i < 50; i++) {
    const next = shuffleOrder(start);
    assert.deepEqual([...next].sort(), start);
    assert.notDeepEqual(next, start);
  }
  // Even a random source that never moves anything still gives a new deal.
  assert.deepEqual(shuffleOrder([0, 1, 2], () => 0.999999), [1, 2, 0]);
  assert.deepEqual(shuffleOrder([0]), [0]);
});

test('shuffling moves colors between spots without changing ink or paper', () => {
  const palette = ['#aa0000', '#00aa00', '#0000aa', '#aaaa00'];
  const a = dealDesktop({ palette, ink: '#000000', paper: '#ffffff' });
  const b = dealDesktop({ palette, ink: '#000000', paper: '#ffffff', order: [3, 2, 1, 0] });
  assert.equal(b.gridTop, a.highlight);
  assert.equal(b.ink, a.ink);
  assert.equal(b.paper, a.paper);
  assert.deepEqual([...new Set(b.bars)].sort(), [...palette].sort());
});

test('lettering on a color picks whichever of ink and paper reads better', () => {
  assert.equal(readableOn('#ffe9a3', '#3b2a55', '#fffaf3'), '#3b2a55');
  assert.equal(readableOn('#20123a', '#3b2a55', '#fffaf3'), '#fffaf3');
  const vars = desktopVars({ palette: ['#20123a', '#ffe9a3'] });
  assert.equal(vars['--dk-bar-0'], '#ffe9a3');
  assert.equal(vars['--dk-on-bar-0'], DESKTOP_DEFAULT_INK);
  assert.equal(vars['--dk-on-bar-1'], DESKTOP_DEFAULT_PAPER);
});

test('changing one color keeps her shuffle; adding one resets it', () => {
  const look = { palette: ['#111111', '#222222', '#333333'], order: [2, 0, 1] };
  assert.deepEqual(withPalette(look, ['#111111', '#999999', '#333333']).order, [2, 0, 1]);
  assert.equal(withPalette(look, ['#111111', '#222222', '#333333', '#444444']).order, undefined);
});

test('outline, shadow and grid stay inside sane bounds', () => {
  assert.equal(desktopLine(undefined), 3);
  assert.equal(desktopLine({ line: 99 }), 6);
  assert.equal(desktopShadow({ shadow: 0 }), 0);
  assert.equal(desktopShadow({ shadow: -4 }), 0);
  assert.equal(desktopGrid({ grid: 0 }), 0);
  assert.equal(desktopGrid({ grid: 5 }), 16);
  const vars = desktopVars({ grid: 0, line: 2 });
  assert.equal(vars['--dk-grid-line'], 'transparent');
  assert.equal(vars['--dk-line'], '2px');
});

test('a locked color keeps its job through every shuffle', () => {
  const palette = ['#111111', '#222222', '#333333', '#444444', '#555555'];
  let look = withPin({ palette }, 'button', '#ef7fb3');
  assert.equal(dealDesktop(look).button, '#ef7fb3');
  assert.ok(isPinned(look, 'button'));
  let seed = 7;
  const random = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  for (let i = 0; i < 6; i++) {
    look = { ...look, order: shuffleOrder(desktopOrder(look), random) };
    assert.equal(dealDesktop(look).button, '#ef7fb3');
  }
  assert.notEqual(dealDesktop(look).highlight, '#ef7fb3');
});

test('locking pins the color a job is wearing now, and unlocking lets it go', () => {
  const look = { palette: ['#111111', '#222222', '#333333', '#444444'] };
  const wearing = dealDesktop(look).highlight;
  const locked = togglePin(look, 'highlight');
  assert.equal(locked.pins!.highlight, wearing);
  const free = togglePin(locked, 'highlight');
  assert.equal(free.pins, undefined);
  assert.ok(!isPinned(free, 'highlight'));
  assert.deepEqual(withPin(look, 'gridTop', 'not-a-color').pins, undefined);
});

test('night mode swaps to midnight paper and pale ink without touching her day colors', () => {
  const look = { ink: '#000000', paper: '#ffffff', night: true };
  const d = dealDesktop(look);
  assert.equal(d.ink, DESKTOP_NIGHT_INK);
  assert.equal(d.paper, DESKTOP_NIGHT_PAPER);
  assert.notEqual(d.white, '#ffffff');
  assert.equal(look.ink, '#000000');
  const day = dealDesktop({ ...look, night: false });
  assert.equal(day.ink, '#000000');
  assert.equal(day.white, '#ffffff');
  assert.equal(mixHex('#000000', '#ffffff', 0.5), '#808080');
});

test('window shape settings fall back to safe defaults and reach the page as variables', () => {
  assert.equal(desktopCorners({}), 14);
  assert.equal(desktopCorners({ corners: 99 }), 26);
  assert.equal(desktopShadowSide({ shadowSide: 'sideways' as never }), 'right');
  assert.equal(desktopDots({ dots: 'square' }), 'square');
  assert.equal(desktopTexture(undefined), 'plain');
  const day = desktopVars({ shadow: 6 });
  assert.equal(day['--dk-shadow'], '6px');
  assert.equal(day['--dk-sx'], '1');
  assert.equal(day['--dk-tex'], 'none');
  const left = desktopVars({ shadow: 6, shadowSide: 'left', corners: 4, texture: 'lines' });
  assert.equal(left['--dk-sx'], '-1');
  assert.equal(left['--dk-shadow'], '6px');
  assert.equal(left['--dk-corner'], '4px');
  assert.match(left['--dk-tex'], /^linear-gradient/);
  // "none" hides the shadow without forgetting how deep she had it.
  const none = { shadow: 6, shadowSide: 'none' as const };
  assert.equal(desktopVars(none)['--dk-shadow'], '0px');
  assert.equal(none.shadow, 6);
});

test('chat.cfg: a hand-picked strip beats the deal, auto hands it back, and unset strips emit empty variables', () => {
  const base: DesktopLook = { on: true };
  assert.equal(stripColor(base, '0'), dealDesktop(base).bars[1]);
  assert.equal(stripColor(base, 'user'), dealDesktop(base).highlight);
  const picked = withStrip(base, '1', '#112233');
  assert.equal(stripColor(picked, '1'), '#112233');
  assert.equal(desktopVars(picked)['--dk-strip-1'], '#112233');
  assert.match(desktopVars(picked)['--dk-on-strip-1'], /^#/);
  assert.equal(desktopVars(picked)['--dk-strip-0'], '');
  assert.deepEqual(withStrip(picked, '1', 'not a color'), picked);
  const back = withStrip(picked, '1', null);
  assert.equal(back.chat?.strips, undefined);
  assert.equal(desktopVars(back)['--dk-strip-1'], '');
});

test('chat.cfg: fill, run and straight fall back safely', () => {
  assert.equal(desktopFill({}), 'color');
  assert.equal(desktopFill({ chat: { fill: 'paper' } }), 'paper');
  assert.equal(desktopRun({ chat: { run: 'sideways' as never } }), 'every');
  assert.equal(desktopRun({ chat: { run: 'first' } }), 'first');
  assert.equal(desktopStraight({}), false);
  assert.equal(desktopStraight({ chat: { straight: true } }), true);
});

test('lettering on the highlight color flips to stay readable, and the size scales are emitted and clamped', () => {
  const dark = desktopVars({ on: true, pins: { highlight: '#5c0a3a' } });
  assert.equal(dark['--dk-on-highlight'], readableOn('#5c0a3a', dealDesktop({}).ink, dealDesktop({}).paper));
  assert.notEqual(dark['--dk-on-highlight'], dealDesktop({}).ink);
  const pale = desktopVars({ on: true, pins: { highlight: '#fff3b0' } });
  assert.equal(pale['--dk-on-highlight'], dealDesktop({}).ink);
  assert.equal(desktopVars({})['--dk-ts'], '1');
  assert.equal(desktopVars({ textScale: 120, titleScale: 150 })['--dk-ts'], '1.2');
  assert.equal(desktopVars({ textScale: 120, titleScale: 150 })['--dk-hs'], '1.5');
  assert.equal(desktopTextScale({ textScale: 900 }), 140);
  assert.equal(desktopTitleScale({ titleScale: 10 }), 80);
});

test('windows.cfg glass: solid by default, all or one of three mixes, and shuffle always moves the mix', () => {
  assert.equal(glassMode({}), null);
  assert.equal(desktopVars({})['--dk-glass-bg'], '');
  assert.equal(glassMode({ glass: { amount: 40 } }), 'all');
  assert.equal(glassMode({ glass: { amount: 40, mix: true, seed: 2 } }), 'mix2');
  assert.equal(glassMode({ glass: { amount: 0, mix: true } }), null);
  assert.equal(desktopGlass({ glass: { amount: 500 } }), 70);
  assert.match(desktopVars({ glass: { amount: 40 } })['--dk-glass-bg'], /60%, transparent\)$/);
  for (const seed of [0, 1, 2]) for (const r of [0, 0.99]) assert.notEqual(nextSeed(seed, () => r), seed);
});

test('windows.cfg overlays: one picture on every window, or dealt around; bad ids never reach a url', () => {
  assert.deepEqual(overlaySlots(undefined), [null, null, null]);
  assert.deepEqual(overlaySlots({ ids: ['a', 'b'] }), ['a', 'a', 'a']);
  assert.deepEqual(overlaySlots({ ids: ['a'], mix: true }), ['a', null, 'a']);
  assert.deepEqual(overlaySlots({ ids: ['a', 'b', 'c'], mix: true, seed: 1 }), ['b', 'c', 'a']);
  assert.deepEqual(overlayIds({ ids: ['ok-1', 'bad") url(x', 'b', 'c', 'd'] }), ['ok-1', 'b', 'c']);
  const vars = desktopVars({ barOverlay: { ids: ['abc'], strength: 80 } });
  assert.equal(vars['--dk-bar-ov-0'], 'url("/api/theme-assets/abc/file")');
  assert.equal(vars['--dk-bar-ov-a'], '0.8');
  assert.equal(vars['--dk-bd-ov-0'], 'none');
  assert.equal(vars['--dk-bar-ov-size'], '48px');
  assert.equal(desktopVars({ borderOverlay: { ids: ['abc'], size: 999 } })['--dk-bd-ov-size'], '160px');
});

test('grid lines take her color, and the message window can wear a picture', () => {
  assert.equal(desktopVars({ gridColor: '#ff00aa' })['--dk-grid-line'], '#ff00aa');
  assert.match(desktopVars({})['--dk-grid-line'], /^color-mix/);
  assert.equal(desktopVars({ grid: 0, gridColor: '#ff00aa' })['--dk-grid-line'], 'transparent');
  assert.equal(desktopVars({ gridColor: 'not a color' })['--dk-grid-line'].startsWith('color-mix'), true);
  assert.equal(chatBgId({}), null);
  assert.equal(chatBgId({ chatBg: { id: 'abc' } }), 'abc');
  assert.equal(chatBgFit({ chatBg: { id: 'abc' } }), 'fill');
  assert.equal(chatBgFit({ chatBg: { id: 'abc', fit: 'tile' } }), 'tile');
  assert.equal(chatBgTile({ chatBg: { size: 9999 } }), 240);
  assert.equal(chatBgSoften({}), 20);
  assert.equal(desktopVars({ chatBg: { id: 'a b' } })['--dk-chat-bg'], 'url("/api/theme-assets/a%20b/file")');
  assert.equal(desktopVars({})['--dk-chat-bg'], 'none');
});

test('a window picture is dealt to the three window groups with its wash and see-through white', () => {
  const none = desktopVars({});
  assert.equal(none['--dk-wb-0'], 'none');
  assert.equal(none['--dk-ww-0'], 'transparent');
  assert.equal(none['--dk-wv-0'], '#ffffff');
  const all = desktopVars({ winBg: { ids: ['pic'] } });
  assert.equal(all['--dk-wb-0'], 'url("/api/theme-assets/pic/file")');
  assert.equal(all['--dk-wb-2'], all['--dk-wb-0']);
  assert.match(all['--dk-ww-1'], /^color-mix\(in srgb, .+ 65%, transparent\)$/);
  assert.match(all['--dk-wv-1'], /39%, transparent\)$/);
  // Mix: slots are filled (slot 0 for the one window, slot 1 for the second); the stylesheet picks the windows.
  const mix = desktopVars({ winBg: { ids: ['pic'], mix: true } });
  assert.equal([0, 1, 2].filter((i) => mix[`--dk-wb-${i}`] === 'none').length, 0);
  const two = desktopVars({ winBg: { ids: ['a', 'b'], mix: true } });
  assert.equal(two['--dk-wb-1'], 'url("/api/theme-assets/b/file")');
  assert.equal(winBgMix({ winBg: { ids: ['a'], mix: true, seed: 2 } }), 2);
  assert.equal(winBgMix({ winBg: { ids: ['a'] } }), null);
  assert.equal(winBgCount({}), 1);
  assert.equal(winBgCount({ winBg: { count: 2 } }), 2);
  assert.equal(winBgTile({ winBg: { size: 5000 } }), 600);
  assert.equal(desktopVars({ winBg: { ids: ['a'], size: 400 } })['--dk-wb-size'], '400px');
  assert.equal(winBgFit({}), 'tile');
  assert.equal(winBgFit({ winBg: { ids: ['a'], fit: 'fill' } }), 'fill');
  assert.equal(winBgStrength({ winBg: { strength: 5 } }), 10);
});

test('the desk: pattern, fade and her own picture', async () => {
  const { desktopPattern, deskBackground, deskFade, patternLayers, deskPictureId, deskPictureTile } = await import('./desktop-look');
  assert.equal(desktopPattern(undefined), 'grid');
  assert.equal(desktopPattern({ grid: 0 }), 'plain', 'an older look with the grid off reads as plain');
  assert.equal(desktopPattern({ grid: 0, desk: { pattern: 'dots' } }), 'dots', 'her pick wins');
  assert.equal(desktopPattern({ desk: { pattern: 'nonsense' as never } }), 'grid');
  assert.equal(patternLayers('grid', '#000000', 34).length, 2);
  assert.equal(patternLayers('plain', '#000000', 34).length, 0);
  assert.match(patternLayers('dots', '#000000', 30)[0], /^radial-gradient\(#000000 3px/);
  assert.match(patternLayers('checkers', '#000000', 30)[0], /^conic-gradient/);
  assert.match(patternLayers('stripes', '#000000', 32)[0], /^repeating-linear-gradient\(45deg/);
  const d = dealDesktop(undefined);
  assert.equal(deskFade(undefined), true);
  assert.ok(deskBackground(undefined).endsWith(`linear-gradient(180deg, ${d.gridTop}, ${d.gridBottom})`));
  assert.ok(deskBackground({ desk: { fade: false } }).endsWith(`linear-gradient(${d.gridTop}, ${d.gridTop})`), 'no fade is one flat color');
  assert.equal(deskBackground({ desk: { pattern: 'plain' } }), `linear-gradient(180deg, ${d.gridTop}, ${d.gridBottom})`);
  assert.equal(deskPictureId({ desk: { picture: '../etc' } }), null, 'only a plain asset id is ever put in a url');
  assert.equal(deskBackground({ desk: { pattern: 'picture' } }), `linear-gradient(180deg, ${d.gridTop}, ${d.gridBottom})`, 'picture chosen but none hung yet: plain desk');
  assert.match(deskBackground({ desk: { pattern: 'picture', picture: 'abc123' } }), /^url\("\/api\/theme-assets\/abc123\/file"\) center\/cover no-repeat, /);
  assert.match(deskBackground({ desk: { pattern: 'picture', picture: 'abc123', fit: 'tile', size: 80, soften: 30 } }), /^linear-gradient\(color-mix\(in srgb, .* 30%, transparent\).*url\("\/api\/theme-assets\/abc123\/file"\) 0 0\/80px auto repeat, /);
  assert.equal(deskPictureTile({ desk: { size: 9999 } }), 400);
  assert.equal(desktopVars(undefined)['--dk-desk-bg'], deskBackground(undefined));
  assert.match(deskBackground({ gridColor: '#ff00aa' }), /#ff00aa 2px/);
});

test('app stickers and the taskbar: one color or rainbow, shape, names, clock', async () => {
  const { iconColors, iconShape, iconOneColor, taskbarNames, taskbarClock, desktopExtraAttrs } = await import('./desktop-look');
  assert.equal(iconColors(undefined), 'rainbow');
  assert.equal(iconShape(undefined), 'square');
  assert.equal(taskbarNames(undefined), true);
  assert.equal(taskbarClock(undefined), true);
  assert.deepEqual(desktopExtraAttrs(undefined), { dkIcons: null, dkIconshape: null, dkTasknames: null, dkClock: null, dkStars: null, dkPress: null, dkFireworks: null, dkGhost: null }, 'an untouched look sets nothing');
  assert.equal(iconOneColor(undefined), null);
  assert.equal(iconOneColor({ icons: { colors: 'one' } }), dealDesktop(undefined).button, 'one color with none picked wears the button color');
  assert.equal(iconOneColor({ icons: { colors: 'one', one: '#123456' } }), '#123456');
  assert.equal(iconOneColor({ icons: { colors: 'one', one: 'red' } }), dealDesktop(undefined).button, 'only a real hex is used');
  assert.deepEqual(desktopExtraAttrs({ icons: { colors: 'one', shape: 'round', names: false, clock: false } }), { dkIcons: 'one', dkIconshape: 'round', dkTasknames: 'off', dkClock: 'off', dkStars: null, dkPress: null, dkFireworks: null, dkGhost: null });
  assert.equal(desktopVars(undefined)['--dk-icon-one'], '', 'empty so the stylesheet falls back to the deal');
  assert.equal(desktopVars({ icons: { colors: 'one', one: '#123456' } })['--dk-icon-one'], '#123456');
});

test('sparkle: title stars, how a press moves, quest fireworks', async () => {
  const { sparkleStars, sparklePress, sparkleFireworks, desktopExtraAttrs } = await import('./desktop-look');
  assert.equal(sparkleStars(undefined), 'off');
  assert.equal(sparklePress(undefined), 'sink');
  assert.equal(sparkleFireworks(undefined), true);
  assert.equal(sparklePress({ sparkle: { press: 'explode' as never } }), 'sink');
  const attrs = desktopExtraAttrs({ sparkle: { stars: 'twinkle', press: 'squish', fireworks: false } });
  assert.equal(attrs.dkStars, 'twinkle');
  assert.equal(attrs.dkPress, 'squish');
  assert.equal(attrs.dkFireworks, 'off');
  const lib = (await import('node:fs')).readFileSync(new URL('./quest-fireworks.ts', import.meta.url), 'utf8');
  assert.match(lib, /dataset\.dkFireworks === 'off'/, 'the fireworks themselves obey the switch');
});

test('desk stars: her three hand-inked stars scatter over any desk pattern, off by default', async () => {
  const { deskBackground, sparkleDeskStars, DESK_STAR_TILES } = await import('./desktop-look');
  assert.equal(sparkleDeskStars(undefined), false);
  assert.ok(DESK_STAR_TILES.length >= 3);
  const plain = deskBackground({});
  assert.doesNotMatch(plain, /desk-stars/);
  const on = deskBackground({ sparkle: { desk: true } });
  for (const t of DESK_STAR_TILES) assert.ok(on.includes(t.url), `${t.url} is a layer`);
  assert.ok(on.indexOf('desk-stars') < on.indexOf('linear-gradient'), 'the stars sit on top of the grid');
  assert.ok(on.endsWith(plain), 'the pattern and color underneath are unchanged');
  const pic = deskBackground({ desk: { pattern: 'grid' }, sparkle: { desk: true } });
  assert.match(pic, /desk-stars\/twinkle-1\.gif/);
});

test('desk stars: a size slider that goes big', async () => {
  const { deskBackground, sparkleDeskStarSize } = await import('./desktop-look');
  assert.equal(sparkleDeskStarSize(undefined), 100);
  assert.equal(sparkleDeskStarSize({ sparkle: { deskSize: 400 } }), 400);
  assert.equal(sparkleDeskStarSize({ sparkle: { deskSize: 999 } }), 400);
  const big = deskBackground({ sparkle: { desk: true, deskSize: 400 } });
  assert.match(big, /wobble-1\.gif"\) 0 0\/1240px 1120px/);
});

test('the desk designs fade out over the bottom 15% (2026-12-10)', async () => {
  const { deskBackground, dealDesktop, DESK_FADE_FROM } = await import('./desktop-look');
  const d = dealDesktop({});
  assert.equal(DESK_FADE_FROM, 85);
  for (const pattern of ['grid', 'dots', 'stripes', 'checkers'] as const) {
    const bg = deskBackground({ desk: { pattern } });
    const veil = bg.indexOf(`linear-gradient(180deg, transparent 85%, ${d.gridBottom})`);
    assert.ok(veil >= 0, `${pattern}: a veil fading to the desk's bottom color`);
    assert.ok(veil < bg.lastIndexOf('linear-gradient(180deg, ' + d.gridTop), `${pattern}: over the design, under nothing but the desk color`);
  }
  assert.match(deskBackground({ desk: { pattern: 'grid', fade: false } }), new RegExp(`transparent 85%, ${d.gridTop.replace(/[#()]/g, '.')}\\)`), 'a flat desk fades to its one color');
  assert.ok(!deskBackground({ desk: { pattern: 'plain' } }).includes('transparent 85%'), 'nothing to fade on a plain desk');
  assert.ok(!deskBackground({ desk: { pattern: 'picture', picture: 'abc123' } }).includes('transparent 85%'), 'her picture is never faded');
});
