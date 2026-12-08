import { test } from 'node:test';
import assert from 'node:assert/strict';
import { draftLifeQuests, parseQuestDrafts } from './life-quest-draft.js';
import { QuestError } from './life-quests.js';

const good = JSON.stringify({ quests: [{ title: 'Slay the Dish Hydra', task: 'wash the dishes', category: 'dominion', xp: 10 }] });
const db = {} as never;

test('the Forge uses the selected chat model when it answers properly', async () => {
  let helperCalls = 0;
  const quests = await draftLifeQuests(db, 'dishes', { native: async () => good, helper: async () => { helperCalls++; return good; } });
  assert.equal(quests.length, 1);
  assert.equal(quests[0].task, 'wash the dishes');
  assert.equal(helperCalls, 0);
});

test('when the selected model cannot draft, the house helper sorts the dump instead', async () => {
  const quests = await draftLifeQuests(db, 'dishes', { native: async () => { throw new Error('unavailable'); }, helper: async () => '```json\n' + good + '\n```' });
  assert.equal(quests[0].title, 'Slay the Dish Hydra');
  const again = await draftLifeQuests(db, 'dishes', { native: async () => 'sure! here are your quests', helper: async () => good });
  assert.equal(again.length, 1);
});

test('when both fail she gets a plain error and nothing is added', async () => {
  await assert.rejects(
    draftLifeQuests(db, 'dishes', { native: async () => { throw new Error('x'); }, helper: async () => { throw new Error('y'); } }),
    (e: unknown) => e instanceof QuestError && e.status === 502,
  );
  await assert.rejects(draftLifeQuests(db, '   ', { native: async () => good, helper: async () => good }), QuestError);
  assert.throws(() => parseQuestDrafts('{"quests":[]}'));
});
