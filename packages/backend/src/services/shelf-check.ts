// The shelf check: every listing that is up, graded against Etsy's own advice,
// worst first, with the one fix that would help it most.
//
// The rules are Etsy's where Etsy gives one (Seller Handbook "Keywords 101" and
// "The Anatomy of a Well-Crafted Etsy Listing", both 2025-08-26, and Etsy Help
// "How to Create a Listing"): use all 13 tags, make them
// multi-word phrases, don't repeat them; keep a title under 15 words, don't
// repeat words, move words like "perfect" to the description, leave out price
// and shipping talk; up to 20 photos; alt text; a video. How many points each
// one costs, and "5 photos at least", are the house's rule of thumb, and the room
// says so. Nothing here asks Etsy anything or writes anywhere: it only reads
// what it is handed.

export const SHELF_TAGS = 13, SHELF_TITLE_WORDS = 15, SHELF_PHOTOS_WANTED = 5, SHELF_PHOTOS_MAX = 20;

/** One listing as read from her shop. null means Etsy did not say, so that check is skipped, never guessed. */
export interface ShelfReading {
  listingId: number; title: string; description: string; tags: string[];
  kind: 'physical' | 'download' | 'both';
  photos: number | null; photosNoAlt: number | null; videos: number | null;
  views: number | null; favorites: number | null; thumb: string | null;
}
export type ShelfGradeWord = 'strong' | 'fair' | 'weak';
export interface ShelfFinding { id: string; cost: number; line: string }
export interface ShelfGrade {
  listingId: number; title: string; kind: ShelfReading['kind']; score: number; grade: ShelfGradeWord;
  /** The one fix that would help most, or null when nothing is wrong. */
  fix: string | null;
  /** Everything else that cost it points, biggest first. */
  also: string[];
  tags: number; photos: number | null; views: number | null; favorites: number | null; thumb: string | null; editUrl: string;
}
/** A tag she looked up herself: Etsy's own 30-day search count. */
export type ShelfNumbers = Record<string, { searches: number }>;

const SMALL_WORDS = new Set(['a', 'an', 'the', 'and', 'or', 'for', 'of', 'with', 'in', 'on', 'to', 'by', 'from', 'at', 'as', 'is', 'it', 'x', 'your', 'you', 'my']);
// Etsy names "perfect" and "beautiful"; the rest are the same kind of word.
const OPINION_WORDS = ['perfect', 'beautiful', 'gorgeous', 'stunning', 'amazing', 'lovely', 'awesome', 'best'];
const SALE_PHRASES = ['free shipping', 'on sale', 'ships free', 'fast shipping', 'discount', '% off'];
const wordsOf = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{Nd}][\p{L}\p{Nd}'’]*/gu) ?? [];
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const quoted = (list: string[], most = 3) => list.slice(0, most).map(w => `"${w}"`).join(', ') + (list.length > most ? ` and ${list.length - most} more` : '');

/** Everything that costs this listing points. Pure: same listing in, same findings out. */
export function shelfFindings(l: ShelfReading, numbers: ShelfNumbers = {}): ShelfFinding[] {
  const found: ShelfFinding[] = [];
  const tags = l.tags.map(t => t.trim().toLowerCase()).filter(Boolean);

  if (tags.length < SHELF_TAGS) {
    const empty = SHELF_TAGS - tags.length;
    found.push({ id: 'tags-missing', cost: Math.min(30, empty * 4), line: tags.length === 0
      ? `It has no tags at all. Etsy gives you ${SHELF_TAGS}, and each one is a search it could show up in.`
      : `It has ${tags.length} of ${SHELF_TAGS} tags. Add ${empty} more: every empty one is a search it can't show up in.` });
  }
  const single = tags.filter(t => !/\s/.test(t));
  if (single.length) found.push({ id: 'tags-one-word', cost: Math.min(12, single.length * 2),
    line: `${plural(single.length, 'tag is a single word', 'tags are single words')} (${quoted(single)}). Etsy says phrases of two or three words do more.` });
  const tagWordCounts = new Map<string, number>();
  for (const tag of tags) for (const w of new Set(wordsOf(tag))) if (w.length > 2 && !SMALL_WORDS.has(w)) tagWordCounts.set(w, (tagWordCounts.get(w) ?? 0) + 1);
  const crowded = [...tagWordCounts].filter(([, n]) => n >= 5).sort((a, b) => b[1] - a[1])[0];
  if (crowded) found.push({ id: 'tags-repeat', cost: 5, line: `"${crowded[0]}" is in ${crowded[1]} of its tags. Etsy says to spread them out: swap a few for phrases about what it's made of, who it's for, or where it goes.` });

  const quietTags = tags.filter(t => numbers[t] && numbers[t].searches < 100).sort((a, b) => numbers[a].searches - numbers[b].searches);
  if (quietTags.length) {
    const worst = quietTags[0], n = numbers[worst].searches;
    found.push({ id: 'tags-quiet', cost: Math.min(9, quietTags.length * 3),
      line: `You looked up "${worst}": ${n === 0 ? 'no searches' : plural(n, 'search', 'searches')} in 30 days${quietTags.length > 1 ? `, and ${plural(quietTags.length - 1, 'other tag is', 'other tags are')} just as quiet` : ''}. Swap it for a phrase people type.` });
  }

  const titleWords = wordsOf(l.title);
  if (titleWords.length >= SHELF_TITLE_WORDS) found.push({ id: 'title-long', cost: Math.min(15, 2 + (titleWords.length - SHELF_TITLE_WORDS + 1)),
    line: `The title is ${titleWords.length} words. Etsy asks for under ${SHELF_TITLE_WORDS}: say what it is first, and move the rest into tags.` });
  else if (titleWords.length < 4) found.push({ id: 'title-short', cost: 8, line: `The title is only ${plural(titleWords.length, 'word')}. Name what it is, then its color, material or size.` });
  const titleCounts = new Map<string, number>();
  for (const w of titleWords) if (w.length > 2 && !SMALL_WORDS.has(w)) titleCounts.set(w, (titleCounts.get(w) ?? 0) + 1);
  const repeated = [...titleCounts].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]);
  if (repeated.length && (repeated[0][1] >= 3 || repeated.length >= 2)) found.push({ id: 'title-repeat', cost: Math.min(9, repeated.length * 3),
    line: repeated[0][1] >= 3
      ? `The title says "${repeated[0][0]}" ${repeated[0][1]} times. Once is enough for Etsy's search, and it reads better.`
      : `The title repeats ${quoted(repeated.map(r => r[0]))}. Once each is enough for Etsy's search.` });
  const opinions = OPINION_WORDS.filter(w => titleWords.includes(w));
  if (opinions.length) found.push({ id: 'title-opinion', cost: 3, line: `The title has ${quoted(opinions)}. Etsy says to move words like that to the description.` });
  const lowTitle = l.title.toLowerCase();
  const sale = SALE_PHRASES.find(phrase => lowTitle.includes(phrase));
  if (sale) found.push({ id: 'title-sale', cost: 3, line: `The title says "${sale}". Etsy badges price and shipping itself, so that's wasted room.` });

  if (l.photos !== null && l.photos < SHELF_PHOTOS_WANTED) found.push({ id: 'photos-few', cost: l.photos === 0 ? 20 : (SHELF_PHOTOS_WANTED - l.photos) * 4,
    line: l.photos === 0 ? `It has no photos. Etsy lets you add ${SHELF_PHOTOS_MAX}.`
      : `It has ${plural(l.photos, 'photo')}. Etsy lets you add ${SHELF_PHOTOS_MAX}, and each one answers a question for the buyer. Get it to ${SHELF_PHOTOS_WANTED}.` });
  if (l.photos !== null && l.photos > 0 && l.photosNoAlt !== null && l.photosNoAlt > 0) found.push({ id: 'photos-alt', cost: 2,
    line: `${l.photosNoAlt === l.photos ? (l.photos === 1 ? 'Its photo has' : `None of its ${l.photos} photos have`) : `${l.photosNoAlt} of its ${l.photos} photos have`} no description for screen readers. Etsy writes one itself if you don't.` });
  if (l.videos !== null && l.videos === 0) found.push({ id: 'video-none', cost: 2, line: 'It has no video. Etsy takes one of 5 to 15 seconds, and says it can help on Google.' });

  const descWords = wordsOf(l.description).length;
  if (l.description.trim().length < 300) found.push({ id: 'description-short', cost: 8,
    line: `The description is ${plural(descWords, 'word')}. Add the size, what it's made of and exactly what they get.` });

  return found.sort((a, b) => b.cost - a.cost);
}

export function shelfGradeWord(score: number): ShelfGradeWord { return score >= 85 ? 'strong' : score >= 65 ? 'fair' : 'weak'; }

/** One listing's grade slip. */
export function gradeListing(l: ShelfReading, numbers: ShelfNumbers = {}): ShelfGrade {
  const found = shelfFindings(l, numbers), score = Math.max(0, 100 - found.reduce((sum, f) => sum + f.cost, 0));
  return {
    listingId: l.listingId, title: l.title, kind: l.kind, score, grade: shelfGradeWord(score),
    fix: found[0]?.line ?? null, also: found.slice(1).map(f => f.line),
    tags: l.tags.filter(t => t.trim()).length, photos: l.photos, views: l.views, favorites: l.favorites, thumb: l.thumb,
    editUrl: `https://www.etsy.com/your/shops/me/listing-editor/edit/${l.listingId}`,
  };
}

/** The whole shelf, worst first. Among equals, the one more people look at comes first: a fix there is seen more. */
export function gradeShelf(shelf: ShelfReading[], numbers: ShelfNumbers = {}): ShelfGrade[] {
  return shelf.map(l => gradeListing(l, numbers)).sort((a, b) => a.score - b.score || (b.views ?? 0) - (a.views ?? 0) || a.listingId - b.listingId);
}
