/**
 * TextCatalogue — a text and its parts read together, and answered per
 * reader: what one person was served is never another's to find, from the
 * store or from memory (religion D4). An in-memory store answers the real
 * queries, and the real access registry answers who reads what.
 */

import '../../../../../test-bootstrap';
import { withSaveMany } from '../../../../lib/persistence/__tests__/pm-fake';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccessApi } from '../../../../api/access';
import { CultureApi } from '../../../../api/culture';
import { DocumentApi } from '../../../../api/document';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { StuffApi } from '../../../../api/stuff';
import { PersistenceManager } from '../../../../../backend/PersistenceManager';
import { makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import { Idea } from '../../../../lib/stuff/Idea';
import { Stuff } from '../../../../lib/stuff/Stuff';
import { Refusal } from '../../../../lib/errors';
import { findDocuments } from '../../../../lib/document/__tests__/document-query';
import { Text } from '../../../../lib/document/Text';
import AccessRegistry from '../../registry/AccessRegistry';
import TextCatalogue from '../TextCatalogue';

type Doc = Record<string, unknown> & { path: string; data: Record<string, unknown> };
let docs: Doc[];
let reads: Array<Record<string, unknown>>;
let ana: Stuff;
let ben: Stuff;
let texts: TextCatalogue;

/** Store a document as the write funnel does: its card, and its catalogue told. */
function put(path: string, kind: string, data: Record<string, unknown>): void {
  docs = docs.filter((d) => d.path !== path);
  docs.push({ _id: path, path, kind, owner: '', data, keys: DocumentApi.kinds().byName(kind)!.cardOf(path, data) });
  if (kind === 'text') texts.forget([path]);
}

const as = <T>(who: Stuff | null, fn: () => Promise<T>): Promise<T> =>
  ExecutionContextApi.runRoot(Stuff, 'test', fn, { acting: who === null ? { boundary: 'test' } : { actor: who } }) as Promise<T>;

async function denied(p: Promise<unknown>, path: string): Promise<void> {
  const err = await p.then(() => null, (e: unknown) => e);
  expect(err).toBeInstanceOf(Refusal);
  expect([(err as Refusal).reason, (err as Refusal).facts]).toEqual(['document-read-denied', { path }]);
}

/** Every line somebody is served of a text, in order. */
async function wordsOf(who: Stuff, path: string): Promise<Array<string | null>> {
  const layout = await as(who, () => texts.layoutOf(path));
  return layout!.turns.flatMap((t) => (t.lines ?? []).map((l) => l.text));
}

const DRAFT = '/home/ana/texts/draft';
const NOVEL = '/studio/texts/novel';

beforeEach(() => {
  AccessApi._resetRegistryRefForReload();
  docs = [];
  reads = [];
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(withSaveMany({
    isConnected: () => true,
    find: vi.fn(async (c: string, q: Record<string, unknown>, o?: { sort?: Record<string, 1 | -1>; limit?: number }) => {
      if (c !== 'documents') return [];
      reads.push(q);
      return findDocuments(docs, q, o);
    }),
    save: vi.fn(async () => 'id'),
    findById: vi.fn(),
    delete: vi.fn(),
  }) as unknown as PersistenceManager);
  makeStuffAtPath(() => new AccessRegistry(), '/platform/idea/registry/AccessRegistry');
  ana = makeStuffAtPath(() => new Idea(), '/platform/agent/Avatar/ana') as unknown as Stuff;
  ben = makeStuffAtPath(() => new Idea(), '/platform/agent/Avatar/ben') as unknown as Stuff;
  texts = StuffApi.singletonSync('/platform/idea/catalogue/TextCatalogue', () => new TextCatalogue());
  texts.forget();
  put(DRAFT, 'text', { title: 'The Draft', keywords: ['draft'], divisions: ['chapter'], parts: [{ id: 1 }] });
  put(`${DRAFT}/1`, 'text', { lines: ['a secret'] });
  put(NOVEL, 'text', { title: 'The Long Haul', keywords: ['haul'], divisions: ['chapter'], parts: [{ id: 1 }, { id: 2 }] });
  put(`${NOVEL}/1`, 'text', { lines: ['one'] });
  put(`${NOVEL}/2`, 'text', { lines: ['two'] });
});
afterEach(() => {
  texts.forget();
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('⭐⭐ a text is read by its path\'s readers, on every call', () => {
  it('a private draft its writer has just read is still refused to somebody else', async () => {
    expect((await as(ana, () => texts.open(DRAFT)))!.title).toBe('The Draft');
    expect(await wordsOf(ana, DRAFT)).toEqual(['a secret']);
    await denied(as(ben, () => texts.open(DRAFT)), DRAFT);
    await denied(as(ben, () => texts.layoutOf(DRAFT)), DRAFT);
    await denied(as(null, () => texts.open(DRAFT)), DRAFT);
  });

  it('…and through every door the catalogue family has', async () => {
    await as(ana, () => texts.layoutOf(DRAFT));
    await as(ana, () => texts.ensure(DRAFT));
    await as(ana, () => texts.all());
    expect(texts.peek(DRAFT)).toBeNull();
    expect(texts.has(DRAFT)).toBe(false);
    expect(texts.resident()).toEqual([]);
    expect(() => texts.need(DRAFT)).toThrow(/text/);
    await denied(as(ben, () => texts.ensure(DRAFT)), DRAFT);
    await denied(as(ben, () => texts.under(DRAFT)), DRAFT);
    expect((await as(ben, () => texts.all())).map((t) => t.path)).not.toContain(DRAFT);
    expect(await as(ben, () => texts.byWord('draft'))).toEqual([]);
    expect((await as(ben, () => texts.pathNamed('draft'))).kind).toBe('none');
    await denied(as(ben, () => texts.pathNamed(DRAFT)), DRAFT);
  });

  it('⭐ a chapter private on its own has no words for others, whoever read the text first', async () => {
    docs.push({
      _id: 'r', path: `/platform/readers${NOVEL}/2`, kind: 'readers', owner: '',
      data: { mode: 'private', allow: [], holder: { kind: 'player', templatePath: '/platform/agent/Avatar/ana' } },
    });
    for (const first of [ana, ben]) {
      texts.forget();
      await as(first, () => texts.layoutOf(NOVEL));
      expect(await wordsOf(ben, NOVEL)).toEqual(['one']);
      expect(await wordsOf(ana, NOVEL)).toEqual(['one', 'two']);
      expect(await wordsOf(ben, NOVEL)).toEqual(['one']);
    }
  });

  it('nothing at the path, or a part of a text, is no text', async () => {
    expect(await as(ben, () => texts.open('/studio/texts/nothing'))).toBeNull();
    expect(await as(ben, () => texts.layoutOf(`${NOVEL}/1`))).toBeNull();
  });
});

describe('what it reads, and when', () => {
  it('a text read once is not read again; writing one of its parts goes live and no other text is touched', async () => {
    await wordsOf(ben, NOVEL);
    await wordsOf(ana, DRAFT);
    reads = [];
    expect(await wordsOf(ben, NOVEL)).toEqual(['one', 'two']);
    expect(reads).toEqual([]);

    put(`${NOVEL}/2`, 'text', { lines: ['two, again'] });
    expect(await wordsOf(ben, NOVEL)).toEqual(['one', 'two, again']);
    reads = [];
    expect(await wordsOf(ana, DRAFT)).toEqual(['a secret']);
    expect(reads).toEqual([]);
  });

  it('⭐ its printed copies are never read with it', async () => {
    docs.push({ _id: 'e', path: `${NOVEL}/editions/abc`, kind: 'edition', owner: '', data: { title: 'x', pages: ['one'] } });
    texts.forget();
    reads = [];
    await wordsOf(ben, NOVEL);
    expect(reads.map((q) => q.path).filter((p) => p !== undefined)).toEqual([NOVEL, `${NOVEL}/1`, `${NOVEL}/2`]);
  });

  it('a chapter nobody has written yet is one blank page, asked for once', async () => {
    put(NOVEL, 'text', { title: 'The Long Haul', divisions: ['chapter'], parts: [{ id: 1 }, { id: 2 }, { id: 3 }] });
    expect((await as(ben, () => texts.layoutOf(NOVEL)))!.total).toBe(3);
    reads = [];
    await as(ben, () => texts.layoutOf(NOVEL));
    expect(reads).toEqual([]);
  });

  it('an edit that lands while a text is being read is not lost to what was read', async () => {
    const reading = as(ben, () => texts.layoutOf(NOVEL));
    put(`${NOVEL}/2`, 'text', { lines: ['two, again'] });
    await reading;
    expect(await wordsOf(ben, NOVEL)).toEqual(['one', 'two, again']);
  });
});

describe('a text that presents another document', () => {
  const HEAD = '/studio/texts/charter';
  const map = { parts: 'articles', id: 'id', title: 'title', lines: 'provisions', lineId: 'id', lineText: 'text' };
  const law = (text: string): Record<string, unknown> => ({ title: 'Charter', articles: [{ id: 'I', provisions: [{ id: 'I.1', text }] }] });

  it('⭐ reads the other\'s words as they are now, whenever it is opened', async () => {
    put('/studio/law/charter', 'law', law('as it was'));
    put(HEAD, 'text', { title: 'The Charter', divisions: ['article', 'provision'], presents: { path: '/studio/law/charter', ...map } });
    expect(await wordsOf(ben, HEAD)).toEqual(['as it was']);
    put('/studio/law/charter', 'law', law('as amended'));
    expect(await wordsOf(ben, HEAD)).toEqual(['as amended']);
    expect((await as(ben, () => texts.open(HEAD)))!.partAt('I')).not.toBeNull();
  });

  it('⭐ shows nobody a document they could not read themselves', async () => {
    put('/home/ana/law/charter', 'law', law('private'));
    put(HEAD, 'text', { title: 'The Charter', divisions: ['article', 'provision'], presents: { path: '/home/ana/law/charter', ...map } });
    expect(await wordsOf(ana, HEAD)).toEqual(['private']);
    await denied(as(ben, () => texts.open(HEAD)), '/home/ana/law/charter');
  });
});

describe('⭐ finding a published text', () => {
  const answer = async (who: Stuff, typed: string): Promise<string | string[]> => {
    const a = await as(who, () => texts.named(typed));
    return a.kind === 'one' ? a.one.path : a.kind === 'tie' ? a.titles : a.kind;
  };

  it('by its title with or without the article, its own keyword, or one word of what was typed', async () => {
    for (const typed of ['The Long Haul', 'long haul', 'haul', 'HAUL']) expect(await answer(ben, typed)).toBe(NOVEL);
    expect(await answer(ben, 'zeppelin')).toBe('none');
    // A chapter's number names no text.
    expect(await answer(ben, '1')).toBe('none');
  });

  it('⭐ a private draft is not published, to its writer either', async () => {
    expect(await answer(ben, 'draft')).toBe('none');
    expect(await answer(ana, 'draft')).toBe('none');
  });

  it('…and is once its folder is opened to everyone', async () => {
    docs.push({
      _id: 'r', path: '/platform/readers/home/ana/texts', kind: 'readers', owner: '',
      data: { mode: 'public', allow: [], holder: { kind: 'player', templatePath: '/home/ana' } },
    });
    expect(await answer(ben, 'draft')).toBe(DRAFT);
  });

  it('a text on land that is not published yet is not found', async () => {
    const { ParcelApi } = await import('../../../../api/parcel');
    vi.spyOn(ParcelApi, 'isPathPublished').mockReturnValue(false);
    expect(await answer(ben, 'haul')).toBe('none');
  });

  it('⭐ any number of private drafts under a word never hides the published one', async () => {
    for (let i = 0; i < 60; i++) put(`/home/ana/texts/a${i}`, 'text', { title: 'Haul', keywords: ['haul'], lines: ['x'] });
    expect(await answer(ben, 'haul')).toBe(NOVEL);
  });

  it('two that answer to one word are a tie of their titles', async () => {
    put('/studio/texts/a-second', 'text', { title: 'The Short Haul', keywords: ['haul'], lines: ['x'] });
    expect(await answer(ben, 'haul')).toEqual(['The Short Haul', 'The Long Haul']);
  });

  it('the translations of a text, the published ones', async () => {
    put('/studio/texts/novel-in-hold', 'text', { title: 'Mo Nid', translates: NOVEL, lines: ['x'] });
    put('/home/ana/texts/mine', 'text', { title: 'Mine', translates: NOVEL, lines: ['x'] });
    expect((await as(ben, () => texts.translationsOf(NOVEL))).map((t) => t.path)).toEqual(['/studio/texts/novel-in-hold']);
  });
});

describe('⭐ a search of what is published', () => {
  const find = async (words: string): Promise<string[]> => (await as(ben, () => texts.search(words))).found.map((f) => f.title);
  beforeEach(() => {
    put('/studio/texts/bees', 'text', { title: 'On the Keeping of Bees', author: 'Edda Marsh', subjects: ['hives', 'cold winters'], lines: ['x'] });
    put('/studio/texts/river', 'text', { title: 'Low Water', author: 'Edda Marsh', genre: 'novel', lines: ['x'] });
  });

  it('by a word of the title, the author or the subject, whatever its capitals', async () => {
    for (const typed of ['bees', 'BEES', 'keeping of bees', 'hives', 'winters', 'cold winters', 'marsh bees']) {
      expect(await find(typed), typed).toEqual(['On the Keeping of Bees']);
    }
    for (const typed of ['edda marsh', 'Edda', 'Marsh', '"edda marsh"']) expect(await find(typed), typed).toEqual(['Low Water', 'On the Keeping of Bees']);
  });

  it('⭐ the store itself is asked as the card was written, so no caller has to know', async () => {
    const by = async (key: string, eq: string): Promise<string[]> =>
      (await as(ben, () => DocumentApi.findByKey('text', key, { eq }))).map((d) => d.getPath());
    expect(await by('author', 'Edda Marsh')).toHaveLength(2);
    expect(await by('word', 'Low Water')).toEqual(['/studio/texts/river']);
  });

  it('every word has to find it, and one of no use finds nothing', async () => {
    for (const typed of ['bees zeppelin', 'edda haul', 'zeppelin', 'bee', '']) expect(await find(typed), typed).toEqual([]);
  });

  it('⭐ stops at twenty and says how many more, and a private one is neither listed nor counted', async () => {
    for (let i = 0; i < 32; i++) put(`/studio/texts/t${i}`, 'text', { title: `Tide ${String(i).padStart(2, '0')}`, lines: ['x'] });
    for (let i = 0; i < 9; i++) put(`/home/ana/texts/t${i}`, 'text', { title: `Tide A${i}`, lines: ['x'] });
    const { found, more } = await as(ana, () => texts.search('tide'));
    expect(found.map((f) => f.title)).toEqual(Array.from({ length: 20 }, (_, i) => `Tide ${String(i).padStart(2, '0')}`));
    expect(more).toBe(12);
  });

  it('asks the store for the longest word alone, never for a common one', async () => {
    reads = [];
    await find('the keeping of bees');
    const asked = reads.flatMap((q) => Object.entries(q).filter(([k]) => k.startsWith('keys.')).map(([, v]) => v));
    expect([...new Set(asked)].sort()).toEqual(['keeping', 'keeping of bees']);
  });
});

describe('parse — the check at install and at every save', () => {
  it('a document with a title is a head, one with lines alone is a part, and a malformed one is refused by name', () => {
    expect(texts.parse({ title: 'T', lines: ['a'] }, NOVEL)).toBeInstanceOf(Text);
    expect(texts.parse({ lines: ['a'] }, `${NOVEL}/1`)).not.toBeInstanceOf(Text);
    expect(() => texts.parse({ parts: [{ id: 1 }] }, NOVEL)).toThrow(/text '\/studio\/texts\/novel': a text has a title/);
  });

  it('reads only its arguments: the installer calls it off the class, with no catalogue standing', () => {
    expect(TextCatalogue.prototype.parse({ title: 'T' }, NOVEL)).toBeInstanceOf(Text);
  });
});

describe('⭐ one text that cannot be read breaks nothing for the rest', () => {
  const LAW = '/studio/laws/one';
  const mapping = { parts: 'articles', id: 'id', title: 'title', lines: 'lines', lineId: 'id', lineText: 'text' };
  const base = { subjects: ['bees'], keywords: ['broken'] };
  const broken: Array<[string, () => void]> = [
    ['a language nobody has', () => put('/studio/texts/broken', 'text', { title: 'Broken', ...base, tells: ['t'], lines: [{ text: 'a', tells: 't' }], language: '/nope' })],
    ['a mapping that reads nothing', () => {
      put(LAW, 'law', { title: 'One' });
      put('/studio/texts/broken', 'text', { title: 'Broken', ...base, presents: { path: LAW, ...mapping } });
    }],
    ['a source taken away', () => put('/studio/texts/broken', 'text', { title: 'Broken', ...base, presents: { path: '/studio/laws/none', ...mapping } })],
    ['a shape an older game took', () => put('/studio/texts/broken', 'text', { title: 'Broken', ...base, tells: ['t'], lines: ['x'.repeat(20_001)] })],
  ];
  for (const [what, make] of broken) {
    it(what, async () => {
      put('/studio/texts/good', 'text', { title: 'Good', subjects: ['bees'], keywords: ['broken'], tells: ['t'], lines: [{ text: 'a', tells: 't' }] });
      make();
      expect((await as(ben, () => texts.telling('t'))).places.map((t) => t.title)).toEqual(['Good']);
      expect((await as(ben, () => texts.search('bees'))).found.map((t) => t.title)).toEqual(['Good']);
      expect(await as(ben, () => texts.named('broken'))).toMatchObject({ kind: 'one', one: { path: '/studio/texts/good' } });
      expect(await as(ben, () => texts.publishedText('/studio/texts/broken'))).toBeNull();
      expect(await as(ben, () => texts.publishedLayout('/studio/texts/broken'))).toBeNull();
    });
  }
});

describe('⭐ a name anybody may take', () => {
  const PUBLIC = '/home/ben/texts';
  beforeEach(() => {
    docs.push({
      _id: 'pub', path: `/platform/readers${PUBLIC}`, kind: 'readers', owner: '',
      data: { mode: 'public', allow: [], holder: { kind: 'player', templatePath: '/home/ben' } },
    });
    put('/religion/x/texts/jeruel', 'text', { title: 'The Book of Jeruel', keywords: ['jeruel'], tells: ['t'], lines: [{ text: 'a', tells: 't' }] });
    put(`${PUBLIC}/jeruel`, 'text', { title: 'The Book of Jeruel', keywords: ['jeruel'], tells: ['t'], lines: [{ text: 'b', tells: 't' }] });
  });

  it('a text in a home does not take a name from one that is not; two of a standing still tie', async () => {
    for (const typed of ['jeruel', 'the book of jeruel', '"The Book of Jeruel"']) {
      expect(await as(ana, () => texts.named(typed))).toMatchObject({ kind: 'one', one: { path: '/religion/x/texts/jeruel' } });
    }
    put('/religion/y/texts/jeruel', 'text', { title: 'The Other Jeruel', keywords: ['jeruel'], lines: ['c'] });
    expect((await as(ana, () => texts.named('jeruel'))).kind).toBe('tie');
  });

  it('…nor is it the first of the places a trope is told in, nor another\'s translation', async () => {
    const { places } = await as(ana, () => texts.telling('t'));
    // Nothing typed would open the one at home, so no line pretends to.
    expect(places.map((p) => p.open)).toEqual(['read jeruel 1 --phone']);
    put(`${PUBLIC}/own`, 'text', { title: 'My Own', keywords: ['own'], tells: ['t'], lines: [{ text: 'b', tells: 't' }] });
    expect((await as(ana, () => texts.telling('t'))).places.map((p) => p.open)).toEqual(['read jeruel 1 --phone', 'read own 1 --phone']);
    const languages = CultureApi.languages();
    const hold = languages.remember('/culture/_t/languages/hold', languages.parse({ name: 'the hold tongue', handle: 'hold' }, '/culture/_t/languages/hold'));
    const of = { translates: '/religion/x/texts/jeruel', language: hold.path };
    put(`${PUBLIC}/a`, 'text', { title: 'Mine', ...of, lines: ['b'] });
    put('/religion/x/texts/z', 'text', { title: 'Theirs', ...of, lines: ['b'] });
    expect((await as(ana, () => texts.inLanguage('/religion/x/texts/jeruel', hold)))!.text.title).toBe('Theirs');
  });
});

describe('⭐ where a trope is told', () => {
  it('lists twenty and counts the rest, and reads no more than it lists', async () => {
    for (let i = 0; i < 30; i++) {
      put(`/studio/texts/t${String(i).padStart(2, '0')}`, 'text', { title: `Tale ${i}`, keywords: [`tale-${i}`], tells: ['t'], lines: [{ text: 'a', tells: 't' }] });
    }
    reads = [];
    const { places, more } = await as(ana, () => texts.telling('t'));
    expect([places.length, more]).toEqual([20, 10]);
    expect(places[0]).toEqual({ title: 'Tale 0', place: 'line 1', open: 'read tale-0 1 --phone' });
    // One read of who tells it, and one a listed text to know its word is its own.
    expect(reads.filter((q) => q.kind === 'text').length).toBeLessThanOrEqual(21);
    expect((await as(ana, () => texts.telling('nobody')))).toEqual({ places: [], more: null });
  });
});
