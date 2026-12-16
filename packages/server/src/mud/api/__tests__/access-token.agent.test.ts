/**
 * The agent mark (the MCP build, D4, D5): an act through an access
 * token carries the token's mark on its root, a continuation keeps it, and
 * every write funnel narrows to the token's scopes and extent BEFORE the
 * character's own gates — so an in-game writer reached through a token's
 * `run` is held by the same funnel a CMS write is. The authorship record
 * names the token on a token's act and nothing on a hand's, and its author
 * is the person's identity, never the row every player's body shares.
 *
 * Roots are planted as the backend plants them (`{ acting: { actor, agent
 * } }` + the author tag); Mongo is faked collection-aware.
 */

import '../../../test-bootstrap';
import { spySaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { TemplateApi } from '../template';
import { DocumentApi } from '../document';
import { SourceTreeApi } from '../source-tree';
import { AccessApi } from '../access';
import { CmsApi } from '../cms';
import { DiagnosticApi } from '../diagnostics';
import { ExecutionContextApi } from '../execution-context';
import { ProvenanceApi } from '../provenance';
import { WorldClockApi } from '../worldclock';
import { StuffApi } from '../stuff';
import { Idea } from '../../lib/stuff/Idea';
import { Refusal } from '../../lib/errors';
import { AccessToken, type AgentMark, type TokenScope } from '../../lib/identity/AccessToken';
import type { Stuff } from '../../lib/stuff/Stuff';
import { makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import { Collections, PersistenceManager } from '../../../backend/PersistenceManager';

class FakeAvatar extends Idea {}

let stores: Map<string, Record<string, unknown>[]>;
let nextId = 1;

function col(name: string): Record<string, unknown>[] {
  let a = stores.get(name);
  if (!a) {
    a = [];
    stores.set(name, a);
  }
  return a;
}

const LEAF = '/lib/place/Location';
const ROW = '/test/gallery/mural';
const ROW_ELSEWHERE = '/test/annex/sign';
const ROW_SIBLING = '/test/gallery-two/mural';
/** Every player's body is cloned from this one row. */
const BODY_ROW = '/platform/agent/PrimaryAvatar';
const ALICE = '/platform/agent/Avatar/alice';
const BOB = '/platform/agent/Avatar/bob';

/** A token's mark, as `AccessToken.toMark` builds it. */
function mark(scopes: TokenScope[], extent: string | null = null, name = 'laptop'): AgentMark {
  const now = Date.now();
  return new AccessToken('f'.repeat(64), {
    playerId: 'alice',
    userId: 'u-1',
    name,
    scopes,
    extent,
    issuedAt: now,
    expiresAt: now + 86_400_000,
    lastUsedAt: null,
    revokedAt: null,
  }).toMark();
}

function person(identity: string): Stuff {
  return makeStuffAtPath(() => new FakeAvatar(), BODY_ROW, identity);
}

/** Run `fn` as `actor`, through a token's `agent` mark when given — the root the CMS bridge plants. */
function actingAs<T>(actor: Stuff, agent: AgentMark | null, fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(
    null,
    'test.cms',
    () => {
      ExecutionContextApi.tagActingAuthor(actor);
      return fn();
    },
    { acting: agent === null ? { actor } : { actor, agent } },
  );
}

/** The refusal `fn` threw, or null. */
async function refusalOf(fn: () => Promise<unknown>): Promise<Refusal | null> {
  try {
    await fn();
    return null;
  } catch (e) {
    if (e instanceof Refusal) return e;
    throw e;
  }
}

beforeEach(() => {
  stores = new Map();
  nextId = 1;
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(
    async (c: string, q: Record<string, unknown>) =>
      col(c).filter((d) =>
        Object.entries(q).every(([k, v]) => (typeof v === 'string' ? d[k] === v : true)),
      ) as never,
  );
  vi.spyOn(pm, 'save').mockImplementation(async (c: string, doc: Record<string, unknown>) => {
    const id = (doc._id as string | undefined) ?? String(nextId++);
    col(c).push({ ...doc, _id: id });
    return id;
  });
  spySaveMany(pm);
  WorldClockApi._setNowProviderForTesting(() => 4242);
});

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
  StuffApi.clearAll();
});

describe('the mark on a root (D4)', () => {
  it('is null for a hand, the token mark through a token', async () => {
    const alice = person(ALICE);
    const laptop = mark(['read']);
    expect(await actingAs(alice, null, async () => ExecutionContextApi.getActingAgent())).toBeNull();
    expect(await actingAs(alice, laptop, async () => ExecutionContextApi.getActingAgent())).toBe(laptop);
  });

  it('a continuation begun under a mark still reports it', async () => {
    const alice = person(ALICE);
    const laptop = mark(['read']);
    const claim = await actingAs(alice, laptop, async () => ExecutionContextApi.captureContinuation());
    expect(claim?.agent).toBe(laptop);
    // Later, on a fresh root — a scheduled callback, an engagement's end.
    const later = ExecutionContextApi.runRoot(null, 'test.later', () => ExecutionContextApi.getActingAgent(), {
      acting: { continuation: claim },
    });
    expect(later).toBe(laptop);
    // And through `runAsContinuation`, over another root.
    const over = ExecutionContextApi.runRoot(
      null,
      'test.over',
      () => ExecutionContextApi.runAsContinuation(claim!, () => ExecutionContextApi.getActingAgent()),
      { acting: { boundary: 'test' } },
    );
    expect(over).toBe(laptop);
  });

  it('a system run inside a marked act is not the agent\'s', async () => {
    const alice = person(ALICE);
    const seen = await actingAs(alice, mark(['read']), async () =>
      ExecutionContextApi.runAsSystem('sweep', () => ExecutionContextApi.getActingAgent()),
    );
    expect(seen).toBeNull();
  });
});

describe('AccessApi.agentRefusal (D5)', () => {
  it('passes a hand; refuses a missing scope, then a path outside the extent', async () => {
    const alice = person(ALICE);
    expect(await actingAs(alice, null, async () => AccessApi.agentRefusal('write:source', '/anywhere'))).toBeNull();
    const lot = mark(['read', 'write:content'], '/test/gallery');
    expect(await actingAs(alice, lot, async () => AccessApi.agentRefusal('write:content', ROW))).toBeNull();
    expect((await actingAs(alice, lot, async () => AccessApi.agentRefusal('write:document', ROW)))?.reason).toBe(
      'token-scope-documents',
    );
    const outside = await actingAs(alice, lot, async () => AccessApi.agentRefusal('write:content', ROW_SIBLING));
    expect(outside?.reason).toBe('token-extent-path');
    expect(outside?.facts).toEqual({ extent: '/test/gallery' });
    expect((await actingAs(alice, lot, async () => AccessApi.agentRefusal(null, ROW_ELSEWHERE)))?.reason).toBe(
      'token-extent-path',
    );
  });
});

describe('the write funnels hold a token (D5)', () => {
  it('content: a save, a write and a delete ask write:content and the extent', async () => {
    const alice = person(ALICE);
    const readOnly = mark(['read', 'run']);
    // The in-game writer's door (`write`, `cp`, `mkdir` reach the tree here):
    // a token's `run` does not get around a missing write scope.
    expect(
      (await refusalOf(() => actingAs(alice, readOnly, () => TemplateApi.writeTemplate(ROW, { class: LEAF, data: {} }))))
        ?.reason,
    ).toBe('token-scope-content');
    expect(
      (await refusalOf(() => actingAs(alice, readOnly, () => TemplateApi.saveTemplate(ROW, { class: LEAF, data: {} }))))
        ?.reason,
    ).toBe('token-scope-content');
    const lot = mark(['write:content'], '/test/gallery');
    expect(
      (await refusalOf(() => actingAs(alice, lot, () => TemplateApi.saveTemplate(ROW_ELSEWHERE, { class: LEAF, data: {} }))))
        ?.reason,
    ).toBe('token-extent-path');
    expect(col(Collections.Content)).toHaveLength(0);
    // Inside its extent with its scope, the save lands.
    await actingAs(alice, lot, () => TemplateApi.saveTemplate(ROW, { class: LEAF, data: {} }));
    expect(col(Collections.Content).map((d) => d.path)).toEqual([ROW]);
    // A delete asks the same.
    expect(
      (await refusalOf(() => actingAs(alice, readOnly, () => TemplateApi.deleteSubtree(ROW, false))))?.reason,
    ).toBe('token-scope-content');
  });

  it('documents: the plain save and delete ask write:document', async () => {
    const alice = person(ALICE);
    const contentOnly = mark(['read', 'write:content']);
    expect(
      (await refusalOf(() => actingAs(alice, contentOnly, () => DocumentApi.save('/home/alice/notes', 'note', {}))))
        ?.reason,
    ).toBe('token-scope-documents');
    expect(
      (await refusalOf(() => actingAs(alice, contentOnly, () => DocumentApi.delete('/home/alice/notes'))))?.reason,
    ).toBe('token-scope-documents');
  });

  it('code: a write, mkdir, cp, mv and rm ask write:source — and nothing is written', async () => {
    const alice = person(ALICE);
    const contentOnly = mark(['read', 'write:content']);
    const dir = mkdtempSync(path.join(tmpdir(), 'agent-src-'));
    const file = path.join(dir, 'Nope.ts');
    try {
      expect((await refusalOf(() => actingAs(alice, contentOnly, () => SourceTreeApi.write(file, 'x'))))?.reason).toBe(
        'token-scope-code',
      );
      expect(existsSync(file)).toBe(false);
      for (const op of [
        () => SourceTreeApi.mkdir(path.join(dir, 'sub')),
        () => SourceTreeApi.cp(file, path.join(dir, 'b.ts')),
        () => SourceTreeApi.mv(file, path.join(dir, 'b.ts')),
        () => SourceTreeApi.rm(file),
      ]) {
        expect((await refusalOf(() => actingAs(alice, contentOnly, op)))?.reason).toBe('token-scope-code');
      }
      // A token with an extent: a file under no namespace is outside it.
      const bounded = mark(['write:source'], '/test/gallery');
      expect((await refusalOf(() => actingAs(alice, bounded, () => SourceTreeApi.write(file, 'x'))))?.reason).toBe(
        'token-extent-path',
      );
      // With the scope and no extent, the token adds nothing: the write lands.
      await actingAs(alice, mark(['write:source']), () => SourceTreeApi.write(file, 'ok'));
      expect(readFileSync(file, 'utf8')).toBe('ok');
      // A copy reads its source: one from outside the extent into it is refused.
      const inside = path.join(SourceTreeApi.getSandboxRoot(), 'server', 'src', 'mud', 'test', 'gallery', 'Copied.ts');
      expect((await refusalOf(() => actingAs(alice, bounded, () => SourceTreeApi.cp(file, inside))))?.reason).toBe(
        'token-extent-path',
      );
      expect(existsSync(inside)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('the CMS asks the token first (D5)', () => {
  it('each tree\'s write without its scope is the token\'s refusal', async () => {
    const alice = person(ALICE);
    const readOnly = mark(['read']);
    for (const [backend, reason] of [
      ['content', 'token-scope-content'],
      ['document', 'token-scope-documents'],
      ['source', 'token-scope-code'],
    ] as const) {
      const r = await refusalOf(() => actingAs(alice, readOnly, () => CmsApi.write(backend, '/test/gallery/x', '{}', 'new')));
      expect(r?.reason).toBe(reason);
    }
  });

  it('read, stat, tree and write outside the extent are refused', async () => {
    const alice = person(ALICE);
    const lot = mark(['read', 'write:content'], '/test/gallery');
    for (const op of [
      () => CmsApi.read('content', ROW_SIBLING),
      () => CmsApi.stat('content', ROW_SIBLING),
      () => CmsApi.listTree('content', '/test'),
      () => CmsApi.write('content', ROW_SIBLING, '{}', 'new'),
    ] as Array<() => Promise<unknown>>) {
      expect((await refusalOf(() => actingAs(alice, lot, op)))?.reason).toBe('token-extent-path');
    }
  });

  it('write:source held but no title → the character\'s own refusal', async () => {
    const alice = person(ALICE);
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(true);
    vi.spyOn(AccessApi, 'can').mockResolvedValue(false);
    const err = await actingAs(alice, mark(['read', 'write:source']), () =>
      CmsApi.write('source', '/test/gallery/Nope.ts', 'x', 'new'),
    ).catch((e: unknown) => e);
    expect(err).not.toBeInstanceOf(Refusal);
    expect((err as Error).message).toMatch(/you hold no title over/);
  });

  it('diagnostics are held inside the extent', async () => {
    const alice = person(ALICE);
    vi.spyOn(AccessApi, 'heldExtents').mockResolvedValue(['/test']);
    col(Collections.Diagnostics).push(
      { _id: 'a', source: 'runtime', severity: 'error', channel: 'zone.world', path: ROW, ts: 1, message: 'in' },
      { _id: 'b', source: 'runtime', severity: 'error', channel: 'zone.world', path: ROW_SIBLING, ts: 2, message: 'out' },
    );
    const lot = mark(['read'], '/test/gallery');
    const seen = await actingAs(alice, lot, () => DiagnosticApi.list({}));
    expect(seen.map((d) => d.path)).toEqual([ROW]);
    expect((await refusalOf(() => actingAs(alice, lot, () => DiagnosticApi.list({ pathPrefix: '/test/annex' }))))?.reason)
      .toBe('token-extent-path');
  });
});

describe('the authorship record (D4)', () => {
  it('names the token on a token\'s save and nothing on a hand\'s', async () => {
    const alice = person(ALICE);
    await actingAs(alice, mark(['write:content'], null, 'laptop'), () =>
      TemplateApi.saveTemplate(ROW, { class: LEAF, data: {} }),
    );
    await actingAs(alice, null, () => TemplateApi.saveTemplate(ROW_SIBLING, { class: LEAF, data: {} }));
    const rows = col(Collections.AuthoringEvents);
    const byToken = rows.find((r) => r.path === ROW);
    const byHand = rows.find((r) => r.path === ROW_SIBLING);
    expect(byToken?.agent).toEqual({ token: 'laptop' });
    expect(byHand?.agent).toBeUndefined();
    // One author either way: the hand and the agent are the same person.
    expect(byToken?.author).toBe(ALICE);
    expect(byHand?.author).toBe(ALICE);
  });

  it('keys the author on the person, never the body row every player shares', async () => {
    const alice = person(ALICE);
    const bob = person(BOB);
    await actingAs(alice, null, () => TemplateApi.saveTemplate(ROW, { class: LEAF, data: {} }));
    await actingAs(bob, null, () => TemplateApi.saveTemplate(ROW_SIBLING, { class: LEAF, data: {} }));
    expect(await ProvenanceApi.authorOf(ROW)).toBe(ALICE);
    expect(await ProvenanceApi.authorOf(ROW_SIBLING)).toBe(BOB);
  });
});
