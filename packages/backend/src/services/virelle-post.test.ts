import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeVirellePostEdition, buildVirellePostEngravingPrompt, buildVirellePostEngravingRequest, buildVirellePostHouseDigest } from './virelle-post.js';

describe('Virelle Post edition contract', () => {
  it('keeps a rich edition while stripping unsafe source links and duplicate byline prefixes', () => {
    const edition = normalizeVirellePostEdition({
      editionDate: '2026-11-30', editionType: 'morning', worldLine: 'Moonlit House · Final edition',
      lead: { headline: 'Moonlit correspondent files dispatch', deck: 'A proper deck.', byline: 'By First Editor', body: 'One paragraph.' },
      briefs: [{ label: 'HOUSE BRIEF', headline: 'Ship remains gorgeous', summary: 'Confirmed.' }],
      beyond: [{ label: 'BEYOND THE VEIL', headline: 'Safe source', summary: 'A sourced item.', sourceName: 'Source', sourceUrl: 'https://example.com/story' }, { label: 'NOPE', headline: 'Bad source', summary: 'No javascript.', sourceUrl: 'javascript:alert(1)' }],
      primaryColumn: { title: 'The Fang Editorial', body: 'My opinion.' },
      secondaryColumn: { title: 'Second Desk', body: 'LOUD OPINION.' },
      useful: [{ label: 'WEATHER', value: 'Glowing surf' }], footer: 'Printed aboard the house press.',
    });
    assert.equal(edition.lead.byline, 'First Editor');
    assert.equal(edition.beyond[0].sourceUrl, 'https://example.com/story');
    assert.equal(edition.beyond[1].sourceUrl, undefined);
    assert.equal(edition.editionNumber, 1);
  });
  it('orders the lead picture with no chat style laid over it', () => {
    const request = buildVirellePostEngravingRequest({ headline: 'Robot crowned with a pom-pom', body: 'A desk robot in a hat.' });
    assert.equal(request.styleId, '');
    assert.match(request.prompt, /no full color/);
  });

  it('builds a monochrome engraving prompt from the lead scene without household likeness rules', () => {
    const prompt = buildVirellePostEngravingPrompt({ headline: 'Lighthouse cat elected mayor', imageScene: 'A cat in a sash on a harbor wall.' });
    assert.match(prompt, /Lighthouse cat elected mayor/);
    assert.match(prompt, /A cat in a sash/);
    assert.match(prompt, /wood engraving/);
    assert.match(prompt, /no typography/);
  });

  it('gathers recent activity across unarchived rooms and demotes maintenance rooms', () => {
    const fakeDb = {
      prepare(sql: string) {
        if (sql.includes('FROM threads')) {
          return { all: () => [
            { id: 't-den', name: 'Den', type: 'named' },
            { id: 't-quiet', name: 'Quiet', type: 'named' },
            { id: 't-build', name: 'BUILDING', type: 'named' },
          ] };
        }
        if (sql.includes('FROM messages')) {
          return {
            all: (threadId: string) => threadId === 't-den'
              ? [{ role: 'user', created_at: '2026-12-02T15:14:33Z', content: 'We made soup.' }]
              : threadId === 't-build'
                ? [{ role: 'user', created_at: '2026-12-02T07:00:00Z', content: 'Fix button' }]
                : [],
          };
        }
        return { all: () => [] };
      },
    };
    const digest = buildVirellePostHouseDigest(fakeDb as any, 30);
    const den = digest.rooms.find((r) => r.name === 'Den');
    const build = digest.rooms.find((r) => r.name === 'BUILDING');
    assert.ok(den && den.messages.length === 1);
    assert.equal(den.kind, 'living');
    assert.ok(build && build.kind === 'maintenance');
    assert.equal(digest.rooms.length, 2);
  });
});
