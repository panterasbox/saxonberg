/**
 * ⭐ The CMS for every player (cms W2): search across the three trees, where
 * `cms <path>` opens (`locate` — denied folded into absent), the read's
 * `writable` + `card`, the listing's way to a nested held parcel (D5), the
 * guest's one refusal at every door (D1), and `CardApi.openerFor` (D4b).
 *
 * The access gates are spied per path (their own logic is access's); the
 * content store is in memory. The acting principal comes from the context,
 * never an argument.
 */

import '../../../test-bootstrap';
import { withSaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

import { CmsApi } from '../cms';
import { CardApi } from '../card';
import { AccessApi } from '../access';
import { ParcelApi } from '../parcel';
import type { ParcelRecord } from '../../lib/parcel/ParcelRecord';
import { WikiApi } from '../wiki';
import { DocumentApi } from '../document';
import type { StoredDocument } from '../../lib/document/StoredDocument';
import { ExecutionContextApi } from '../execution-context';
import { SourceTreeApi } from '../source-tree';
import { StuffApi } from '../stuff';
import { PersistenceManager, Collections } from '../../../backend/PersistenceManager';
import { EXIT_KIND_TEST_ROWS } from '../../lib/security/__tests__/test-setup';
import { Refusal } from '../../lib/errors';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { AgentMark, TokenScope } from '../../lib/identity/AccessToken';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REASONS = path.resolve(HERE, '../../../../../content/platform/documents/reasons/cms');

const ACTOR = { stuffId: 'wren', getIdentityPath: () => '/test/agent/wren' } as unknown as Stuff;
const LEAF_CLASS = '/lib/stuff/Idea';
const ZONE_CLASS = '/platform/idea/zone/CartesianZone';

type Doc = Record<string, unknown> & { _id?: string; path: string; class: string; data: Record<string, unknown> };

function installStore(rows: Doc[]): void {
  const store: Doc[] = [...(EXIT_KIND_TEST_ROWS as unknown as Doc[]), ...rows].map((d, i) => ({ ...d, _id: String(i + 1) }));
  const find = vi.fn(async (collection: string, query: Record<string, unknown>) => {
    if (collection !== Collections.Content) return [];
    if (typeof query.path === 'string') return store.filter((d) => d.path === query.path);
    const spec = query.path as { $regex?: string } | undefined;
    if (spec?.$regex) {
      const re = new RegExp(spec.$regex);
      return store.filter((d) => re.test(d.path));
    }
    return store.slice();
  });
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(
    withSaveMany({ save: vi.fn(async () => 'id'), find }) as unknown as PersistenceManager,
  );
}

/** The reader holds `/cmsb/mine` and everything under it; nothing else. */
function holds(prefix: string): void {
  vi.spyOn(AccessApi, 'canAtPath').mockImplementation(async (_who, _action, p) => p === prefix || p.startsWith(`${prefix}/`));
  vi.spyOn(AccessApi, 'heldExtents').mockResolvedValue([prefix]);
}

function actingAs(actor: Stuff | null): void {
  vi.spyOn(ExecutionContextApi, 'getActingAuthor').mockReturnValue(actor);
  vi.spyOn(ExecutionContextApi, 'getActor').mockReturnValue(actor);
}

/** An access token that reaches only `extent`, with the scopes in `scopes`. */
function tokenReaching(extent: string, scopes: readonly TokenScope[]): void {
  const covers = (p: string): boolean => p === extent || p.startsWith(`${extent}/`);
  const mark: AgentMark = {
    id: 'token-id',
    token: 'deploy-bot',
    scopes,
    extent,
    allows: (scope) => scopes.includes(scope),
    covers,
    bounded: () => true,
    refusal: (need, p) => {
      if (need !== null && !scopes.includes(need)) return new Refusal('token-scope-content', {});
      if (p !== null && !covers(p)) return new Refusal('token-extent-path', { extent });
      return null;
    },
  };
  vi.spyOn(ExecutionContextApi, 'getActingAgent').mockReturnValue(mark);
}

beforeEach(() => {
  StuffApi.clearAll();
  actingAs(ACTOR);
  installStore([
    { path: '/cmsb', class: ZONE_CLASS, data: {} },
    { path: '/cmsb/open/lambret', class: LEAF_CLASS, data: {} },
    { path: '/cmsb/far/away/mine/lambret-hut', class: LEAF_CLASS, data: {} },
    { path: '/cmsb/far/away/mine/shed', class: LEAF_CLASS, data: {} },
    { path: '/cmsb/far/other/secret-lambret', class: LEAF_CLASS, data: {} },
  ]);
  holds('/cmsb/far/away/mine');
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('a guest is told browsing needs a character, at every door (D1)', () => {
  it('locate, listTree, read and search all answer cms-needs-character with no actor', async () => {
    actingAs(null);
    expect(await CmsApi.locate('/cmsb')).toEqual({ ok: false, reason: 'cms-needs-character', facts: {} });
    expect(await CmsApi.locate()).toEqual({ ok: false, reason: 'cms-needs-character', facts: {} });
    for (const backend of ['content', 'source', 'document'] as const) {
      await expect(CmsApi.listTree(backend, '/')).rejects.toMatchObject({ reason: 'cms-needs-character' });
    }
    await expect(CmsApi.read('source', '/api/cms.ts')).rejects.toMatchObject({ reason: 'cms-needs-character' });
    await expect(CmsApi.search('lambret')).rejects.toMatchObject({ reason: 'cms-needs-character' });
  });

  it('the two rows carry the approved lines, word for word', async () => {
    const needs = SourceTreeApi.parseYaml<{ says: string }>(await fs.readFile(path.join(REASONS, 'cms-needs-character.reason.yaml'), 'utf8'));
    const nothing = SourceTreeApi.parseYaml<{ says: string }>(await fs.readFile(path.join(REASONS, 'cms-nothing-at.reason.yaml'), 'utf8'));
    expect(needs.says).toBe('Browsing the game needs a character. Make one and it is yours to read.');
    expect(nothing.says).toBe('Nothing at {{ path }} in content, source or documents.');
  });
});

describe('locate — where `cms <path>` opens (D3)', () => {
  it('a bare cms opens at the roots', async () => {
    expect(await CmsApi.locate()).toEqual({ ok: true, nodes: [] });
    expect(await CmsApi.locate('  ')).toEqual({ ok: true, nodes: [] });
  });

  it('a readable row opens in its tree', async () => {
    expect(await CmsApi.locate('/cmsb/far/away/mine/shed')).toEqual({
      ok: true,
      nodes: [{ backend: 'content', path: '/cmsb/far/away/mine/shed' }],
    });
  });

  it('a folder on the way to a held parcel opens (D5); a sibling it does not lead to is absent', async () => {
    expect(await CmsApi.locate('/cmsb/far/away')).toMatchObject({ ok: true, nodes: [{ backend: 'content' }] });
    expect(await CmsApi.locate('/cmsb/far/other')).toEqual({
      ok: false,
      reason: 'cms-nothing-at',
      facts: { path: '/cmsb/far/other' },
    });
  });

  it('a private row answers exactly as a path nobody holds — denied folds into absent', async () => {
    const privateRow = await CmsApi.locate('/cmsb/far/other/secret-lambret');
    const nowhere = await CmsApi.locate('/nowhere');
    expect(privateRow).toEqual({ ok: false, reason: 'cms-nothing-at', facts: { path: '/cmsb/far/other/secret-lambret' } });
    expect(nowhere).toEqual({ ok: false, reason: 'cms-nothing-at', facts: { path: '/nowhere' } });
  });

  it('a source file opens in the source tree', async () => {
    expect(await CmsApi.locate('/api/cms.ts')).toEqual({ ok: true, nodes: [{ backend: 'source', path: '/api/cms.ts' }] });
  });

  it('a path outside an access token\'s extent is absent', async () => {
    tokenReaching('/cmsb/far/away/mine/shed', ['read']);
    expect(await CmsApi.locate('/cmsb/far/away/mine/lambret-hut')).toMatchObject({ ok: false, reason: 'cms-nothing-at' });
    expect(await CmsApi.locate('/cmsb/far/away/mine/shed')).toMatchObject({ ok: true });
  });
});

describe('search — every readable path holding the query (D2)', () => {
  beforeEach(() => {
    vi.spyOn(WikiApi, 'listingAt').mockImplementation(async (p) =>
      p === '/wiki' ? { folders: ['/wiki/main'], pages: [] } : p === '/wiki/main' ? { folders: [], pages: ['/wiki/main/lambret'] } : null,
    );
  });

  it('prunes each tree by its read rule, case ignored', async () => {
    const found = await CmsApi.search('LAMBRET');
    expect(found.query).toBe('LAMBRET');
    // The held parcel's row is found; the private one is not, and nothing counts it.
    expect(found.content).toEqual(['/cmsb/far/away/mine/lambret-hut']);
    expect(found.document).toContain('/wiki/main/lambret');
    expect(found.source).toEqual([]);
  });

  it('finds source by name, and an empty query answers nothing', async () => {
    const found = await CmsApi.search('cms.browse');
    expect(found.source).toEqual([]); // __tests__ is hidden, as the tree hides it
    expect((await CmsApi.search('Hob.ts')).source).toContain('/lib/fire/Hob.ts');
    expect(await CmsApi.search('   ')).toEqual({ query: '   ', content: [], source: [], document: [] });
  });

  it('asks the title once per covering parcel and folder, and a nested parcel answers for itself (W2b)', async () => {
    const mine = '/cmsb/far/away/mine';
    const nested = `${mine}/lambret-c`;
    installStore([
      { path: `${mine}/lambret-a`, class: LEAF_CLASS, data: {} },
      { path: `${mine}/lambret-b`, class: LEAF_CLASS, data: {} },
      { path: nested, class: LEAF_CLASS, data: {} },
    ]);
    const title = vi
      .spyOn(AccessApi, 'canAtPath')
      .mockImplementation(async (_who, _action, p) => p.startsWith(`${mine}/`) && p !== nested);
    vi.spyOn(ParcelApi, 'coveringParcelOfSync').mockImplementation((p) => {
      const extent = p === nested ? nested : p.startsWith(`${mine}/`) ? mine : null;
      return extent === null ? null : ({ getExtent: () => extent } as unknown as ParcelRecord);
    });
    const found = await CmsApi.search('lambret-');
    expect(found.content).toEqual([`${mine}/lambret-a`, `${mine}/lambret-b`]);
    expect(title).toHaveBeenCalledTimes(2);
  });

  it('⭐ another character\'s home is in no tree\'s answer, even what they would let you read (owner, cms /finalize)', async () => {
    installStore([
      { path: '/home/rook/thing/lamp', class: LEAF_CLASS, data: {} },
      { path: '/home/wren/thing/rook-lamp', class: LEAF_CLASS, data: {} },
    ]);
    // The reader could read rook's home by every other rule — a title, a
    // public document — and still is not told of it in the CMS.
    vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
    vi.spyOn(ParcelApi, 'homePathFor').mockImplementation((key: string | null | undefined) =>
      key === ACTOR.getIdentityPath() ? '/home/wren' : null,
    );
    const doc = (p: string): StoredDocument => ({ getPath: () => p }) as unknown as StoredDocument;
    vi.spyOn(DocumentApi, 'listMatching').mockResolvedValue([doc('/home/rook/notes'), doc('/home/wren/rook-notes')]);
    const found = await CmsApi.search('rook');
    const all = [...found.content, ...found.source, ...found.document];
    expect(all.filter((p) => p.startsWith('/home/rook'))).toEqual([]);
    expect(found.content).toEqual(['/home/wren/thing/rook-lamp']);
    expect(found.document).toEqual(['/home/wren/rook-notes']);
  });

  it('keeps only what an access token\'s extent reaches', async () => {
    tokenReaching('/cmsb/far/away/mine/shed', ['read']);
    const found = await CmsApi.search('mine');
    expect(found.content).toEqual(['/cmsb/far/away/mine/shed']);
    expect(found.source).toEqual([]);
  });
});

describe('the content listing names the way to a nested held parcel (D5)', () => {
  it('lists the ancestors of what the reader holds, and nothing beside them', async () => {
    expect((await CmsApi.listTree('content', '/')).entries.map((e) => e.path)).toEqual(['/cmsb']);
    expect((await CmsApi.listTree('content', '/cmsb')).entries.map((e) => e.path)).toEqual(['/cmsb/far']);
    expect((await CmsApi.listTree('content', '/cmsb/far')).entries.map((e) => e.path)).toEqual(['/cmsb/far/away']);
    expect((await CmsApi.listTree('content', '/cmsb/far/away/mine')).entries.map((e) => e.path)).toEqual([
      '/cmsb/far/away/mine/lambret-hut',
      '/cmsb/far/away/mine/shed',
    ]);
  });
});

describe('the read says whether you may write (D4) and which card opens it (D4b)', () => {
  it('a holder may write their row; a non-holder may not read it at all', async () => {
    vi.spyOn(StuffApi, 'findByIdentityPath').mockReturnValue([]);
    expect((await CmsApi.read('content', '/cmsb/far/away/mine/shed')).writable).toBe(true);
    await expect(CmsApi.read('content', '/cmsb/far/other/secret-lambret')).rejects.toThrow();
  });

  it('a readable row the reader does not hold reads read-only', async () => {
    vi.spyOn(StuffApi, 'findByIdentityPath').mockReturnValue([]);
    vi.spyOn(AccessApi, 'canAtPath').mockImplementation(async (_who, action) => action === 'read');
    const read = await CmsApi.read('content', '/cmsb/far/away/mine/shed');
    expect(read.writable).toBe(false);
    expect(read.card).toBeUndefined();
  });

  it('a token without write:content reads its own row read-only', async () => {
    vi.spyOn(StuffApi, 'findByIdentityPath').mockReturnValue([]);
    tokenReaching('/cmsb', ['read']);
    expect((await CmsApi.read('content', '/cmsb/far/away/mine/shed')).writable).toBe(false);
  });

  it('a .ts file is writable for a wizard who holds it, and read-only for anyone else', async () => {
    vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(true);
    const wizard = await CmsApi.read('source', '/lib/fire/Hob.ts');
    expect(wizard.writable).toBe((await AccessApi.sourceWriteRefusal(ACTOR, '/server/src/mud/lib/fire/Hob.ts', 'write')) === null);
    expect(wizard.writable).toBe(true);
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(false);
    expect((await CmsApi.read('source', '/lib/fire/Hob.ts')).writable).toBe(false);
  });

  it('a wiki page is read-only here and opens in the reading card by its ref', async () => {
    vi.spyOn(AccessApi, 'mayRead').mockResolvedValue(true);
    vi.spyOn(WikiApi, 'sourceAt').mockResolvedValue({ body: '# Lambret', rev: 3, ref: 'lambret' });
    const read = await CmsApi.read('document', '/wiki/main/lambret');
    expect(read.writable).toBe(false);
    expect(read.card).toBe('wiki lambret');
  });
});

describe('CardApi.openerFor — the card says which kinds it opens (D4b)', () => {
  it('an illustration opens as its subject; a law in the reading card; another kind has no card', () => {
    expect(CardApi.openerFor('illustration', '/media/x/1', { depicts: '/stuff/agent/species/lambret' })).toBe(
      'illustrate /stuff/agent/species/lambret',
    );
    expect(CardApi.openerFor('law', '/compact/laws/access-act')).toBe('help law.access-act');
    expect(CardApi.openerFor('msh', '/home/wren/scripts/greet')).toBeNull();
  });

  it('answers from its arguments alone: no subject, no button; no path is checked', () => {
    expect(CardApi.openerFor('illustration', '/media/x/1')).toBeNull();
    expect(CardApi.openerFor('law', '/no/such')).toBe('help law.such');
  });

  it('⭐ the constitution opens in the reading card; a realm\'s local law has no button (ruling 15)', () => {
    expect(CardApi.openerFor('law', '/compact/law/constitution')).toBe('help law.constitution');
    expect(CardApi.openerFor('local-law', '/test/law/noise')).toBeNull();
  });
});
