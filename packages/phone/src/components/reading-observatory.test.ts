import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const read = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

test('Reading Observatory no longer houses Book Club (it lives in regular chats) and keeps attributed favorite quotes', () => {
  const app = read('./LibraryApp.tsx');
  const shell = read('../App.tsx');
  const rooms = read('./ReadingObservatoryRooms.tsx');
  assert.match(app, /title="Reading Observatory"/);
  assert.match(app, /Favorite Quotes/);
  assert.doesNotMatch(app, /onOpenBookClubThread/);
  assert.doesNotMatch(app, /api\/library\/book-club\/chat/);
  assert.doesNotMatch(shell, /onOpenBookClubThread/);
  assert.match(shell, /observatoryPreviousThreadId/);
  assert.match(shell, /leaveMessages/);
  assert.doesNotMatch(app, /BookClubRoom/);
  assert.doesNotMatch(app, /<LibraryBookClub/);
  assert.doesNotMatch(rooms, /BookClubChat/);
  assert.doesNotMatch(rooms, /RoomTalk/);
  assert.match(rooms, /api\/library\/favorite-quotes/);
  assert.match(rooms, /item\.by === 'owner' \? 'You'/);
});
