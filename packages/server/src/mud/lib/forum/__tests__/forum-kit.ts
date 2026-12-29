/**
 * The forum suites' shared fixture (the floor build, W2): a subject is a
 * `subject` document at a path, its holder whoever holds the path, its
 * audience the path's readers. This kit stands in for the three things a
 * forum test is not about:
 *
 *  - the store — `PersistenceManager` faked in memory (entries, votes,
 *    events), and the document store's reads and writes faked over one
 *    `docs` map (a subject's document, by path);
 *  - the readers rule — a path is public unless the test made it private,
 *    and then read by the stuff ids the test named (`mayRead` asks whoever
 *    is acting, `mayReadAs` the person named);
 *  - the pen — nobody holds a path until the test says who does; while
 *    nobody does, anyone may write there.
 *
 * Test-only. Lives under `__tests__/`.
 */

import { vi } from 'vitest';
import { spySaveMany } from '../../persistence/__tests__/pm-fake';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { asModule, makeStuffAtPath } from '../../security/__tests__/test-setup';
import SubjectCatalogue from '../../../platform/idea/catalogue/SubjectCatalogue';
import { DocumentApi } from '../../../api/document';
import { TrackedApi } from '../../../api/tracked';
import { AccessApi, type ReadersAnswer } from '../../../api/access';
import { ExecutionContextApi } from '../../../api/execution-context';
import { PlayerApi } from '../../../api/player';
import type { StoredDocument } from '../../document/StoredDocument';
import type { Stuff } from '../../stuff/Stuff';
import type { BoardView } from '../../../api/forums';
import type { BoardOrganizer, SubjectSurface } from '../Subject';

export interface ForumKit {
  /** A faked collection's rows, by id. */
  col(name: string): Map<string, Record<string, unknown>>;
  /** The document store: data by path. */
  docs: Map<string, Record<string, unknown>>;
  /** The subject catalogue standing at its path. */
  catalogue: SubjectCatalogue;
  /** Put a subject document at `path` with `surfaces` lit. */
  subject(path: string, surfaces: SubjectSurface[], extra?: Record<string, unknown>): void;
  /** A board: the subject at `path` (made with that forum lit) and its organizer. */
  board(path: string, organizer?: BoardOrganizer): Promise<BoardView>;
  /** Make `path` (and everything under it) private, read by these people. */
  makePrivate(path: string, ...readers: Stuff[]): void;
  /** `holder` holds the pen at `path` and everything under it. */
  hold(path: string, holder: Stuff): void;
}

function fakeDoc(path: string, data: Record<string, unknown>): StoredDocument {
  return {
    getPath: () => path,
    getData: () => data,
    getKind: () => 'subject',
  } as unknown as StoredDocument;
}

/** The nearest entry of `map` at or above `path`. */
function nearest<T>(map: Map<string, T>, path: string): T | undefined {
  for (let at = path; at.length > 0; at = at.slice(0, at.lastIndexOf('/'))) {
    if (map.has(at)) return map.get(at);
  }
  return undefined;
}

export function installForumKit(): ForumKit {
  const store = new Map<string, Map<string, Record<string, unknown>>>();
  let idCounter = 0;
  const col = (name: string): Map<string, Record<string, unknown>> => {
    let c = store.get(name);
    if (!c) {
      c = new Map();
      store.set(name, c);
    }
    return c;
  };
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'save').mockImplementation(async (c: string, doc: Record<string, unknown>) => {
    // A real id shape: `getEntry` refuses a word that is no id.
    const id = (doc._id as string | undefined) ?? (idCounter++).toString(16).padStart(24, '0');
    col(c).set(id, { ...doc, _id: id });
    return id;
  });
  spySaveMany(pm);
  // `{ $regex }` (a short id's start, with `$gt` paging past a page), `{ $in }`,
  // `{ $ne }`, `{ $gt }` (a reply after a read mark) and a top-level `$or`
  // (a board's fresh counts, forums W7 + the audit fix wave); else equality.
  const ord = (x: unknown): unknown => (x instanceof Date ? x.getTime() : x);
  const fieldMatches = (have: unknown, v: unknown): boolean => {
    if (v === null || typeof v !== 'object' || v instanceof Date) return ord(have) === ord(v);
    const ops = v as Record<string, unknown>;
    if ('$regex' in ops && !(typeof have === 'string' && new RegExp(String(ops.$regex)).test(have))) return false;
    if ('$in' in ops && !(ops.$in as unknown[]).includes(have)) return false;
    if ('$ne' in ops && (have ?? null) === ops.$ne) return false;
    if ('$gt' in ops && !(have !== undefined && have !== null && (ord(have) as number) > (ord(ops.$gt) as number))) return false;
    return true;
  };
  const matches = (d: Record<string, unknown>, query: Record<string, unknown>): boolean =>
    Object.entries(query).every(([k, v]) =>
      k === '$or' ? (v as Record<string, unknown>[]).some((q) => matches(d, q)) : fieldMatches(d[k], v),
    );
  vi.spyOn(pm, 'find').mockImplementation(async (c: string, query: Record<string, unknown>, options?: { sort?: Record<string, 1 | -1>; limit?: number }) => {
    let rows = [...col(c).values()].filter((d) => matches(d, query));
    const [key, dir] = Object.entries(options?.sort ?? {})[0] ?? [];
    if (key !== undefined) rows = rows.sort((a, b) => (String(a[key]) < String(b[key]) ? -dir! : String(a[key]) > String(b[key]) ? dir! : 0));
    return (options?.limit !== undefined ? rows.slice(0, options.limit) : rows) as never;
  });
  vi.spyOn(pm, 'findById').mockImplementation(async (c: string, id: string) => (col(c).get(id) ?? null) as never);
  vi.spyOn(pm, 'delete').mockImplementation(async (c: string, id: string) => {
    col(c).delete(id);
  });
  // Actors are not avatars: an author is their stuff id.
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockReturnValue(false as never);

  const catalogue = makeStuffAtPath(() => new SubjectCatalogue(), '/platform/idea/catalogue/SubjectCatalogue');
  // The catalogue's memory is per kind and outlives an instance: start clean.
  catalogue.forget();
  // Said by every real document write, and by this kit's.
  const subjectWritten = (): void =>
    void asModule('/platform/idea/api/DocumentLogic#DocumentLogic', () => TrackedApi.kindWritten('subject'));
  subjectWritten();

  const docs = new Map<string, Record<string, unknown>>();
  const privateReaders = new Map<string, Set<string>>();
  const holders = new Map<string, string>();

  const reads = (who: unknown, path: string): boolean => {
    const readers = nearest(privateReaders, path);
    if (readers === undefined) return true;
    return who !== null && typeof who === 'object' && readers.has((who as Stuff).stuffId);
  };
  const write = (path: string, data: Record<string, unknown>): void => {
    docs.set(path, data);
    catalogue.forget([path]);
    subjectWritten();
  };

  vi.spyOn(DocumentApi, 'read').mockImplementation(async (path: string) => {
    const data = docs.get(path);
    return data ? fakeDoc(path, data) : null;
  });
  vi.spyOn(DocumentApi, 'listOfKind').mockImplementation(async () =>
    [...docs.entries()].map(([p, d]) => fakeDoc(p, d)),
  );
  vi.spyOn(DocumentApi, 'findByKey').mockImplementation(async (_kind, _key, q) =>
    [...docs.entries()]
      .filter(([p]) => p.slice(p.lastIndexOf("/") + 1).toLowerCase() === q?.eq)
      .map(([p, d]) => fakeDoc(p, d)),
  );
  vi.spyOn(DocumentApi, 'save').mockImplementation(async (path: string, _kind: string, data) => {
    await write(path, data);
    return 'v';
  });
  vi.spyOn(DocumentApi, 'saveSubjectFor').mockImplementation(async (path: string, data) => write(path, data));
  vi.spyOn(DocumentApi, 'mayWrite').mockImplementation(async (actor, path) => {
    const holder = nearest(holders, path);
    return holder === undefined || (actor !== null && actor.stuffId === holder);
  });
  vi.spyOn(AccessApi, 'mayRead').mockImplementation(async (path: string) =>
    reads(ExecutionContextApi.getActor(), path),
  );
  vi.spyOn(AccessApi, 'mayReadAs').mockImplementation(async (person: Stuff, path: string) => reads(person, path));
  vi.spyOn(AccessApi, 'readersOf').mockImplementation(
    async (path: string) =>
      ({ mode: nearest(privateReaders, path) === undefined ? 'public' : 'private' }) as unknown as ReadersAnswer,
  );

  const kit: ForumKit = {
    col,
    docs,
    catalogue,
    subject(path, surfaces, extra = {}) {
      write(path, {
        title: path.slice(path.lastIndexOf('/') + 1),
        surfaces: Object.fromEntries(surfaces.map((s) => [s, {}])),
        ...extra,
      });
    },
    async board(path, organizer = 'open') {
      if (!docs.has(path)) kit.subject(path, [organizer === 'ordered' ? 'ordered-forum' : 'open-forum']);
      const subject = await catalogue.ensure(path);
      return { subject, organizer };
    },
    makePrivate(path, ...readers) {
      privateReaders.set(path, new Set(readers.map((r) => r.stuffId)));
    },
    hold(path, holder) {
      holders.set(path, holder.stuffId);
    },
  };
  return kit;
}
