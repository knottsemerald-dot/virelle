import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AppTheme } from '../types';
import { desktopAppearance, desktopRenderTheme, permanentDesktop } from './desktop-theme';
import { DESKTOP_DEFAULT_INK, DESKTOP_DEFAULT_PAPER } from './desktop-look';

const saved: AppTheme = {
  mode: 'dark', id: 'cobalt', skin: 'cosmos', textOverride: '#ff00ff', accentOverride: '#00ff00', wallpaper: 'data:image/png;base64,AAAA',
  glass: { opacity: 40, blur: 20 }, type: { title: 'Fraunces', text: 'Inter' }, shapeRadius: 9,
  appearance: {
    version: 1,
    cards: { fill: { color: '#123456' } },
    controls: { buttons: { fill: { color: '#654321' } } },
    typography: { body: { font: 'Inter', size: 17, color: '#abcdef' }, title: { color: '#111111' } },
    chat: { user: { fill: { color: '#222222' }, layout: { maxWidth: 80 }, avatar: { size: 30, ringColor: '#333333' }, text: { size: 16, color: '#444444' } } },
    motion: { scale: 50 },
  },
};

test('with the look off the saved theme is rendered untouched', () => {
  assert.equal(desktopRenderTheme(saved), saved);
  assert.equal(desktopRenderTheme({ ...saved, desktopLook: { on: false } }).id, 'cobalt');
});

test('with the look on the house renders paper and ink, and the saved theme is not changed', () => {
  const before = JSON.stringify(saved);
  const out = desktopRenderTheme({ ...saved, desktopLook: { on: true } });
  assert.equal(JSON.stringify(saved), before);
  assert.equal(out.mode, 'light');
  assert.equal(out.id, 'custom');
  assert.equal(out.customColors!.light.panelBg, DESKTOP_DEFAULT_PAPER);
  assert.equal(out.customColors!.light.textMain, DESKTOP_DEFAULT_INK);
  assert.equal(out.customColors!.light.panelBorder, DESKTOP_DEFAULT_INK);
  assert.deepEqual(out.customColors!.dark, out.customColors!.light);
  assert.equal(out.skin, 'none');
  assert.equal(out.textOverride, null);
  assert.equal(out.accentOverride, null);
  assert.equal(out.wallpaper, undefined);
  assert.equal(out.glass!.opacity, 100);
  assert.equal(out.glass!.blur, 0);
  assert.equal(out.glass!.borderColor, DESKTOP_DEFAULT_INK);
});

test('her fonts, sizes, roundness and layout survive; old paint does not', () => {
  const out = desktopRenderTheme({ ...saved, desktopLook: { on: true } });
  assert.deepEqual(out.type, { title: 'Fraunces', text: 'Inter' });
  assert.equal(out.shapeRadius, 9);
  assert.deepEqual(out.appearance, {
    version: 1,
    typography: { body: { font: 'Inter' } },
    chat: { user: { layout: { maxWidth: 80 }, avatar: { size: 30 }, text: { size: 16 } } },
    motion: { scale: 50 },
  });
  assert.equal(desktopAppearance(undefined), undefined);
});

test('a shuffle changes her bubble color and keeps it readable', () => {
  const palette = ['#20123a', '#ffe9a3', '#f7b6d2'];
  const a = desktopRenderTheme({ ...saved, desktopLook: { on: true, palette } }).customColors!.light;
  const b = desktopRenderTheme({ ...saved, desktopLook: { on: true, palette, order: [1, 2, 0] } }).customColors!.light;
  assert.equal(a.userBubbleBg, '#f7b6d2');
  assert.equal(b.userBubbleBg, '#20123a');
  assert.equal(b.userBubbleText, DESKTOP_DEFAULT_PAPER);
  assert.equal(a.userBubbleText, DESKTOP_DEFAULT_INK);
});

test('the outline slider cannot push the glass border past its limit', () => {
  assert.equal(desktopRenderTheme({ ...saved, desktopLook: { on: true, line: 6 } }).glass!.borderWidth, 3);
  assert.equal(desktopRenderTheme({ ...saved, desktopLook: { on: true, line: 2 } }).glass!.borderWidth, 2);
});

test('the Desktop look is permanent: any theme that arrives gets it, and keeps its palette', () => {
  const on = { ...saved, desktopLook: { on: true, palette: ['#111111', '#222222'] } };
  assert.equal(permanentDesktop(on), on);
  assert.deepEqual(permanentDesktop({ ...saved, desktopLook: { on: false, palette: ['#111111', '#222222'], ink: '#000000' } }).desktopLook, { on: true, palette: ['#111111', '#222222'], ink: '#000000' });
  assert.deepEqual(permanentDesktop(saved).desktopLook, { on: true });
  assert.equal(permanentDesktop(saved).id, saved.id);
  assert.equal(saved.desktopLook, undefined);
});
