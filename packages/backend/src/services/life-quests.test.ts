import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { categoryLevel, createLifeQuestStore, lifeQuestStoreFor, questContextLine, spreadRooms } from './life-quests.js';

test('category levels follow the 50, 75, 100 XP curve', () => {
  assert.deepEqual(categoryLevel(49), { level: 0, current: 49, needed: 50 });
  assert.deepEqual(categoryLevel(50), { level: 1, current: 0, needed: 75 });
  assert.deepEqual(categoryLevel(125), { level: 2, current: 0, needed: 100 });
});

test('completing a quest awards XP once and removes it from Today', () => {
  const db = new Database(':memory:');
  const store = createLifeQuestStore(db);
  let state = store.add([{ title: 'Kindle the Hearth', task: 'Wash the dishes', category: 'dominion', xp: 20, bucket: 'main' }]);
  assert.equal(state.quests.length, 1);
  const id = state.quests[0].id;
  state = store.change(id, 'complete', {});
  assert.equal(state.quests.length, 0);
  assert.equal(state.totalXp, 20);
  state = store.change(id, 'complete', {});
  assert.equal(state.totalXp, 20);
  db.close();
});

test('an unfinished quest from an earlier day is carried forward without penalty', () => {
  const db = new Database(':memory:');
  const store = createLifeQuestStore(db);
  let state = store.add([{ title: 'Open the Gate', task: 'Make the call', category: 'bonds', xp: 10, bucket: 'side' }]);
  db.prepare("UPDATE life_quests SET scheduledDate='2020-01-01' WHERE id=?").run(state.quests[0].id);
  state = store.state();
  assert.equal(state.quests[0].carried, true);
  assert.equal(state.totalXp, 0);
  db.close();
});

test('crossing a level creates three sealed choices and only the chosen reward survives', () => {
  const db = new Database(':memory:');
  const store = createLifeQuestStore(db);
  let state = store.add([
    { title: 'First Flame', task: 'Make one thing', category: 'artistry', xp: 30, bucket: 'main' },
    { title: 'Second Flame', task: 'Finish one thing', category: 'artistry', xp: 20, bucket: 'main' },
  ]);
  state = store.change(state.quests[0].id, 'complete', {});
  state = store.change(state.quests[0].id, 'complete', {});
  assert.equal(state.pendingRewards.length, 1);
  assert.equal(state.pendingRewards[0].choices.length, 3);
  assert.equal('title' in state.pendingRewards[0].choices[0], false);
  state = store.chooseReward(state.pendingRewards[0].id, state.pendingRewards[0].choices[1].id);
  assert.equal(state.pendingRewards.length, 0);
  assert.equal(state.collection.length, 1);
  assert.equal(state.collection[0].kind, 'digital');
  db.close();
});

test('One Room a Day is off until switched on', () => {
  const db = new Database(':memory:');
  const store = createLifeQuestStore(db);
  assert.equal(store.state().quests.length, 0);
  assert.equal(store.state().roomADay.enabled, false);
  db.close();
});

test('One Room a Day hands out one room per day, rotating, as a 20 XP Dominion main quest', () => {
  const db = new Database(':memory:');
  const store = createLifeQuestStore(db);
  let state = store.setRooms({ enabled: true, rooms: ['Kitchen', 'Bathroom'] });
  const room = state.quests.filter((q) => q.roomADay);
  assert.equal(room.length, 1);
  assert.match(room[0].title, /Kitchen/);
  assert.equal(room[0].category, 'dominion');
  assert.equal(room[0].xp, 20);
  assert.equal(room[0].bucket, 'main');
  // Asking again the same day never adds a second room.
  assert.equal(store.state().quests.filter((q) => q.roomADay).length, 1);
  // Cleared today: tomorrow brings the next room.
  store.change(room[0].id, 'complete', {});
  assert.equal(store.state().quests.filter((q) => q.roomADay).length, 0, 'done for today');
  db.prepare("UPDATE life_room_a_day SET lastDate='2020-01-01'").run();
  state = store.state();
  const next = state.quests.filter((q) => q.roomADay);
  assert.equal(next.length, 1);
  assert.match(next[0].title, /Bathroom/);
  db.close();
});

test('an unfinished room just waits: no second room piles on top, no penalty', () => {
  const db = new Database(':memory:');
  const store = createLifeQuestStore(db);
  const first = store.setRooms({ enabled: true, rooms: ['Kitchen', 'Bathroom'] }).quests.find((q) => q.roomADay)!;
  db.prepare("UPDATE life_quests SET scheduledDate='2020-01-01' WHERE id=?").run(first.id);
  db.prepare("UPDATE life_room_a_day SET lastDate='2020-01-01'").run();
  const rooms = store.state().quests.filter((q) => q.roomADay);
  assert.equal(rooms.length, 1);
  assert.equal(rooms[0].id, first.id);
  assert.equal(rooms[0].carried, true);
  db.close();
});

test('skipping a room for the day does not bring it back until tomorrow', () => {
  const db = new Database(':memory:');
  const store = createLifeQuestStore(db);
  const first = store.setRooms({ enabled: true, rooms: ['Kitchen'] }).quests.find((q) => q.roomADay)!;
  store.change(first.id, 'delete', {});
  assert.equal(store.state().quests.filter((q) => q.roomADay).length, 0);
  db.close();
});

test('the line the companions are shown counts open quests, names the room, and lists the rest', () => {
  const db = new Database(':memory:');
  const store = lifeQuestStoreFor(db);
  assert.equal(lifeQuestStoreFor(db), store);
  assert.equal(questContextLine(store.state()), '**Quests:** none open today');

  store.setRooms({ enabled: true, rooms: ['Kitchen'] });
  store.add([
    { title: 'Bind the Bear', task: 'Rebind the Arden book', category: 'artistry', xp: 20 },
    { title: 'Leaf Patrol', task: 'Water the milkweed', category: 'vitality', xp: 5 },
  ]);
  const line = questContextLine(store.state());
  assert.match(line, /^\*\*Quests:\*\* 3 open today \| today's room: Kitchen \| /);
  assert.match(line, /Bind the Bear \(artistry 20\), Leaf Patrol \(vitality 5\)$/);
  assert.doesNotMatch(line, /Room of the Day/);

  assert.match(questContextLine(store.state(), 1), /Bind the Bear \(artistry 20\), and 1 more$/);

  const room = store.state().quests.find((q) => q.roomADay)!;
  const after = questContextLine(store.change(room.id, 'complete', undefined));
  assert.match(after, /2 open today \| today's room is settled \| /);
  assert.match(after, /1 reward vault waiting|Leaf Patrol/);
});
