/**
 * ProvenanceLogic — the authorship ledger. Covers the read derivation
 * (`authorOf` = the EARLIEST row; append-only so a later save by another
 * player never changes it) and the **write lockdown**: `recordAuthoring`
 * is gated to the template save chokepoint, so a direct call from anywhere
 * else throws. The write+attribution path (author derived from the
 * execution context) is covered end-to-end in `template.authoring.test.ts`.
 *
 * Rows are seeded DIRECTLY (the reader is ungated); Mongo is faked.
 */

import "../../../../../test-bootstrap";
import { spySaveMany } from '../../../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ProvenanceApi } from '../../../../api/provenance';
import AuthoringEvent from '../../../../lib/standing/AuthoringEvent';
import { WorldClockApi } from '../../../../api/worldclock';
import { StuffApi } from '../../../../api/stuff';
import { PersistenceManager } from '../../../../../backend/PersistenceManager';
import { asSystem, makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { Idea } from '../../../../lib/stuff/Idea';
import { SourceTreeApi } from '../../../../api/source-tree';
import { DiagnosticApi } from '../../../../api/diagnostics';
import { AccountLink } from '../../../../lib/identity/AccountLink';
import { User } from '../../../../lib/identity/User';

let store: Map<string, Record<string, unknown>>;
let idCounter = 0;

/** Seed one authoring row directly (bypassing the gated writer). */
async function seed(path: string, author: string, realAt: number): Promise<void> {
  const ev = new AuthoringEvent();
  ev.path = path;
  ev.author = author;
  ev.at = 1;
  ev.realAt = realAt;
  await ev.save();
}

beforeEach(() => {
  store = new Map();
  idCounter = 0;
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(
    async (_col: string, query: Record<string, unknown>) =>
      [...store.values()].filter((d) =>
        Object.entries(query).every(([k, v]) => d[k] === v)
      ) as never
  );
  vi.spyOn(pm, 'save').mockImplementation(
    async (_col: string, doc: Record<string, unknown>) => {
      const id = (doc._id as string | undefined) ?? `id-${idCounter++}`;
      store.set(id, { ...doc, _id: id });
      return id;
    }
  );
  spySaveMany(pm);
  WorldClockApi._setNowProviderForTesting(() => 4242);
});

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
  StuffApi.clearAll();
});

const PATH = '/world/lounge/painting';

/** The standing ledger asking — the one caller `sharesOf`/`bindingsOf` admit. */
function asStanding<T>(fn: () => Promise<T>): Promise<T> {
  const standing = makeStuffAtPath(() => new Idea(), '/platform/idea/api/standing');
  return ExecutionContextApi.runRoot(standing, 'test', fn, { acting: { system: 'test' } }) as Promise<T>;
}
const ALICE = '/platform/agent/Avatar/alice';
const BOB = '/platform/agent/Avatar/bob';

describe('ProvenanceLogic.authorOf (derivation)', () => {
  it('derives the EARLIEST author — a later save by another player does not change it', async () => {
    await seed(PATH, ALICE, 1000);
    await seed(PATH, BOB, 2000);
    expect(await asSystem(() => ProvenanceApi.eventsFor(PATH))).toHaveLength(2); // append-only
    expect(await ProvenanceApi.authorOf(PATH)).toBe(ALICE);
  });

  it('is order-independent — earliest is by realAt, not insertion order', async () => {
    await seed(PATH, BOB, 2000);
    await seed(PATH, ALICE, 1000); // earlier wall-clock, inserted second
    expect(await ProvenanceApi.authorOf(PATH)).toBe(ALICE);
  });

  it('⭐ a path\'s author is read from the ledger once (db-performance H6)', async () => {
    await seed(PATH, ALICE, 1000);
    const pm = PersistenceManager.get();
    const reads = () => vi.mocked(pm.find).mock.calls.filter(([c]) => c === 'authoring_events').length;
    const before = reads();
    expect(await ProvenanceApi.authorOf(PATH)).toBe(ALICE);
    expect(await ProvenanceApi.authorOf(PATH)).toBe(ALICE);
    expect(await ProvenanceApi.authorOf(PATH)).toBe(ALICE);
    expect(reads() - before).toBe(1);
  });

  it('returns null for an unauthored path', async () => {
    expect(await ProvenanceApi.authorOf('/obj/Engine/thing')).toBeNull();
  });
});

describe('ProvenanceLogic.recordAuthoring (write lockdown)', () => {
  it('refuses a direct call from outside the template save chokepoint', async () => {
    // The test module is not `mud/platform/idea/api/TemplateLogic`, so the FromModule
    // gate denies the write — only the save chokepoint may append provenance.
    let threw = false;
    try {
      await ProvenanceApi.recordAuthoring({ path: PATH });
    } catch {
      threw = true;
    }
    expect(threw).toBe(true);
    // Nothing was written.
    expect(await asSystem(() => ProvenanceApi.eventsFor(PATH))).toHaveLength(0);
  });
});

describe('ProvenanceLogic.sharesOf (authorship from git, standing plan D30)', () => {
  const WREN = '/platform/agent/Avatar/wren';
  const projectionFile = {
    commit: 'abc123',
    rows: {
      [PATH]: [
        { id: 'wren@example.test', lines: 3 },
        { id: 'Wren.Other@example.test', lines: 1 },
        { id: 'p9@saxonberg.local', lines: 1 },
        { id: 'pell@example.test', lines: 2 },
      ],
      '/home/alice/den': [{ id: 'wren@example.test', lines: 9 }],
    },
    bindings: {},
  };
  /** Wren's account has one GitLab link verifying both her addresses; Pell has a link that is not for contribution. */
  function links(): void {
    const wren = Object.assign(new AccountLink(), {
      userId: 'u-wren', provider: 'gitlab', purposes: ['contribution'], emails: ['wren@example.test', 'wren.other@example.test'],
    });
    const pell = Object.assign(new AccountLink(), { userId: 'u-pell', provider: 'google', purposes: ['login'], emails: ['pell@example.test'] });
    vi.spyOn(AccountLink, 'byEmail').mockImplementation(async (email: string) => [wren, pell].filter((l) => l.emails.includes(email)));
    vi.spyOn(User, 'findById').mockImplementation((async (id: string) =>
      id === 'u-wren' ? Object.assign(new User(), { _id: 'u-wren', playerIds: ['wren'], compactPlayerId: 'wren' }) : null) as never);
  }

  it('⭐ a pack row: each identity\'s surviving lines — a linked email as its Compact character, an in-game commit as its player, an unlinked email as git:<email>', async () => {
    vi.spyOn(SourceTreeApi, 'readJsonResource').mockReturnValue(projectionFile as never);
    links();
    await seed(PATH, ALICE, 1000); // the authoring ledger does not override git
    // Each git share carries the commit the projection was read at (a receipt's card names it, W9).
    expect(await asStanding(() => ProvenanceApi.sharesOf(PATH))).toEqual([
      { holder: WREN, weight: 4, commit: 'abc123' },
      { holder: '/platform/agent/Avatar/p9', weight: 1, commit: 'abc123' },
      { holder: 'git:pell@example.test', weight: 2, commit: 'abc123' },
    ]);
  });

  it('a home credits nobody; a path git does not name falls back to its author of record', async () => {
    vi.spyOn(SourceTreeApi, 'readJsonResource').mockReturnValue(projectionFile as never);
    links();
    await seed('/test/place/sign', BOB, 1000);
    expect(await asStanding(() => ProvenanceApi.sharesOf('/home/alice/den'))).toEqual([]);
    // A studio is a home for a group (owner, 2026-12-17): unpublished, it credits nobody either.
    await seed('/studio/players-guild/sign', BOB, 1000);
    expect(await asStanding(() => ProvenanceApi.sharesOf('/studio/players-guild/sign'))).toEqual([]);
    expect(await asStanding(() => ProvenanceApi.sharesOf('/studio'))).toEqual([]);
    expect(await asStanding(() => ProvenanceApi.sharesOf('/test/place/sign'))).toEqual([{ holder: BOB, weight: 1 }]);
  });

  it('⚠ no projection on this box: the authoring ledger alone, and a diagnostic says so', async () => {
    vi.spyOn(SourceTreeApi, 'readJsonResource').mockImplementation(() => {
      throw new Error('ENOENT');
    });
    const said = vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined);
    await seed(PATH, ALICE, 1000);
    expect(await asStanding(() => ProvenanceApi.sharesOf(PATH))).toEqual([{ holder: ALICE, weight: 1 }]);
    await vi.waitFor(() => expect(said).toHaveBeenCalledTimes(1));
    expect(said.mock.calls[0]![0]).toMatchObject({ path: '/platform/idea/catalogue/AuthorshipProjection', severity: 'warning' });
  });

  it('a staged set comes first (a test world\'s)', async () => {
    vi.spyOn(SourceTreeApi, 'readJsonResource').mockReturnValue(projectionFile as never);
    ProvenanceApi.stageSharesForTest(PATH, [{ holder: 'git:juno@example.test', weight: 1 }]);
    expect(await asStanding(() => ProvenanceApi.sharesOf(PATH))).toEqual([{ holder: 'git:juno@example.test', weight: 1 }]);
  });
});
