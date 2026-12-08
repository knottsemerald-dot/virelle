import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deskProgramName } from './DeskChrome';

test('a room title becomes a program name', () => {
  assert.equal(deskProgramName('Pigeon Post'), 'pigeon_post.exe');
  assert.equal(deskProgramName('Journal'), 'journal.exe');
  assert.equal(deskProgramName('X-Ray'), 'x_ray.exe');
  assert.equal(deskProgramName('  '), 'room.exe');
});

test('the shared shell draws the desk window and taskbar, and the Reader stays plain', () => {
  const shell = readFileSync(new URL('./AppShell.tsx', import.meta.url), 'utf8');
  assert.match(shell, /useContext\(DeskShellContext\)/);
  assert.match(shell, /if \(desk && !plain\)/);
  assert.match(shell, /<DeskTaskbar /);
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.match(app, /<DeskShellContext\.Provider value=\{theme\.desktopLook\?\.on \?/);
  const lib = readFileSync(new URL('./LibraryApp.tsx', import.meta.url), 'utf8');
  assert.match(lib, /hideNowPlaying\n\s+plain\n/);
});
