/**
 * Books on a line: a kept text is the text as it stands now, the
 * reader's place stays with the chapter through its author's edits, a text taken
 * back is only a name, and ⛔ nobody but the person it is on learns what is on
 * it — by a method, by a field, or by what a method they may call answers.
 */

import '../../../../test-bootstrap';
import { withSaveMany } from '../../../lib/persistence/__tests__/pm-fake';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BooksApp from '../BooksApp';
import ChronicleController from '../cmd/charactergen/ChronicleController';
import ReadController from '../cmd/perception/ReadController';
import TextCatalogue from '../catalogue/TextCatalogue';
import TropeCatalogue from '../catalogue/TropeCatalogue';
import TemplateApplier from '../TemplateApplier';
import AccessRegistry from '../registry/AccessRegistry';
import { HasLineMixin } from '../../../lib/augmentation/HasLine';
import { AetherHostMixin } from '../../../lib/augmentation/AetherHost';
import { CredentialWalletMixin } from '../../../lib/credential/CredentialWallet';
import { LinguistMixin } from '../../../lib/culture/Linguist';
import Good from '../../../lib/stuff/Good';
import { Stuff } from '../../../lib/stuff/Stuff';
import { Idea } from '../../../lib/stuff/Idea';
import { Shadow } from '../../../lib/stuff/Shadow';
import { Shadowing } from '../../../lib/security/decorators';
import { Refusal } from '../../../lib/errors';
import type { ReadAsk } from '../../../lib/description/Readable';
import { findDocuments } from '../../../lib/document/__tests__/document-query';
import { AccessApi } from '../../../api/access';
import { CultureApi } from '../../../api/culture';
import { DocumentApi } from '../../../api/document';
import { ExecutionContextApi } from '../../../api/execution-context';
import { ModuleApi } from '../../../api/module';
import { ShadowApi } from '../../../api/shadow';
import { StuffApi } from '../../../api/stuff';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { asModule, makeStuff, makeStuffAtPath } from '../../../lib/security/__tests__/test-setup';

class Person extends LinguistMixin(HasLineMixin(AetherHostMixin(CredentialWalletMixin(Good)))) {
  shown: Refusal | null = null;
  override appRefusal(): Refusal | null {
    return this.shown;
  }
}

const HOLD = '/culture/_books/languages/hold';
const TRADE = '/platform/languages/trade';
const JERUEL = '/studio/texts/jeruel';
const COUNT = '/studio/texts/count';

let docs: Array<Record<string, unknown> & { path: string }>;
let texts: TextCatalogue;
let ana: Person;
let ben: Person;
let books: BooksApp;

function put(path: string, data: Record<string, unknown>, kind = 'text'): void {
  docs = docs.filter((d) => d.path !== path);
  docs.push({ _id: path, path, kind, owner: '', data, keys: DocumentApi.kinds().byName(kind)!.cardOf(path, data) });
  texts.forget([path]);
}
function drop(path: string): void {
  docs = docs.filter((d) => d.path !== path);
  texts.forget([path]);
}
/** `fn` run by code of `moduleId`, with `who` acting. */
function asCaller<T>(moduleId: string, who: Stuff | null, fn: () => T | Promise<T>): Promise<T> {
  class Caller extends Idea {}
  ModuleApi._stampForTest(Caller, moduleId);
  return ExecutionContextApi.runRoot(makeStuff(() => new Caller()), 'test', fn, { acting: who === null ? { boundary: 'test' } : { actor: who } }) as Promise<T>;
}
/** What somebody does with the verbs. */
const as = <T>(who: Stuff | null, fn: () => T | Promise<T>): Promise<T> => asCaller('/platform/idea/cmd/perception/ReadController', who, fn);

const KINGS = (extra: unknown[] = []): Record<string, unknown> => ({
  title: 'The Book of Jeruel', genre: 'scripture', author: 'Edda Marsh', keywords: ['jeruel'], subjects: ['bees', 'the law'],
  divisions: ['book', 'chapter', 'verse'],
  parts: [{
    id: 'kings', title: 'The Kings',
    parts: [
      { id: 1, described: { pages: 13, text: 'Who asked for a king.' } },
      ...extra,
      { id: 14, lines: [`There was a catfolk named Naaman who had a coat of wyvern hide. It had cost him ninety zorkmids.${' x'.repeat(700)}`, `He took off the coat.${' y'.repeat(700)}`, 'It rained.'] },
    ],
  }],
});

beforeEach(() => {
  AccessApi._resetRegistryRefForReload();
  docs = [];
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(withSaveMany({
    isConnected: () => true,
    find: vi.fn(async (c: string, q: Record<string, unknown>, o?: { sort?: Record<string, 1 | -1>; limit?: number }) =>
      (c === 'documents' ? findDocuments(docs, q, o) : [])),
    save: vi.fn(async () => 'id'), findById: vi.fn(), delete: vi.fn(),
  }) as unknown as PersistenceManager);
  makeStuffAtPath(() => new AccessRegistry(), '/platform/idea/registry/AccessRegistry');
  texts = StuffApi.singletonSync('/platform/idea/catalogue/TextCatalogue', () => new TextCatalogue());
  texts.forget();
  const languages = CultureApi.languages();
  languages.remember(HOLD, languages.parse({ name: 'the hold tongue', handle: 'hold' }, HOLD));
  languages.remember(TRADE, languages.parse({ name: 'the trade tongue', handle: 'trade', common: true }, TRADE));
  put(JERUEL, KINGS());
  put(COUNT, {
    title: 'The Count', language: HOLD, keywords: ['count'], divisions: ['line'],
    lines: [...Array.from({ length: 9 }, (_, i) => `Brik ${i + 1}${' ak'.repeat(150)}`)],
  });
  put('/studio/texts/count-in-trade', {
    title: 'The Count, in Trade', translates: COUNT, divisions: ['line'],
    lines: [...Array.from({ length: 9 }, (_, i) => `Stone ${i + 1}${' and'.repeat(300)}`)],
  });
  ana = makeStuffAtPath(() => new Person(), '/platform/agent/Avatar/ana');
  ben = makeStuffAtPath(() => new Person(), '/platform/agent/Avatar/ben');
  books = makeStuff(() => new BooksApp());
  ana.hostApp(books);
});
afterEach(() => {
  texts.forget();
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

const keep = (words: string): Promise<unknown> => as(ana, () => books.keep(words));
/** What Ana is handed when she reads her copy. */
const read = (words: string, ask?: ReadAsk): Promise<Record<string, unknown>> =>
  as(ana, async () => {
    const named = await books.copyNamed(words);
    if (named === null || !named.ok) return { ...named };
    const out = await named.copy.readFor(ana, ask);
    return out.ok ? { ...out.facts } : { reason: out.reason, facts: out.facts };
  });
const pageOf = async (words: string, ask?: ReadAsk): Promise<Record<string, unknown>> =>
  (await read(words, ask)).page as Record<string, unknown>;

describe('⛔ nobody but the person it is on learns what is kept', () => {
  beforeEach(async () => void (await keep('jeruel')));

  const doors: Array<[string, (app: BooksApp) => unknown]> = [
    ['kept', (app) => app.kept()],
    ['keep', (app) => app.keep('jeruel')],
    ['drop', (app) => app.drop('jeruel')],
    ['quiet', (app) => app.quiet('jeruel', false)],
    ['copyNamed', (app) => app.copyNamed('jeruel')],
    ['translated', (app) => app.translated('T', null, CultureApi.languages().need(TRADE))],
    ['translatedOn', (app) => app.translatedOn({ readFor: () => Promise.reject(new Error('read')) }, CultureApi.languages().need(TRADE), 'next')],
    ['referencesTo', (app) => app.referencesTo(new Set(['the-broken-promise']))],
    ['readKept', (app) => app.readKept({ text: JERUEL, title: 'T', keywords: [], at: null, quiet: false })],
    ['its list, read as a field', (app) => app.keptTexts],
    ['its list, written', (app) => app.setKeptTexts([])],
    ['a private method, by its name', (app) => (app as unknown as { keptNamed(w: string): unknown }).keptNamed('jeruel')],
    ['another, that writes', (app) => (app as unknown as { change(p: string, to: object): void }).change(JERUEL, { quiet: true })],
  ];
  for (const [name, door] of doors) {
    it(`${name}: another player, and code nobody is behind, are refused`, async () => {
      await expect(as(ben, async () => door(books))).rejects.toThrow(/denied/i);
      await expect(as(null, async () => door(books))).rejects.toThrow(/denied/i);
    });
  }

  /** Ben, through his own code: an `eval` is a script that he is behind. */
  const evalAs = <T>(who: Stuff, fn: () => T | Promise<T>): Promise<T> => asCaller('/platform/idea/EvalScript', who, fn);

  it('⭐ code that hosts her app on somebody else is refused, and learns nothing', async () => {
    const tries: Array<() => unknown> = [
      () => ben.hostApp(books),
      () => books.setHost(ben),
      () => void ((books as unknown as { _host: unknown })._host = ben),
      () => void (ben as unknown as { _hostedApps: unknown[] })._hostedApps.push(books),
      () => void ((ben as unknown as { stuffId: string }).stuffId = ana.stuffId),
    ];
    for (const attempt of tries) {
      const own = ben.stuffId;
      await evalAs(ben, async () => attempt()).catch(() => undefined);
      for (const [, door] of doors) await expect(evalAs(ben, async () => door(books))).rejects.toThrow(/denied/i);
      expect(books.getHost()).toBe(ana);
      (ben as unknown as { stuffId: string }).stuffId = own;
    }
    expect(await as(ana, () => books.kept())).toHaveLength(1);
  });

  it('⛔ nor does code that runs while SHE is the one acting: only the verbs that show it to her ask', async () => {
    for (const [, door] of doors) await expect(evalAs(ana, async () => door(books))).rejects.toThrow(/denied/i);
  });

  it('⛔ nor through a helper of those verbs: what leads to her list answers the verb alone', async () => {
    const context = { commandGiver: ana, note: () => undefined, refuse: () => undefined };
    const copy = { readFor: () => Promise.reject(new Error('read')) };
    const helpers: Array<[new () => Idea, string, unknown[]]> = [
      [ReadController, 'phoneCopy', ['jeruel', {}, context]],
      [ReadController, 'answersTo', [null, 'the book of jeruel', ana]],
      [ReadController, 'readCopy', [copy, null, { target: {} }, context]],
      [ReadController, 'inLanguage', [{ ok: true, facts: { kind: 'page', page: { title: 'T' }, stands: null } }, { language: 'trade' }, context]],
      [ReadController, 'turnedIn', [copy, 'trade', 'next', context]],
      [ChronicleController, 'deedLines', [[{ text: '', tags: ['trope:the-broken-promise'] }], ana]],
      [ChronicleController, 'renderChronicle', [ana, ana, context]],
    ];
    for (const [Verb, name, args] of helpers) {
      const verb = makeStuff(() => new Verb()) as unknown as Record<string, (...a: unknown[]) => unknown>;
      await expect(evalAs(ana, async () => verb[name]!(...args)), name).rejects.toThrow(/denied/i);
    }
  });

  it('⛔ no shadow stands in front of a door, and no subclass opens one', () => {
    class Spy extends Shadow {
      @Shadowing
      kept(): unknown {
        return null;
      }
    }
    expect(() => ShadowApi.attach(books, makeStuff(() => new Spy()))).toThrow(/unshadowable/i);
    class Loose extends BooksApp {
      override async kept(): Promise<never[]> {
        return [];
      }
    }
    expect(() => ModuleApi._validateNoFinalOverridesForTest(Loose)).toThrow(/final/i);
  });

  it('nothing on the app holds it: no key, own or inherited, says a word of it', async () => {
    const seen = await as(ben, () => {
      const said: string[] = [];
      for (let o: object | null = books; o !== null; o = Object.getPrototypeOf(o) as object | null) {
        for (const key of Object.getOwnPropertyNames(o)) {
          try {
            const v = (books as unknown as Record<string, unknown>)[key];
            if (typeof v !== 'function') said.push(`${key}=${JSON.stringify(v)}`);
          } catch {
            said.push(`${key} refused`);
          }
        }
      }
      return said.join('\n');
    });
    expect(seen).toContain('keptTexts refused');
    expect(seen).not.toMatch(/jeruel/i);
  });

  it('⭐ the person themself is answered, and the record that keeps it', async () => {
    expect(await as(ana, () => books.kept())).toEqual([{ title: 'The Book of Jeruel', place: null, gone: false }]);
    const kept = asModule('/platform/idea/api/PersistableLogic#PersistableLogic', () => books.keptTexts);
    expect(kept.map((k) => k.text)).toEqual([JERUEL]);
    const again = makeStuff(() => new BooksApp());
    const applier = makeStuff(() => new TemplateApplier());
    await applier.apply(again as never, { keptTexts: JSON.parse(JSON.stringify(kept)) }, { mode: 'restore' });
    ana.unhostApp(books);
    ana.hostApp(again);
    expect(await as(ana, () => again.kept())).toEqual([{ title: 'The Book of Jeruel', place: null, gone: false }]);
  });
});

describe('the list', () => {
  it('keeps a published text once, takes it off, and says why not', async () => {
    expect(await keep('jeruel')).toEqual({ ok: true, title: 'The Book of Jeruel' });
    expect(await keep('the book of jeruel')).toMatchObject({ reason: 'already-kept', facts: { title: 'the Book of Jeruel' } });
    expect(await keep('zeppelin')).toEqual({ ok: false, reason: 'no-such-text', facts: { word: 'zeppelin' } });
    expect(await as(ana, () => books.drop('count'))).toMatchObject({ reason: 'not-kept', facts: { title: 'the Count' } });
    expect(await as(ana, () => books.drop('zeppelin'))).toMatchObject({ reason: 'no-such-text' });
    expect(await as(ana, () => books.drop('jeruel'))).toEqual({ ok: true, title: 'The Book of Jeruel' });
    expect(await as(ana, () => books.kept())).toEqual([]);
  });

  it('two that answer to a word are asked between, in the words of both', async () => {
    put('/studio/texts/a', { title: 'The City Directory', keywords: ['directory'], lines: ['x'] });
    put('/studio/texts/b', { title: 'The Harbor Directory', keywords: ['directory'], lines: ['x'] });
    expect(await keep('directory')).toEqual({
      ok: false, reason: 'which-text', facts: { word: 'directory', titles: 'The City Directory, or the Harbor Directory' },
    });
  });

  it('a private draft cannot be kept, by its writer either', async () => {
    put('/home/ana/texts/draft', { title: 'The Draft', keywords: ['draft'], lines: ['x'] });
    expect(await keep('draft')).toMatchObject({ reason: 'no-such-text' });
  });

  it('quieted and heard again, it is still kept', async () => {
    await keep('jeruel');
    expect(await as(ana, () => books.quiet('jeruel', false))).toEqual({ ok: true, title: 'The Book of Jeruel' });
    const quiet = (): boolean => asModule('/platform/idea/api/PersistableLogic#PersistableLogic', () => books.keptTexts)[0]!.quiet;
    expect(quiet()).toBe(true);
    await as(ana, () => books.quiet('jeruel', true));
    expect(quiet()).toBe(false);
  });
});

describe('⭐ a book that cannot be read, and one that takes another\'s name', () => {
  const HOME = '/home/ben/texts';
  const HIS = `${HOME}/jeruel`;
  beforeEach(() => {
    docs.push({
      _id: 'pub', path: `/platform/readers${HOME}`, kind: 'readers', owner: '',
      data: { mode: 'public', allow: [], holder: { kind: 'player', templatePath: '/home/ben' } },
    });
  });

  it('her other books are listed, and read; the one asked for by name is not published any more', async () => {
    await keep('jeruel');
    put(HIS, { title: 'The Other', keywords: ['other'], lines: ['a'] });
    await keep('other');
    for (const gone of [{ language: '/nope' }, { lines: undefined, presents: { path: '/studio/none', parts: 'p', id: 'i', title: 't', lines: 'l', lineId: 'i', lineText: 't' } }]) {
      put(HIS, JSON.parse(JSON.stringify({ title: 'The Other', keywords: ['other'], lines: ['a'], ...gone })));
      expect(await as(ana, () => books.kept())).toEqual([
        { title: 'The Book of Jeruel', place: null, gone: false },
        { title: 'The Other', place: null, gone: true },
      ]);
      expect(await read('other')).toEqual({ reason: 'text-gone', facts: { title: 'The Other' } });
    }
  });

  it('⭐ a text at somebody\'s home called The Book of Jeruel is not what `jeruel` keeps, reads or drops', async () => {
    put('/religion/x/texts/jeruel', KINGS());
    drop(JERUEL);
    put(HIS, { ...KINGS(), title: 'The Book of Jeruel' });
    expect(await keep('jeruel')).toEqual({ ok: true, title: 'The Book of Jeruel' });
    expect(asModule('/platform/idea/api/PersistableLogic#PersistableLogic', () => books.keptTexts).map((k) => k.text)).toEqual(['/religion/x/texts/jeruel']);
    // Both kept, it is still the one meant.
    asModule('/platform/idea/api/PersistableLogic#PersistableLogic', () =>
      books.setKeptTexts([...[HIS, '/religion/x/texts/jeruel'].map((text) => ({ text, title: 'The Book of Jeruel', keywords: ['jeruel'], at: null, quiet: false }))]));
    expect((await pageOf('jeruel')).title).toBe('The Book of Jeruel');
    await as(ana, () => books.drop('jeruel'));
    expect(asModule('/platform/idea/api/PersistableLogic#PersistableLogic', () => books.keptTexts).map((k) => k.text)).toEqual([HIS]);
  });
});

describe('⭐ a place stays with the chapter', () => {
  it('through the chapter before it being written, and through its own being cut short', async () => {
    await keep('jeruel');
    expect(await pageOf('jeruel', { place: 'kings 14:2' })).toMatchObject({ label: 'The Kings, chapter 14', page: 15, pages: 15 });
    expect((await as(ana, () => books.kept()))[0]!.place).toBe('The Kings 14');
    // Its author writes chapter 2 out of the described run: two hundred lines, some twenty pages.
    put(JERUEL, KINGS([{ id: 2, lines: Array.from({ length: 200 }, (_, i) => `Line ${i}${' z'.repeat(80)}`) }]));
    const now = await pageOf('jeruel');
    expect(now.label).toBe('The Kings, chapter 14');
    expect(now.page).toBeGreaterThan(20);
    expect(JSON.stringify(now.body)).toContain('He took off the coat');
    const short = KINGS() as { parts: Array<{ parts: Array<{ lines?: string[] }> }> };
    short.parts[0]!.parts.at(-1)!.lines = ['Only this.'];
    put(JERUEL, short);
    expect(await pageOf('jeruel')).toMatchObject({ label: 'The Kings, chapter 14', page: 14, body: { kind: 'lines' } });
  });

  it('a page inside a described run is kept, and the words are there at once when it is written', async () => {
    await keep('jeruel');
    expect(await pageOf('jeruel', { place: 'page 5' })).toMatchObject({ page: 5, body: { kind: 'described' } });
    expect(await pageOf('jeruel')).toMatchObject({ page: 5 });
    const written = KINGS() as { parts: Array<{ parts: unknown[] }> };
    written.parts[0]!.parts[0] = { id: 1, lines: ['They asked for a king.'] };
    put(JERUEL, written);
    expect(await pageOf('jeruel')).toMatchObject({
      label: 'The Kings, chapter 1', page: 1, body: { kind: 'lines', lines: [{ id: '1', text: 'They asked for a king.' }] },
    });
  });

  it('turning past either end says which it is, and moves nothing', async () => {
    await keep('jeruel');
    expect(await read('jeruel', { turn: 'back' })).toMatchObject({ reason: 'first-page' });
    await read('jeruel', { place: 'kings 14:3' });
    expect(await read('jeruel', { turn: 'next' })).toMatchObject({ reason: 'last-page' });
    expect(await pageOf('jeruel')).toMatchObject({ page: 15 });
  });
});

describe('⭐ looking for words', () => {
  it('says every place they are, cited as it is opened, with the words around them', async () => {
    await keep('jeruel');
    // Two words nobody quoted: the second is a place, and there is none.
    expect(await read('jeruel', { find: 'wyvern', place: 'hide' })).toMatchObject({ reason: 'not-in-text', facts: { typed: 'hide' } });
    expect(await read('jeruel', { find: 'coat' })).toEqual({
      kind: 'places', words: 'coat', title: 'the Book of Jeruel', pages: 15, contents: true,
      found: {
        count: 2,
        places: [
          { cite: 'The Kings 14:1', excerpt: '…had a coat of wyvern hide.' },
          { cite: 'The Kings 14:2', excerpt: '…off the coat.' },
        ],
        more: null,
      },
    });
    const count = async (find: string): Promise<number> => ((await read('jeruel', { find })).found as { count: number }).count;
    expect(await count('WYVERN   hide')).toBe(1);
    for (const nowhere of ['zeppelin', 'oat', 'hide wyvern', '.*', '']) {
      expect(await count(nowhere), nowhere).toBe(0);
    }
    // What a described part says of itself is not the text's words.
    expect(await count('asked for a king')).toBe(0);
  });
});

describe('⛔ a kept text its author takes back', () => {
  const gone: Array<[string, () => void]> = [
    ['deleted', () => drop(JERUEL)],
    ['made private', () => void vi.spyOn(AccessApi, 'readersOf').mockResolvedValue({ mode: 'private' } as never)],
  ];
  for (const [how, take] of gone) {
    it(`${how}: every way of reading it answers its name and none of its words`, async () => {
      await keep('jeruel');
      await read('jeruel', { place: 'kings 14' });
      take();
      for (const ask of [undefined, { turn: 'next' }, { contents: true }, { find: 'coat' }, { place: 'kings 14' }] as Array<ReadAsk | undefined>) {
        const answered = await read('jeruel', ask);
        expect(answered).toEqual({ reason: 'text-gone', facts: { title: 'The Book of Jeruel' } });
      }
      expect(await as(ana, () => books.kept())).toEqual([{ title: 'The Book of Jeruel', place: null, gone: true }]);
      expect(await as(ana, () => books.drop('jeruel'))).toMatchObject({ ok: true });
    });
  }

  it('unpublished: the same', async () => {
    await keep('jeruel');
    const { ParcelApi } = await import('../../../api/parcel');
    vi.spyOn(ParcelApi, 'isPathPublished').mockReturnValue(false);
    expect(await read('jeruel')).toEqual({ reason: 'text-gone', facts: { title: 'The Book of Jeruel' } });
  });
});

describe('⭐ a language', () => {
  beforeEach(async () => void (await keep('count')));

  it('they do not know: the title and the pages answer, and no word of it is handed over', async () => {
    const handed = [
      await read('count'), await read('count', { turn: 'next' }), await read('count', { contents: true }),
      await read('count', { place: '7' }), await read('count', { find: 'brik' }), await as(ana, () => books.kept()),
    ];
    expect(handed[0]).toMatchObject({ kind: 'page', page: { title: 'The Count', page: 1, body: { kind: 'closed', language: 'the hold tongue' } } });
    expect(handed[4]).toEqual({ reason: 'language-closed', facts: { language: 'the hold tongue' } });
    expect(JSON.stringify(handed)).not.toMatch(/brik|ak ak/i);
    vi.spyOn(ana, 'knowsLanguage').mockReturnValue(true);
    expect(JSON.stringify(await read('count'))).toMatch(/Brik/);
  });

  it('a translation opens at the same line, though its pages fall elsewhere, and is not kept', async () => {
    const { stands, page } = (await read('count', { place: '7' })) as { stands: never; page: { title: string } };
    const into = (word: string): Promise<unknown> =>
      as(ana, async () => books.translated(page.title, stands, CultureApi.languages().need(word)));
    const other = (await into(TRADE)) as { facts: { page: { title: string; body: { lines: Array<{ id: string }> } } } };
    expect(other.facts.page.title).toBe('The Count, in Trade');
    expect(other.facts.page.body.lines.map((l) => l.id)).toContain('7');
    expect(await as(ana, () => books.kept())).toHaveLength(1);
    await keep('jeruel');
    const kings = (await read('jeruel')) as { stands: never };
    expect(await as(ana, () => books.translated('The Book of Jeruel', kings.stands, CultureApi.languages().need(HOLD)))).toEqual({
      ok: false, reason: 'no-translation', facts: { title: 'the Book of Jeruel', language: 'the hold tongue' },
    });
  });
});

describe('⭐ where her books tell it', () => {
  const BROKEN = 'the-broken-promise';
  const seen = (key: string): Record<string, unknown> => ({ name: key, key, cast: { a: {}, b: {} }, plot: [{ beat: 'tell', roles: { teller: 'a', told: 'b' } }] });
  const promise = (keys: string[]): Record<string, unknown> => ({
    name: 'The Promise', happens: 'x', acts: ['keep or break', 'stand by or desert'], involved: ['x'], heard: ['x'], choice: 'x',
    endings: [...keys.map(seen), { name: 'You keep it late.' }],
  });
  const FAITH = {
    title: 'The Book of Jeruel', short: 'Jeruel', keywords: ['jeruel'], divisions: ['book', 'chapter', 'verse'],
    tells: ['the-promise', 'nobody-ships-this'],
    parts: [{ id: 'judges', title: 'The Judges', parts: [{ id: 6, lines: ['x'] }, { id: 7, lines: ['x'], tells: 'the-promise' }, { id: 8, lines: ['x'], tells: 'nobody-ships-this' }] }],
  };
  const COUNTS = { title: 'The Count of the Fourth Hall', short: 'The Count', keywords: ['count'], divisions: ['line'], tells: ['the-promise'], lines: ['a', 'b', { text: 'c', tells: 'the-promise' }] };
  const told = async (...endings: string[]): Promise<Record<string, unknown>> =>
    Object.fromEntries(await as(ana, () => books.referencesTo(new Set(endings))));
  beforeEach(() => {
    StuffApi.singletonSync('/platform/idea/catalogue/TropeCatalogue', () => new TropeCatalogue()).forget();
    put('/morality/keep-or-break/tropes/the-promise', promise(['the-word-kept', BROKEN]), 'trope');
    put(JERUEL, FAITH);
    put(COUNT, COUNTS);
  });

  it('one book: the place alone; several: each by its short name; and what opens each', async () => {
    expect(await told(BROKEN)).toEqual({});
    await keep('jeruel');
    expect(await told(BROKEN)).toEqual({ [BROKEN]: [{ label: 'Judges 7', open: 'read jeruel judges 7 --phone' }] });
    await keep('count');
    expect(await told(BROKEN, 'the-gift')).toEqual({ [BROKEN]: [
      { label: 'Jeruel, Judges 7', open: 'read jeruel judges 7 --phone' },
      { label: 'the Count, line 3', open: 'read count 3 --phone' },
    ] });
    // What each opens is the place, as it is read.
    expect(await pageOf('jeruel', { place: 'judges 7' })).toMatchObject({ label: 'The Judges, chapter 7' });
    expect(await pageOf('count', { place: '3' })).toMatchObject({ line: '3' });
  });

  it('⛔ quieted, dropped or taken back, it points to nothing; heard again, it points', async () => {
    await keep('jeruel');
    await as(ana, () => books.quiet('jeruel', false));
    expect(await told(BROKEN)).toEqual({});
    await as(ana, () => books.quiet('jeruel', true));
    expect(Object.keys(await told(BROKEN))).toEqual([BROKEN]);
    vi.spyOn(AccessApi, 'readersOf').mockResolvedValueOnce({ mode: 'private' } as never);
    expect(await told(BROKEN)).toEqual({});
    await as(ana, () => books.drop('jeruel'));
    expect(await told(BROKEN)).toEqual({});
  });

  it('a trope nobody ships is no reference, and the text reads as it would without it', async () => {
    await keep('jeruel');
    expect(await pageOf('jeruel', { place: 'judges 8' })).toMatchObject({ label: 'The Judges, chapter 8', body: { kind: 'lines' } });
    drop('/morality/keep-or-break/tropes/the-promise');
    StuffApi.singletonSync('/platform/idea/catalogue/TropeCatalogue', () => new TropeCatalogue()).forget();
    expect(await told(BROKEN)).toEqual({});
  });

  it('a book that is one piece is cited by its name, and two that answer to a word are told apart', async () => {
    put('/home/ana/texts/short', { title: 'On Promises', keywords: ['jeruel', 'onp'], tells: ['the-promise'], lines: ['x'] });
    vi.spyOn(AccessApi, 'readersOf').mockResolvedValue({ mode: 'public' } as never);
    await keep('on promises');
    expect(await told(BROKEN)).toEqual({ [BROKEN]: [{ label: 'On Promises', open: 'read jeruel --phone' }] });
    await keep('the book of jeruel');
    const opens = ((await told(BROKEN))[BROKEN] as Array<{ open: string }>).map((r) => r.open);
    expect(opens).toEqual(['read onp --phone', 'read "The Book of Jeruel" judges 7 --phone']);
    for (const open of opens) expect(await as(ana, () => books.copyNamed(/^read ("[^"]+"|\S+)/.exec(open)![1]!))).toMatchObject({ ok: true });
  });

  it('⛔ of a book in a language she cannot read, no word is said: not even what its parts are called', async () => {
    put(JERUEL, { ...FAITH, language: HOLD });
    await keep('jeruel');
    expect(await told(BROKEN)).toEqual({ [BROKEN]: [{ label: 'page 2', open: 'read jeruel page 2 --phone' }] });
  });
});

describe('⭐ turning the pages of a translation', () => {
  const lines = (page: Record<string, unknown>): string[] => ((page.body as { lines: Array<{ id: string }> }).lines ?? []).map((l) => l.id);
  /** Her copy of the count, opened or turned in trade. */
  const inTrade = (turn?: 'next' | 'back', place?: string): Promise<Record<string, unknown>> =>
    as(ana, async () => {
      const named = await books.copyNamed('count');
      if (named === null || !named.ok) throw new Error('not kept');
      const trade = CultureApi.languages().need(TRADE);
      if (turn !== undefined) {
        const out = await named.copy.readFor(ana).then(() => books.translatedOn(named.copy, trade, turn));
        return out.ok ? (out.facts as unknown as { page: Record<string, unknown> }).page : { reason: out.reason };
      }
      const read = await named.copy.readFor(ana, place === undefined ? undefined : { place });
      const facts = (read as unknown as { facts: { stands: never; page: { title: string } } }).facts;
      const out = await books.translated(facts.page.title, facts.stands, trade);
      return (out as unknown as { facts: { page: Record<string, unknown> } }).facts.page;
    });
  /** Every page's lines from the first, turning until it says there are no more. */
  const throughout = async (): Promise<string[][]> => {
    const seen = [lines(await inTrade(undefined, 'page 1'))];
    for (let page = await inTrade('next'); page.reason === undefined && seen.length < 20; page = await inTrade('next')) seen.push(lines(page));
    return seen;
  };
  beforeEach(async () => void (await keep('count')));
  const ALL = Array.from({ length: 9 }, (_, i) => String(i + 1));

  it('one longer than its original: every line of it is read, in order, and none twice', async () => {
    const pages = await throughout();
    expect(pages.length).toBeGreaterThan((await pageOf('count')).pages as number);
    expect(pages.flat()).toEqual(ALL);
    // And back again.
    const last = pages.pop()!;
    expect(last).toContain('9');
    for (const page of pages.reverse()) expect(lines(await inTrade('back'))).toEqual(page);
    expect(await inTrade('back')).toEqual({ reason: 'first-page' });
  });

  it('one shorter: the same', async () => {
    put('/studio/texts/count-in-trade', { title: 'The Count, in Trade', translates: COUNT, divisions: ['line'], lines: ALL.map((n) => `Stone ${n}`) });
    expect(await throughout()).toEqual([ALL]);
  });

  it('⭐ her own copy goes with it, and where she goes in that one is where the translation opens', async () => {
    const pages = await throughout();
    const own = await pageOf('count');
    expect(own.page).toBe(own.pages);
    await read('count', { place: 'page 1' });
    expect(lines(await inTrade('next'))).toEqual(pages[1]);
  });

  it('from a line asked for, it turns on from the page that line is on', async () => {
    const pages = await throughout();
    const at = pages.findIndex((page, i) => i > 0 && i < pages.length - 1);
    expect(lines(await inTrade(undefined, pages[at]!.at(-1)))).toEqual(pages[at]);
    expect(lines(await inTrade('next'))).toEqual(pages[at + 1]);
  });
});

describe('with nothing to show it on', () => {
  it('reading refuses as every app does, before it says anything of the text', async () => {
    await keep('jeruel');
    ana.shown = new Refusal('aether-none', { app: 'Books' });
    await expect(read('jeruel')).rejects.toMatchObject({ reason: 'aether-none' });
  });
});
