/**
 * ⭐ The edition transport and pages.
 *
 * A printing freezes the text AS SET into an `edition` at
 * `<source>/editions/<hash>`: owned by the source's owner (never a caller's
 * word), idempotent by the pages (a second run of the same text is the same
 * edition), and it throws on a source that names nothing. `pagesOf` renders
 * a document as pages over the closed kind table, and answers `null` for a
 * kind that does not read as a page.
 */

import '../../../test-bootstrap';
import { spySaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AccessApi } from '../access';
import { DocumentApi } from '../document';
import { StuffApi } from '../stuff';
import { PersistenceManager } from '../../../backend/PersistenceManager';
import { matchesDocumentQuery } from '../../lib/document/__tests__/document-query';
import { ExecutionContextApi } from '../execution-context';
import { makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import { Idea } from '../../lib/stuff/Idea';
import AccessRegistry from '../../platform/idea/registry/AccessRegistry';
import Book from '../../platform/thing/Book';
import { Stuff } from '../../lib/stuff/Stuff';

let store: Map<string, Record<string, unknown>>;
let idCounter = 0;

function put(path: string, owner: string, kind: string, data: Record<string, unknown>): void {
  const id = `id-${idCounter++}`;
  store.set(id, { _id: id, path, owner, kind, data });
}

beforeEach(() => {
  StuffApi.clearAll();
  store = new Map();
  idCounter = 0;
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(async (col: string, query: Record<string, unknown>) => {
    if (col !== 'documents') return [] as never;
    return [...store.values()].filter((d) => matchesDocumentQuery(d, query)) as never;
  });
  vi.spyOn(pm, 'save').mockImplementation(async (col: string, doc: Record<string, unknown>) => {
    const id = (doc._id as string | undefined) ?? `id-${idCounter++}`;
    if (col === 'documents') store.set(id, { ...doc, _id: id });
    return id;
  });
  spySaveMany(pm);
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

const FEED = '/test/press/gazette/feed';
const GAZETTE = '/test/press/gazette';

describe('⭐ freezeEdition', () => {
  it('freezes under the source, owned by the source\'s owner, and finds the same edition twice', async () => {
    put(`${FEED}/r1`, GAZETTE, 'release', { releaseId: 'r1', headline: 'Prices up', body: 'Wheat dear.' });
    const a = await DocumentApi.freezeEdition({ source: `${FEED}/r1`, pages: ['PRICES UP'] });
    expect(a.startsWith(`${FEED}/r1/editions/`)).toBe(true);
    const ed = [...store.values()].find((d) => d.path === a)!;
    expect(ed.owner).toBe(GAZETTE);
    expect(ed.kind).toBe('edition');
    const again = await DocumentApi.freezeEdition({ source: `${FEED}/r1`, pages: ['PRICES UP'] });
    expect(again).toBe(a);
    expect([...store.values()].filter((d) => d.kind === 'edition')).toHaveLength(1);
    const misprint = await DocumentApi.freezeEdition({ source: `${FEED}/r1`, pages: ['PRICES UO'] });
    expect(misprint).not.toBe(a);
  });

  it('a register prefix prints under the owner of its records', async () => {
    put('/test/press/gazette/print-shop/warehouse-receipts/x', GAZETTE, 'warehouse-receipt', { receiptId: 'x' });
    const p = await DocumentApi.freezeEdition({ source: '/test/press/gazette/print-shop', pages: ['x'] });
    expect([...store.values()].find((d) => d.path === p)!.owner).toBe(GAZETTE);
  });

  it('throws on a source that names nothing', async () => {
    await expect(DocumentApi.freezeEdition({ source: '/nowhere', pages: ['x'] })).rejects.toThrow(TypeError);
  });

  it('⭐ an edit to the source never reaches the edition', async () => {
    put(`${FEED}/r2`, GAZETTE, 'release', { releaseId: 'r2', headline: 'Fire', body: 'At the docks.' });
    const pages = (await DocumentApi.pagesOf(`${FEED}/r2`))!.pages;
    const ed = await DocumentApi.freezeEdition({ source: `${FEED}/r2`, pages });
    const src = [...store.values()].find((d) => d.path === `${FEED}/r2`)!;
    (src.data as Record<string, unknown>).body = 'Retracted.';
    (src.data as Record<string, unknown>).retracted = true;
    expect((await DocumentApi.pagesOf(ed))!.pages[0]).toMatch(/At the docks/);
    expect((await DocumentApi.pagesOf(`${FEED}/r2`))!.pages[0]).toMatch(/Retracted/);
  });
});

describe('⭐ printText — a book\'s copy of a text', () => {
  const HEAD = '/religion/x/texts/scroll';
  const mine = '/platform/agent/Avatar/ana';
  let ana: Stuff;
  let ben: Stuff;
  const readers = (path: string, mode: 'private' | 'public', allow: string[] = [], holder = '/home/ana'): void =>
    put(`/platform/readers${path}`, '', 'readers', { mode, allow, holder: { kind: 'player', templatePath: holder } });
  const as = <T>(who: Stuff, fn: () => Promise<T>): Promise<T> => ExecutionContextApi.runRoot(Stuff, 'test', fn, { acting: { actor: who } }) as Promise<T>;
  /** Printed for a book of the row at `row`, whoever is acting: each page's words, or null. */
  async function print(path: string, who: Stuff, row = '/religion/x/thing/scroll'): Promise<string[] | null> {
    const book = makeStuffAtPath(() => new Book(), row);
    const at = await as(who, () => ExecutionContextApi.runRoot(book, 'seedText', () => DocumentApi.printText(path, book), { acting: { actor: who } }) as Promise<string | null>);
    StuffApi.destruct(book);
    if (at === null) return null;
    expect(at.startsWith(`${path}/editions/`)).toBe(true);
    return ([...store.values()].find((d) => d.path === at)!.data as { pages: string[] }).pages;
  }

  beforeEach(() => {
    AccessApi._resetRegistryRefForReload();
    makeStuffAtPath(() => new AccessRegistry(), '/platform/idea/registry/AccessRegistry');
    ana = makeStuffAtPath(() => new Idea(), mine) as unknown as Stuff;
    ben = makeStuffAtPath(() => new Idea(), '/platform/agent/Avatar/ben') as unknown as Stuff;
    put(HEAD, '/religion/x', 'text', { title: 'The Scroll', divisions: ['chapter', 'verse'], parts: [{ id: 1 }, { id: 2 }] });
    put(`${HEAD}/1`, '/religion/x', 'text', { lines: ['open'] });
    put(`${HEAD}/2`, '/religion/x', 'text', { lines: ['a draft'] });
  });

  it('⛔ a chapter its author keeps to herself is a blank page, though she is the one who walks in', async () => {
    readers(`${HEAD}/2`, 'private');
    for (const who of [ana, ben]) expect(await print(HEAD, who)).toEqual(['1 open', '']);
  });

  it('⛔ nobody\'s private text is printed for a row that is not theirs, whoever acts', async () => {
    put('/home/ana/texts/diary', '/home/ana', 'text', { title: 'Diary', lines: ['a secret'] });
    for (const who of [ana, ben]) expect(await print('/home/ana/texts/diary', who, '/home/ben/thing/trap')).toBeNull();
    expect(await print('/nothing/here', ana)).toBeNull();
    // The writer's own row prints it, and it does not matter who is there when it does.
    expect(await print('/home/ana/texts/diary', ben, '/home/ana/thing/diary')).toEqual(['a secret']);
  });

  it('in a text some may read, a part all of them may read is printed, and one fewer may is not', async () => {
    const guild = '/platform/agent/Avatar/cy';
    readers('/home/ana/texts', 'private', [guild]);
    put('/home/ana/texts/rite', '/home/ana', 'text', { title: 'The Rite', divisions: ['part', 'line'], parts: [{ id: 1 }, { id: 2 }] });
    put('/home/ana/texts/rite/1', '/home/ana', 'text', { lines: ['for us'] });
    put('/home/ana/texts/rite/2', '/home/ana', 'text', { lines: ['for me'] });
    readers('/home/ana/texts/rite/2', 'private');
    expect(await print('/home/ana/texts/rite', ben, '/home/ana/thing/rite')).toEqual(['1 for us', '']);
  });

  it('⛔ only a book asks for its own copy', async () => {
    const other = makeStuffAtPath(() => new Idea(), '/x/idea/other') as unknown as Stuff;
    await expect(ExecutionContextApi.runRoot(other, 'x', async () => DocumentApi.printText(HEAD, other), { acting: { actor: ana } })).rejects.toThrow(/denied/i);
  });
});

describe('⭐ pagesOf', () => {
  it('renders a recipe and says what it teaches', async () => {
    put('/recipes/ink', '/trade/printing', 'recipe', {
      recipeId: 'iron-gall-ink',
      name: 'Iron-gall ink',
      inputSlots: [{ slot: 'galls' }, { slot: 'copperas' }],
    });
    const p = (await DocumentApi.pagesOf('/recipes/ink'))!;
    expect(p.pages[0]).toMatch(/IRON-GALL INK/);
    expect(p.teaches).toEqual([{ recipeId: 'iron-gall-ink', name: 'Iron-gall ink' }]);
  });

  it('an edition reads as its pages; a script prints its summary line (every document prints)', async () => {
    put('/home/ann/editions/k', '/home/ann', 'edition', { pages: ['one', 'two'] });
    put('/home/ann/scripts/s', '/home/ann', 'msh', { source: 'say hi' });
    // An edition reads by its exact path for anyone; the rest of a home is its
    // member's (privacy-holes D3) — read here as the member.
    expect((await DocumentApi.pagesOf('/home/ann/editions/k'))!.pages).toEqual(['one', 'two']);
    const ann = makeStuffAtPath(() => new Idea(), '/platform/agent/Avatar/ann') as unknown as Stuff;
    const asAnn = <T>(fn: () => Promise<T>): Promise<T> =>
      ExecutionContextApi.runRoot(Stuff, 'test', fn, { acting: { actor: ann } }) as Promise<T>;
    expect((await asAnn(() => DocumentApi.pagesOf('/home/ann/scripts/s')))!.pages).toEqual(['s']);
    expect(await asAnn(() => DocumentApi.pagesOf('/home/ann/nothing'))).toBeNull();
    await expect(DocumentApi.pagesOf('/home/ann/scripts/s')).rejects.toMatchObject({ reason: 'document-read-denied' });
  });

  it('a warehouse receipt says who it is delivered to', async () => {
    put('/d/warehouse-receipts/r', '/d', 'warehouse-receipt', {
      receiptId: 'r',
      what: 'a crate',
      amountKg: 20,
      terms: { bearer: true, allowancePct: 1, feeMinorPerKg: 2 },
    });
    expect((await DocumentApi.pagesOf('/d/warehouse-receipts/r'))!.pages[0]).toMatch(/BEARER/);
  });
});
