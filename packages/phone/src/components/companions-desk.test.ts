import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { CompanionsDesk, type CompanionsDeskProps } from './CompanionsDesk';
import { COMPANION_MARKS, markSlug } from '../lib/companion-marks';

const noop = async () => {};
const row = (id: string, name: string, more: object = {}) => ({ id, slug: id, display_name: name, color: '#7c3aed', emoji: '🦇', avatar_url: null, phone: null, bio: null, status: null, model: null, model_autonomous: null, effort: null, ...more });
const base: CompanionsDeskProps = {
  onClose() {}, themeConfig: {} as never, themeMode: 'light', companions: [], loading: false, error: null, clearError() {}, saving: null, savedId: null,
  voiceIds: {}, setVoiceId() {}, saveVoiceId: noop, setField() {}, update: noop, remove: noop,
  draft: { name: '', slug: '', emoji: '💬', color: '#6366f1' }, setDraft() {}, add: async () => true, pickPhoto() {}, crop: null,
  renderModel: (c, tier) => React.createElement('span', { 'data-model': `${c.id}:${tier}` }),
};
const draw = (over: Partial<CompanionsDeskProps>) => renderToStaticMarkup(React.createElement(CompanionsDesk, { ...base, ...over }));
const two = [row('ivy', 'Ivy', { phone: '555-0114', bio: 'Draws on things.' }), row('rook', 'Rook', { color: '#10b981', emoji: '🦆' })];

test('the roster lists everyone and a dashed plus, and opens on the first one', () => {
  const html = draw({ companions: two });
  assert.match(html, /companions\.exe/);
  assert.match(html, /2 live here/);
  assert.match(html, /aria-selected="true"[^>]*>.*?Ivy/s);
  assert.match(html, /aria-label="Add a new companion"/);
  assert.match(html, /ivy\.id/);
  assert.doesNotMatch(html, /rook\.id/);
  assert.match(html, /ivy · 555-0114/);
});

test('one companion shows four windows with every box the old page had', () => {
  const html = draw({ companions: two, voiceIds: { ivy: 'abc' } });
  for (const name of ['ivy.id', 'about_ivy.txt', 'mind.cfg', 'voice.key']) assert.ok(html.includes(name), name);
  for (const label of ['aria-label="Name"', 'aria-label="Phone"', 'aria-label="Bio"', 'aria-label="Voice ID (ElevenLabs)"', "Change Ivy&#x27;s photo", "Change Ivy&#x27;s mark", "Change Ivy&#x27;s color"]) assert.ok(html.includes(label), label);
  assert.match(html, /data-model="ivy:interactive"/);
  assert.match(html, /data-model="ivy:autonomous"/);
  assert.match(html, /Draws on things\./);
  assert.match(html, /on file/);
  assert.match(html, /type="password"/);
  assert.doesNotMatch(html, /abc<\/|>abc</);
  assert.match(html, /delete ivy…/);
});

test('tapping another face is their card, in their color, with no phone said plainly', () => {
  const html = draw({ companions: two, startOn: 'rook' });
  assert.match(html, /rook\.id/);
  assert.match(html, /rook · no phone/);
  assert.match(html, /#10b981 ▸/);
  assert.match(html, /none yet/);
  assert.doesNotMatch(html, /ivy\.id/);
});

test('no photo means an initial on their color, never a picture fetched from somewhere else', () => {
  const html = draw({ companions: two });
  assert.doesNotMatch(html, /<img/);
  assert.doesNotMatch(html, /picsum/);
  assert.doesNotMatch(readFileSync(new URL('./CompanionsApp.tsx', import.meta.url), 'utf8'), /picsum/);
  const withPhoto = draw({ companions: [row('ivy', 'Ivy', { avatar_url: 'data:image/png;base64,AAAA' })] });
  assert.match(withPhoto, /<img src="data:image\/png;base64,AAAA"/);
});

test('the pill says saving while a write is out and saved once the house kept it', () => {
  assert.match(draw({ companions: two, saving: 'ivy' }), /saving…/);
  const kept = draw({ companions: two, savedId: 'ivy' });
  assert.match(kept, /saved ✓/);
  assert.doesNotMatch(draw({ companions: two }), /saved ✓|saving…/);
  assert.doesNotMatch(draw({ companions: two, savedId: 'rook' }), /saved ✓/);
});

test('delete asks in its own window, with keeping them as the big button', () => {
  const html = draw({ companions: two, startLittle: { kind: 'delete', who: 'ivy' } });
  assert.match(html, /are_you_sure\.txt/);
  assert.match(html, /Delete <b>ivy<\/b>\? This cannot be undone\./);
  assert.match(html, /class="dk-lbig"[^>]*>KEEP IVY/);
  assert.match(html, /class="dk-jbtn"[^>]*>delete</);
});

test('the mark window marks the one in use, even one the list never had', () => {
  assert.ok(!COMPANION_MARKS.includes('🦇'));
  const html = draw({ companions: two, startLittle: { kind: 'mark', who: 'ivy' } });
  assert.match(html, /pick_a_mark\.txt/);
  assert.match(html, /aria-pressed="true"[^>]*>🦇/);
  assert.equal((html.match(/aria-pressed="true"/g) || []).length, 1);
});

test('the color window offers the six quick ones and writes nothing until done', () => {
  const html = draw({ companions: two, startLittle: { kind: 'color', who: 'ivy' } });
  assert.match(html, /mix_a_color\.txt/);
  assert.equal((html.match(/aria-label="Use #/g) || []).length, 6);
  assert.match(html, /aria-pressed="true"[^>]*aria-label="Use #7c3aed"|aria-label="Use #7c3aed"[^>]*aria-pressed="true"/);
  assert.match(html, /DONE ▸/);
});

test('moving someone in: a blank card that cannot be sent without a name', () => {
  const empty = draw({ companions: two, startOn: 'new' });
  assert.match(empty, /new_resident\.txt/);
  assert.match(empty, /id: …/);
  assert.match(empty, /disabled=""[^>]*>MOVE IN ▸/);
  const named = draw({ companions: two, startOn: 'new', draft: { name: 'Moth', slug: 'moth', emoji: '💬', color: '#ec4899' } });
  assert.match(named, /id: moth/);
  assert.doesNotMatch(named, /disabled=""[^>]*>MOVE IN ▸/);
  assert.match(draw({ companions: two, startOn: 'new', saving: 'new', draft: { name: 'Moth', slug: 'moth', emoji: '💬', color: '#ec4899' } }), /disabled=""[^>]*>MOVING IN…/);
  assert.equal(markSlug('Sister Mary 2!'), 'sistermary2');
});

test('waiting, nobody home, and a failed save each say so', () => {
  assert.match(draw({ loading: true }), /Finding everyone…/);
  assert.match(draw({}), /Nobody lives here yet/);
  const bad = draw({ companions: two, error: 'Failed to save: HTTP 500' });
  assert.match(bad, /uh_oh\.txt/);
  assert.match(bad, /role="alert"[^>]*>Failed to save: HTTP 500/);
});

test('the crop window keeps its three choices', () => {
  const html = draw({ companions: two, crop: { src: 'data:image/png;base64,AAAA', crop: { x: 0, y: 0 }, zoom: 1, setCrop() {}, setZoom() {}, onCropComplete() {}, cancel() {}, useFull() {}, apply() {} } });
  assert.match(html, /crop_photo\.exe/);
  assert.match(html, /aria-label="Zoom"/);
  assert.match(html, />cancel</);
  assert.match(html, />use the whole picture</);
  assert.match(html, />APPLY ▸</);
});
