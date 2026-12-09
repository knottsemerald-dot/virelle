import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { abandonQuest, adventureState, beginQuest, detectRealm, drawSeeds, freshParty, nameRealm, parseNarratorJson, realmPrompt, releaseRealm, sameRealm, seedsPrompt, validSeeds } from './adventure.js';

function db() {
  const d = new Database(':memory:');
  d.exec(`CREATE TABLE threads (id TEXT, name TEXT, type TEXT, archived_at TEXT, last_activity_at TEXT, created_at TEXT);
    CREATE TABLE messages (thread_id TEXT, role TEXT, created_at TEXT, content TEXT, deleted_at TEXT);`);
  d.exec(readFileSync(new URL('../../migrations/058_adventure.sql', import.meta.url), 'utf8'));
  const t = new Date().toISOString();
  d.prepare('INSERT INTO threads VALUES (?,?,?,?,?,?)').run('home', 'Home', 'named', null, t, t);
  d.prepare('INSERT INTO threads VALUES (?,?,?,?,?,?)').run('b', 'BUILDING', 'named', null, t, t);
  d.prepare('INSERT INTO messages VALUES (?,?,?,?,?)').run('home', 'user', t, 'We land the boat in the Lantern Harbor fog', null);
  d.prepare('INSERT INTO messages VALUES (?,?,?,?,?)').run('b', 'user', t, 'fix the build pipeline', null);
  return d;
}
const realmJson = (name: string) => JSON.stringify({ name, blurb: 'Snow and lamplight.', mood: 'cozy uncanny', palette: { sky: '#101830', glow: '#cfe8ff', accent: '#f2b6d4' }, particles: 'snow', scene: 'a frozen village' });
const seedsJson = JSON.stringify({ seeds: [1, 2, 3].map(i => ({ title: `Seed ${i}`, hook: `Hook ${i}?`, tone: 'odd', danger: 'low', length: 'One evening', sigil: '❄' })) });

describe('adventure', () => {
  it('starts the party fresh at Level 2, 400 XP, with the real class limits', () => {
    const p = freshParty();
    assert.deepEqual(p.map(s => s.className), ['Lustwing', 'Blood Requiem', 'Mallard Warlord']);
    assert.ok(p.every(s => s.level === 2 && s.xp === 400 && s.hp === s.maxHp));
    const em = p[0].abilities;
    assert.equal(em.find(x => x.id === 'all-at-once')?.limit, 'encounter');
    assert.equal(em.find(x => x.id === 'tiny-tease')?.limit, 'round');
    assert.equal(em.find(x => x.id === 'little-way-in')?.limit, 'location');
  });

  it('reads only living rooms, places the party, and repaints when it moves', async () => {
    const d = db(); let seen = ''; const painted: string[] = [];
    const out = await detectRealm(d, async (_s, prompt) => { seen = prompt; return '```json\n' + realmJson('Lantern Harbor') + '\n```'; }, async (p) => { painted.push(p); return '/api/studio/gallery/x.png'; });
    assert.match(seen, /Lantern Harbor fog/);
    assert.doesNotMatch(seen, /build pipeline/, 'maintenance rooms stay out of the story');
    assert.equal(out.moved, true);
    assert.equal(out.state.realm?.name, 'Lantern Harbor');
    assert.equal(painted.length, 1);
    const again = await detectRealm(d, async () => realmJson('lantern harbor'), async (p) => { painted.push(p); return 'y'; });
    assert.equal(again.moved, false, 'same place, no repaint');
    assert.equal(painted.length, 1);
  });

  it('deals three seeds for the current place and drops them when the party moves', async () => {
    const d = db();
    await detectRealm(d, async () => realmJson('Lantern Harbor'));
    const s = await drawSeeds(d, async (_x, prompt) => { assert.match(prompt, /Lantern Harbor/); return seedsJson; });
    assert.equal(s.seeds.length, 3);
    await detectRealm(d, async () => realmJson('Halloween Town'));
    assert.equal(adventureState(d).seeds.length, 0, 'old place, old cards: gone');
  });

  it('a place the owner names is kept until she lets go of it', async () => {
    const d = db();
    await nameRealm(d, 'Krampus Hollow', async () => realmJson('Something Else'));
    assert.equal(adventureState(d).realm?.name, 'Krampus Hollow');
    const kept = await detectRealm(d, async () => realmJson('Elsewhere'));
    assert.equal(kept.state.realm?.name, 'Krampus Hollow');
    releaseRealm(d);
    const moved = await detectRealm(d, async () => realmJson('Elsewhere'));
    assert.equal(moved.state.realm?.name, 'Elsewhere');
  });

  it('begins one quest from a dealt card, and can abandon it', async () => {
    const d = db();
    await detectRealm(d, async () => realmJson('Lantern Harbor'));
    await drawSeeds(d, async () => seedsJson);
    const s = beginQuest(d, 1);
    assert.equal(s.quest?.seed.title, 'Seed 2');
    assert.throws(() => beginQuest(d, 0), /already underway/);
    assert.equal(abandonQuest(d).quest, null);
    assert.throws(() => beginQuest(d, 7), /Choose one/);
  });

  it('refuses a bad hand and parses chatty JSON', () => {
    assert.throws(() => validSeeds({ seeds: [{ title: 'x', hook: 'y' }] }), /bad hand/);
    assert.equal(parseNarratorJson('Sure! {"a":1} hope that helps').a, 1);
    assert.ok(sameRealm('Lantern Harbor!', 'lantern harbor'));
  });
  it('asks for the whole realm and epic, realm-wide seeds, never one room', () => {
    const r = realmPrompt('they bake in the galley', 'The Hearthship Galley');
    assert.match(r, /whole realm/); assert.match(r, /widen it to the realm/);
    const s = seedsPrompt({ name: 'The North Pole', blurb: 'Snow.', mood: 'x', palette: { sky: '#000', glow: '#fff', accent: '#f00' }, particles: 'snow', scene: 'x' }, '');
    assert.match(s, /EPIC/); assert.match(s, /whole of this realm/); assert.match(s, /never make a quest about a single kitchen/);
  });
  it('reads a familiar name as the storybook place, never real geography (2026-12-08)', async () => {
    const r = realmPrompt('', null);
    assert.match(r, /Christmas wonderland/); assert.match(r, /never real-world geography/); assert.match(r, /not arctic wilderness/);
    const { worldPrompt } = await import('./home-scene.js');
    assert.match(worldPrompt('', null, 'The North Pole'), /Christmas wonderland/);
  });
  it('repaints a known realm whose painting was cleared, without re-asking the narrator', async () => {
    const d = db();
    await detectRealm(d, async () => realmJson('The North Pole'), undefined, false, 'The North Pole');
    d.prepare("UPDATE adventure_world SET backdrop_url = NULL, backdrop_state = 'none' WHERE id = 1").run();
    let asked = false; let painted = '';
    const out = await detectRealm(d, async () => { asked = true; return realmJson('x'); }, async (p) => { painted = p; return '/pic.png'; }, false, 'The North Pole');
    await new Promise(r => setTimeout(r, 10));
    assert.equal(out.moved, false); assert.equal(asked, false); assert.ok(painted);
    assert.equal(adventureState(d).backdrop.url, '/pic.png');
  });
  it('takes the house world as truth and never guesses a different one from chat', async () => {
    const d = db();
    await detectRealm(d, async () => realmJson('Virelle'));
    assert.equal(adventureState(d).realm?.name, 'Virelle');
    let asked = '';
    const out = await detectRealm(d, async (_s, p) => { asked = p; return realmJson('A Gothic Kingdom'); }, undefined, false, 'The North Pole');
    assert.equal(out.moved, true);
    assert.equal(adventureState(d).realm?.name, 'The North Pole');
    assert.match(asked, /The party is in: The North Pole/);
    let called = false;
    const same = await detectRealm(d, async () => { called = true; return realmJson('Elsewhere'); }, undefined, false, 'the north pole');
    assert.equal(same.moved, false); assert.equal(called, false);
  });
});
