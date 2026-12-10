import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { DeskMessageTools, DeskReactionTags, DeskReactWindow, findEmoji, withRecent, readRecent, speakTroubleWords, type DeskMessageToolsProps } from './MessageTools';
import { EMOJI_WORDS } from '../lib/emoji-words';
import { STANDARD_EMOJIS } from '../lib/emoji';

const noop = () => {};
const theirs: DeskMessageToolsProps = {
  mine: false, starred: false, playing: false, loadingAudio: false, speakHint: 'Read aloud', ask: null,
  onReact: noop, onStar: noop, onCopy: noop, onReply: noop, onSpeak: noop, onAskReroll: noop, onAskDelete: noop, onReroll: noop, onDelete: noop, onKeep: noop,
};
const tools = (over: Partial<DeskMessageToolsProps> = {}) => renderToStaticMarkup(React.createElement(DeskMessageTools, { ...theirs, ...over }));
const keys = (html: string) => [...html.matchAll(/aria-label="([^"]+)"/g)].map((m) => m[1]);

test('a companion message gets seven keys, delete last and set apart', () => {
  const html = tools();
  assert.deepEqual(keys(html).slice(1), ['React', 'Star', 'Copy', 'Reply', 'Read aloud', 'Write this reply again', 'Delete']);
  assert.match(html, /class="dk-mt-k dk-mt-del"[^>]*aria-label="Delete"/);
});

test('her own message gets star, copy, reply, edit, delete and hangs from the right', () => {
  const html = tools({ mine: true, onReact: undefined, onSpeak: undefined, onAskReroll: undefined, onEdit: noop });
  assert.deepEqual(keys(html).slice(1), ['Star', 'Copy', 'Reply', 'Edit', 'Delete']);
  assert.match(html, /data-mine="true"/);
});

test('a starred message keeps its key lit, and read-aloud turns into stop while playing', () => {
  assert.match(tools({ starred: true }), /data-on="true"[^>]*aria-pressed="true"[^>]*aria-label="Remove star"/);
  assert.match(tools({ playing: true }), /data-play="true"[^>]*aria-label="Stop reading"/);
  assert.match(tools({ loadingAudio: true }), /disabled=""[^>]*aria-label="Read aloud"/);
});

test('delete and write-again ask in their own small windows', () => {
  const del = tools({ ask: 'delete' });
  assert.match(del, /delete\.txt/); assert.match(del, /can&#x27;t be brought back/); assert.match(del, />keep it</); assert.match(del, />DELETE</);
  const again = tools({ ask: 'reroll' });
  assert.match(again, /again\.txt/); assert.match(again, />WRITE AGAIN</);
  assert.doesNotMatch(again, /also removes/);
  assert.match(tools({ ask: 'reroll', rerollRemoves: 4 }), /also removes the 3 after it/);
  assert.doesNotMatch(del, /role="toolbar"/);
});

test('a read-aloud that fails says why instead of doing nothing', () => {
  const html = tools({ trouble: speakTroubleWords('voice_unavailable') });
  assert.match(html, /no_sound\.txt/); assert.match(html, /No voice is set up yet/); assert.match(html, /role="alert"/);
  assert.match(speakTroubleWords('TTS failed: HTTP 401'), /didn&#x27;t accept the key|didn't accept the key/);
  assert.match(speakTroubleWords('quota exceeded'), /allowance has run out/);
  assert.match(speakTroubleWords(''), /didn't say why/);
  assert.match(speakTroubleWords('something odd'), /something odd/);
});

test('reactions are tags you can tap off, and house emoji show as pictures', () => {
  const html = renderToStaticMarkup(React.createElement(DeskReactionTags, { reactions: ['🔥', ':wave:'], mine: false, onToggle: noop, custom: [{ id: '1', shortcode: 'wave', url: '/w.png' } as never] }));
  assert.equal((html.match(/class="dk-mt-tag"/g) ?? []).length, 2);
  assert.match(html, /<img src="\/w\.png"/);
  assert.match(html, /Remove reaction 🔥/);
});

test('react.exe is one row until more is opened, then a drawer with three tabs and a find line', () => {
  const shut = renderToStaticMarkup(React.createElement(DeskReactWindow, { quick: ['❤️', '👍', '🔥', '😂', '😮'], target: 'this message', onPick: noop, onClose: noop }));
  assert.match(shut, /react\.exe/); assert.match(shut, /to this message/);
  assert.equal((shut.match(/class="dk-react-q"/g) ?? []).length, 5);
  assert.match(shut, /<b>more<\/b>/); assert.doesNotMatch(shut, /dk-react-tabs/);
  const open = renderToStaticMarkup(React.createElement(DeskReactWindow, { quick: ['❤️'], target: 'this message', onPick: noop, onClose: noop, startOpen: true }));
  for (const tab of ['>recent<', '>all<', '>ours<']) assert.ok(open.includes(tab), tab);
  assert.match(open, /<b>less<\/b>/); assert.match(open, /type a word, like fire/); assert.match(open, /smileys/);
  const ours = renderToStaticMarkup(React.createElement(DeskReactWindow, { quick: ['❤️'], target: 'x', onPick: noop, onClose: noop, startOpen: true, startTab: 'ours' }));
  assert.match(ours, /Nothing of ours yet/);
  const recent = renderToStaticMarkup(React.createElement(DeskReactWindow, { quick: ['❤️'], target: 'x', onPick: noop, onClose: noop, startOpen: true, startTab: 'recent' }));
  assert.match(recent, /will collect here/);
});

test('recent keeps the newest first without repeats, and find reads the word list', () => {
  assert.deepEqual(withRecent(['🔥', '😂'], '😂'), ['😂', '🔥']);
  assert.equal(withRecent(Array.from({ length: 30 }, (_, i) => String(i)), 'x').length, 24);
  assert.deepEqual(readRecent(), []);
  assert.ok(findEmoji(EMOJI_WORDS, 'fire').includes('🔥'));
  assert.ok(findEmoji(EMOJI_WORDS, 'bat').includes('🦇'));
  assert.deepEqual(findEmoji(EMOJI_WORDS, '   '), []);
  assert.deepEqual(findEmoji(EMOJI_WORDS, 'zzzqqq'), []);
  for (const e of STANDARD_EMOJIS) assert.ok(EMOJI_WORDS[e], `no words for ${e}`);
});

test('the old pill and sheet are still there for the old look', () => {
  const source = readFileSync(new URL('./MessageBubble.tsx', import.meta.url), 'utf8');
  assert.match(source, /\{!deskLook && isGroupLast && <div className=\{cn\(/);
  assert.match(source, /showReactions && !deskLook &&/);
});

test('a sound the phone held back offers to play it, without sending her hunting for the speaker', () => {
  const held = tools({ trouble: 'Your phone held the sound back. It is ready: tap PLAY IT.', onRetrySpeak: () => {} });
  assert.match(held, /no_sound\.txt/); assert.match(held, />PLAY IT</);
  assert.doesNotMatch(tools({ trouble: speakTroubleWords('voice_unavailable') }), />PLAY IT</);
  const src = readFileSync(new URL('./MessageBubble.tsx', import.meta.url), 'utf8');
  const fn = src.slice(src.indexOf('const handlePlayAudio'), src.indexOf('// Smart Sticker Detection'));
  assert.ok(fn.indexOf('audio.src = SILENT_BLIP') < fn.indexOf('await fetch('), 'the player is started inside the tap, before the wait');
  assert.ok(fn.indexOf('if (audioElement && audioBlobUrl)') < fn.indexOf('await fetch('), 'a fetched sound is replayed, not fetched again');
});
