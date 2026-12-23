/**
 * CmsApi / CmsLogic tests — the gated structured CMS surface.
 *
 * The Api composes four existing Apis over two backends:
 *   - content (Template docs in `domain`) and
 *   - source  (sandboxed files under the mudlib).
 *
 * SECURITY MODEL UNDER TEST: the API takes **no `actor` argument**. The
 * acting principal is resolved from the execution context
 * (`ExecutionContextApi.getActingAuthor`), never a caller-supplied value,
 * so a privileged-Avatar reference can't be substituted for the gate's
 * subject. Tests drive the context by spying `getActingAuthor`, and the
 * access gates / go-live steps via `vi.spyOn`, so the deny / allow /
 * invoked assertions don't need a full AccessRegistry bootstrap.
 */

import "../../../test-bootstrap";
import { withSaveMany } from '../../lib/persistence/__tests__/pm-fake';
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from 'vitest';
import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

import { CmsApi, CmsError } from '../cms';
import { CmsLogic } from '../../platform/idea/api/CmsLogic';
import CartesianZone from '../../platform/idea/zone/CartesianZone';
import { TemplateApi } from '../template';
import { SourceTreeApi } from '../source-tree';
import { HotReloadApi } from '../hot-reload';
import { AccessApi } from '../access';
import { ParcelApi } from '../parcel';
import { ExecutionContextApi } from '../execution-context';
import { StuffApi } from '../stuff';
import { SecurityError } from '../../lib/security/errors';
import { makeStuffAtPath,
  EXIT_KIND_TEST_ROWS,
} from '../../lib/security/__tests__/test-setup';
import {
  PersistenceManager,
  Collections,
} from '../../../backend/PersistenceManager';
import type { Stuff } from '../../lib/stuff/Stuff';
import { CMS_ABSENT_VERSION } from '@saxonberg/types';
import type { CmsBackend, CmsWriteResult } from '@saxonberg/types';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** A write that names the version a `stat` reports now (mcp D8) — the
 *  shape every pre-version test here meant. */
async function writeAt(
  backend: CmsBackend,
  at: string,
  body: string
): Promise<CmsWriteResult> {
  const { version } = await CmsApi.stat(backend, at);
  return CmsApi.write(backend, at, body, version ?? CMS_ABSENT_VERSION);
}
const SANDBOX_ROOT = findPackagesRoot(HERE);

/** A stand-in acting principal. Its identity is irrelevant — the access
 *  gates are spied — but it must be the value the context yields, so the
 *  tests can assert the gate's subject came from context. */
const ACTOR = { stuffId: 'ctx-actor', getIdentityPath: () => '/test/agent/ctx-actor' } as unknown as Stuff;

function findPackagesRoot(start: string): string {
  let dir = start;
  while (path.basename(dir) !== 'packages') {
    const parent = path.dirname(dir);
    if (parent === dir) throw new Error('test setup: no packages ancestor');
    dir = parent;
  }
  return dir;
}

type Doc = Record<string, unknown> & {
  _id?: string;
  path: string;
  class: string;
  data: Record<string, unknown>;
};

/** An in-memory `domain` store driving Template.find* + saveTemplate. */
function installInMemoryStore(initial: Doc[] = []): Doc[] {
  // ⭐ Every exit is a clone of a kind row and every boundary's anchor
  // pair is a clone too, so a store with no rows cannot build one.
  const store: Doc[] = [...(EXIT_KIND_TEST_ROWS as unknown as Doc[]), ...initial].map(
    (d, i) => ({ ...d, _id: String(i + 1) }),
  );
  let nextId = store.length + 1;

  const save = vi.fn(async (collection: string, doc: Doc) => {
    if (collection !== Collections.Content) {
      throw new Error(`unexpected collection in test: ${collection}`);
    }
    const copy = { ...doc };
    if (copy._id) {
      const idx = store.findIndex((d) => d._id === copy._id);
      if (idx >= 0) store[idx] = copy;
      else store.push(copy);
      return copy._id;
    }
    copy._id = String(nextId++);
    store.push(copy);
    return copy._id;
  });

  const find = vi.fn(
    async (collection: string, query: Record<string, unknown>) => {
      if (collection !== Collections.Content) return [];
      if (typeof query.path === 'string') {
        return store.filter((d) => d.path === query.path);
      }
      const pathSpec = query.path as { $regex?: string } | undefined;
      if (pathSpec?.$regex) {
        const re = new RegExp(pathSpec.$regex);
        return store.filter((d) => re.test(d.path));
      }
      return store.slice();
    }
  );

  vi.spyOn(PersistenceManager, 'get').mockReturnValue(withSaveMany({
    save,
    find,
  }) as unknown as PersistenceManager);

  return store;
}

// Real, resolvable class paths: CartesianZone extends Zone (folder);
// Idea is a non-Zone leaf class.
const ZONE_CLASS = '/platform/idea/zone/CartesianZone';
const LEAF_CLASS = '/lib/stuff/Idea';

describe('CmsApi — content backend', () => {
  let tmpStore: Doc[];

  beforeEach(() => {
    StuffApi.clearAll();
    // Context yields an actor who holds the fixture branch; content reads
    // are per path (content-packs wave 3).
    vi.spyOn(ExecutionContextApi, 'getActingAuthor').mockReturnValue(ACTOR);
    vi.spyOn(ExecutionContextApi, 'getActor').mockReturnValue(ACTOR);
    vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
    tmpStore = installInMemoryStore([
      { path: '/cmstest', class: ZONE_CLASS, data: {} },
      { path: '/cmstest/alpha', class: LEAF_CLASS, data: { hp: 1 } },
      { path: '/cmstest/beta', class: LEAF_CLASS, data: { hp: 2 } },
      { path: '/cmstest/sub', class: ZONE_CLASS, data: {} },
      { path: '/cmstest/sub/deep', class: LEAF_CLASS, data: { hp: 3 } },
      // No template at /cmstest/ghost — only this deep leaf. The tree must
      // still synthesize a browsable `ghost` namespace folder.
      { path: '/cmstest/ghost/leaf', class: LEAF_CLASS, data: { hp: 4 } },
    ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('listTree returns immediate children with correct kinds', async () => {
    const listing = await CmsApi.listTree('content', '/cmstest');
    expect(listing.backend).toBe('content');
    expect(listing.path).toBe('/cmstest');
    const byPath = new Map(listing.entries.map((e) => [e.path, e]));
    // Grandchildren (/cmstest/sub/deep) are excluded; /cmstest/ghost is a
    // synthesized namespace folder (no template doc there).
    expect([...byPath.keys()].sort()).toEqual([
      '/cmstest/alpha',
      '/cmstest/beta',
      '/cmstest/ghost',
      '/cmstest/sub',
    ]);
    expect(byPath.get('/cmstest/alpha')?.kind).toBe('leaf');
    expect(byPath.get('/cmstest/sub')?.kind).toBe('folder');
    expect(byPath.get('/cmstest/alpha')?.name).toBe('alpha');
  });

  it('synthesizes a browsable namespace folder for an intermediate path', async () => {
    // /cmstest/ghost has no template doc, only /cmstest/ghost/leaf below it.
    const parent = await CmsApi.listTree('content', '/cmstest');
    const ghost = parent.entries.find((e) => e.path === '/cmstest/ghost');
    expect(ghost?.kind).toBe('folder');
    // It drills in to the real leaf below.
    const inside = await CmsApi.listTree('content', '/cmstest/ghost');
    expect(inside.entries.map((e) => e.path)).toEqual(['/cmstest/ghost/leaf']);
    expect(inside.entries[0]?.kind).toBe('leaf');
  });

  it('read on a leaf returns JSON body + templateMeta', async () => {
    const res = await CmsApi.read('content', '/cmstest/alpha');
    expect(res.kind).toBe('leaf');
    expect(res.language).toBe('json');
    expect(JSON.parse(res.body)).toEqual({ hp: 1 });
    expect(res.templateMeta?.class).toBe(LEAF_CLASS);
  });

  it('read on a folder throws CmsError(invalid)', async () => {
    await expect(CmsApi.read('content', '/cmstest')).rejects.toMatchObject({
      code: 'invalid',
    });
  });

  it('read on a missing path throws CmsError(not-found)', async () => {
    await expect(
      CmsApi.read('content', '/cmstest/nope')
    ).rejects.toMatchObject({ code: 'not-found' });
  });

  it('stat reports existence + kind', async () => {
    expect(await CmsApi.stat('content', '/cmstest/alpha')).toMatchObject({
      exists: true,
      kind: 'leaf',
    });
    expect(await CmsApi.stat('content', '/cmstest')).toMatchObject({
      exists: true,
      kind: 'folder',
    });
    expect(await CmsApi.stat('content', '/cmstest/nope')).toMatchObject({
      exists: false,
    });
  });

  it('write (allowed) updates data + invokes restoreFromTemplate go-live', async () => {
    // Allow the write gate.
    vi.spyOn(AccessApi, 'can').mockResolvedValue(true);
    vi.spyOn(AccessApi, 'canMutateZone').mockResolvedValue(true);
    // A live clone at the path: spy restoreFromTemplate to observe go-live.
    const fakeInstance = { stuffId: 'x' };
    vi.spyOn(StuffApi, 'findByIdentityPath').mockReturnValue([
      fakeInstance as never,
    ]);
    const restore = vi
      .spyOn(TemplateApi, 'restoreFromTemplate')
      .mockResolvedValue(undefined);

    const out = await writeAt(
      'content',
      '/cmstest/alpha',
      JSON.stringify({ hp: 99 })
    );

    expect(out.reloaded).toBe(true);
    expect(restore).toHaveBeenCalledWith(fakeInstance);
    // data persisted: the stored doc now carries hp:99.
    const persisted = tmpStore.find((d) => d.path === '/cmstest/alpha');
    expect(persisted?.data).toEqual({ hp: 99 });
    // class round-tripped unchanged.
    expect(persisted?.class).toBe(LEAF_CLASS);
  });

  it('write with malformed JSON throws CmsError(invalid)', async () => {
    vi.spyOn(AccessApi, 'can').mockResolvedValue(true);
    await expect(
      writeAt('content', '/cmstest/alpha', '{ not json')
    ).rejects.toMatchObject({ code: 'invalid' });
  });

  it('write rejects an unresolvable brain path (behavior save-gate)', async () => {
    vi.spyOn(AccessApi, 'can').mockResolvedValue(true);
    await expect(
      writeAt(
        'content',
        '/cmstest/alpha',
        JSON.stringify({
          behaviors: [
            { brain: '/lib/behavior/does-not-exist', trigger: 'cadence:1s' },
          ],
        })
      )
    ).rejects.toMatchObject({ code: 'invalid' });
  });

  it('write accepts a resolvable brain path', async () => {
    vi.spyOn(AccessApi, 'can').mockResolvedValue(true);
    vi.spyOn(AccessApi, 'canMutateZone').mockResolvedValue(true);
    vi.spyOn(StuffApi, 'findByIdentityPath').mockReturnValue([]);
    const out = await writeAt(
      'content',
      '/cmstest/alpha',
      JSON.stringify({
        behaviors: [
          { brain: '/lib/behavior/idles', trigger: 'cadence:9s', config: {} },
        ],
      })
    );
    expect(out.backend).toBe('content');
  });

  it('write rejects a dialogue tree with a dangling node target', async () => {
    vi.spyOn(AccessApi, 'can').mockResolvedValue(true);
    await expect(
      writeAt(
        'content',
        '/cmstest/alpha',
        JSON.stringify({
          behaviors: [
            {
              brain: '/lib/behavior/tree-dialogue',
              trigger: 'engage',
              config: {
                entry: [{ node: 'root' }],
                nodes: {
                  root: { beat: 'Hi.', choices: [{ line: 'x', to: 'nowhere' }] },
                },
              },
            },
          ],
        })
      )
    ).rejects.toMatchObject({ code: 'invalid' });
  });

  it('write rejects a dialogue tree with an unknown effect verb', async () => {
    vi.spyOn(AccessApi, 'can').mockResolvedValue(true);
    await expect(
      writeAt(
        'content',
        '/cmstest/alpha',
        JSON.stringify({
          behaviors: [
            {
              brain: '/lib/behavior/tree-dialogue',
              trigger: 'engage',
              config: {
                entry: [{ node: 'root' }],
                nodes: {
                  root: {
                    beat: 'Hi.',
                    choices: [
                      { line: 'x', to: 'root', effects: [{ verb: 'teleport' }] },
                    ],
                  },
                },
              },
            },
          ],
        })
      )
    ).rejects.toMatchObject({ code: 'invalid' });
  });

  it('write accepts a valid dialogue tree', async () => {
    vi.spyOn(AccessApi, 'can').mockResolvedValue(true);
    vi.spyOn(AccessApi, 'canMutateZone').mockResolvedValue(true);
    vi.spyOn(StuffApi, 'findByIdentityPath').mockReturnValue([]);
    const out = await writeAt(
      'content',
      '/cmstest/alpha',
      JSON.stringify({
        behaviors: [
          {
            brain: '/lib/behavior/tree-dialogue',
            trigger: 'engage',
            config: {
              entry: [{ node: 'root' }],
              nodes: {
                root: {
                  beat: 'Hi.',
                  choices: [
                    { line: 'Bye.', to: 'done', effects: [{ verb: 'regard', delta: 1 }] },
                  ],
                },
                done: { beat: 'Later.', terminal: true },
              },
            },
          },
        ],
      })
    );
    expect(out.backend).toBe('content');
  });

  it('write to a missing template throws CmsError(not-found)', async () => {
    vi.spyOn(AccessApi, 'can').mockResolvedValue(true);
    await expect(
      writeAt('content', '/cmstest/nope', JSON.stringify({ hp: 1 }))
    ).rejects.toMatchObject({ code: 'not-found' });
  });

  it('write denied by can() throws CmsError(denied)', async () => {
    vi.spyOn(AccessApi, 'can').mockResolvedValue(false);
    vi.spyOn(AccessApi, 'canMutateZone').mockResolvedValue(false);
    // A row with no single live instance is answered by the row's own
    // title (money-sweep W8: a kind's row, e.g. coin) — deny that too.
    vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(false);
    await expect(
      writeAt('content', '/cmstest/alpha', JSON.stringify({ hp: 1 }))
    ).rejects.toBeInstanceOf(CmsError);
  });

  // ---- the anti-spoof / context-derivation security model ----

  it('gates on the CONTEXT-derived actor, never a passed value', async () => {
    // The gate subject must be exactly what getActingAuthor yields — there
    // is no actor parameter for a caller to substitute.
    const can = vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
    await CmsApi.read('content', '/cmstest/alpha');
    expect(can).toHaveBeenCalledWith(ACTOR, 'read', '/cmstest/alpha');
  });

  it('read is denied for a path the actor does not hold (and that is not public)', async () => {
    vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(false);
    await expect(
      CmsApi.read('content', '/cmstest/alpha')
    ).rejects.toMatchObject({ code: 'denied' });
  });

  it('listTree prunes the children the actor cannot read — a nobody sees the public tree only', async () => {
    vi.spyOn(AccessApi, 'canAtPath').mockImplementation(
      async (_s, _a, path) => path === '/cmstest/alpha',
    );
    const listing = await CmsApi.listTree('content', '/cmstest');
    expect(listing.entries.map((e) => e.path)).toEqual(['/cmstest/alpha']);
  });

  it('⭐ /home lists the reader\'s OWN home and no other, even one they may read (owner, cms /finalize)', async () => {
    tmpStore.push(
      { _id: 'h1', path: '/home/ctx-actor/thing/lamp', class: LEAF_CLASS, data: {} },
      { _id: 'h2', path: '/home/someone-else/thing/lamp', class: LEAF_CLASS, data: {} },
    );
    vi.spyOn(ParcelApi, 'homePathFor').mockImplementation((key: string | null | undefined) =>
      key === ACTOR.getIdentityPath() ? '/home/ctx-actor' : null,
    );
    const listing = await CmsApi.listTree('content', '/home');
    expect(listing.entries.map((e) => e.path)).toEqual(['/home/ctx-actor']);
  });

  it('fails closed when the context has no acting principal', async () => {
    vi.spyOn(ExecutionContextApi, 'getActingAuthor').mockReturnValue(null);
    vi.spyOn(ExecutionContextApi, 'getActor').mockReturnValue(null);
    vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
    // ⭐ Browsing needs a character (cms D1): no actor is told so at every door.
    await expect(
      CmsApi.read('content', '/cmstest/alpha')
    ).rejects.toMatchObject({ reason: 'cms-needs-character' });
    await expect(CmsApi.listTree('content', '/cmstest')).rejects.toMatchObject({ reason: 'cms-needs-character' });
  });
});

describe('CmsApi — source backend', () => {
  let tempDir: string;
  let tempLogical: string;

  beforeEach(async () => {
    StuffApi.clearAll();
    // Context yields a developer; source is developer-gated.
    vi.spyOn(ExecutionContextApi, 'getActingAuthor').mockReturnValue(ACTOR);
    vi.spyOn(ExecutionContextApi, 'getActor').mockReturnValue(ACTOR);
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(true);
    // The CMS source backend is rooted at the mudlib, so the temp tree
    // must live under mud/ and CMS paths are mud-relative.
    const name = `.tmp-cms-${Date.now()}`;
    tempDir = path.join(SANDBOX_ROOT, 'server', 'src', 'mud', name);
    await fs.mkdir(tempDir, { recursive: true });
    tempLogical = `/${name}`;
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('listTree returns files + dirs with correct kinds', async () => {
    await fs.writeFile(path.join(tempDir, 'a.ts'), 'export {}');
    await fs.writeFile(path.join(tempDir, 'b.json'), '{}');
    await fs.mkdir(path.join(tempDir, 'sub'));

    const listing = await CmsApi.listTree('source', tempLogical);
    const byName = new Map(listing.entries.map((e) => [e.name, e]));
    expect(byName.get('a.ts')?.kind).toBe('leaf');
    expect(byName.get('sub')?.kind).toBe('folder');
    expect(byName.get('a.ts')?.path).toBe(`${tempLogical}/a.ts`);
  });

  it('⭐ listTree reads no file to list a folder (#342) — a version comes with the read', async () => {
    await fs.writeFile(path.join(tempDir, 'a.ts'), 'export {}');
    const read = vi.spyOn(SourceTreeApi, 'read');
    const listing = await CmsApi.listTree('source', tempLogical);
    expect(read).not.toHaveBeenCalled();
    expect(listing.entries.find((e) => e.name === 'a.ts')?.version).toBeUndefined();
    expect((await CmsApi.read('source', `${tempLogical}/a.ts`)).version).toMatch(/^[0-9a-f]{12}$/);
  });

  it('⭐ the YAML form is refused off the content backend, not ignored (#342)', async () => {
    await fs.writeFile(path.join(tempDir, 'a.ts'), 'export {}');
    await expect(CmsApi.read('source', `${tempLogical}/a.ts`, 'yaml')).rejects.toMatchObject({ code: 'invalid' });
    await expect(CmsApi.read('document', '/home/a/notes', 'yaml')).rejects.toMatchObject({ code: 'invalid' });
    await expect(
      CmsApi.write('source', `${tempLogical}/a.ts`, 'export {}', CMS_ABSENT_VERSION, 'yaml')
    ).rejects.toMatchObject({ code: 'invalid' });
  });

  it('read on a file returns raw body + language hint', async () => {
    await fs.writeFile(path.join(tempDir, 'a.ts'), 'export const x = 1;');
    const res = await CmsApi.read('source', `${tempLogical}/a.ts`);
    expect(res.body).toBe('export const x = 1;');
    expect(res.language).toBe('typescript');
    expect(res.kind).toBe('leaf');
  });

  it('read on a missing file throws CmsError(not-found)', async () => {
    await expect(
      CmsApi.read('source', `${tempLogical}/missing.ts`)
    ).rejects.toMatchObject({ code: 'not-found' });
  });

  it('read on a "../" escape out of the mud root throws', async () => {
    await expect(
      CmsApi.read('source', '/../../etc/passwd')
    ).rejects.toThrow(/outside the source root/);
  });

  it('source root is the mudlib, not the monorepo', async () => {
    const listing = await CmsApi.listTree('source', '/');
    const names = listing.entries.map((e) => e.name);
    // mud/ top-level dirs; the old monorepo root would have had these.
    expect(names).toContain('api');
    expect(names).toContain('platform');
    expect(names).not.toContain('server');
    expect(names).not.toContain('client');
  });

  it('hides __tests__ folders from source listings', async () => {
    await fs.mkdir(path.join(tempDir, '__tests__'));
    await fs.writeFile(path.join(tempDir, 'real.ts'), 'export {}');
    const listing = await CmsApi.listTree('source', tempLogical);
    const names = listing.entries.map((e) => e.name);
    expect(names).toContain('real.ts');
    expect(names).not.toContain('__tests__');
  });

  it('⭐ source read is OPEN to a non-wizard — reading is not authoring (wizard-axis D14)', async () => {
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(false);
    await expect(CmsApi.listTree('source', '/')).resolves.toBeDefined();
  });

  it('source read is denied with no acting avatar (fails closed)', async () => {
    vi.spyOn(ExecutionContextApi, 'getActingAuthor').mockReturnValue(null);
    vi.spyOn(ExecutionContextApi, 'getActor').mockReturnValue(null);
    await expect(CmsApi.listTree('source', '/')).rejects.toMatchObject({
      reason: 'cms-needs-character',
    });
  });

  it('write (developer) writes bytes + invokes HotReloadApi.reload, reloaded:true', async () => {
    vi.spyOn(AccessApi, 'can').mockResolvedValue(true);
    vi.spyOn(AccessApi, 'resolveSourceFolderZone').mockResolvedValue(null);
    const reload = vi
      .spyOn(HotReloadApi, 'reload')
      .mockResolvedValue(undefined);

    const out = await writeAt(
      'source',
      `${tempLogical}/new.ts`,
      'export const y = 2;'
    );

    expect(out.reloaded).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    const written = await fs.readFile(path.join(tempDir, 'new.ts'), 'utf8');
    expect(written).toBe('export const y = 2;');
  });

  it('write when reload throws persists the file but reports reloaded:false', async () => {
    vi.spyOn(AccessApi, 'can').mockResolvedValue(true);
    vi.spyOn(AccessApi, 'resolveSourceFolderZone').mockResolvedValue(null);
    vi.spyOn(HotReloadApi, 'reload').mockRejectedValue(
      new Error('compile boom')
    );

    const out = await writeAt(
      'source',
      `${tempLogical}/bad.ts`,
      'syntax((('
    );
    expect(out.reloaded).toBe(false);
    expect(out.reloadDetail).toBe('compile boom');
    // The bytes are on disk regardless.
    expect(await fs.readFile(path.join(tempDir, 'bad.ts'), 'utf8')).toBe(
      'syntax((('
    );
  });

  it('write by a non-developer throws CmsError(denied)', async () => {
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(false);
    await expect(
      writeAt('source', `${tempLogical}/x.ts`, 'export {}')
    ).rejects.toMatchObject({ code: 'denied' });
  });
});

// ---------------------------------------------------------------------------
// ⭐ Versions (mcp D8) and the content row as YAML (mcp D14)
// ---------------------------------------------------------------------------

/** Settle two promises and say which way each went. */
async function race2<T>(a: Promise<T>, b: Promise<T>): Promise<PromiseSettledResult<T>[]> {
  return Promise.allSettled([a, b]);
}

describe('⭐ CmsApi — versions on the content backend', () => {
  let store: Doc[];

  beforeEach(() => {
    StuffApi.clearAll();
    vi.spyOn(ExecutionContextApi, 'getActingAuthor').mockReturnValue(ACTOR);
    vi.spyOn(ExecutionContextApi, 'getActor').mockReturnValue(ACTOR);
    vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
    vi.spyOn(AccessApi, 'can').mockResolvedValue(true);
    vi.spyOn(AccessApi, 'canMutateZone').mockResolvedValue(true);
    vi.spyOn(StuffApi, 'findByIdentityPath').mockReturnValue([]);
    store = installInMemoryStore([
      { path: '/vtest', class: ZONE_CLASS, data: {} },
      { path: '/vtest/row', class: LEAF_CLASS, data: { hp: 1, keywords: ['a', 'b'] } },
    ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('read, stat and listTree report one version — a 12-hex fingerprint', async () => {
    const read = await CmsApi.read('content', '/vtest/row');
    expect(read.version).toMatch(/^[0-9a-f]{12}$/);
    expect((await CmsApi.stat('content', '/vtest/row')).version).toBe(read.version);
    const listed = (await CmsApi.listTree('content', '/vtest')).entries.find(
      (e) => e.path === '/vtest/row'
    );
    expect(listed?.version).toBe(read.version);
    expect((await CmsApi.stat('content', '/vtest/none')).version).toBe(CMS_ABSENT_VERSION);
  });

  it('read → write passes and returns a new version; the old one is then stale', async () => {
    const { version: v1 } = await CmsApi.read('content', '/vtest/row');
    const out = await CmsApi.write('content', '/vtest/row', JSON.stringify({ hp: 2 }), v1);
    expect(out.version).toMatch(/^[0-9a-f]{12}$/);
    expect(out.version).not.toBe(v1);
    expect((await CmsApi.read('content', '/vtest/row')).version).toBe(out.version);
    await expect(
      CmsApi.write('content', '/vtest/row', JSON.stringify({ hp: 3 }), v1)
    ).rejects.toMatchObject({
      reason: 'stale-version',
      facts: { version: out.version },
      message: `Not saved: changed since you read it (now version ${out.version}). Read it again.`,
    });
    expect(store.find((d) => d.path === '/vtest/row')?.data).toEqual({ hp: 2 });
  });

  it('a write by another door between read and write is stale', async () => {
    const { version } = await CmsApi.read('content', '/vtest/row');
    await TemplateApi.saveTemplate('/vtest/row', { class: LEAF_CLASS, data: { hp: 7 } });
    await expect(
      CmsApi.write('content', '/vtest/row', JSON.stringify({ hp: 8 }), version)
    ).rejects.toMatchObject({ reason: 'stale-version' });
    expect(store.find((d) => d.path === '/vtest/row')?.data).toEqual({ hp: 7 });
  });

  it('two concurrent writes naming one version — exactly one lands', async () => {
    const { version } = await CmsApi.read('content', '/vtest/row');
    const settled = await race2(
      CmsApi.write('content', '/vtest/row', JSON.stringify({ hp: 10 }), version),
      CmsApi.write('content', '/vtest/row', JSON.stringify({ hp: 20 }), version)
    );
    expect(settled.filter((s) => s.status === 'fulfilled')).toHaveLength(1);
    const lost = settled.find((s) => s.status === 'rejected') as PromiseRejectedResult;
    expect(lost.reason).toMatchObject({ reason: 'stale-version' });
  });

  it('a new path: the absent version creates (YAML); any other is stale', async () => {
    const row = `class: ${LEAF_CLASS}\ndata:\n  hp: 5\n`;
    await expect(
      CmsApi.write('content', '/vtest/fresh', row, 'abcdefabcdef', 'yaml')
    ).rejects.toMatchObject({ reason: 'stale-version', facts: { version: CMS_ABSENT_VERSION } });
    const out = await CmsApi.write('content', '/vtest/fresh', row, CMS_ABSENT_VERSION, 'yaml');
    expect(out.version).toMatch(/^[0-9a-f]{12}$/);
    const stored = store.find((d) => d.path === '/vtest/fresh');
    expect(stored?.class).toBe(LEAF_CLASS);
    expect(stored?.data).toEqual({ hp: 5 });
    // ...and the absent version is now stale there.
    await expect(
      CmsApi.write('content', '/vtest/fresh', row, CMS_ABSENT_VERSION, 'yaml')
    ).rejects.toMatchObject({ reason: 'stale-version', facts: { version: out.version } });
  });

  it('the JSON form cannot create — it names no class', async () => {
    await expect(
      CmsApi.write('content', '/vtest/fresh', JSON.stringify({ hp: 1 }), CMS_ABSENT_VERSION)
    ).rejects.toMatchObject({ code: 'not-found' });
  });

  it('a YAML create is the create door\'s, under its title gate', async () => {
    vi.spyOn(AccessApi, 'canAtPath').mockImplementation(
      async (_s, action) => action === 'read'
    );
    await expect(
      CmsApi.write('content', '/vtest/fresh', `class: ${LEAF_CLASS}\ndata: {}\n`, CMS_ABSENT_VERSION, 'yaml')
    ).rejects.toMatchObject({ code: 'denied' });
    expect(store.find((d) => d.path === '/vtest/fresh')).toBeUndefined();
  });

  // ---- one compare, in the store (cms D6, W1) ----

  it('⭐ two writers naming one version through DIFFERENT doors (CMS and `edit`) — exactly one lands', async () => {
    const { version } = await CmsApi.read('content', '/vtest/row');
    const settled = await Promise.allSettled([
      CmsApi.write('content', '/vtest/row', JSON.stringify({ hp: 10 }), version),
      TemplateApi.writeTemplate('/vtest/row', { class: LEAF_CLASS, data: { hp: 20 } }, version),
    ]);
    const landed = settled.filter((s) => s.status === 'fulfilled');
    expect(landed).toHaveLength(1);
    const lost = settled.find((s) => s.status === 'rejected') as PromiseRejectedResult;
    expect(lost.reason).toMatchObject({ reason: 'stale-version' });
    expect([{ hp: 10 }, { hp: 20 }]).toContainEqual(store.find((d) => d.path === '/vtest/row')?.data);
  });

  it('a blind `edit` between a read and a versioned write makes the versioned write stale', async () => {
    const { version } = await CmsApi.read('content', '/vtest/row');
    const blind = await TemplateApi.writeTemplate('/vtest/row', { class: LEAF_CLASS, data: { hp: 7 } });
    expect(blind).toMatchObject({ ok: true, version: expect.stringMatching(/^[0-9a-f]{12}$/) });
    await expect(
      TemplateApi.writeTemplate('/vtest/row', { class: LEAF_CLASS, data: { hp: 8 } }, version)
    ).rejects.toMatchObject({ reason: 'stale-version', facts: { version: (blind as { version: string }).version } });
    expect(store.find((d) => d.path === '/vtest/row')?.data).toEqual({ hp: 7 });
  });

  it('`mv` both ways at once does not deadlock — both ends are held in sorted order', async () => {
    store.push({ path: '/vtest/other', class: LEAF_CLASS, data: { hp: 3 }, _id: 'other' });
    const both = Promise.allSettled([
      TemplateApi.move('/vtest/row', '/vtest/moved'),
      TemplateApi.move('/vtest/moved', '/vtest/row'),
    ]);
    const timeout = new Promise<'deadlock'>((r) => setTimeout(() => r('deadlock'), 2000));
    expect(await Promise.race([both.then(() => 'settled'), timeout])).toBe('settled');
  });

  describe('the one content gate (#350)', () => {
    it('a row with NO live instance is written by title, through the shell\'s door', async () => {
      const titled = vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
      const can = vi.spyOn(AccessApi, 'can');
      vi.spyOn(StuffApi, 'findByIdentityPath').mockReturnValue([]);
      expect(await TemplateApi.writeTemplate('/vtest/row', { class: LEAF_CLASS, data: { hp: 4 } })).toMatchObject({ ok: true });
      expect(titled).toHaveBeenCalledWith(ACTOR, 'write-template', '/vtest/row');
      expect(can).not.toHaveBeenCalled();
    });

    it('a row MANY things are (a kind) is written by title, never one instance\'s answer', async () => {
      const titled = vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
      const can = vi.spyOn(AccessApi, 'can');
      vi.spyOn(StuffApi, 'findByIdentityPath').mockReturnValue([{} as Stuff, {} as Stuff]);
      expect(await TemplateApi.writeTemplate('/vtest/row', { class: LEAF_CLASS, data: { hp: 5 } })).toMatchObject({ ok: true });
      expect(titled).toHaveBeenCalledWith(ACTOR, 'write-template', '/vtest/row');
      expect(can).not.toHaveBeenCalled();
    });

    it('⭐ a row exactly one thing is is STILL title over the row path — never the instance\'s zone (cms /finalize)', async () => {
      const one = { stuffId: 'the-one' } as unknown as Stuff;
      vi.spyOn(StuffApi, 'findByIdentityPath').mockReturnValue([one]);
      const titled = vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(false);
      const can = vi.spyOn(AccessApi, 'can');
      expect(await TemplateApi.writeTemplate('/vtest/row', { class: LEAF_CLASS, data: { hp: 6 } })).toMatchObject({
        ok: false,
        reason: 'access-denied',
      });
      expect(titled).toHaveBeenCalledWith(ACTOR, 'write-template', '/vtest/row');
      expect(can).not.toHaveBeenCalled();
      expect(store.find((d) => d.path === '/vtest/row')?.data).toEqual({ hp: 1, keywords: ['a', 'b'] });
    });

    it('a row that IS one live zone asks the zone-mutation role', async () => {
      const zone = makeStuffAtPath(() => new CartesianZone(), '/vtest');
      vi.spyOn(StuffApi, 'findByIdentityPath').mockReturnValue([zone]);
      const mutate = vi.spyOn(AccessApi, 'canMutateZone').mockResolvedValue(false);
      expect(await TemplateApi.writeTemplate('/vtest', { class: ZONE_CLASS, data: {} })).toMatchObject({ ok: false });
      expect(mutate).toHaveBeenCalledWith(ACTOR, zone);
    });
  });

  // ---- the row form ----

  it('a YAML read is the row as an author writes it, and parses back to the stored row', async () => {
    const read = await CmsApi.read('content', '/vtest/row', 'yaml');
    expect(read.form).toBe('yaml');
    expect(read.language).toBe('yaml');
    expect(read.body.startsWith('class: ')).toBe(true);
    expect(SourceTreeApi.parseYaml(read.body)).toEqual({
      class: LEAF_CLASS,
      data: { hp: 1, keywords: ['a', 'b'] },
    });
  });

  it('both forms report one version', async () => {
    const json = await CmsApi.read('content', '/vtest/row');
    const yaml = await CmsApi.read('content', '/vtest/row', 'yaml');
    expect(yaml.version).toBe(json.version);
  });

  it('a YAML write of the row with new data equals the JSON write of that data', async () => {
    const { version } = await CmsApi.read('content', '/vtest/row');
    const viaYaml = await CmsApi.write(
      'content',
      '/vtest/row',
      `class: ${LEAF_CLASS}\ndata:\n  hp: 42\n`,
      version,
      'yaml'
    );
    const afterYaml = { ...store.find((d) => d.path === '/vtest/row') };
    // Back to the start, then the same data as JSON.
    const { version: v2 } = await CmsApi.read('content', '/vtest/row');
    await CmsApi.write('content', '/vtest/row', JSON.stringify({ hp: 1 }), v2);
    const { version: v3 } = await CmsApi.read('content', '/vtest/row');
    const viaJson = await CmsApi.write('content', '/vtest/row', JSON.stringify({ hp: 42 }), v3);
    const afterJson = store.find((d) => d.path === '/vtest/row');
    expect(afterJson?.class).toBe(afterYaml.class);
    expect(afterJson?.data).toEqual(afterYaml.data);
    expect(viaJson.version).toBe(viaYaml.version);
  });

  it('a YAML write naming another class meets the title gate (the code-trust lockdown: naming code is content)', async () => {
    const { version } = await CmsApi.read('content', '/vtest/row');
    const renamed = `class: ${ZONE_CLASS}\ndata:\n  hp: 1\n`;
    vi.spyOn(AccessApi, 'can').mockResolvedValue(false);
    vi.spyOn(AccessApi, 'canMutateZone').mockResolvedValue(false);
    // A row with no single live instance is titled by the row's own path
    // (money-sweep W8) — deny that too.
    vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(false);
    await expect(
      CmsApi.write('content', '/vtest/row', renamed, version, 'yaml')
    ).rejects.toMatchObject({ code: 'denied' });
    expect(store.find((d) => d.path === '/vtest/row')?.class).toBe(LEAF_CLASS);
    // With title, the class is the author's to name.
    vi.spyOn(AccessApi, 'can').mockResolvedValue(true);
    vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
    await CmsApi.write('content', '/vtest/row', renamed, version, 'yaml');
    expect(store.find((d) => d.path === '/vtest/row')?.class).toBe(ZONE_CLASS);
  });

  it('a YAML create without title is denied before any class is loaded', async () => {
    vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(false);
    const load = vi.spyOn(StuffApi, 'loadClassByPath');
    await expect(
      CmsApi.write('content', '/vtest/new-row', 'class: /platform/place/NoSuchClass\ndata: {}\n', CMS_ABSENT_VERSION, 'yaml')
    ).rejects.toMatchObject({ code: 'denied' });
    expect(load).not.toHaveBeenCalled();
    expect(store.find((d) => d.path === '/vtest/new-row')).toBeUndefined();
  });

  it('a YAML write naming a class that does not load is invalid, and nothing is saved', async () => {
    const { version } = await CmsApi.read('content', '/vtest/row');
    await expect(
      CmsApi.write('content', '/vtest/row', 'class: /platform/place/NoSuchClass\ndata: {}\n', version, 'yaml')
    ).rejects.toMatchObject({ code: 'invalid', message: 'there is no class /platform/place/NoSuchClass' });
    expect(store.find((d) => d.path === '/vtest/row')?.class).toBe(LEAF_CLASS);
    await expect(
      CmsApi.write('content', '/vtest/new-row', 'class: /platform/place/NoSuchClass\ndata: {}\n', CMS_ABSENT_VERSION, 'yaml')
    ).rejects.toMatchObject({ code: 'invalid' });
    expect(store.find((d) => d.path === '/vtest/new-row')).toBeUndefined();
  });

  it('a YAML body that is not a row is invalid', async () => {
    const { version } = await CmsApi.read('content', '/vtest/row');
    await expect(
      CmsApi.write('content', '/vtest/row', `class: ${LEAF_CLASS}\npath: /x\ndata: {}\n`, version, 'yaml')
    ).rejects.toMatchObject({ code: 'invalid' });
    await expect(
      CmsApi.write('content', '/vtest/row', '- a\n- b\n', version, 'yaml')
    ).rejects.toMatchObject({ code: 'invalid' });
  });
});

describe('⭐ CmsApi — versions on the source backend', () => {
  let tempDir: string;
  let tempLogical: string;

  beforeEach(async () => {
    StuffApi.clearAll();
    vi.spyOn(ExecutionContextApi, 'getActingAuthor').mockReturnValue(ACTOR);
    vi.spyOn(ExecutionContextApi, 'getActor').mockReturnValue(ACTOR);
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(true);
    vi.spyOn(AccessApi, 'can').mockResolvedValue(true);
    vi.spyOn(AccessApi, 'resolveSourceFolderZone').mockResolvedValue(null);
    vi.spyOn(HotReloadApi, 'reload').mockResolvedValue(undefined);
    const name = `.tmp-cms-v-${Date.now()}`;
    tempDir = path.join(SANDBOX_ROOT, 'server', 'src', 'mud', name);
    await fs.mkdir(tempDir, { recursive: true });
    tempLogical = `/${name}`;
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('read → write passes with a new version; the old one is stale', async () => {
    await fs.writeFile(path.join(tempDir, 'a.txt'), 'one');
    const at = `${tempLogical}/a.txt`;
    const { version: v1 } = await CmsApi.read('source', at);
    // A source listing carries no version (#342); `stat` reports the read's.
    expect((await CmsApi.stat('source', at)).version).toBe(v1);
    const out = await CmsApi.write('source', at, 'two', v1);
    expect(out.version).not.toBe(v1);
    await expect(CmsApi.write('source', at, 'three', v1)).rejects.toMatchObject({
      reason: 'stale-version',
      facts: { version: out.version },
    });
    expect(await fs.readFile(path.join(tempDir, 'a.txt'), 'utf8')).toBe('two');
  });

  it('a direct file write between read and write is stale', async () => {
    await fs.writeFile(path.join(tempDir, 'a.txt'), 'one');
    const at = `${tempLogical}/a.txt`;
    const { version } = await CmsApi.read('source', at);
    await fs.writeFile(path.join(tempDir, 'a.txt'), 'by hand');
    await expect(CmsApi.write('source', at, 'mine', version)).rejects.toMatchObject({ reason: 'stale-version' });
    expect(await fs.readFile(path.join(tempDir, 'a.txt'), 'utf8')).toBe('by hand');
  });

  it('two concurrent writes naming one version — exactly one lands', async () => {
    await fs.writeFile(path.join(tempDir, 'a.txt'), 'one');
    const at = `${tempLogical}/a.txt`;
    const { version } = await CmsApi.read('source', at);
    const settled = await race2(
      CmsApi.write('source', at, 'left', version),
      CmsApi.write('source', at, 'right', version)
    );
    expect(settled.filter((s) => s.status === 'fulfilled')).toHaveLength(1);
  });

  it('two spellings of one file share one section — exactly one of two concurrent writes lands', async () => {
    await fs.writeFile(path.join(tempDir, 'a.txt'), 'one');
    const at = `${tempLogical}/a.txt`;
    const { version } = await CmsApi.read('source', at);
    const settled = await race2(
      CmsApi.write('source', at, 'left', version),
      CmsApi.write('source', `${tempLogical}/./sub/../a.txt`, 'right', version)
    );
    expect(settled.filter((s) => s.status === 'fulfilled')).toHaveLength(1);
  });

  it('⭐ the CMS and a shell `edit -s` naming one version — exactly one lands', async () => {
    await fs.writeFile(path.join(tempDir, 'a.txt'), 'one');
    const at = `${tempLogical}/a.txt`;
    const { version } = await CmsApi.read('source', at);
    const settled = await Promise.allSettled([
      CmsApi.write('source', at, 'left', version),
      SourceTreeApi.write(path.join(tempDir, 'a.txt'), 'right', version),
    ]);
    expect(settled.filter((s) => s.status === 'fulfilled')).toHaveLength(1);
    expect((settled.find((s) => s.status === 'rejected') as PromiseRejectedResult).reason).toMatchObject({
      reason: 'stale-version',
    });
  });

  it('`mv` both ways at once does not deadlock', async () => {
    await fs.writeFile(path.join(tempDir, 'a.txt'), 'one');
    const a = path.join(tempDir, 'a.txt');
    const b = path.join(tempDir, 'b.txt');
    const both = Promise.allSettled([SourceTreeApi.mv(a, b), SourceTreeApi.mv(b, a)]);
    const timeout = new Promise<'deadlock'>((r) => setTimeout(() => r('deadlock'), 2000));
    expect(await Promise.race([both.then(() => 'settled'), timeout])).toBe('settled');
  });

  it('a new path: the absent version creates; any other is stale', async () => {
    const at = `${tempLogical}/new.txt`;
    expect((await CmsApi.stat('source', at)).version).toBe(CMS_ABSENT_VERSION);
    await expect(CmsApi.write('source', at, 'x', 'abcdefabcdef')).rejects.toMatchObject({
      reason: 'stale-version',
      facts: { version: CMS_ABSENT_VERSION },
    });
    const out = await CmsApi.write('source', at, 'x', CMS_ABSENT_VERSION);
    expect(out.version).toBe((await CmsApi.stat('source', at)).version);
  });
});

describe('CmsLogic singleton encapsulation', () => {
  beforeEach(() => {
    StuffApi.clearAll();
  });
  afterEach(() => {
    StuffApi.clearAll();
  });

  it('denies a direct logic-method call from a non-CmsApi caller', async () => {
    const logic = makeStuffAtPath(() => new CmsLogic(), '/platform/idea/api/cms');
    expect(StuffApi.findByTemplatePath('/platform/idea/api/cms')).toBe(logic);
    // The test module is not mud/api/cms#CmsApi; the FromModule gate on
    // the logic's own methods denies synchronously.
    expect(() => logic.listTree('content', '/')).toThrow(SecurityError);
  });
});
