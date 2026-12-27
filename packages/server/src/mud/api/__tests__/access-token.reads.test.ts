/**
 * ⭐ A token's READ bounds, asked in the read funnels (cms D8, D23): through
 * an access token, a row, a document, a code file and the diagnostics are
 * read only with `read` and inside the token's extent — the doors `cat`,
 * `ls`, `grep` and `errors` read through — and `recall` and `query`, which
 * are not at a path, are refused without `read` and FILTERED with it:
 * nothing outside the extent, and nothing said about what was left out. A
 * hand is refused nothing new; a token with no extent filters nothing.
 *
 * Roots are planted as the backend plants them; Mongo is faked
 * collection-aware.
 */

import '../../../test-bootstrap';
import { spySaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { TemplateApi } from '../template';
import { DocumentApi } from '../document';
import { SourceTreeApi } from '../source-tree';
import { AccessApi } from '../access';
import { DiagnosticApi } from '../diagnostics';
import { RecordApi } from '../record';
import { MqlApi } from '../mql';
import { CompactApi } from '../compact';
import { ExecutionContextApi } from '../execution-context';
import { WorldClockApi } from '../worldclock';
import { StuffApi } from '../stuff';
import { Idea } from '../../lib/stuff/Idea';
import { Refusal } from '../../lib/errors';
import { AccessToken, type AgentMark, type TokenScope } from '../../lib/identity/AccessToken';
import { CommandGiverMixin } from '../../lib/command/CommandGiver';
import { ContainerMixin } from '../../lib/spatial/Container';
import { ContainableMixin } from '../../lib/spatial/Containable';
import type { Stuff } from '../../lib/stuff/Stuff';
import { makeStuff, makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import { ModuleApi } from '../module';
import { Collections, PersistenceManager } from '../../../backend/PersistenceManager';

class Player extends CommandGiverMixin(ContainerMixin(ContainableMixin(Idea))) {
  static _mixinName = 'ReadsPlayer';
  getPlayerId(): string {
    return 'alice';
  }
}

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
const BODY_ROW = '/platform/agent/PrimaryAvatar';

function mark(scopes: TokenScope[], extent: string | null = null): AgentMark {
  const now = Date.now();
  return new AccessToken('f'.repeat(64), {
    playerId: 'alice',
    userId: 'u-1',
    name: 'laptop',
    scopes,
    extent,
    issuedAt: now,
    expiresAt: now + 86_400_000,
    lastUsedAt: null,
    revokedAt: null,
  }).toMark();
}

function person(identity = '/test/gallery/alice'): Player {
  return makeStuffAtPath(() => new Player(), BODY_ROW, identity);
}

function actingAs<T>(actor: Stuff, agent: AgentMark | null, fn: () => Promise<T>, caller: Stuff | null = null): Promise<T> {
  return ExecutionContextApi.runRoot(
    caller,
    'test.read',
    () => {
      ExecutionContextApi.tagActingAuthor(actor);
      return fn();
    },
    { acting: agent === null ? { actor } : { actor, agent } },
  );
}

async function refusalOf(fn: () => Promise<unknown>): Promise<string | null> {
  try {
    await fn();
    return null;
  } catch (e) {
    if (e instanceof Refusal) return e.reason;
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
  col(Collections.Content).push(
    { _id: 'r1', path: ROW, class: LEAF, data: {} },
    { _id: 'r2', path: ROW_ELSEWHERE, class: LEAF, data: {} },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
  StuffApi.clearAll();
});

/**
 * ⭐ The shell's `cat` as the caller — the row doors admit only their
 * callers (cms /finalize), and the token's gate is what is asked here.
 */
function cat(): Stuff {
  class CatCaller extends Idea {}
  ModuleApi._stampForTest(CatCaller, '/platform/idea/cmd/shell/CatController');
  return makeStuff(() => new CatCaller());
}

describe('content rows — the door `cat`, `ls`, `grep` and `cp` read through', () => {
  it('⭐ is not a public read: a script outside the shell\'s readers is refused (cms /finalize)', async () => {
    const alice = person();
    await expect(actingAs(alice, null, async () => TemplateApi.row(ROW_ELSEWHERE))).rejects.toThrow(/denied TemplateApi\.row/);
    await expect(actingAs(alice, null, async () => TemplateApi.rowsUnder('/test'))).rejects.toThrow(
      /denied TemplateApi\.rowsUnder/,
    );
  });

  it('a hand reads any row; a token without `read` cannot; with it, only inside its extent', async () => {
    const alice = person();
    expect((await actingAs(alice, null, () => TemplateApi.row(ROW_ELSEWHERE), cat()))?.path).toBe(ROW_ELSEWHERE);
    expect(await refusalOf(() => actingAs(alice, mark(['run']), () => TemplateApi.row(ROW), cat()))).toBe('token-scope-read');
    const glass = mark(['read', 'run'], '/test/gallery');
    expect((await actingAs(alice, glass, () => TemplateApi.row(ROW), cat()))?.path).toBe(ROW);
    expect(await refusalOf(() => actingAs(alice, glass, () => TemplateApi.row(ROW_ELSEWHERE), cat()))).toBe('token-extent-path');
  });

  it('a listing is the same door: refused above or outside the extent, read inside it', async () => {
    const alice = person();
    const glass = mark(['read', 'run'], '/test/gallery');
    expect(await refusalOf(() => actingAs(alice, glass, () => TemplateApi.rowsUnder('/test'), cat()))).toBe('token-extent-path');
    expect(await refusalOf(() => actingAs(alice, mark(['run']), () => TemplateApi.rowsUnder('/test/gallery'), cat()))).toBe(
      'token-scope-read',
    );
    await expect(actingAs(alice, glass, () => TemplateApi.rowsUnder('/test/gallery'), cat())).resolves.toBeInstanceOf(Array);
  });
});

describe('documents — the door `cat` and `ls` read a document through', () => {
  it('without `read`, refused; outside the extent, refused; a hand is refused nothing new', async () => {
    const alice = person();
    vi.spyOn(AccessApi, 'mayRead').mockResolvedValue(true);
    col(Collections.Documents).push({ _id: 'd1', path: '/test/annex/note', kind: 'msh', data: { source: 'x' } });
    expect((await actingAs(alice, null, () => DocumentApi.read('/test/annex/note')))?.getPath()).toBe('/test/annex/note');
    expect(await refusalOf(() => actingAs(alice, mark(['run']), () => DocumentApi.read('/test/annex/note')))).toBe(
      'token-scope-read',
    );
    const glass = mark(['read', 'run'], '/test/gallery');
    expect(await refusalOf(() => actingAs(alice, glass, () => DocumentApi.read('/test/annex/note')))).toBe(
      'token-extent-path',
    );
    expect(await refusalOf(() => actingAs(alice, glass, () => DocumentApi.list('/test/annex')))).toBe('token-extent-path');
  });
});

describe('code — the door `cat -s` and `ls -s` read a file through', () => {
  it('without `read`, refused; a file under no namespace is outside every extent; no extent reads it', async () => {
    const alice = person();
    const dir = mkdtempSync(path.join(tmpdir(), 'reads-src-'));
    const file = path.join(dir, 'Note.ts');
    writeFileSync(file, 'one');
    try {
      expect(await actingAs(alice, null, () => SourceTreeApi.read(file))).toBe('one');
      expect(await refusalOf(() => actingAs(alice, mark(['run']), () => SourceTreeApi.read(file)))).toBe('token-scope-read');
      expect(await refusalOf(() => actingAs(alice, mark(['read'], '/test/gallery'), () => SourceTreeApi.read(file)))).toBe(
        'token-extent-path',
      );
      expect(await refusalOf(() => actingAs(alice, mark(['read'], '/test/gallery'), () => SourceTreeApi.list(dir)))).toBe(
        'token-extent-path',
      );
      expect(await actingAs(alice, mark(['read']), () => SourceTreeApi.read(file))).toBe('one');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('`errors` — the diagnostics and the console ring', () => {
  it('without `read`, the listing and the ring are refused', async () => {
    const alice = person();
    vi.spyOn(CompactApi, 'holdsOffice').mockResolvedValue(true);
    expect(await refusalOf(() => actingAs(alice, mark(['run']), () => DiagnosticApi.list({})))).toBe('token-scope-read');
    expect(await refusalOf(() => actingAs(alice, mark(['run']), () => DiagnosticApi.rawTail({})))).toBe('token-scope-read');
  });

  it('the ring is at no path: an extent-held token reads none of it, one with no extent reads it', async () => {
    const alice = person();
    vi.spyOn(CompactApi, 'holdsOffice').mockResolvedValue(true);
    expect(await actingAs(alice, mark(['read'], '/test/gallery'), () => DiagnosticApi.rawTail({}))).toEqual([]);
    expect(await actingAs(alice, mark(['read']), () => DiagnosticApi.rawTail({}))).not.toBeNull();
  });
});

describe('`recall` — not at a path, so filtered', () => {
  beforeEach(() => {
    col(Collections.PlayerFrames).push({ _id: 'f1', owner: 'alice', seq: 1, topic: 'say', body: 'the anvil rings', at: 1 });
    col(Collections.ForumEntries).push(
      { _id: 'p1', subject: '/test/gallery/notes', title: 'anvil inside', body: 'anvil', parent: null },
      { _id: 'p2', subject: '/test/annex/notes', title: 'anvil outside', body: 'anvil', parent: null },
    );
    for (const path of ['/test/gallery/notes', '/test/annex/notes']) {
      col(Collections.Documents).push({ _id: `d-${path}`, path, kind: 'subject', data: { title: 'notes', surfaces: {} } });
    }
    vi.spyOn(AccessApi, 'mayRead').mockResolvedValue(true);
  });

  it('without `read`, refused: "this token cannot read."', async () => {
    expect(await refusalOf(() => actingAs(person(), mark(['run']), () => RecordApi.recall('frames', 'anvil')))).toBe(
      'token-scope-read',
    );
  });

  it('⚠ a frame records no place, so an extent-held token recalls no frame; one with no extent recalls it', async () => {
    const alice = person();
    expect(await actingAs(alice, mark(['read', 'run'], '/test/gallery'), () => RecordApi.recall('frames', 'anvil'))).toEqual([]);
    expect(await actingAs(alice, mark(['read', 'run']), () => RecordApi.recall('frames', 'anvil'))).toHaveLength(1);
    expect(await actingAs(alice, null, () => RecordApi.recall('frames', 'anvil'))).toHaveLength(1);
  });

  it('a post outside the extent is absent; inside, present', async () => {
    const alice = person();
    const hits = await actingAs(alice, mark(['read', 'run'], '/test/gallery'), () => RecordApi.recall('forums', 'anvil'));
    expect(hits.map((h) => h.title)).toEqual(['anvil inside']);
    const all = await actingAs(alice, mark(['read', 'run']), () => RecordApi.recall('forums', 'anvil'));
    expect(all.map((h) => h.title).sort()).toEqual(['anvil inside', 'anvil outside']);
  });
});

describe('`query` — what the resolve answers stands within the extent', () => {
  it('a thing outside the extent is absent; inside, present; an extent-less token sees all', async () => {
    const alice = person('/test/gallery/alice');
    const resolve = (): Promise<string[]> =>
      Promise.resolve(MqlApi.resolveMany('me', { commandGiver: alice as never, scope: '' }).stuff.map((s) => s.stuffId));
    expect(await actingAs(alice, mark(['read', 'run'], '/test/gallery'), resolve)).toEqual([alice.stuffId]);
    expect(await actingAs(alice, mark(['read', 'run'], '/test/annex'), resolve)).toEqual([]);
    expect(await actingAs(alice, mark(['read', 'run']), resolve)).toEqual([alice.stuffId]);
    expect(await actingAs(alice, null, resolve)).toEqual([alice.stuffId]);
  });
});
