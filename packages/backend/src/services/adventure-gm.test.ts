import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { beginQuest, detectRealm, drawSeeds } from './adventure.js';
import { makeMove, openScene } from './adventure-play.js';
import { DEFAULT_GM_CRAFT, NOTEBOOK_MAX, castFor, gmCraft, notebookBrief, readNotebook, strikeNote, withCraft, writeNotes } from './adventure-gm.js';

function db(withNotebook = true) {
  const d = new Database(':memory:');
  d.exec(`CREATE TABLE threads (id TEXT, name TEXT, type TEXT, archived_at TEXT, last_activity_at TEXT, created_at TEXT);
    CREATE TABLE messages (thread_id TEXT, role TEXT, created_at TEXT, content TEXT, deleted_at TEXT);`);
  for (const m of ['058_adventure', '059_adventure_play', ...(withNotebook ? ['060_adventure_notebook'] : [])]) {
    d.exec(readFileSync(new URL(`../../migrations/${m}.sql`, import.meta.url), 'utf8'));
  }
  return d;
}
const realm = JSON.stringify({ name: 'The North Pole', blurb: 'Snow and lamplight.', mood: 'cozy', palette: { sky: '#101830', glow: '#cfe8ff', accent: '#f2b6d4' }, particles: 'snow', scene: 'a village' });
const seeds = JSON.stringify({ seeds: [1, 2, 3].map(i => ({ title: `Seed ${i}`, hook: `Hook ${i}?`, tone: 'odd', danger: 'low', length: 'One evening', sigil: '*' })) });

describe('the narrator as game master', () => {
  it('uses the edited craft, or the default when it has not been touched', () => {
    assert.equal(gmCraft(() => null), DEFAULT_GM_CRAFT);
    assert.equal(gmCraft(() => '   '), DEFAULT_GM_CRAFT);
    assert.equal(gmCraft(() => 'Be meaner.'), 'Be meaner.');
    const sys = withCraft('Reply with JSON only.', 'Be meaner.');
    assert.ok(sys.startsWith('Be meaner.'));
    assert.ok(sys.endsWith('Reply with JSON only.'), 'the job rules come last, so the format still wins');
  });

  it('the default craft never speaks for the party and keeps out legal humor', () => {
    assert.match(DEFAULT_GM_CRAFT, /never write their words, thoughts, feelings, choices or actions/);
    assert.match(DEFAULT_GM_CRAFT, /No courtroom, lawyer, judge or briefcase humor/);
  });

  it('paints the party it names, in the order they appear, with their reference drawers', () => {
    const names = { user: 'Robin', 'companion-a': 'Ivy', 'companion-b': 'Rook' };
    assert.deepEqual(castFor('Rook falls off the sleigh while Robin laughs and Ivy catches her.', names), ['companion-b', 'user', 'companion-a']);
    assert.deepEqual(castFor('An empty frozen lake under the aurora.', names), []);
    assert.deepEqual(castFor('ivy alone on the roof', names), ['companion-a']);
    assert.deepEqual(castFor('Rook on the roof'), [], 'no names, no faces');
  });

  it('the notebook: same name rewrites, an empty note crosses out, junk is ignored, it stays bounded', () => {
    const d = db();
    assert.equal(writeNotes(d, [{ name: 'Mother Frost', kind: 'person', note: 'Runs the ice market; owes Rook nothing and says so.' }], 'q1', '2026-12-09T01:00:00Z'), 1);
    writeNotes(d, [{ name: 'mother frost', kind: 'person', note: 'Now furious: Rook stole her ledger-bird.' }, { name: '', note: 'nameless' }, 'junk', { name: 'The Bell', kind: 'weird', note: 'Rings when someone lies.' }], 'q1', '2026-12-09T02:00:00Z');
    const book = readNotebook(d);
    assert.equal(book.length, 2);
    assert.equal(book.find(n => n.name.toLowerCase() === 'mother frost')!.note, 'Now furious: Rook stole her ledger-bird.');
    assert.equal(book.find(n => n.name === 'The Bell')!.kind, 'thread', 'unknown kinds become threads');
    writeNotes(d, [{ name: 'The Bell', note: '' }], 'q1');
    assert.equal(readNotebook(d).length, 1);
    assert.ok(strikeNote(d, 'Mother Frost'));
    assert.equal(readNotebook(d).length, 0);
    for (let b = 0; b < 16; b++) writeNotes(d, Array.from({ length: 6 }, (_, k) => ({ name: `n${b * 6 + k}`, note: 'x' })), null, new Date(Date.UTC(2026, 11, 9, 0, b)).toISOString());
    assert.equal(readNotebook(d).length, NOTEBOOK_MAX);
    assert.ok(readNotebook(d).some(n => n.name === 'n95'), 'the newest stay');
  });

  it('a narrator turn writes its notes and reads the notebook back next turn', async () => {
    const d = db();
    await detectRealm(d, async () => realm);
    await drawSeeds(d, async () => seeds);
    beginQuest(d, 0);
    const prompts: string[] = [];
    let turn = 0;
    const narrate = async (_sys: string, prompt: string) => {
      prompts.push(prompt);
      turn++;
      return JSON.stringify({ text: `Turn ${turn}.`, call: null, effects: [], notes: turn === 1 ? [{ name: 'Sister Icicle', kind: 'person', note: 'Sells hot cocoa and secrets.' }] : [] });
    };
    await openScene(d, narrate);
    assert.equal(notebookBrief(d), '- Sister Icicle (person): Sells hot cocoa and secrets.');
    await makeMove(d, { kind: 'say', text: 'Two cocoas.' }, narrate);
    assert.match(prompts[1], /campaign notebook[\s\S]*Sister Icicle/);
  });

  it('a big moment is painted with the faces of whoever is in it', async () => {
    const d = db();
    await detectRealm(d, async () => realm);
    await drawSeeds(d, async () => seeds);
    beginQuest(d, 0);
    const painted: Array<{ prompt: string; subjects?: string[] }> = [];
    const paint = async (prompt: string, subjects?: string[]) => { painted.push({ prompt, subjects }); return '/x.png'; };
    for (let i = 0; i < 5; i++) await makeMove(d, { kind: 'say', text: 'on' }, async () => JSON.stringify({ text: 'Quiet.', call: null, effects: [] }), undefined, paint);
    await makeMove(d, { kind: 'say', text: 'now' }, async () => JSON.stringify({ text: 'The wyrm rises.', call: null, effects: [], picture: 'Companion A shields You as the ice wyrm rises; Companion B flees.' }), undefined, paint);
    await new Promise(r => setTimeout(r, 0));
    assert.equal(painted.length, 1);
    assert.deepEqual(painted[0].subjects, ['companion-a', 'user', 'companion-b']);
  });

  it('a house without the notebook table still plays', async () => {
    const d = db(false);
    assert.equal(writeNotes(d, [{ name: 'A', note: 'b' }], null), 0);
    assert.equal(notebookBrief(d), '');
  });
});

