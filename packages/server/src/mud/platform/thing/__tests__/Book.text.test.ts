/**
 * ⭐ A book that is a copy of a text (religion W2): it opens where a place is
 * named, several people read one copy without moving each other's page, it
 * keeps a record only of the leaves that differ, and the words of a text in a
 * language the reader does not know reach them through no copy of it — the
 * book, a page torn out of it, half that page, or a screen. Each is checked on
 * everything the read hands over, never only on the line it says.
 */
import '../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Book from '../Book';
import Bookshelf from '../Bookshelf';
import Screen from '../Screen';
import Sheet from '../Sheet';
import TextCatalogue from '../../idea/catalogue/TextCatalogue';
import Cast from '../../agent/Cast';
import Person from '../../idea/species/Person';
import Holder from '../../../lib/stuff/Holder';
import Location from '../../../lib/place/Location';
import { Text, TextStanding } from '../../../lib/document/Text';
import type { ReadAsk } from '../../../lib/description/Readable';
import type { Stuff } from '../../../lib/stuff/Stuff';
import { CommandApi } from '../../../api/command';
import { ContainmentApi } from '../../../api/containment';
import { CultureApi } from '../../../api/culture';
import { DocumentApi } from '../../../api/document';
import { Mml } from '../../../api/mml';
import { PerceptionApi } from '../../../api/perception';
import { StuffApi } from '../../../api/stuff';
import { makeStuff, makeStuffAtPath, withRootContext } from '../../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';

const HOLD = '/culture/_book/languages/hold';
const SCRIPTURE = '/x/texts/jeruel/editions/1';
const COUNT = '/x/texts/count/editions/1';

/** The editions the store holds, by path. */
let editions: Record<string, Record<string, unknown>>;
let mayMakeOut: boolean;
let seq = 0;

function freeze(path: string, data: Record<string, unknown>): void {
  const text = new Text(data, path);
  editions[path] = {
    title: text.title,
    source: path.slice(0, path.indexOf('/editions/')),
    frozenAtS: 0,
    ...text.layoutOver(new Map()).frozen(),
    ...(text.language !== null ? { language: text.language } : {}),
  };
}

beforeEach(() => {
  installV1QuantityMarshallers();
  editions = {};
  mayMakeOut = true;
  freeze(SCRIPTURE, {
    title: 'The Book of Jeruel', divisions: ['book', 'chapter', 'verse'], complete: false,
    parts: [
      { id: 'judges', title: 'The Judges', parts: [{ id: 1, lines: ['A promise.', 'A roof.'] }, { id: 2, lines: ['Rain.'] }] },
      { id: 'kings', title: 'The Kings', parts: [
        { id: 1, described: { pages: 3, text: 'Who asked for a king.' } },
        { id: 2, missing: { note: 'This chapter was eaten.' } },
        { id: 3, lines: ['A coat.', null, 'A crown.'] },
      ] },
    ],
  });
  freeze(COUNT, {
    title: 'The Count', language: HOLD, divisions: ['hall', 'line'],
    parts: [
      { id: 1, title: 'Lumarbrik', lines: ['Tho brik ik akar.', 'Ul grommak kald.'] },
      { id: 'dorn', title: 'Dornbrik', parts: [{ id: 1, described: { pages: 1, text: 'Ul taggar nakald.' } }] },
    ],
  });
  const languages = CultureApi.languages();
  languages.remember(HOLD, languages.parse({ name: 'the hold tongue', handle: 'hold' }, HOLD));
  vi.spyOn(DocumentApi, 'read').mockImplementation(async (path) =>
    (editions[path] === undefined ? null : { getData: () => editions[path] }) as never,
  );
  vi.spyOn(DocumentApi, 'pagesOf').mockImplementation(async (path) => (editions[path] ?? null) as never);
  vi.spyOn(PerceptionApi, 'canMakeOutMarks').mockImplementation(() => mayMakeOut);
  vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (code, facts) =>
    ({ line: Mml.text(`${code}: ${String(facts.language)}`), topic: 't' }),
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

/** Somebody standing in a room: with no hands of their own, what they take is set down in it. */
function person(): Cast {
  const c = makeStuffAtPath(() => new Cast(), `/world/_book/agent/reader-${seq++}`);
  ContainmentApi.move(c, makeStuff(() => new Location()));
  c.setSpecies(makeStuffAtPath(() => new Person(), `/stuff/idea/species/_book/people-${seq++}`));
  return c;
}

async function knower(): Promise<Cast> {
  const c = person();
  await withRootContext(c, 'addLanguage', () => c.addLanguage(HOLD));
  return c;
}

async function copyOf(edition: string): Promise<Book> {
  const b = makeStuff(() => new Book());
  b.setShortDescription('book');
  await b.seedEdition(edition);
  return b;
}

/** What a read gave, short: a page as `label p<page> <body>`, else the reason. */
async function read(b: Book, by: Stuff, ask?: ReadAsk): Promise<string> {
  const r = await b.readFor(by, ask);
  if (!r.ok) return r.reason;
  if (r.facts.kind !== 'page') return r.facts.kind;
  const { label, page, body } = r.facts.page;
  return `${label} p${page} ${body.kind}`;
}

const lookOf = (b: Book, by: Stuff): string =>
  Book.markupAugmenters.reduce((t, a) => a(t, b as never, by as never, {} as never), '');

describe('⭐ a copy of a text', () => {
  it('a row that names a text is printed from it as it stands, in the language it is in', async () => {
    const COPY = '/x/texts/count/editions/2';
    freeze(COPY, { title: 'The Count', language: HOLD, divisions: ['line'], lines: ['Tho brik.', 'Ul kald.'] });
    const print = vi.spyOn(DocumentApi, 'printText').mockResolvedValue(COPY);
    const b = makeStuff(() => new Book());
    await b.seedText('/x/texts/count');
    expect(print).toHaveBeenCalledWith('/x/texts/count', b);
    expect([b.getBoundEdition(), b.getPageCount(), b.leaves]).toEqual([COPY, 1, {}]);
    expect(await read(b, await knower(), { place: '2' })).toBe(' p1 lines');
    print.mockResolvedValue(null);
    await expect(makeStuff(() => new Book()).seedText('/x/texts/none')).rejects.toThrow(/no text/);
  });

  it('opens at a place by the text\'s own words, and turns', async () => {
    const [b, ann] = [await copyOf(SCRIPTURE), person()];
    expect(b.getPageCount()).toBe(6);
    expect(await read(b, ann)).toBe('The Judges, chapter 1 p1 lines');
    expect(await read(b, ann, { place: 'judges 2' })).toBe('The Judges, chapter 2 p2 lines');
    expect(await read(b, ann, { turn: 'next' })).toBe('The Kings, chapter 1 p3 described');
    // ⭐ A described run is one turn, and a missing part one with no page.
    expect(await read(b, ann, { turn: 'next' })).toBe('The Kings, chapter 2 pnull missing');
    expect(await read(b, ann)).toBe('The Kings, chapter 2 pnull missing');
    expect(await read(b, ann, { turn: 'next' })).toBe('The Kings, chapter 3 p6 lines');
    expect(await read(b, ann, { turn: 'next' })).toBe('last-page');
    expect(await read(b, ann)).toBe('The Kings, chapter 3 p6 lines');
    expect(await read(b, ann, { place: 'page 4' })).toBe('The Kings, chapter 1 p4 described');
    expect(await read(b, ann, { place: 'judges' })).toBe('The Judges, chapter 1 p1 lines');
    expect(await read(b, ann, { turn: 'back' })).toBe('first-page');
  });

  it('refuses a place it does not have, and a search, and stays where it was', async () => {
    const [b, ann] = [await copyOf(SCRIPTURE), person()];
    await read(b, ann, { place: 'judges 2' });
    expect(await b.readFor(ann, { place: 'kings 40' })).toEqual({
      ok: false, reason: 'part-past-end', facts: { part: 'The Kings', count: 3, noun: 'chapters' },
    });
    expect(await b.readFor(ann, { place: 'leviticus' })).toEqual({
      ok: false, reason: 'not-in-text', facts: { typed: 'leviticus', title: 'the Book of Jeruel' },
    });
    expect(await b.readFor(ann, { place: 'page 2000' })).toEqual({
      ok: false, reason: 'no-such-page', facts: { title: 'The Book of Jeruel', pages: '6' },
    });
    expect(await b.readFor(ann, { find: 'coat' })).toEqual({ ok: false, reason: 'paper-has-no-search' });
    expect(await read(b, ann)).toBe('The Judges, chapter 2 p2 lines');
  });

  it('⭐ two readers of one copy: neither turns the other\'s page, and it lies where it was last turned', async () => {
    const [b, ann, bob] = [await copyOf(SCRIPTURE), person(), person()];
    expect(lookOf(b, ann)).toBe('');
    await read(b, ann, { place: 'judges 2' });
    await read(b, bob, { place: 'kings 3' });
    expect(await read(b, ann)).toBe('The Judges, chapter 2 p2 lines');
    expect(await read(b, bob)).toBe('The Kings, chapter 3 p6 lines');
    // Ann reading her own page again turned nothing.
    expect(lookOf(b, ann)).toBe('It lies open at The Kings 3.');
    // Somebody new finds it where it lies.
    expect(await read(b, person())).toBe('The Kings, chapter 3 p6 lines');
  });

  it('⛔ what a part is called is words, never markup, wherever the look says it', async () => {
    freeze('/x/texts/odd/editions/1', { title: '<strong>Odd</strong>', divisions: ['book', 'line'], parts: [{ id: 'a', title: '<link href="mudcmd:quit">A</link> & B', lines: ['x'] }] });
    const [b, ann] = [await copyOf('/x/texts/odd/editions/1'), person()];
    await read(b, ann, { place: 'page 1' });
    expect(lookOf(b, ann)).toBe('It lies open at &lt;link href=&quot;mudcmd:quit&quot;&gt;A&lt;/link&gt; &amp; B.'.replace(/&quot;/g, Mml.escape('"')));
  });

  it('⭐ in the dark nothing is read and nothing is turned', async () => {
    const [b, ann] = [await copyOf(SCRIPTURE), person()];
    await read(b, ann, { place: 'judges 2' });
    mayMakeOut = false;
    expect(await read(b, ann, { turn: 'next' })).toBe('too-dark-to-read');
    mayMakeOut = true;
    expect(await read(b, ann)).toBe('The Judges, chapter 2 p2 lines');
    expect(lookOf(b, ann)).toBe('It lies open at The Judges 2.');
  });

  it('lists what is in it, and a notebook has only pages', async () => {
    const [b, ann] = [await copyOf(SCRIPTURE), person()];
    const r = await b.readFor(ann, { contents: true });
    expect(r.ok && r.facts.kind === 'contents' && r.facts.entries.map((e) => `${e.label} ${e.state}`)).toEqual([
      'The Judges written', 'The Judges, chapter 1 written', 'The Judges, chapter 2 written', 'The Kings written',
      'The Kings, chapter 1 described', 'The Kings, chapter 2 missing', 'The Kings, chapter 3 written',
    ]);
    expect(lookOf(b, ann)).toBe('');
    const n = makeStuff(() => new Book());
    n.setShortDescription('notebook');
    expect(await n.readFor(ann, { contents: true })).toEqual({
      ok: true, facts: { kind: 'contents', title: 'A notebook', pages: 16, here: '', copy: 'handwritten', entries: [] },
    });
    expect(await n.readFor(ann, { place: 'page 17' })).toMatchObject({ facts: { title: 'A notebook', pages: '16' } });
    expect(await n.readFor(ann, { place: 'page 16' })).toMatchObject({ facts: { page: { page: 16, pages: 16, body: { kind: 'blank' } } } });
    expect(lookOf(n, ann)).toBe('It lies open at page 16.');
  });
});

describe('what the reading page is told', () => {
  const at = async (b: Book, by: Stuff, ask?: ReadAsk): Promise<Record<string, unknown>> => {
    const r = await b.readFor(by, ask);
    if (!r.ok || r.facts.kind !== 'page') throw new Error('no page');
    return r.facts.page as unknown as Record<string, unknown>;
  };

  it('the day it was printed, the line asked for, and which ways lead on', async () => {
    editions[SCRIPTURE]!.frozenAtS = 86_400;
    const [b, ann] = [await copyOf(SCRIPTURE), person()];
    expect(await at(b, ann)).toMatchObject({
      heading: ['The Judges', 'chapter 1'], copy: { printedAtS: 86_400 }, line: null,
      offers: { back: false, next: true, contents: true, find: false },
    });
    expect(await at(b, ann, { place: 'kings 3:3' })).toMatchObject({ line: '3', offers: { back: true, next: false } });
    // A torn page still says which part of the book it was.
    b.leaves = { 6: { torn: true } };
    expect(await at(b, ann)).toMatchObject({ heading: ['The Kings', 'chapter 3'], body: { kind: 'torn' } });
  });

  it('closed: neither a part nor a list of them', async () => {
    const b = await copyOf(COUNT);
    expect(await at(b, person(), { place: '1:2' })).toMatchObject({ heading: [], line: null, offers: { contents: false, find: false, next: true } });
  });

  it('a notebook in two hands: each apart, as the reader knows them', async () => {
    const [n, ann] = [makeStuff(() => new Book()), person()];
    n.setShortDescription('notebook');
    n.leaves = { 1: { passages: [{ text: 'noon', hand: ann.getIdentityPath()! }, { text: 'one', hand: ann.getIdentityPath()! }, { text: 'no', hand: '/x' }] } };
    expect(await at(n, ann)).toMatchObject({
      copy: 'handwritten', offers: { back: false, next: true, contents: false, find: false },
      body: { kind: 'hands', hands: [{ whose: 'your hand', passages: ['noon', 'one'] }, { whose: 'a hand you do not know', passages: ['no'] }] },
    });
  });
});

describe('⭐ a page torn out', () => {
  beforeEach(() => {
    vi.spyOn(StuffApi, 'clone').mockImplementation(async () => makeStuff(() => new Sheet()) as never);
  });

  async function tornFrom(b: Book, by: Stuff, page: number): Promise<Sheet> {
    const out = await b.tear(by, page);
    if (!out.ok) throw new Error(out.reason);
    return out.made[0] as Sheet;
  }

  it('reads what it carried, leaves its stub, and keeps one record', async () => {
    const [b, ann] = [await copyOf(SCRIPTURE), person()];
    const loose = await tornFrom(b, ann, 6);
    expect(await loose.readFor(ann)).toMatchObject({ ok: true, facts: { kind: 'marks', text: '1 A coat.\n3 A crown.' } });
    expect(await read(b, ann)).toBe('The Kings, chapter 3 p6 torn');
    expect(b.leaves).toEqual({ 6: { torn: true } });
    // One leaf of a described run: the rest of the run still says what it is.
    await tornFrom(b, ann, 4);
    expect(await read(b, ann, { place: 'page 4' })).toBe('The Kings, chapter 1 p4 torn');
    expect(await read(b, ann, { place: 'page 5' })).toBe('The Kings, chapter 1 p5 described');
  });

  it('a page after a blank one carries its own words, and the blank one none', async () => {
    editions['/x/gap'] = { title: 'Gap', pages: ['one', '', 'three'] };
    // As the paper template renders an edition: a blank page is no page.
    vi.mocked(DocumentApi.pagesOf).mockResolvedValue({ title: 'Gap', pages: ['one', 'three'] });
    const [b, ann] = [await copyOf('/x/gap'), person()];
    expect((await tornFrom(b, ann, 2)).getBoundTo()).toBe('');
    expect(await (await tornFrom(b, ann, 3)).readFor(ann)).toMatchObject({ facts: { text: 'three' } });
  });

  it('⭐ a copy on a shelf loses none to its readers; its owner may tear it, and one kept by nothing tears', async () => {
    const [b, ann, room] = [await copyOf(SCRIPTURE), person(), makeStuff(() => new Location())];
    room.setShortDescription('library');
    const shelf = makeStuff(() => new Bookshelf());
    const kept = vi.spyOn(Bookshelf.prototype, 'isKept').mockReturnValue(true);
    ContainmentApi.move(shelf, room);
    ContainmentApi.move(b, shelf);
    ContainmentApi.move(ann, room);
    const owner = vi.spyOn(Book.prototype, 'chattelOwner').mockResolvedValue(null);
    expect(await b.tear(ann, 1)).toEqual({ ok: false, reason: 'kept-copy', facts: { place: 'the library' } });
    expect(b.leaves).toEqual({});
    kept.mockReturnValue(false);
    expect(await b.tear(ann, 1)).toMatchObject({ ok: true });
    kept.mockReturnValue(true);
    owner.mockResolvedValue({ kind: 'player', templatePath: ann.getIdentityPath()! });
    expect(await b.tear(ann, 2)).toMatchObject({ ok: true });
  });
});

describe('⭐ a shelf', () => {
  it('its stock stays; what a person owns leaves', async () => {
    const [ann, shelf] = [person(), makeStuff(() => new Bookshelf())];
    const [stock, mine] = [await copyOf(SCRIPTURE), await copyOf(SCRIPTURE)];
    ContainmentApi.move(stock, shelf);
    ContainmentApi.move(mine, shelf);
    expect(shelf.canRemoveContainable(stock, ann)).toEqual({ ok: false, reason: 'belongs-on-shelf' });
    expect(() => ContainmentApi.move(stock, ann)).toThrow(/belongs-on-shelf/);
    expect(shelf.canRemoveContainable(stock, null)).toEqual({ ok: true });
    vi.spyOn(Book.prototype, 'stampedOwner').mockReturnValue({ kind: 'player', templatePath: '/platform/agent/Avatar/bob' });
    expect(shelf.canRemoveContainable(mine, ann)).toEqual({ ok: true });
  });
});

/** Every word of the Count, its part titles included. */
const CLOSED_WORDS = /brik|akar|grommak|kald|taggar|lumar|dorn/i;

/**
 * ⭐ Everything a read handed over, as it would be sent, holds no word of the
 * text. The knower's own read is the control: the search finds the words there.
 */
function sealed(given: unknown): void {
  expect(JSON.stringify(given)).not.toMatch(CLOSED_WORDS);
}

describe('⭐ a language the reader does not know', () => {
  it('the book: its title, its pages and its turning answer; no word of it does', async () => {
    const [b, ann, kay] = [await copyOf(COUNT), person(), await knower()];
    expect(await b.readFor(ann)).toEqual({
      ok: true,
      facts: {
        kind: 'page', device: null, taught: null,
        stands: expect.any(TextStanding),
        page: {
          title: 'The Count', label: '', heading: [], called: null, page: 1, pages: 2, line: null, copy: { printedAtS: 0 },
          offers: { back: false, next: true, contents: false, find: false }, body: { kind: 'closed', language: 'the hold tongue' },
        },
      },
    });
    for (const ask of [{ turn: 'next' }, { turn: 'back' }, { place: 'page 2' }, { place: '1' }, { place: 'dor 9' }, { contents: true }] as const) {
      sealed(await b.readFor(ann, ask));
    }
    expect(await read(b, ann, { place: 'page 2' })).toBe(' p2 closed');
    // Where it lies open is said by page, for the part's title is a word of it.
    expect(lookOf(b, ann)).toBe('It lies open at page 2.');
    expect(JSON.stringify(await b.readFor(kay, { place: 'dor 9' }))).toMatch(CLOSED_WORDS);
    expect(await read(b, kay, { place: '1' })).toBe('hall 1 p1 lines');
    // The knower's read of the same copy, a moment before, opened it to nobody else.
    sealed(await b.readFor(ann));
    // A thing that is no Linguist knows no language.
    sealed(await b.readFor(makeStuff(() => new Holder())));
  });

  it('⭐ two reading at once: the one who knows it does not open it to the one who does not', async () => {
    const [b, ann, kay] = [await copyOf(COUNT), person(), await knower()];
    const reads = await Promise.all([b.readFor(kay), b.readFor(ann), b.readFor(kay), b.readFor(ann)]);
    sealed([reads[1], reads[3]]);
    expect(JSON.stringify(reads[0])).toMatch(CLOSED_WORDS);
  });

  it('a page torn out, and half of it: refused, naming the language', async () => {
    vi.spyOn(StuffApi, 'clone').mockImplementation(async () => makeStuff(() => new Sheet()) as never);
    const [b, ann, kay] = [await copyOf(COUNT), person(), await knower()];
    const out = await b.tear(ann, 1);
    sealed(out.ok ? out.line : out);
    const loose = (out.ok ? out.made[0] : null) as Sheet;
    const refused = { ok: false, reason: 'language-closed', facts: { language: 'the hold tongue' } };
    expect(await loose.readFor(ann)).toEqual(refused);
    expect(await loose.readFor(kay)).toMatchObject({ ok: true, facts: { text: expect.stringMatching(CLOSED_WORDS) as unknown } });
    const halves = await loose.tear(ann);
    sealed(halves.ok ? halves.line : halves);
    const made = halves.ok ? (halves.made as Sheet[]) : [];
    expect(made).toHaveLength(2);
    for (const half of made) {
      expect(await half.readFor(ann)).toEqual(refused);
      expect(await half.readFor(kay)).toMatchObject({ ok: true, facts: { text: expect.stringMatching(CLOSED_WORDS) as unknown } });
    }
  });

  it('a screen: fetched for whoever showed it, read by whoever looks', async () => {
    const [ann, kay, screen] = [person(), await knower(), makeStuff(() => new Screen())];
    vi.spyOn(DocumentApi, 'shownOn').mockResolvedValue({ doc: { getData: () => editions[COUNT] }, pages: editions[COUNT] } as never);
    screen.show({ kind: 'document', path: COUNT, title: 'The Count' });
    expect(String(await screen.readScreen(ann))).toBe('language-closed: the hold tongue');
    expect(String(await screen.readScreen(kay))).toMatch(CLOSED_WORDS);
  });
});
