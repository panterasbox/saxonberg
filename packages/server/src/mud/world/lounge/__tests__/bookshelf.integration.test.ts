/**
 * The lounge's bookshelf over the elastic warren (religion W9): one shelf, in the
 * main room, that follows it; a book another pack seats on it; and both on their
 * records when the room they stood in is gone.
 */
import '../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LoungeWarren from '../idea/LoungeWarren';
import { AppSettings } from '../../../lib/config/AppSettings';
import { StuffApi } from '../../../api/stuff';
import { MixinApi } from '../../../api/mixin';
import { PerceptionApi } from '../../../api/perception';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { Container } from '../../../lib/spatial/Container';
import type SingletonBook from '../../../platform/thing/SingletonBook';
import { Document } from '../../../lib/persistence/Document';
import { installV1QuantityMarshallers } from '../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { installStore, loungeDocs, arrival, flush, type Doc } from './lounge-fixtures';

const SHELF = '/test/thing/shelf';
const BOOK = '/test/thing/seated-book';
const LINE = 'A small shelf leans against the wall.';

const docs: Doc[] = [
  { path: SHELF, class: '/platform/thing/Bookshelf', data: { seatIn: LoungeWarren.LOUNGE_TEMPLATE, shortDescription: 'shelf', placeLine: LINE } },
  { path: BOOK, class: '/platform/thing/SingletonBook', data: { seatIn: SHELF, shortDescription: 'book' } },
];

type Room = Stuff & Container;
const warren = (): Promise<LoungeWarren> => StuffApi.singleton<LoungeWarren>(LoungeWarren.WARREN_PATH);
const spawn = (w: LoungeWarren): Promise<Room> => (w as unknown as { spawnMember(): Promise<Room> }).spawnMember();
const shelfIn = (room: Room): Room | undefined => room.getContents().find((s) => s.getTemplatePath() === SHELF) as Room | undefined;
/** The room's own description, as `viewer` reads it. */
const said = (room: Room, viewer: Stuff): string => {
  if (!MixinApi.isVisible(room)) throw new Error('a room is seen');
  return room.getSegmentedLong(viewer).text;
};

describe('the shelf in the main room', () => {
  beforeEach(async () => {
    StuffApi.clearAll();
    const base = loungeDocs(docs);
    (base.find((d) => d.path === LoungeWarren.LOUNGE_TEMPLATE)!.data as Record<string, unknown>).longDescription = 'A low room.\n';
    installStore(base);
    // A record is written and read back, so its fields' marshallers are there.
    installV1QuantityMarshallers();
    Document.setMarshallerResolver(() => undefined, async () => undefined);
    await AppSettings.warm();
    vi.spyOn(PerceptionApi, 'perceives').mockReturnValue(true);
  });
  afterEach(() => {
    AppSettings._resetForTesting();
    vi.restoreAllMocks();
  });

  it('⭐ a book seats itself on a shelf that has never heard of it, whichever of them is stood up first', async () => {
    const book = await StuffApi.singleton<SingletonBook>(BOOK);
    const host = await (await warren()).getHost();
    expect(book.getContainer()).toBe(shelfIn(host));
    expect(await StuffApi.singleton(BOOK)).toBe(book);
    expect(shelfIn(host)!.getContents()).toHaveLength(1);
  });

  it('⭐ the main room says its shelf is there, and no copy of the room does', async () => {
    await StuffApi.singleton(SHELF);
    const w = await warren();
    const [host, side] = [await w.getHost(), await spawn(w)];
    const viewer = arrival();
    expect(said(host, viewer)).toBe(`A low room.\n\n${LINE}`);
    expect(said(side, viewer)).toBe('A low room.\n');
    expect(shelfIn(side)).toBeUndefined();
    // ⛔ Not to somebody who cannot make it out.
    vi.mocked(PerceptionApi.perceives).mockReturnValue(false);
    expect(said(host, viewer)).toBe('A low room.\n');
  });

  it('⭐⭐ when the main room is lost, the shelf is in the next one, its book open where it lay', async () => {
    const book = await StuffApi.singleton<SingletonBook>(BOOK);
    const w = await warren();
    const first = await w.getHost();
    await spawn(w);
    await book.openTo(7, arrival());
    expect(book.getOpenPlace()).toBe('page 7');

    StuffApi.destruct(first);
    const next = await w.getHost();
    await flush();
    expect(next).not.toBe(first);
    const shelf = shelfIn(next)!;
    expect(StuffApi.findAllByTemplatePath(SHELF)).toEqual([shelf]);
    const books = shelf.getContents() as unknown as SingletonBook[];
    expect(books.map((b) => b.getTemplatePath())).toEqual([BOOK]);
    expect(books[0]).not.toBe(book);
    expect(books[0]!.getOpenPlace()).toBe('page 7');
  });

  it('⭐⭐ the shelf coming back on its record, and its place standing the book up at the same moment, mean one book', async () => {
    const book = await StuffApi.singleton<SingletonBook>(BOOK);
    const w = await warren();
    await book.openTo(5, arrival());
    StuffApi.destruct(await w.getHost());
    expect(StuffApi.findByTemplatePath(BOOK)).toBeUndefined();
    // As a place standing up asks for all that is attached to it, at once, in either order.
    for (const order of [[BOOK, SHELF], [SHELF, BOOK]]) {
      await Promise.all(order.map((path) => StuffApi.singleton(path)));
      const host = await w.getHost();
      const books = shelfIn(host)!.getContents() as unknown as SingletonBook[];
      expect(books.map((b) => b.getOpenPlace()), order[0]).toEqual(['page 5']);
      expect(StuffApi.findAllByTemplatePath(BOOK)).toHaveLength(1);
      StuffApi.destruct(host);
    }
  });

  it('⭐ and when there was no other room, in the one that is made', async () => {
    const book = await StuffApi.singleton<SingletonBook>(BOOK);
    const w = await warren();
    const first = await w.getHost();
    await book.openTo(3, arrival());
    StuffApi.destruct(first);
    const next = await w.getHost();
    await flush();
    const books = shelfIn(next)!.getContents() as unknown as SingletonBook[];
    expect(books.map((b) => b.getOpenPlace())).toEqual(['page 3']);
  });
});
