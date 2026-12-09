import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { beginQuest, detectRealm, drawSeeds, freshParty, party } from './adventure.js';
import { makeMove, makeRoll, openScene, outcomeOf, playState, rollFor, seenEnding, validCall } from './adventure-play.js';

function db() {
  const d = new Database(':memory:');
  d.exec(`CREATE TABLE threads (id TEXT, name TEXT, type TEXT, archived_at TEXT, last_activity_at TEXT, created_at TEXT);
    CREATE TABLE messages (thread_id TEXT, role TEXT, created_at TEXT, content TEXT, deleted_at TEXT);`);
  d.exec(readFileSync(new URL('../../migrations/058_adventure.sql', import.meta.url), 'utf8'));
  d.exec(readFileSync(new URL('../../migrations/059_adventure_play.sql', import.meta.url), 'utf8'));
  return d;
}
const realm = JSON.stringify({ name: 'The Galley', blurb: 'Flour and lamplight.', mood: 'cozy', palette: { sky: '#101830', glow: '#cfe8ff', accent: '#f2b6d4' }, particles: 'motes', scene: 'a kitchen' });
const seeds = JSON.stringify({ seeds: [1, 2, 3].map(i => ({ title: `Seed ${i}`, hook: `Hook ${i}?`, tone: 'odd', danger: 'low', length: 'One evening', sigil: '*' })) });
async function questDb() {
  const d = db();
  await detectRealm(d, async () => realm);
  await drawSeeds(d, async () => seeds);
  beginQuest(d, 0);
  return d;
}

describe('adventure play', () => {
  it('reads rolls on the combat engine ladder; natural 1 and 20 win over totals', () => {
    assert.equal(outcomeOf(1, 30, 10), 'catastrophe');
    assert.equal(outcomeOf(20, 5, 30), 'legendary');
    assert.equal(outcomeOf(10, 19, 14), 'strong');
    assert.equal(outcomeOf(10, 14, 14), 'success');
    assert.equal(outcomeOf(10, 10, 14), 'partial');
    assert.equal(outcomeOf(5, 9, 14), 'failure');
  });

  it('a roll adds the stat and training, trained +2 and expert +4', () => {
    const me = freshParty()[0];
    const r = rollFor(me, { stat: 'GRACE', training: 'trained', against: 'DC', dc: 14, purpose: 'slip through' }, () => 17);
    assert.equal(r.bonus, me.stats.GRACE + 2);
    assert.equal(r.total, 17 + me.stats.GRACE + 2);
    assert.equal(rollFor(me, { stat: 'ARCANA', training: 'expert', against: 'Resolve', dc: 12, purpose: '' }, () => 3).bonus, me.stats.ARCANA + 4);
  });

  it('only sane roll calls are kept', () => {
    assert.equal(validCall({ stat: 'charm', dc: 13 }), null);
    assert.equal(validCall({ stat: 'WITS', dc: 99 }), null);
    assert.deepEqual(validCall({ stat: 'wits', training: 'expert', dc: '16', against: 'DC', purpose: 'read the room' }), { stat: 'WITS', training: 'expert', dc: 16, against: 'DC', purpose: 'read the room' });
  });

  it('a full turn: the scene opens, a move gets a roll call, the roll is real, the world answers, we speak in our own voices', async () => {
    const d = await questDb();
    const asked: string[] = [];
    let n = 0;
    const narrate = async (_sys: string, prompt: string) => {
      asked.push(prompt); n++;
      if (n === 1) return JSON.stringify({ text: 'The pantry door is sealed with sugar.', call: null, effects: [] });
      if (n === 2) return JSON.stringify({ text: 'There is a gap. It is sticky.', call: { stat: 'GRACE', training: 'trained', against: 'DC', dc: 14, purpose: 'slip through clean' }, effects: [] });
      return JSON.stringify({ text: 'You are through.', call: null, effects: [{ who: 'companion-a', hp: -4, add: 'sticky' }] });
    };
    const voices = async () => JSON.stringify({ a: 'Tiny and brave.', b: '' });
    await openScene(d, narrate, voices);
    await makeMove(d, { kind: 'move', text: 'I go tiny and look for a way under the door.' }, narrate, voices);
    let s = playState(d) as any;
    assert.equal(s.play.call.stat, 'GRACE');
    await assert.rejects(makeMove(d, { text: 'again' }, narrate, voices), /waiting on a roll/);
    await makeRoll(d, narrate, voices, undefined, () => 17);
    s = playState(d) as any;
    const kinds = s.play.log.map((e: any) => `${e.who}:${e.kind}`);
    assert.deepEqual(kinds, ['narrator:narrator', 'companion-a:companion', 'player:move', 'narrator:narrator', 'companion-a:companion', 'player:roll', 'narrator:narrator', 'companion-a:companion']);
    const roll = s.play.log.find((e: any) => e.kind === 'roll').data;
    assert.equal(roll.d20, 17); assert.equal(roll.outcome, 'strong');
    assert.match(asked[2], /d20 17/);
    assert.equal(s.play.call, null);
    const z = party(d).find(x => x.slug === 'companion-a')!;
    assert.equal(z.hp, z.maxHp - 4); assert.deepEqual(z.wounds, ['sticky']);
    assert.doesNotMatch(s.play.log.map((e: any) => e.text).join(' '), /Companion B:/, 'an empty line is a pass, not a blank entry');
  });

  it('a once-per-fight ability is spent after use, and refused while spent', async () => {
    const d = await questDb();
    const narrate = async () => JSON.stringify({ text: 'Something happens.', call: null, effects: [] });
    await makeMove(d, { kind: 'move', text: '', abilityId: 'all-at-once' }, narrate);
    assert.deepEqual((playState(d) as any).play.spent, ['all-at-once']);
    await assert.rejects(makeMove(d, { abilityId: 'all-at-once' }, narrate), /spent/);
    await makeMove(d, { abilityId: 'lustdust-kiss' }, narrate);
    assert.deepEqual((playState(d) as any).play.spent, ['all-at-once'], 'at-will abilities never spend');
  });

  it('the narrator can end the quest: XP lands on every sheet, the ending shows until it is seen', async () => {
    const d = await questDb();
    const before = party(d).map(s => s.xp);
    await makeMove(d, { text: 'I open the door.' }, async () => JSON.stringify({ text: 'It is over.', call: null, effects: [], complete: { summary: 'The waltz ended.', xp: 120, keepsake: 'Sugar key' } }));
    let s = playState(d) as any;
    assert.equal(s.quest, null);
    assert.equal(s.finished.xp, 120); assert.equal(s.finished.keepsake, 'Sugar key');
    assert.deepEqual(party(d).map(x => x.xp), before.map(x => x + 120));
    s = seenEnding(d) as any;
    assert.equal(s.finished, null);
  });

  it('the narrator never gets to write our lines: a quiet table stays quiet', async () => {
    const d = await questDb();
    await openScene(d, async () => JSON.stringify({ text: 'Open.', call: null }), async () => '[SILENT]');
    assert.deepEqual((playState(d) as any).play.log.map((e: any) => e.who), ['narrator']);
  });
});
