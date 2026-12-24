import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { gradeListing, gradeShelf, shelfFindings, shelfGradeWord, type ShelfReading } from './shelf-check.js';

const thirteen = ['moth sticker sheet', 'holo vinyl decal', 'journal stickers', 'witchy planner', 'laptop decal', 'water bottle art', 'gift for reader', 'dark academia', 'bookish merch', 'kindle sticker', 'cottagecore bug', 'luna moth art', 'waterproof vinyl'];
const long = 'Six moths on one sheet. '.repeat(20);
const fine: ShelfReading = { listingId: 1, title: 'Moth Sticker Sheet: Holographic Waterproof Vinyl', description: long, tags: thirteen, kind: 'physical', photos: 6, photosNoAlt: 0, videos: 1, views: 40, favorites: 3, thumb: null };
const ids = (l: Partial<ShelfReading>, numbers = {}) => shelfFindings({ ...fine, ...l }, numbers).map(f => f.id);

describe('the shelf check', () => {
  it('finds nothing wrong with a listing that follows Etsy\'s advice', () => {
    const grade = gradeListing(fine);
    assert.deepEqual([grade.score, grade.grade, grade.fix, grade.also], [100, 'strong', null, []]);
    assert.equal(grade.editUrl, 'https://www.etsy.com/your/shops/me/listing-editor/edit/1');
  });

  it('counts the empty tags, and names single-word and crowded ones', () => {
    const few = gradeListing({ ...fine, tags: thirteen.slice(0, 9) });
    assert.equal(few.score, 84); assert.equal(few.grade, 'fair');
    assert.match(few.fix!, /^It has 9 of 13 tags\. Add 4 more/);
    assert.match(gradeListing({ ...fine, tags: [] }).fix!, /no tags at all/);
    const single = shelfFindings({ ...fine, tags: ['moth', 'sticker', ...thirteen.slice(2)] });
    assert.deepEqual(single.map(f => f.id), ['tags-one-word']);
    assert.match(single[0].line, /^2 tags are single words \("moth", "sticker"\)/);
    const crowded = shelfFindings({ ...fine, tags: ['fairy art', 'fairy print', 'fairy decor', 'fairy gift', 'fairy sticker', ...thirteen.slice(5)] });
    assert.match(crowded.find(f => f.id === 'tags-repeat')!.line, /^"fairy" is in 5 of its tags/);
  });

  it('holds a title to Etsy\'s own asks: under 15 words, no repeats, no opinions, no shipping talk', () => {
    assert.deepEqual(ids({ title: 'Moth Sticker | Moth Decal | Moth Vinyl | Luna Moth Gift | Cute Bug Sticker Sheet For Journal And Laptop' }), ['title-repeat', 'title-long']);
    assert.match(shelfFindings({ ...fine, title: 'Moth Sticker | Moth Decal | Moth Vinyl Sheet' })[0].line, /says "moth" 3 times/);
    assert.deepEqual(ids({ title: 'Moth Sticker Sheet, Holographic Moth Vinyl' }), [], 'one word said twice is let go');
    assert.deepEqual(ids({ title: 'Perfect Moth Sticker Sheet, Free Shipping' }), ['title-opinion', 'title-sale']);
    assert.deepEqual(ids({ title: 'Moth Sticker' }), ['title-short']);
    assert.deepEqual(ids({ title: 'The Best of the Moth Sticker Sheets' }), ['title-opinion'], 'small words never count as repeats');
  });

  it('asks for five photos, a description, alt text and a video, and skips what Etsy did not say', () => {
    const one = shelfFindings({ ...fine, photos: 1, photosNoAlt: 1, videos: 0, description: 'A moth.' });
    assert.deepEqual(one.map(f => [f.id, f.cost]), [['photos-few', 16], ['description-short', 8], ['photos-alt', 2], ['video-none', 2]]);
    assert.match(one[0].line, /^It has 1 photo\. Etsy lets you add 20/);
    assert.match(one[2].line, /^Its photo has no description/);
    assert.deepEqual(ids({ photos: null, photosNoAlt: null, videos: null }), [], 'unknown is never counted as none');
    assert.match(shelfFindings({ ...fine, photos: 6, photosNoAlt: 2 })[0].line, /^2 of its 6 photos have no description/);
  });

  it('uses the numbers she looked up, by name, and only those', () => {
    const found = shelfFindings(fine, { 'luna moth art': { searches: 12 }, 'journal stickers': { searches: 4000 }, 'kindle sticker': { searches: 0 }, 'not on it': { searches: 0 } });
    assert.deepEqual(found.map(f => [f.id, f.cost]), [['tags-quiet', 6]]);
    assert.match(found[0].line, /^You looked up "kindle sticker": no searches in 30 days, and 1 other tag is just as quiet/);
  });

  it('puts the worst first, and among equals the one more people look at', () => {
    const shelf = gradeShelf([fine, { ...fine, listingId: 2, tags: [], photos: 0 }, { ...fine, listingId: 3, views: 900 }, { ...fine, listingId: 4, tags: thirteen.slice(0, 12) }]);
    assert.deepEqual(shelf.map(g => g.listingId), [2, 4, 3, 1]);
    assert.equal(shelf[0].score, 50); assert.equal(shelf[0].grade, 'weak');
    assert.match(shelf[0].fix!, /no tags/); assert.equal(shelf[0].also.length, 1);
    assert.deepEqual([shelfGradeWord(85), shelfGradeWord(84), shelfGradeWord(65), shelfGradeWord(64), gradeListing({ ...fine, tags: [], photos: 0, title: 'x', description: '' }).score >= 0], ['strong', 'fair', 'fair', 'weak', true]);
  });
});
