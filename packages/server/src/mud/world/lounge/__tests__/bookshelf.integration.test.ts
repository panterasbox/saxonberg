/**
 * What stands in the lounge's main room, over the elastic warren (religion, review
 * of 2026-12-29): the bookshelf, which belongs to its KIND of room, and the rack,
 * which the warren stands in whichever room is the main one.
 */
import '../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LoungeWarren from '../idea/LoungeWarren';
import { AppSettings } from '../../../lib/config/AppSettings';
import { StuffApi } from '../../../api/stuff';
import { PersistableApi } from '../../../api/persistable';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { Container } from '../../../lib/spatial/Container';
import type Book from '../../../platform/thing/Book';
import { Document } from '../../../lib/persistence/Document';
import { installV1QuantityMarshallers } from '../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { installStore, loungeDocs, arrival, LOUNGE, SIDE_ROOM, type Doc } from './lounge-fixtures';

const SHELF = '/test/thing/shelf';
const BOOKS = ['/test/thing/book/one', '/test/thing/book/two'];
const RACK = '/test/thing/rack';

const docs: Doc[] = [
  { path: SHELF, class: '/platform/thing/Bookshelf', data: { shortDescription: 'shelf', props: BOOKS } },
  ...BOOKS.map((path) => ({ path, class: '/platform/thing/Book', data: { shortDescription: 'book' } })),
  { path: RACK, class: '/platform/thing/Locker', data: { shortDescription: 'rack' } },
];

type Room = Stuff & Container;
const warren = (): Promise<LoungeWarren> => StuffApi.singleton<LoungeWarren>(LoungeWarren.WARREN_PATH);
const spawn = (w: LoungeWarren): Promise<Room> => (w as unknown as { spawnMember(): Promise<Room> }).spawnMember();
const inRoom = (room: Room, path: string): Room[] => room.getContents().filter((s) => s.getTemplatePath() === path) as unknown as Room[];
/** The room does not wait for what the warren puts in it. */
const rackIn = (room: Room): Promise<unknown> => vi.waitFor(() => expect(inRoom(room, RACK)).toHaveLength(1), { timeout: 4_000 });
const booksIn = (room: Room): Book[] => inRoom(room, SHELF)[0]!.getContents() as unknown as Book[];

describe('what stands in the main room', () => {
  beforeEach(async () => {
    StuffApi.clearAll();
    const base = loungeDocs(docs, { props: [RACK] });
    (base.find((d) => d.path === LOUNGE)!.data as Record<string, unknown>).props = [SHELF];
    installStore(base);
    // A record is written and read back, so its fields' marshallers are there.
    installV1QuantityMarshallers();
    Document.setMarshallerResolver(() => undefined, async () => undefined);
    await AppSettings.warm();
  });
  afterEach(() => {
    AppSettings._resetForTesting();
    vi.restoreAllMocks();
  });

  it('⭐ the room that opens first has the shelf with its books, and a side room has none', async () => {
    const w = await warren();
    const [host, side] = [await w.getHost(), await spawn(w)];
    await rackIn(host);
    expect([host, side].map((r) => r.getTemplatePath())).toEqual([LOUNGE, SIDE_ROOM]);
    expect(booksIn(host).map((b) => b.getTemplatePath())).toEqual(BOOKS);
    expect([inRoom(host, RACK), inRoom(side, SHELF), inRoom(side, RACK)].map((l) => l.length)).toEqual([1, 0, 0]);
  });

  it('⭐⭐ the main room lost, what the warren puts there is in the next one, once; the shelf went with its room', async () => {
    const w = await warren();
    const first = await w.getHost();
    const side = await spawn(w);
    await rackIn(first);
    StuffApi.destruct(first);
    expect(await w.getHost()).toBe(side);
    await rackIn(side);
    expect(inRoom(side, RACK)).toEqual(StuffApi.findAllByTemplatePath(RACK));
    expect(StuffApi.findAllByTemplatePath(SHELF)).toEqual([]);
  });

  it('⭐⭐ the only room unmade, the next one has the shelf as it was last saved, each book open where it lay', async () => {
    const w = await warren();
    const first = await w.getHost();
    await booksIn(first)[1]!.openTo(7, arrival());
    // What a stopping world does to everything it keeps.
    await PersistableApi.capture(inRoom(first, SHELF)[0]!);
    StuffApi.destruct(first);
    const next = await w.getHost();
    expect(next).not.toBe(first);
    expect(StuffApi.findAllByTemplatePath(SHELF)).toEqual(inRoom(next, SHELF));
    expect(booksIn(next).map((b) => b.getOpenPlace())).toEqual(['', 'page 7']);
  });
});
