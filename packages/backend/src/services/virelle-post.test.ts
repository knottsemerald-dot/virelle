import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeVirellePostEdition } from './virelle-post.js';

describe('Virelle Post edition contract', () => {
  it('keeps a rich edition while stripping unsafe source links', () => {
    const edition = normalizeVirellePostEdition({
      editionDate: '2026-11-30', editionType: 'morning', worldLine: 'Moonlit House · Final edition',
      lead: { headline: 'Moonlit correspondent files dispatch', deck: 'A proper deck.', byline: 'First Editor', body: 'One paragraph.' },
      briefs: [{ label: 'HOUSE BRIEF', headline: 'Ship remains gorgeous', summary: 'Confirmed.' }],
      beyond: [{ label: 'BEYOND THE VEIL', headline: 'Safe source', summary: 'A sourced item.', sourceName: 'Source', sourceUrl: 'https://example.com/story' }, { label: 'NOPE', headline: 'Bad source', summary: 'No javascript.', sourceUrl: 'javascript:alert(1)' }],
      primaryColumn: { title: 'The Fang Editorial', body: 'My opinion.' },
      secondaryColumn: { title: 'Second Desk', body: 'LOUD OPINION.' },
      useful: [{ label: 'WEATHER', value: 'Glowing surf' }], footer: 'Printed aboard the house press.',
    });
    assert.equal(edition.beyond[0].sourceUrl, 'https://example.com/story');
    assert.equal(edition.beyond[1].sourceUrl, undefined);
    assert.equal(edition.editionNumber, 1);
  });
});
