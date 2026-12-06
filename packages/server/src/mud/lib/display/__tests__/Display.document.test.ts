/**
 * ⭐ The live rung: a screen showing a document reads it at READ
 * time — an edit shows, a retraction reads as withdrawn — where a printed
 * copy keeps what it said.
 */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Screen from '../../../platform/thing/Screen';
import { StuffApi } from '../../../api/stuff';
import { DocumentApi } from '../../../api/document';
import { makeStuff } from '../../security/__tests__/test-setup';
import type { StoredDocument } from '../../document/StoredDocument';
import { withSaveMany } from '../../persistence/__tests__/pm-fake';
import { findDocuments } from '../../document/__tests__/document-query';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { AccessApi } from '../../../api/access';
import { ExecutionContextApi } from '../../../api/execution-context';
import { makeStuffAtPath } from '../../security/__tests__/test-setup';
import { Idea } from '../../stuff/Idea';
import { Stuff } from '../../stuff/Stuff';

let body = 'Wheat is dear.';
let retracted = false;

beforeEach(() => {
  body = 'Wheat is dear.';
  retracted = false;
  vi.spyOn(DocumentApi, 'shownOn').mockImplementation(async () => ({
    doc: { getData: () => ({ retracted }) } as unknown as StoredDocument,
    pages: { title: 'Prices', pages: [`PRICES\n\n${body}`] },
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('⭐ a screen shows a document live', () => {
  it('reads the document as it stands now', async () => {
    const t = makeStuff(() => new Screen());
    t.show({ kind: 'document', path: '/x/feed/r1', title: '"Prices"' });
    expect(String(await t.readScreen(t))).toMatch(/Wheat is dear/);
    body = 'Wheat is cheap.';
    expect(String(await t.readScreen(t))).toMatch(/Wheat is cheap/);
  });

  it('a retraction reads as withdrawn by its publisher', async () => {
    const t = makeStuff(() => new Screen());
    t.show({ kind: 'document', path: '/x/feed/r1', title: '"Prices"' });
    retracted = true;
    expect(String(await t.readScreen(t))).toMatch(/withdrawn by its publisher/);
  });

  it('a screen narrowed to cards refuses a document', () => {
    const t = makeStuff(() => new Screen());
    t.setShows(['card']);
    expect(t.acceptsSource({ kind: 'document', path: '/x', title: 'x' })).toBe(false);
  });
});

/**
 * ⭐ A screen shows what its SHOWER may read (privacy-holes D5): the reader
 * is fixed at `show`, never the viewer and never code that asks later.
 */
describe('⭐ a screen reads for whoever showed it', () => {
  type Doc = Record<string, unknown>;
  let docs: Doc[];
  let ana: Stuff;
  let ben: Stuff;

  function as<T>(who: Stuff | null, fn: () => T): T {
    return ExecutionContextApi.runRoot(Stuff, 'test', fn, {
      acting: who === null ? { boundary: 'test' } : { actor: who },
    }) as T;
  }

  beforeEach(() => {
    vi.restoreAllMocks();
    AccessApi._resetRegistryRefForReload();
    docs = [
      { _id: 'd1', path: '/home/ana/papers/prices', kind: 'msh', owner: '/home/ana', data: { source: 'wheat is dear' } },
    ];
    vi.spyOn(PersistenceManager, 'get').mockReturnValue(withSaveMany({
      isConnected: () => true,
      find: vi.fn(async (c: string, q: Doc, o?: { sort?: Record<string, 1 | -1>; limit?: number }) =>
        c === 'documents' ? findDocuments(docs, q, o) : [],
      ),
      save: vi.fn(async () => 'id'),
      findById: vi.fn(),
      delete: vi.fn(),
    }) as unknown as PersistenceManager);
    ana = makeStuffAtPath(() => new Idea(), '/platform/agent/Avatar/ana') as unknown as Stuff;
    ben = makeStuffAtPath(() => new Idea(), '/platform/agent/Avatar/ben') as unknown as Stuff;
  });

  it('show stamps the shower; my own paper on a screen shows the room, even with me not in the world', async () => {
    const t = makeStuff(() => new Screen());
    as(ana, () => t.show({ kind: 'document', path: '/home/ana/papers/prices', title: 'prices' }));
    expect(t.getShownBy()).toBe('/platform/agent/Avatar/ana');
    // read by ben (the viewer is not the reader)
    expect(String(await as(ben, () => t.readScreen(ben)))).toMatch(/prices/);
    t.clear();
    expect(t.getShownBy()).toBeNull();
  });

  it("another's paper, shown by someone who may not read it, shows nothing", async () => {
    const t = makeStuff(() => new Screen());
    as(ben, () => t.show({ kind: 'document', path: '/home/ana/papers/prices', title: 'prices' }));
    expect(String(await as(ana, () => t.readScreen(ana)))).toMatch(/nothing to show/);
    // code with nobody acting reads nothing a person could not
    as(null, () => t.show({ kind: 'document', path: '/home/ana/papers/prices', title: 'prices' }));
    expect(t.getShownBy()).toBeNull();
    expect(String(await as(ana, () => t.readScreen(ana)))).toMatch(/nothing to show/);
  });

  it('only the screen itself may ask what it shows', async () => {
    const t = makeStuff(() => new Screen());
    as(ana, () => t.show({ kind: 'document', path: '/home/ana/papers/prices', title: 'prices' }));
    await expect((async () => as(ben, () => DocumentApi.shownOn(t)))()).rejects.toThrow(/denied/);
  });
});
