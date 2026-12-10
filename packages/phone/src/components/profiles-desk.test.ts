import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { ProfilesDesk, badgeFile, badgeRole, type ProfilesDeskProps } from './ProfilesDesk';

const base: ProfilesDeskProps = {
  keys: ['one', 'two', 'user', 'fallback'],
  draft: {
    one: { name: 'Sample One', emoji: '🌙', image: '/api/files/a.webp' },
    two: { name: 'Sample Two', emoji: '⚡', image: null },
    user: { name: 'Sample Name', emoji: '🧡', image: '/api/files/u.webp' },
    fallback: { name: 'Narrator', emoji: '✨', image: null },
  },
  changed: 0, uploading: null, saving: false, saved: false, trouble: null, clearTrouble() {},
  setName() {}, setMark() {}, pickPhoto() {}, removePhoto() {}, undo() {}, save() {},
  leaving: false, keepEditing() {}, discardAndGo() {}, saveAndGo() {},
};
const draw = (over: Partial<ProfilesDeskProps> = {}) => renderToStaticMarkup(React.createElement(ProfilesDesk, { ...base, ...over }));

test('badge files and roles are named for who they belong to', () => {
  assert.equal(badgeFile('user', 'Anything'), 'you.badge');
  assert.equal(badgeFile('fallback', 'Narrator'), 'narrator.badge');
  assert.equal(badgeFile('one', 'Sample One'), 'sample_one.badge');
  assert.equal(badgeFile('one', ''), 'one.badge');
  assert.deepEqual(['user', 'fallback', 'one'].map(badgeRole), ['you', 'narration', 'lives here']);
});

test('every identity gets a badge with a photo, a name and a mark', () => {
  const html = draw();
  assert.match(html, /4 badges/);
  for (const file of ['sample_one.badge', 'sample_two.badge', 'you.badge', 'narrator.badge']) assert.ok(html.includes(file), file);
  assert.equal((html.match(/class="dk-pb-hole"/g) ?? []).length, 4);
  assert.equal((html.match(/replace photo/g) ?? []).length, 2);
  assert.equal((html.match(/add a photo/g) ?? []).length, 2);
  assert.equal((html.match(/>remove photo</g) ?? []).length, 2);
  assert.match(html, /value="Sample Two"/);
  assert.match(html, /No photo yet, so the mark shows in chat\./);
  assert.match(html, /The voice for lines nobody in particular says\./);
});

test('nothing to save means the save buttons rest, and a change wakes them', () => {
  const still = draw();
  assert.match(still, /disabled=""[^>]*>undo changes/);
  assert.match(still, /disabled=""[^>]*>SAVE BADGES/);
  const moved = draw({ changed: 2 });
  assert.match(moved, /2 unsaved/);
  assert.doesNotMatch(moved, /disabled=""[^>]*>SAVE BADGES/);
  assert.match(draw({ saved: true }), /saved ✓/);
  assert.match(draw({ changed: 1, saving: true }), /SAVING…/);
});

test('a photo on its way shows as developing and cannot be removed mid-flight', () => {
  const html = draw({ uploading: 'one' });
  assert.match(html, /developing…/);
  assert.equal((html.match(/>remove photo</g) ?? []).length, 1);
});

test('the little windows: marks, remove, trouble and leaving', () => {
  const mark = draw({ startLittle: { kind: 'mark', key: 'two' } });
  assert.match(mark, /pick_a_mark\.txt/);
  assert.match(mark, /or type one/);
  const remove = draw({ startLittle: { kind: 'remove', key: 'one' } });
  assert.match(remove, /remove_photo\.txt/);
  assert.match(remove, /KEEP IT/);
  assert.match(draw({ trouble: 'That photo didn&#x27;t upload.' }), /uh_oh\.txt/);
  const leaving = draw({ leaving: true, changed: 2 });
  assert.match(leaving, /unsaved\.txt/);
  assert.match(leaving, /You changed 2 badges/);
  for (const word of ['keep editing', 'discard', 'SAVE ▸']) assert.ok(leaving.includes(word), word);
  assert.doesNotMatch(draw(), /unsaved\.txt|uh_oh\.txt|pick_a_mark\.txt|remove_photo\.txt/);
});

test('the old profiles page is still there for the old look', () => {
  const source = readFileSync(new URL('./ProfilesPanel.tsx', import.meta.url), 'utf8');
  assert.match(source, /Save profiles/);
  assert.match(source, /if \(deskLookOn\(\)\)/);
});
