/**
 * Text and its layout: what a head means, how words fill pages, that a number
 * never moves, and the one grammar every place is named in.
 */
import { describe, expect, it } from 'vitest';
import { PartWords, Text, TextLayout, type TextLine, type TextPlace } from '../Text';

const PATH = '/test/texts/scroll';
const text = (data: Record<string, unknown>): Text => new Text(data, PATH);

/** `n` lines of `size` characters. */
const lines = (n: number, size: number): TextLine[] =>
  Array.from({ length: n }, (_, i) => ({ id: String(i + 1), text: 'x'.repeat(size) }));

/** Books and chapters: one written, a described run, a gap, one missing; a psalm that calls its parts its own name. */
const SCRIPTURE = {
  title: 'The Book of Tamsin',
  short: 'Tamsin',
  genre: 'scripture',
  divisions: ['book', 'chapter', 'verse'],
  tells: ['the-promise'],
  parts: [
    {
      id: 'the-judges',
      title: 'The Judges',
      keywords: ['judges'],
      parts: [{ id: 7, tells: 'the-promise' }],
    },
    {
      id: 'kings',
      title: 'The Kings',
      parts: [
        { id: 1, described: { pages: 40, through: 13, text: 'Who asked for a king.' } },
        { id: 14 },
        { id: 16, described: { pages: 3, text: 'What the wall was made of.' } },
      ],
    },
    { id: 'wandering', title: 'The Wandering', parts: [{ id: 5 }, { id: 6, missing: { note: 'This chapter was eaten.' } }] },
    { id: 'psalms', title: 'The Psalms', divisions: ['psalm', 'verse'], parts: [{ id: 14 }] },
  ],
};
const SCRIPTURE_WORDS = new Map<string, TextLine[]>([
  ['the-judges/7', lines(3, 100)],
  ['kings/14', lines(14, 500)],
  ['wandering/5', lines(20, 20)],
  ['psalms/14', lines(2, 20)],
]);
const scripture = (): TextLayout => text(SCRIPTURE).layoutOver(SCRIPTURE_WORDS);

const found = (layout: TextLayout, words: string): TextPlace => {
  const place = layout.placeNamed(words);
  if (!place.ok) throw new Error(`'${words}': ${JSON.stringify(place)}`);
  return place;
};
const at = (layout: TextLayout, words: string): string => found(layout, words).at;

describe('a head', () => {
  it('says what the text is, and what each part is', () => {
    const t = text(SCRIPTURE);
    expect(t.named()).toBe('the Book of Tamsin');
    expect([t.short, t.genre, t.language, t.complete]).toEqual(['Tamsin', 'scripture', null, true]);
    expect(t.leaves().map((p) => [p.at, p.state])).toEqual([
      ['the-judges/7', 'written'],
      ['kings/1', 'described'],
      ['kings/14', 'written'],
      ['kings/16', 'described'],
      ['wandering/5', 'written'],
      ['wandering/6', 'missing'],
      ['psalms/14', 'written'],
    ]);
    expect(t.ownDocuments()[0]).toEqual({ at: 'the-judges/7', path: `${PATH}/the-judges/7` });
    expect(t.tellsAt()).toEqual([{ trope: 'the-promise', at: 'the-judges/7', line: null }]);
  });

  it('unsaid: the common tongue, whole, a book by its whole title', () => {
    const t = text({ title: 'A Pamphlet', lines: ['Boil it.'] });
    expect([t.short, t.genre, t.language, t.complete, t.author]).toEqual(['A Pamphlet', 'book', null, true, '']);
  });

  it('labels and citations: a part by its noun and number, under a division by its title', () => {
    const t = text(SCRIPTURE);
    expect(t.labelOf('the-judges/7')).toBe('The Judges, chapter 7');
    expect(t.labelOf('kings/1')).toBe('The Kings, chapters 1 to 13');
    expect(t.labelOf('psalms/14')).toBe('The Psalms, psalm 14');
    expect(t.citeOf('kings/14')).toBe('The Kings 14');
    expect(t.citeOf('kings/14', '1')).toBe('The Kings 14:1');
    expect(text({ title: 'T', divisions: ['line'], lines: ['a', 'b', 'c'] }).citeOf('', '3')).toBe('line 3');
  });

  it('a line of a text with no parts may tell a trope', () => {
    const t = text({ title: 'T', divisions: ['line'], tells: ['the-count'], lines: ['a', { text: 'b', tells: 'the-count' }] });
    expect(t.tellsAt()).toEqual([{ trope: 'the-count', at: '', line: '2' }]);
    // …or the whole of it does.
    expect(text({ title: 'T', tells: ['the-count'], lines: ['a'] }).tellsAt()).toEqual([{ trope: 'the-count', at: '', line: null }]);
  });

  const refused: Array<[string, Record<string, unknown>, RegExp]> = [
    ['no title', { parts: [{ id: 1 }] }, /a text has a title/],
    ['an unknown key', { title: 'T', lines: ['a'], auther: 'x' }, /unknown key 'auther'/],
    ['two homes for its words', { title: 'T', lines: ['a'], parts: [{ id: 1 }] }, /one home, not parts and lines/],
    ['the same id twice', { title: 'T', parts: [{ id: 'a' }, { id: 'A' }] }, /two parts have this id/],
    ['a number out of order', { title: 'T', parts: [{ id: 2 }, { id: 1 }] }, /numbers run upward/],
    ['a number inside the run before it', { title: 'T', parts: [{ id: 1, described: { pages: 1, through: 5, text: 'x' } }, { id: 4 }] }, /comes after 5/],
    ['a part that is two things', { title: 'T', parts: [{ id: 1, lines: ['a'], missing: { note: 'x' } }] }, /one thing, not lines and missing/],
    ['a described part with no pages', { title: 'T', parts: [{ id: 1, described: { text: 'x' } }] }, /how many pages/],
    ['a run that is not numbered', { title: 'T', parts: [{ id: 'a', described: { pages: 1, through: 5, text: 'x' } }] }, /only a numbered part/],
    ['the printed copies\' folder', { title: 'T', parts: [{ id: 'editions' }] }, /taken by its printed copies/],
    ['a trope no part tells', { title: 'T', tells: ['x'], parts: [{ id: 1 }] }, /tells 'x', which no part/],
    ['a trope the head leaves out', { title: 'T', parts: [{ id: 1, tells: 'x' }] }, /a part tells 'x'/],
    ['a blank line', { title: 'T', lines: ['a', ''] }, /line 2 must be words, or ~/],
    ['a language that is not a path', { title: 'T', lines: ['a'], language: 'hold' }, /language must be a path/],
    ['words of its own for a presented part', { title: 'T', parts: [{ id: 1, presented: [] }] }, /unknown key 'presented'/],
  ];
  const many = <T>(n: number, one: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => one(i));
  const deep = (n: number): Record<string, unknown> => (n === 0 ? { id: 1 } : { id: 1, parts: [deep(n - 1)] });
  refused.push(
    ['a line too long', { title: 'T', lines: ['x'.repeat(20_001)] }, /line 1 is too long \(20,000 characters at most\)/],
    ['too many lines', { title: 'T', lines: many(50_001, () => 'x') }, /50,000 lines at most/],
    ['too many lines among its parts', { title: 'T', parts: many(3, (i) => ({ id: i + 1, lines: many(20_000, () => 'x') })) }, /50,000 lines at most/],
    ['too many words', { title: 'T', lines: many(401, () => 'x'.repeat(20_000)) }, /8,000,000 characters at most/],
    ['too many parts', { title: 'T', parts: many(5_001, (i) => ({ id: i + 1 })) }, /5,000 parts at most/],
    ['runs that come to too many', { title: 'T', parts: many(11, (i) => ({ id: i * 500 + 1, described: { pages: 1, through: i * 500 + 500, text: 'x' } })) }, /5,000 parts at most/],
    ['a number nothing can count past', { title: 'T', parts: [{ id: '9007199254740992', described: { pages: 1, through: 9007199254740994, text: 'x' } }] }, /six figures at most/],
    ['pages without end', { title: 'T', parts: many(11, (i) => ({ id: i + 1, described: { pages: 5000, text: 'x' } })) }, /50,000 pages at most/],
    ['divisions within divisions', { title: 'T', parts: [deep(8)] }, /8 divisions deep at most/],
    ['a level for every word', { title: 'T', lines: ['a'], divisions: many(10, () => 'x') }, /divisions lists 9 at most/],
    ['a title that is a page', { title: 'T'.repeat(201), lines: ['a'] }, /title is 200 characters at most/],
    ['a part\'s title that is a page', { title: 'T', parts: [{ id: 1, title: 'T'.repeat(201) }] }, /title is 200 characters at most/],
    ['an id that is a page', { title: 'T', parts: [{ id: 'a'.repeat(61) }] }, /id is 60 characters at most/],
    ['keywords without end', { title: 'T', lines: ['a'], keywords: many(51, (i) => `k${i}`) }, /keywords lists 50 at most/],
    ['a part\'s keywords without end', { title: 'T', parts: [{ id: 1, keywords: many(51, (i) => `k${i}`) }] }, /keywords lists 50 at most/],
    ['a part told of too often', { title: 'T', tells: ['x'], parts: many(1_001, (i) => ({ id: i + 1, tells: 'x' })) }, /1,000 tellings at most/],
    ['a described part as long as a chapter', { title: 'T', parts: [{ id: 1, described: { pages: 1, text: 'x'.repeat(5_001) } }] }, /text is 5,000 characters at most/],
    ['a note as long as a chapter', { title: 'T', parts: [{ id: 1, missing: { note: 'x'.repeat(5_001) } }] }, /note is 5,000 characters at most/],
  );
  for (const [what, data, why] of refused) it(`refuses ${what}`, () => expect(() => text(data)).toThrow(why));

  it('a part document holds its lines and nothing else', () => {
    expect(new PartWords({ lines: ['a', null, 'c'] }, PATH).lines).toEqual([
      { id: '1', text: 'a' }, { id: '2', text: null }, { id: '3', text: 'c' },
    ]);
    expect(() => new PartWords({ lines: ['a'], author: 'x' }, PATH)).toThrow(/'author' belongs on the head/);
  });
});

describe('⭐ how much a text may claim', () => {
  /** Sixty-six books, twelve hundred chapters, thirty-one thousand verses, and a hundred and fifty psalms. */
  const BIBLE = {
    title: 'The Whole of It', divisions: ['book', 'chapter', 'verse'],
    parts: [
      ...Array.from({ length: 65 }, (_, b) => ({
        id: `book-${b + 1}`, title: `The Book of ${b + 1}`,
        parts: Array.from({ length: 17 }, (_, c) => ({ id: c + 1, lines: Array.from({ length: 26 }, (_, v) => `Verse ${v + 1} ${'and it came to pass '.repeat(7)}`) })),
      })),
      { id: 'psalms', title: 'The Psalms', divisions: ['psalm', 'verse'], parts: Array.from({ length: 150 }, (_, c) => ({ id: c + 1, lines: Array.from({ length: 17 }, () => 'Selah.') })) },
    ],
  };

  it('a Bible in one document is well within it, and reads at once', () => {
    const from = performance.now();
    const l = text(BIBLE).layoutOver(new Map());
    expect(l.contents()).toHaveLength(66 + 65 * 17 + 150);
    expect(at(l, 'psalms 150:17')).toBe('psalms/150');
    expect(l.placesOf('came to pass').count).toBe(65 * 17 * 26);
    expect(performance.now() - from).toBeLessThan(10_000);
  });

  it('a line by its own id, among as many as there may be', () => {
    const l = text({ title: 'T', divisions: ['line'], lines: Array.from({ length: 50_000 }, () => 'x') }).layoutOver(new Map());
    const from = performance.now();
    expect(l.placeNamed('49999')).toMatchObject({ ok: true, line: '49999' });
    expect(l.placeNamed('II.4')).toMatchObject({ ok: false });
    expect(performance.now() - from).toBeLessThan(5_000);
  });

  it('⭐ a search excerpts the places it lists, and one word as long as a line stalls nobody', () => {
    const line = `${'x'.repeat(19_950)} in the old coat`;
    const l = text({ title: 'T', lines: Array.from({ length: 60 }, () => line) }).layoutOver(new Map());
    const from = performance.now();
    const found = l.placesOf('coat');
    expect([found.count, found.places.length, found.more]).toEqual([60, 20, 40]);
    expect(found.places[0]!.excerpt).toBe('…the old coat');
    expect(performance.now() - from).toBeLessThan(5_000);
  });

  it('a part is named by all the words typed for it, its article and which of several among them', () => {
    const l = text({ title: 'T', divisions: ['book', 'chapter', 'verse'], parts: [
      { id: 'laws', title: 'The Law of Knives', parts: [{ id: 1, lines: ['a', 'b'] }] },
      { id: 'laws-2', title: 'The Law of Loaves', parts: [{ id: 1, lines: ['a', 'b'] }] },
    ] }).layoutOver(new Map());
    for (const typed of ['the law of knives 1:2', 'law knives 1:2', 'laws of knives chapter 1:2', 'second law 1', 'laws 2 1', 'the law of loaves', 'the second law of l 1']) {
      expect([typed, at(l, typed)]).toEqual([typed, /knives/.test(typed) ? 'laws/1' : 'laws-2/1']);
    }
  });

  it('no words anybody types for a place take long to answer', () => {
    const l = text({
      title: 'T', divisions: ['entry', 'line'],
      parts: Array.from({ length: 5_000 }, (_, i) => ({ id: `e-${i}`, title: `a b c d e f g ${i}`, lines: ['x'] })),
    }).layoutOver(new Map());
    const from = performance.now();
    for (const typed of ['a '.repeat(20_000), `a${' '.repeat(40_000)}b`, 'a:'.repeat(20_000) + ' b', ':'.repeat(40_000), 'q '.repeat(149), 'z'.repeat(40_000)]) {
      expect(l.placeNamed(typed), typed.slice(0, 5) + typed.length).toMatchObject({ ok: false, reason: 'not-in-text' });
    }
    l.placeNamed(`q ${'a '.repeat(148)}`);
    l.placeNamed(`${'a b '.repeat(70)}q`);
    expect(performance.now() - from).toBeLessThan(10_000);
  });
});

describe('⭐ pages', () => {
  it('fills a page to its room and never splits a line; a line longer than a page has one alone', () => {
    const t = text({ title: 'T', divisions: ['chapter'], parts: [{ id: 1 }] });
    const turns = t.layoutOver(new Map([['1', [...lines(3, 800), { id: '4', text: 'y'.repeat(5000) }, { id: '5', text: 'z' }]]])).turns;
    expect(turns.map((x) => x.lines!.map((l) => l.id))).toEqual([['1', '2'], ['3'], ['4'], ['5']]);
    expect(turns.map((x) => [x.page, x.span])).toEqual([[1, 1], [2, 1], [3, 1], [4, 1]]);
  });

  it('a described run is one turn of its pages; a missing part is a turn of none', () => {
    const l = scripture();
    expect(l.turns.map((t) => [t.at, t.page, t.span])).toEqual([
      ['the-judges/7', 1, 1],
      ['kings/1', 2, 40],
      ...[42, 43, 44, 45, 46].map((p) => ['kings/14', p, 1]),
      ['kings/16', 47, 3],
      ['wandering/5', 50, 1],
      ['wandering/6', 51, 0],
      ['psalms/14', 51, 1],
    ]);
    expect(l.total).toBe(51);
    // Every page belongs to exactly one turn, and none of them to the eaten chapter.
    for (let p = 1; p <= l.total; p++) expect(l.turns[l.turnAtPage(p)!]!.span).toBeGreaterThan(0);
    expect(l.turnAtPage(52)).toBeNull();
    expect(l.turnAtPage(0)).toBeNull();
  });

  it('a part with no words yet is one blank page', () => {
    const l = text({ title: 'T', divisions: ['chapter'], parts: [{ id: 1 }, { id: 2 }] }).layoutOver(new Map([['2', lines(1, 5)]]));
    expect(l.turns.map((t) => t.lines!.length)).toEqual([0, 1]);
    expect(l.total).toBe(2);
  });

  it('⭐ the contents name every part, a run number by number, each with the page it opens at', () => {
    const l = scripture();
    const contents = l.contents();
    const kings = contents.filter((e) => e.at.startsWith('kings/'));
    expect(kings.map((e) => e.id)).toEqual([...Array.from({ length: 14 }, (_, i) => String(i + 1)), '16']);
    expect(kings.slice(0, 13).every((e) => e.page === 2 && e.state === 'described')).toBe(true);
    expect(contents.find((e) => e.at === 'kings/3')!.label).toBe('The Kings, chapter 3');
    // A list with a line to each gives the run one, in the words its page is headed by.
    expect(kings.map((e) => e.listed).filter((l) => l !== null)).toEqual(['The Kings, chapters 1 to 13', 'The Kings, chapter 14', 'The Kings, chapter 16']);
    expect(l.turns[kings[0]!.turn]!.label).toBe('The Kings, chapters 1 to 13');
    expect(contents.find((e) => e.at === 'kings')).toMatchObject({ page: 2, depth: 1, label: 'The Kings' });
    for (const e of contents) expect(l.turns[e.turn]!.page).toBe(e.page);
  });
});

describe('⭐ words an author sets apart', () => {
  const one = (authored: string): TextLine => new PartWords({ lines: [authored] }, `${PATH}/1`).lines[0]!;

  it('are the same words in runs; what is searched and printed plain has no mark in it', () => {
    const line = one('They kept this: *Give your reasons.* And\n*nothing* else.');
    expect(line.text).toBe('They kept this: Give your reasons. And\nnothing else.');
    expect(line.runs).toEqual([
      { text: 'They kept this: ', em: false }, { text: 'Give your reasons.', em: true }, { text: ' And\n', em: false },
      { text: 'nothing', em: true }, { text: ' else.', em: false },
    ]);
    const layout = text({ title: 'T', divisions: ['line'], lines: ['Keep *this* one.'] }).layoutOver(new Map());
    expect(layout.placesOf('this one').count).toBe(1);
    expect(layout.frozen().pages).toEqual(['1 Keep this one.']);
    // A printed copy leans them too.
    expect(new TextLayout(new Text(layout.frozen().head, PATH), layout.frozen().turns).turns[0]!.lines![0]!.runs).toHaveLength(3);
  });

  it.each([['2 * 3 * 4', '2 * 3 * 4'], ['a\\*b\\* c', 'a*b* c'], ['5*6*7', '5*6*7'], ['one * only', 'one * only']])('%s is no emphasis', (authored, words) => {
    expect(one(authored)).toEqual({ id: '1', text: words });
  });
});

describe('⭐ a number never moves', () => {
  it('a withdrawn line keeps its number, and every line after it', () => {
    const t = text({ title: 'T', divisions: ['line'], lines: ['a', null, 'c'] });
    const l = t.layoutOver(new Map());
    expect(found(l, '3').line).toBe('3');
    expect(l.frozen().pages).toEqual(['1 a\n3 c']);
  });

  it('writing a chapter out of a run moves no other place, and a reader keeps theirs', () => {
    const before = scripture();
    const mark = before.bookmarkAt(before.openAt('kings/14', '9'));
    expect(mark).toEqual({ at: 'kings/14', page: 2 });
    const parts = structuredClone(SCRIPTURE.parts) as Array<{ id: string; parts: unknown[] }>;
    parts[1]!.parts.splice(
      0, 1,
      { id: 1, described: { pages: 10, through: 4, text: 'x' } },
      { id: 5 },
      { id: 6, described: { pages: 90, through: 13, text: 'y' } },
    );
    const after = text({ ...SCRIPTURE, parts }).layoutOver(new Map([...SCRIPTURE_WORDS, ['kings/5', lines(2, 5)]]));
    const now = after.turns[after.resume(mark).turn]!;
    expect(now.at).toBe('kings/14');
    expect(now.lines!.some((l) => l.id === '9')).toBe(true);
    expect(now.page).not.toBe(before.turns[found(before, 'kings 14:9').turn]!.page);
    // A place inside the old run opens at the run its number is in now.
    expect(after.turns[after.resume({ at: 'kings/7', page: 0 }).turn]!.at).toBe('kings/6');
    // A chapter that shrank opens at its last page; a part that is gone, at the start.
    expect(after.resume({ at: 'kings/14', page: 99 }).turn).toBe(after.turns.map((t) => t.at).lastIndexOf('kings/14'));
    expect(after.resume({ at: 'numbers/1', page: 0 })).toEqual({ turn: 0, page: 1 });
  });
});

describe('⭐ the one place grammar', () => {
  const places: Array<[string, string]> = [
    ['page 1', 'the-judges/7'],
    ['Page 30', 'kings/1'],
    ['kings', 'kings/1'],
    ['kings 14', 'kings/14'],
    ['the kings 14', 'kings/14'],
    ['Kings Chapter 14', 'kings/14'],
    ['kings 14:3', 'kings/14'],
    ['kings 14 : 3', 'kings/14'],
    ['kings chapter 14 verse 3', 'kings/14'],
    ['"kings 14"', 'kings/14'],
    ['kings 5', 'kings/1'],
    ['kings 16', 'kings/16'],
    ['judges 7', 'the-judges/7'],
    ['wandering 6', 'wandering/6'],
    ['psalm 14', 'psalms/14'],
    ['psalms 14', 'psalms/14'],
  ];
  for (const [typed, want] of places) it(`${typed} → ${want}`, () => expect(at(scripture(), typed)).toBe(want));

  it('a verse opens the page it is on', () => {
    const l = scripture();
    const place = found(l, 'kings 14:9');
    expect(place.line).toBe('9');
    expect(l.turns[place.turn]!.lines!.map((x) => x.id)).toContain('9');
  });

  const refusals: Array<[string, unknown]> = [
    ['kings 40', { reason: 'part-past-end', facts: { part: 'The Kings', count: 16, noun: 'chapters' } }],
    ['kings 14:15', { reason: 'part-past-end', facts: { part: 'The Kings 14', count: 14, noun: 'verses' } }],
    ['kings 15', { reason: 'not-in-text', facts: { typed: 'kings 15', title: 'the Book of Tamsin' } }],
    ['leviticus', { reason: 'not-in-text', facts: { typed: 'leviticus', title: 'the Book of Tamsin' } }],
    ['kings of nowhere', { reason: 'not-in-text', facts: { typed: 'kings of nowhere', title: 'the Book of Tamsin' } }],
    ['', { reason: 'not-in-text', facts: { typed: '', title: 'the Book of Tamsin' } }],
    ['14', { reason: 'not-in-text', facts: { typed: '14', title: 'the Book of Tamsin' } }],
    ['page 2000', { reason: 'no-such-page', facts: { title: 'The Book of Tamsin', pages: '51' } }],
    ['page 0', { reason: 'no-such-page', facts: { title: 'The Book of Tamsin', pages: '51' } }],
  ];
  for (const [typed, want] of refusals) it(`refuses '${typed}'`, () => expect(scripture().placeNamed(typed)).toEqual({ ok: false, ...(want as object) }));

  it('chapters alone: a bare number is one, and past the last the text says how many', () => {
    const l = text({ title: 'The Long Haul', divisions: ['chapter'], parts: [{ id: 1 }, { id: 2 }] }).layoutOver(
      new Map([['1', lines(9, 900)], ['2', lines(1, 5)]]),
    );
    expect(at(l, '2')).toBe('2');
    expect(at(l, 'chapter 2')).toBe('2');
    expect(l.turns[l.placeNamed('2').ok ? found(l, '2').turn : 0]!.label).toBe('chapter 2');
    expect(l.placeNamed('3')).toEqual({ ok: false, reason: 'part-past-end', facts: { part: 'The Long Haul', count: 2, noun: 'chapters' } });
    // Its paragraphs are not numbered, so none can be asked for past the last.
    expect(l.placeNamed('1:40')).toMatchObject({ ok: false, reason: 'not-in-text' });
  });

  it('entries: one is opened by its title, or the start of a word of it', () => {
    const l = text({
      title: 'A Directory',
      divisions: ['entry'],
      parts: [{ id: 'harbor-office', title: 'The Harbor Office', lines: ['Berths.'] }, { id: 'store', title: 'The General Store', lines: ['Soap.'] }],
    }).layoutOver(new Map());
    expect(at(l, 'harbor')).toBe('harbor-office');
    expect(at(l, 'the general store')).toBe('store');
    expect(at(l, 'gen')).toBe('store');
    expect(l.placeNamed('bakery')).toMatchObject({ reason: 'not-in-text' });
  });

  it('no parts: a number is a line, and a pamphlet has pages alone', () => {
    const verses = text({ title: 'The Count', divisions: ['line'], lines: ['a', 'b'] }).layoutOver(new Map());
    expect(found(verses, '2').line).toBe('2');
    expect(found(verses, 'line 2').line).toBe('2');
    expect(verses.placeNamed('3')).toMatchObject({ reason: 'part-past-end', facts: { part: 'The Count', count: 2, noun: 'lines' } });
    const pamphlet = text({ title: 'Boiling', lines: ['a', 'b'] }).layoutOver(new Map());
    expect(found(pamphlet, 'page 1').turn).toBe(0);
    expect(pamphlet.contents()).toEqual([]);
    expect(pamphlet.turns[0]!.label).toBe('');
  });
});

describe('a text that presents another document', () => {
  const LAW = {
    title: 'The Constitution',
    articles: [
      { id: 'I', title: 'Membership', provisions: [{ id: 'I.1', text: 'Open to all.' }] },
      { id: 'II', title: 'Influence', provisions: [{ id: 'II.1', text: 'Three kinds.' }, { id: 'II.4', text: 'It does not change hands.' }, { id: 'II.5' }] },
    ],
  };
  const head = text({
    title: 'The Constitution of Nowhere',
    divisions: ['article', 'provision'],
    presents: { path: '/test/law', parts: 'articles', id: 'id', title: 'title', lines: 'provisions', lineId: 'id', lineText: 'text' },
  });
  const layout = (): TextLayout => head.presenting(LAW).layoutOver(new Map());

  it('has the other\'s parts and its line ids, and copies nothing', () => {
    expect(head.leaves().map((p) => p.at)).toEqual(['']);
    expect(layout().contents().map((e) => [e.id, e.title, e.label])).toEqual([
      ['I', 'Membership', 'article I'],
      ['II', 'Influence', 'article II'],
    ]);
    expect(head.presenting(LAW).ownDocuments()).toEqual([]);
  });

  it('⭐ a provision is opened by its own id, its article by its numeral or its title', () => {
    for (const typed of ['II.4', 'ii.4', 'II:4', 'article II:4']) expect(found(layout(), typed)).toMatchObject({ at: 'II', line: 'II.4' });
    expect(at(layout(), 'influence')).toBe('II');
    expect(at(layout(), 'article i')).toBe('I');
    expect(layout().placeNamed('II.9')).toMatchObject({ reason: 'not-in-text' });
    expect(head.citeOf('II', 'II.4')).toBe('II.4');
  });

  it('refuses a document with no such list, and a head that tells or writes for itself', () => {
    expect(() => head.presenting({ title: 'x' })).toThrow(/lists no 'articles'/);
    expect(() => text({ title: 'T', presents: { path: '/x' } })).toThrow(/presents names its parts/);
  });
});

describe('⭐ a frozen copy', () => {
  it('keeps the map: read back, it answers every place as the text did when it was printed', () => {
    const live = scripture();
    const frozen = JSON.parse(JSON.stringify(live.frozen())) as ReturnType<TextLayout['frozen']>;
    const copy = new TextLayout(new Text(frozen.head, PATH), frozen.turns);
    expect(copy.total).toBe(live.total);
    expect(copy.contents()).toEqual(live.contents());
    for (const typed of ['kings 14:9', 'kings 40', 'wandering 6', 'judges', 'psalm 14', 'page 44', 'page 99', 'kings 5', 'leviticus']) {
      expect(copy.placeNamed(typed)).toEqual(live.placeNamed(typed));
    }
  });

  it('has one plain page to a turn, and its head holds no word of the text', () => {
    const { pages, turns, head } = scripture().frozen();
    expect(pages).toHaveLength(turns.length);
    expect(pages[1]).toBe('Who asked for a king.');
    expect(pages[0]).toBe(lines(3, 100).map((l) => `${l.id} ${l.text}`).join('\n'));
    expect(JSON.stringify(head)).not.toContain('xxxx');
  });

  it('a printed presentation keeps the words it presented', () => {
    const head = text({
      title: 'T', divisions: ['article', 'provision'],
      presents: { path: '/l', parts: 'a', id: 'id', title: 'title', lines: 'p', lineId: 'id', lineText: 'text' },
    }).presenting({ a: [{ id: 'I', title: 'One', p: [{ id: 'I.1', text: 'words' }] }] });
    const f = head.layoutOver(new Map()).frozen();
    expect(f.pages).toEqual(['I.1 words']);
    expect(found(new TextLayout(new Text(f.head, PATH), f.turns), 'I.1').at).toBe('I');
  });
});
