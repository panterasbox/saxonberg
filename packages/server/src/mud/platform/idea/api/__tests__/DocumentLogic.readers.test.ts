/**
 * The document reads, gated (privacy-holes D3, N5): `read` and `pagesOf`
 * refuse a path whoever is acting may not read, `list` refuses a private
 * prefix and omits what it may not show, `listOfKind`/`findByKey` omit,
 * `foldersUnder` names every folder. A catalogued kind and an edition by
 * its exact path are served through a private branch. `ls` of a readable
 * path is byte-identical to the listing before the gate.
 *
 * No access registry stands here, so every path answers its default — a
 * home private to its member, everything else public — which is the rule
 * these reads meet.
 */

import '../../../../../test-bootstrap';
import { withSaveMany } from '../../../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DocumentApi } from '../../../../api/document';
import { AccessApi } from '../../../../api/access';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { StuffApi } from '../../../../api/stuff';
import { PersistenceManager } from '../../../../../backend/PersistenceManager';
import { makeStuff, makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import { ModuleApi } from '../../../../api/module';
import { Idea } from '../../../../lib/stuff/Idea';
import { Stuff } from '../../../../lib/stuff/Stuff';
import { Refusal } from '../../../../lib/errors';
import { findDocuments } from '../../../../lib/document/__tests__/document-query';
import LsController from '../../cmd/shell/LsController';
import { CmsApi } from '../../../../api/cms';
import { WikiApi } from '../../../../api/wiki';

type Doc = Record<string, unknown> & { _id?: string };
let docs: Doc[];
let ana: Stuff;
let ben: Stuff;

function seed(path: string, kind: string, data: Record<string, unknown> = {}): void {
  docs.push({ _id: `d${docs.length + 1}`, path, kind, owner: '', data });
}

function as<T>(who: Stuff | null, fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(Stuff, 'test', fn, {
    acting: who === null ? { boundary: 'test' } : { actor: who },
  }) as Promise<T>;
}

/** Asked by the code that may ask it, for whoever is acting. */
function askedBy<T>(moduleId: string, fn: () => Promise<T>): Promise<T> {
  class Asker extends Idea {}
  ModuleApi._stampForTest(Asker, moduleId);
  const actor = ExecutionContextApi.getActor();
  return ExecutionContextApi.runRoot(makeStuff(() => new Asker()), 'test', fn, {
    acting: actor instanceof Stuff ? { actor } : { boundary: 'test' },
  }) as Promise<T>;
}
const listedIn = (folder: string): ReturnType<typeof DocumentApi.documentsIn> =>
  askedBy('/platform/idea/api/CmsLogic#CmsLogic', () => DocumentApi.documentsIn(folder));
const folderAt = (path: string): Promise<boolean> =>
  askedBy('/platform/idea/cmd/shell/CdController', () => DocumentApi.isFolder(path));

async function refusedWith(p: Promise<unknown>, path: string): Promise<void> {
  const err = await p.then(() => null, (e: unknown) => e);
  expect(err).toBeInstanceOf(Refusal);
  expect((err as Refusal).reason).toBe('document-read-denied');
  expect((err as Refusal).facts).toEqual({ path });
}

beforeEach(() => {
  AccessApi._resetRegistryRefForReload();
  docs = [];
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
  seed('/home/ana/papers/arrival-note', 'instrument', { face: 'An Arrival Note', history: [] });
  seed('/home/ana/scripts/greet', 'msh', { source: 'say hi' });
  seed('/home/ben/papers/arrival-note', 'instrument', { face: 'An Arrival Note', history: [] });
  // A public document outside any home (not under /wiki: the CMS shows the wiki's own store there — paths D58).
  seed('/studio/guide/new-here', 'msh', { source: 'look' });
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('read and pagesOf', () => {
  it('the member reads their own; another is refused with the path, whether or not a document is there', async () => {
    expect((await as(ana, () => DocumentApi.read('/home/ana/papers/arrival-note')))?.getPath()).toBe(
      '/home/ana/papers/arrival-note',
    );
    await refusedWith(as(ben, () => DocumentApi.read('/home/ana/papers/arrival-note')), '/home/ana/papers/arrival-note');
    await refusedWith(as(ben, () => DocumentApi.read('/home/ana/papers/nothing')), '/home/ana/papers/nothing');
    await refusedWith(as(ben, () => DocumentApi.pagesOf('/home/ana/papers/arrival-note')), '/home/ana/papers/arrival-note');
    expect((await as(ana, () => DocumentApi.pagesOf('/home/ana/papers/arrival-note')))?.pages[0]).toBe('An Arrival Note');
  });

  it('a public tree reads for anyone, and nobody acting reads only what is public', async () => {
    expect(await as(ben, () => DocumentApi.read('/studio/guide/new-here'))).not.toBeNull();
    expect(await as(null, () => DocumentApi.read('/studio/guide/new-here'))).not.toBeNull();
    await refusedWith(as(null, () => DocumentApi.read('/home/ana/scripts/greet')), '/home/ana/scripts/greet');
  });

  it('a catalogued kind and an edition by its exact path read through a private branch', async () => {
    seed('/home/ana/emotes/grin', 'emote', { word: 'grin' });
    seed('/home/ana/papers/arrival-note/editions/abc123', 'edition', { title: 'Note', pages: ['p1'], frozenAtS: 1 });
    expect(await as(ben, () => DocumentApi.read('/home/ana/emotes/grin'))).not.toBeNull();
    expect(await as(ben, () => DocumentApi.read('/home/ana/papers/arrival-note/editions/abc123'))).not.toBeNull();
    expect((await as(ben, () => DocumentApi.pagesOf('/home/ana/papers/arrival-note/editions/abc123')))?.pages).toEqual([
      'p1',
    ]);
  });
});

describe('⭐ a catalogued kind whose declaration says `readers: path` (religion D4)', () => {
  const DRAFT = '/home/ana/texts/draft';

  /** The four gated reads of one document, as `who` — what each answers. */
  async function fourReads(who: Stuff | null, path: string, kind: string, key: string, eq: string): Promise<Record<string, boolean>> {
    const has = (found: Array<{ getPath(): string }>): boolean => found.some((d) => d.getPath() === path);
    return {
      read: await as(who, () => DocumentApi.read(path)).then((d) => d !== null, () => false),
      list: has(await as(who, () => DocumentApi.list('/home'))),
      listOfKind: has(await as(who, () => DocumentApi.listOfKind(kind))),
      findByKey: has(await as(who, () => DocumentApi.findByKey(kind, key, { eq }))),
    };
  }
  const all = (yes: boolean): Record<string, boolean> => ({ read: yes, list: yes, listOfKind: yes, findByKey: yes });

  beforeEach(() => {
    docs.push({ _id: 'draft', path: DRAFT, kind: 'text', owner: '', data: { title: 'Draft', lines: ['a secret'] }, keys: { word: 'draft' } });
  });

  it('a private draft is its writer\'s through all four reads, and nobody else\'s', async () => {
    expect(await fourReads(ana, DRAFT, 'text', 'word', 'draft')).toEqual(all(true));
    expect(await fourReads(ben, DRAFT, 'text', 'word', 'draft')).toEqual(all(false));
    expect(await fourReads(null, DRAFT, 'text', 'word', 'draft')).toEqual(all(false));
    await refusedWith(as(ben, () => DocumentApi.read(DRAFT)), DRAFT);
    await refusedWith(as(ben, () => DocumentApi.pagesOf(DRAFT)), DRAFT);
  });

  it('⭐ every other catalogued kind the packs ship is served whoever reads, as it was', async () => {
    const served = DocumentApi.kinds().declared().filter((k) => k.servedBy() !== null && k.getName() !== 'text');
    expect(served.length).toBeGreaterThan(20);
    const secret = served.filter((k) => k.isSecret()).map((k) => k.getName());
    for (const k of served) {
      const name = k.getName();
      const path = `/home/ana/kept/${name}/one`;
      docs.push({ _id: path, path, kind: name, owner: '', data: {}, keys: { word: 'one' } });
      const want = secret.includes(name) ? { read: true, list: false, listOfKind: false, findByKey: false } : all(true);
      expect({ kind: name, ...(await fourReads(ben, path, name, 'word', 'one')) }).toEqual({ kind: name, ...want });
    }
  });
});

describe('list, listOfKind, findByKey, foldersUnder', () => {
  it('list refuses a private prefix; over a public one it omits what the reader may not read', async () => {
    await refusedWith(as(ben, () => DocumentApi.list('/home/ana')), '/home/ana');
    await refusedWith(as(ben, () => DocumentApi.list('/home/ana/')), '/home/ana');
    const seen = (await as(ben, () => DocumentApi.list('/home'))).map((d) => d.getPath());
    expect(seen).toEqual(['/home/ben/papers/arrival-note']);
    expect((await as(ana, () => DocumentApi.list('/home/ana'))).map((d) => d.getPath()).sort()).toEqual([
      '/home/ana/papers/arrival-note',
      '/home/ana/scripts/greet',
    ]);
  });

  it('listOfKind omits another member\'s papers', async () => {
    const paths = (await as(ben, () => DocumentApi.listOfKind('instrument'))).map((d) => d.getPath());
    expect(paths).toEqual(['/home/ben/papers/arrival-note']);
  });

  it('findByKey asked of one branch refuses a private one, as `list` does — never an empty answer', async () => {
    await refusedWith(
      as(ben, () => DocumentApi.findByKey('instrument', 'word', { eq: 'arrival-note', prefix: '/home/ana/papers' })),
      '/home/ana/papers',
    );
    // What the card finds elsewhere is not under the branch asked of.
    for (const p of ['/home/ana/papers/arrival-note', '/home/ben/papers/arrival-note']) {
      docs.find((d) => d.path === p)!.keys = { word: 'arrival-note' };
    }
    const found = await as(ana, () => DocumentApi.findByKey('instrument', 'word', { eq: 'arrival-note', prefix: '/home/ana/papers' }));
    expect(found.map((d) => d.getPath())).toEqual(['/home/ana/papers/arrival-note']);
  });

  it('foldersUnder names every folder holding a non-secret document, and refuses only a private prefix', async () => {
    expect(await as(ben, () => DocumentApi.foldersUnder('/home'))).toEqual(['/home/ana', '/home/ben']);
    await refusedWith(as(ben, () => DocumentApi.foldersUnder('/home/ana')), '/home/ana');
    expect(await as(ana, () => DocumentApi.foldersUnder('/home/ana'))).toEqual([
      '/home/ana/papers',
      '/home/ana/scripts',
    ]);
    // a leaf is not a folder; a secret kind's branch is never named
    seed('/platform/stream-tokens/' + 'a'.repeat(64), 'stream-token', { playerId: 'x', scope: 's', issuedAt: 1 });
    seed('/platform/programs/show', 'program', { title: 't' });
    seed('/platform/lonely', 'msh', { source: 'x' });
    expect(await as(ben, () => DocumentApi.foldersUnder('/platform'))).toEqual(['/platform/programs']);
  });

  it('⭐ documentsIn is `list` of one level: the same gate, the same omissions, nothing deeper', async () => {
    seed('/home/ana/readme', 'msh', { source: 'r' });
    seed('/platform/lonely', 'msh', { source: 'x' });
    seed('/platform/stream-tokens/' + 'b'.repeat(64), 'stream-token', { playerId: 'x', scope: 's', issuedAt: 1 });
    await refusedWith(as(ben, () => listedIn('/home/ana')), '/home/ana');
    for (const folder of ['/', '/home', '/home/', '/platform', '/platform/stream-tokens']) {
      const under = folder === '/' ? '/' : `${folder.replace(/\/$/, '')}/`;
      const level = (await as(ben, () => DocumentApi.list(folder)))
        .map((d) => d.getPath())
        .filter((p) => p.startsWith(under) && !p.slice(under.length).includes('/'));
      expect([folder, (await as(ben, () => listedIn(folder))).map((d) => d.getPath())]).toEqual([folder, level]);
    }
    expect((await as(ana, () => listedIn('/home/ana'))).map((d) => d.getPath())).toEqual(['/home/ana/readme']);
  });

  it('⭐ isFolder is `foldersUnder` of the folder above, asked of one path', async () => {
    seed('/platform/lonely', 'msh', { source: 'x' });
    seed('/platform/stream-tokens/' + 'c'.repeat(64), 'stream-token', { playerId: 'x', scope: 's', issuedAt: 1 });
    seed('/ops/archive/bucket', 'pen', { what: 'b', unlocks: 'u', kept: 'k' });
    for (const [above, paths] of [
      ['/', ['/home', '/platform', '/ops', '/nowhere']],
      ['/home', ['/home/ana', '/home/ben', '/home/be', '/home/nobody']],
      ['/platform', ['/platform/lonely', '/platform/stream-tokens']],
      ['/ops', ['/ops/archive', '/ops/arch']],
      ['/ops/archive', ['/ops/archive/bucket', '/ops/archive/buck']],
    ] as const) {
      const named = await as(ben, () => DocumentApi.foldersUnder(above));
      for (const path of paths) expect([path, await as(ben, () => folderAt(path))]).toEqual([path, named.includes(path)]);
    }
    await refusedWith(as(ben, () => folderAt('/home/ana/scripts')), '/home/ana');
    expect(await as(ana, () => folderAt('/home/ana/scripts'))).toBe(true);
    expect(await as(ben, () => DocumentApi.foldersUnder('/', { limit: 1 }))).toHaveLength(1);
  });

  it('under /ops a folder lists for anyone, naming its pens (their pages stay their seat\'s)', async () => {
    seed('/ops/archive/bucket', 'pen', { what: 'b', unlocks: 'u', kept: 'k' });
    seed('/ops/archive/share-pm', 'pen', { what: 's', unlocks: 'u', kept: 'k' });
    expect(await as(ben, () => DocumentApi.foldersUnder('/ops/archive'))).toEqual([
      '/ops/archive/bucket',
      '/ops/archive/share-pm',
    ]);
    expect(await as(ben, () => DocumentApi.foldersUnder('/ops'))).toEqual(['/ops/archive']);
  });

  it('the skip-scan misses neither a folder nor a sibling sharing its prefix (path order: "x-y" before "x/")', async () => {
    seed('/home/ben/x-y/a', 'msh', { source: 'a' });
    seed('/home/ben/x/b', 'msh', { source: 'b' });
    seed('/home/ben/x/c/d', 'msh', { source: 'd' });
    expect(await as(ben, () => DocumentApi.foldersUnder('/home/ben'))).toEqual([
      '/home/ben/papers',
      '/home/ben/x-y',
      '/home/ben/x',
    ]);
  });
});

describe('ls', () => {
  /** The listing before the gate (the pre-W1 algorithm, folders now marked `/`), for the byte-identity pin. */
  function beforeTheGate(basePath: string, all: Doc[], recursive: boolean): string[] {
    const baseSegments = basePath.split('/').length;
    const under = all.filter((d) => d.path === basePath || String(d.path).startsWith(`${basePath}/`));
    const seen = new Set<string>();
    const lines: string[] = [];
    for (const d of [...under].sort((a, b) => String(a.path).localeCompare(String(b.path)))) {
      const path = String(d.path);
      const shown = recursive ? path : path.split('/').slice(0, baseSegments + 1).join('/');
      if (shown && shown !== basePath && !seen.has(shown)) {
        seen.add(shown);
        const title = shown === path ? DocumentApi.kinds().byName(String(d.kind))?.titleOf(path, d.data as Record<string, unknown>) ?? '' : '';
        const leaf = shown.slice(shown.lastIndexOf('/') + 1);
        // A folder prints with its trailing `/` (paths W3c, the W0 transcript).
        const line = shown === path ? shown : `${shown}/`;
        lines.push(title !== '' && title !== leaf ? `${line}  — ${title}` : line);
      }
    }
    return lines;
  }

  async function ls(who: Stuff, base: string, recursive = false): Promise<string[]> {
    const lines: string[] = [];
    // ⚠ White-box: the listing half of `ls`, without a workspace giver.
    const controller = (await StuffApi.create(() => new LsController())) as unknown as {
      listTemplateTree(b: string, r: boolean, l: string[]): Promise<void>;
    };
    await as(who, () => controller.listTemplateTree(base, recursive, lines));
    return lines;
  }

  it('a readable path lists byte-identically to before, flat and recursive', async () => {
    seed('/home/ana/x-y', 'msh', { source: 'a' });
    seed('/home/ana/x/b', 'msh', { source: 'b' });
    seed('/home/ana/X', 'msh', { source: 'c' });
    seed('/home/ana/a.b/c', 'msh', { source: 'd' });
    for (const recursive of [false, true]) {
      expect(await ls(ana, '/home/ana', recursive)).toEqual(beforeTheGate('/home/ana', docs, recursive));
    }
    expect(await ls(ben, '/studio', false)).toEqual(beforeTheGate('/studio', docs, false));
  });

  it('ls /home names every member\'s folder; ls -R /home holds no path inside another\'s home', async () => {
    expect(await ls(ben, '/home')).toEqual(['/home/ana/', '/home/ben/']);
    const deep = await ls(ben, '/home', true);
    // The home folder itself is named (`/home/ana/`, a folder's `/`); nothing inside it is.
    expect(deep.some((l) => l.startsWith('/home/ana/') && l !== '/home/ana/')).toBe(false);
    expect(deep).toContain('/home/ben/papers/arrival-note');
  });

  it('ls inside another\'s home refuses with the path', async () => {
    await refusedWith(ls(ben, '/home/ana'), '/home/ana');
  });
});

describe('the CMS document backend agrees with the shell', () => {
  function viaCms<T>(who: Stuff, fn: () => Promise<T>): Promise<T> {
    return ExecutionContextApi.runRoot(Stuff, 'test', () => {
      ExecutionContextApi.tagActingAuthor(who);
      return fn();
    }, { acting: { boundary: 'test' } }) as Promise<T>;
  }

  it('reads what cat reads, refuses what cat refuses, and names the folders ls names — /home but the reader\'s own', async () => {
    const own = await viaCms(ana, () => CmsApi.read('document', '/home/ana/scripts/greet'));
    expect(own.body).toBe('say hi');
    await expect(viaCms(ben, () => CmsApi.read('document', '/home/ana/scripts/greet'))).rejects.toThrow(
      /do not hold \/home\/ana\/scripts\/greet, and it is not public/,
    );
    await expect(viaCms(ben, () => CmsApi.listTree('document', '/home/ana'))).rejects.toThrow(/not public/);
    // ⭐ The CMS names the reader's OWN home under /home and no other
    // (owner, cms /finalize) — where `ls` still names every folder.
    const home = await viaCms(ben, () => CmsApi.listTree('document', '/home'));
    expect(home.entries.map((e) => [e.path, e.kind])).toEqual([['/home/ben', 'folder']]);
    expect(await as(ben, () => DocumentApi.foldersUnder('/home'))).toEqual(['/home/ana', '/home/ben']);
    expect((await viaCms(ben, () => CmsApi.read('document', '/studio/guide/new-here'))).body).toBe('look');
  });

  it('search matches in the store, case ignored, and answers only what the reader may read (W2b)', async () => {
    vi.spyOn(WikiApi, 'listingAt').mockResolvedValue(null);
    const listed = vi.spyOn(DocumentApi, 'list');
    expect((await viaCms(ben, () => CmsApi.search('ARRIVAL'))).document).toEqual(['/home/ben/papers/arrival-note']);
    expect((await viaCms(ana, () => CmsApi.search('arrival'))).document).toEqual(['/home/ana/papers/arrival-note']);
    expect((await viaCms(ben, () => CmsApi.search('new-here'))).document).toEqual(['/studio/guide/new-here']);
    // The search never lists the whole store to filter it.
    expect(listed).not.toHaveBeenCalled();
  });

  it('the path match admits the CMS search alone', () => {
    expect(() => as(ben, () => DocumentApi.listMatching('/', 'arrival'))).toThrow(/CmsLogic#CmsLogic\) denied/);
  });
});
