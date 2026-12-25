/**
 * Votes — one substrate for every vote (court-plan D29; § W1; D8, D10, G2,
 * G6). *Poll* is the player's word: the `poll` verb reads and words these.
 *
 *   - the host asks (the show subject's pen — the logic's gate, D10, paths D8); two
 *     to six answers; a quoted phrase is one answer;
 *   - one vote per account across two characters of one account; a changed
 *     vote replaces it; a guest is refused; nothing read out names a voter;
 *   - `end`: only who asked it; the totals are recorded and the ballots
 *     kept, sealed in the vote's mode; a jury's poll is the court's;
 *   - ⭐ privacy-holes W6 (D9): each secrecy mode is stored honestly — the
 *     STORED rows, open and closed (a property test), the changeable slip
 *     and its re-key, the final vote's roll and urn (a second ballot
 *     refused, the urn's order independent of the cast order, racing urn
 *     writes both landing), the public vote's voter kept;
 *   - ⭐ an open advisory jury's tallies never leave `VoteLogic` through
 *     `list`, `one` or `totalsOf` (a property test);
 *   - ⭐ a secret vote never names a voter — not through `list`, `one`,
 *     `onAir`, `totalsOf` or any refusal (a property test);
 *   - ⭐ two racing first votes of one account resolve to one ballot (the
 *     unique index's duplicate key, handled — never a silent catch).
 *
 * W4 — on the overlay (D11, G5): `onAir` gives a host its own ordinary
 * polls, and the juries only when that host is in the jury pool — an open
 * jury's tally null there too (the property test); the logic tells its
 * host locally (`republishShow`) on ask, vote and end, and tells nothing for
 * a jury's poll (the court re-publishes for those).
 *
 * ⚠ Paths are synthetic (`/test/**`): a kernel test must not name shipped
 * content (`lint:test-content`).
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fc from 'fast-check';
import { Idea } from '../../lib/stuff/Idea';
import { StuffApi } from '../stuff';
import { ExecutionContextApi } from '../execution-context';
import { PlayerApi } from '../player';
import { MixinApi } from '../mixin';
import { CompactApi } from '../compact';
import { VoteApi, type PollRow, type PollTotals, type VoteWhere } from '../vote';
import { AccessApi } from '../access';
import { DocumentApi } from '../document';
import { installKeptFake, type KeptFake } from '../../lib/document/__tests__/kept-fake';
import { Refusal } from '../../lib/errors';
import { PersistenceManager } from '../../../backend/PersistenceManager';
import { withSaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { Document } from '../../lib/persistence/Document';
import { makeStuff, makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import { CourtLogic } from '../../platform/idea/api/CourtLogic';
import { VoteLogic } from '../../platform/idea/api/VoteLogic';
import { ProxyApi } from '../proxy';
import { Stuff } from '../../lib/stuff/Stuff';
import type { User } from '../../lib/identity/User';
import ReasonCatalogue from '../../platform/idea/catalogue/ReasonCatalogue';
import { Mml } from '../mml';
import { PersistApi } from '../persist';
import { readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';

/** A player's body, as much of one as a poll reads: its account and its character. */
class Voter extends Idea {
  public account: string | null = 'dee';
  public character = '1';
  public guest = false;
  public getUser(): User | undefined {
    if (this.account === null) return undefined;
    return { _id: this.guest ? `anon:${this.account}` : this.account, anonymous: this.guest } as unknown as User;
  }
  public getIsGuest(): boolean {
    return this.guest;
  }
  public getPlayerId(): string {
    return `${this.account ?? 'nobody'}-${this.character}`;
  }
  /** A broadcasting host re-publishing its show (court P17 — the poll tells its host). */
  public republishShow(): void {
    republished.push(this.getPlayerId());
  }
  /** The stream is the person's Rodney's (broadcast W7): this fake is both. */
  public getHostedApps(): Stuff[] {
    return [this];
  }
  public getHostedApp(is: (a: Stuff) => boolean): Stuff | null {
    return is(this) ? this : null;
  }
}

/** Every host that re-published its show, in order. */
let republished: string[] = [];

/* ─── an in-memory record with the query shapes the logic uses, and the unique ballot index ─── */

type Doc = Record<string, unknown> & { _id?: string };
let store: Map<string, Doc[]>;
let ids = 0;
let duplicateKeys = 0;

function col(name: string): Doc[] {
  let arr = store.get(name);
  if (!arr) {
    arr = [];
    store.set(name, arr);
  }
  return arr;
}

function matches(doc: Doc, query: Record<string, unknown>): boolean {
  return Object.entries(query).every(([k, v]) => {
    if (v === null) return doc[k] === null || doc[k] === undefined;
    if (v && typeof v === 'object' && '$type' in v) return typeof doc[k] === (v as { $type: string }).$type;
    return doc[k] === v;
  });
}

/** A tick, so two calls in flight interleave at every await as two requests would. */
const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

function installStore(): void {
  store = new Map();
  ids = 0;
  duplicateKeys = 0;
  const save = vi.fn(async (collection: string, doc: Doc) => {
    await tick();
    const arr = col(collection);
    // ⭐ The two partial unique indexes, as Mongo keeps them: a second
    // INSERT of one `(vote, voter)` or one `(vote, slip)` is a duplicate key.
    const clashes = (d: Doc, field: 'voter' | 'slip'): boolean => typeof doc[field] === 'string' && d[field] === doc[field];
    if (collection === 'ballots' && !doc._id && arr.some((d) => d.vote === doc.vote && (clashes(d, 'voter') || clashes(d, 'slip')))) {
      duplicateKeys += 1;
      throw Object.assign(new Error('E11000 duplicate key error collection: ballots'), { code: 11000 });
    }
    const id = doc._id ?? String(++ids);
    const idx = arr.findIndex((d) => d._id === id);
    if (idx >= 0) arr[idx] = { ...doc, _id: id };
    else arr.push({ ...doc, _id: id });
    return id;
  });
  const find = vi.fn(
    async (collection: string, query: Record<string, unknown>, options?: { sort?: Record<string, 1 | -1>; limit?: number }) => {
      await tick();
      let rows = col(collection).filter((d) => matches(d, query));
      const sort = options?.sort;
      if (sort) {
        const [[key, dir]] = Object.entries(sort) as [[string, 1 | -1]];
        rows = rows.slice().sort((a, b) => (Number(a[key]) - Number(b[key])) * dir);
      }
      if (options?.limit !== undefined) rows = rows.slice(0, options.limit);
      return rows.map((r) => ({ ...r }));
    },
  );
  const deleteMany = vi.fn(async (collection: string, filter: Record<string, unknown>) => {
    const arr = col(collection);
    const keep = arr.filter((d) => !matches(d, filter));
    store.set(collection, keep);
    return arr.length - keep.length;
  });
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(
    withSaveMany({ save, find, deleteMany, findById: vi.fn(), delete: vi.fn(), isConnected: () => true }) as unknown as PersistenceManager,
  );
  Document.setMarshallerResolver(() => undefined, async () => undefined);
}

/* ─── the world ─── */

let host: Voter;
let otherHost: Voter;
let dee: Voter;
let deeAlt: Voter;
let cal: Voter;
let bea: Voter;
let guest: Voter;
let hosts: Set<Stuff>;

function voter(path: string, account: string | null, character = '1'): Voter {
  const v = makeStuffAtPath(() => new Voter(), path);
  v.account = account;
  v.character = character;
  return v;
}

function as<T>(actor: Stuff, fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(actor, 'test', fn, { acting: { actor } });
}

/** Call as the court's own logic does — the only caller `askFor`, `endFor` and `totalsOf` admit. */
function asCourt<T>(fn: () => Promise<T>): Promise<T> {
  const court = makeStuff(() => new CourtLogic());
  return ExecutionContextApi.runRoot(court, 'test', fn, { acting: { system: 'test' } });
}

const ballots = (): Doc[] => col('ballots');

/** The kept votes (paths D8) — each one's path beside its document's data, oldest first. */
let kept: KeptFake;
const polls = (): Doc[] =>
  [...kept.docs]
    .filter(([, d]) => d.kind === 'vote')
    .map(([path, d]) => ({ path, ...d.data }) as Doc)
    .sort((a, b) => Number(a.openedAt) - Number(b.openedAt));

/** Where the court's clerk asks case `n`'s jury: under the case (paths D8). */
const juryAt = (n: number): VoteWhere => ({ under: `/test/court/cases/${n}`, as: { leaf: 'jury' } });
const CASE_7 = juryAt(7);

/** A case number no other jury in this test has used (a jury is asked once under its case). */
let nextCase = 100;
const freshJury = (): VoteWhere => juryAt(++nextCase);

/**
 * The words a poll is typed by (paths D8): a show poll's own number, or a
 * jury's — poll 1 under its case, named `cases/<n>`.
 */
const typed = (p: number | string): [string, string | undefined] =>
  typeof p === 'number' ? [String(p), undefined] : ['1', p.split('/').slice(-3, -1).join('/')];
const voteOn = (p: number | string, answer: string) => VoteApi.vote(typed(p)[0], answer, typed(p)[1]);
const oneOf = (p: number | string) => VoteApi.one(typed(p)[0], typed(p)[1]);
const endOf = (p: number | string) => VoteApi.end(typed(p)[0], typed(p)[1]);
/** A poll's path — a show poll found by its number among the kept votes, a jury's as asked. */
const pathOf = (p: number | string): string =>
  typeof p === 'string' ? p : String(polls().find((v) => v.n === p && v.owned === false)?.path ?? `(no poll ${p})`);
/** The number a poll reads by — a jury's is 1, under its case. */
const numOf = (p: number | string): number => (typeof p === 'number' ? p : 1);

beforeEach(() => {
  installStore();
  kept = installKeptFake();
  // A secret, changeable ballot's slip is a keyed digest under SESSION_SECRET (D9).
  vi.stubEnv('SESSION_SECRET', 'vote-test-secret');
  PersistApi._resetEncryptionKeyForTest();
  host = voter('/test/agent/founder', 'founder');
  otherHost = voter('/test/agent/other-host', 'other');
  dee = voter('/test/agent/dee', 'dee');
  deeAlt = voter('/test/agent/dee-alt', 'dee', '2');
  cal = voter('/test/agent/cal', 'cal');
  bea = voter('/test/agent/bea', 'bea');
  guest = voter('/test/agent/guest', 'visitor');
  guest.guest = true;
  hosts = new Set([host, otherHost]);
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation(((s: unknown) => s instanceof Voter) as never);
  // ⭐ paths D8: the poll act asks the show's pen — the hosts hold it.
  vi.spyOn(AccessApi, 'canAtPath').mockImplementation(async (s) => hosts.has(s as Voter));
  // The jury pool: the host's body, found by its playerId (onAir asks it).
  vi.spyOn(CompactApi, 'inJuryPool').mockImplementation(async (s) => s === host);
  vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation(((pid: string) =>
    [host, otherHost].find((v) => v.getPlayerId() === pid)) as never);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  PersistApi._resetEncryptionKeyForTest();
  StuffApi.clearAll();
});

/** A secret, changeable ballot's slip while its vote is open, as the logic keys it. */
/** Run `fn` from the vote logic's own frame — the one caller `keyedDigest` admits (D101). */
const asVoteLogic = <T>(fn: () => T): T => ExecutionContextApi.run(null, makeStuff(() => new VoteLogic()), 'test', undefined, fn);
const slipOf = (n: number | string, account: string): string =>
  asVoteLogic(() => PersistApi.keyedDigest('ballot', `${pathOf(n)}:account:${account}`));

async function askHarbor(by: Stuff = host): Promise<number> {
  const asked = await as(by, () => VoteApi.ask('What should we build next week?', 'harbor mill bridge'));
  if (asked instanceof Refusal) throw new Error(`asked refused: ${asked.reason}`);
  return asked.poll;
}

const reasonOf = (r: unknown): string | null => (r instanceof Refusal ? r.reason : null);

describe('poll ask — the host asks (D10, G2)', () => {
  it('⭐ the host opens an ordinary poll: numbered answers, no tallies recorded yet', async () => {
    const asked = await as(host, () => VoteApi.ask('What should we build next week?', 'harbor mill bridge'));
    expect(asked).toEqual({ poll: 1, owner: 'the show', question: 'What should we build next week?', choices: '1 harbor · 2 mill · 3 bridge' });
    expect(polls()[0]).toMatchObject({
      n: 1,
      owned: false,
      open: true,
      tallyWhileOpen: true,
      secrecy: 'secret-changeable',
      opener: host.getIdentityPath(),
      host: host.getPlayerId(),
      closedAt: null,
      totals: null,
    });
    expect(polls()[0]).not.toHaveProperty('salt');
  });

  it('a quoted phrase is one answer', async () => {
    const asked = await as(host, () => VoteApi.ask('Best?', '"new mill" bridge'));
    expect(asked).toMatchObject({ choices: '1 new mill · 2 bridge' });
  });

  it('numbers climb from the top row', async () => {
    expect(await askHarbor()).toBe(1);
    expect(await askHarbor()).toBe(2);
  });

  it('anyone who hosts nothing is refused; so are a seventh answer and a single one', async () => {
    expect(reasonOf(await as(bea, () => VoteApi.ask('Best snack?', 'chips dip')))).toBe('poll-not-host');
    expect(reasonOf(await as(host, () => VoteApi.ask('Best snack?', 'a b c d e f g')))).toBe('poll-too-many-answers');
    expect(reasonOf(await as(host, () => VoteApi.ask('Best snack?', 'chips')))).toBe('poll-needs-two-answers');
    expect(reasonOf(await as(host, () => VoteApi.ask('Best snack?', '')))).toBe('poll-needs-two-answers');
    expect(polls()).toHaveLength(0);
  });

  it('⭐ a muted host is refused before anything is written — the question and answers are text others read (D19)', async () => {
    const asked: Array<{ text: string | null; node: string }> = [];
    vi.spyOn(MixinApi, 'isCitizen').mockImplementation(((s: unknown) => s === host) as never);
    (host as unknown as { expressionRefusal: (e: { text: string | null; node: { toString(): string } }) => Refusal | null }).expressionRefusal = (e) => {
      asked.push({ text: e.text, node: String(e.node) });
      return new Refusal('moderation-muted', {});
    };
    expect(reasonOf(await as(host, () => VoteApi.ask('Best snack?', 'chips dip')))).toBe('moderation-muted');
    expect(polls()).toHaveLength(0);
    // Asked of every word the asker typed, at the realm (a poll lands at no place).
    expect(asked).toHaveLength(1);
    expect(asked[0]!.text).toBe('Best snack?\nchips\ndip');
  });
});

describe('poll vote — one vote per account (D8)', () => {
  it('⭐ two characters of one account cast one ballot; the second replaces the first', async () => {
    const n = await askHarbor();
    expect(await as(dee, () => voteOn(n, '1'))).toMatchObject({ poll: n });
    expect(await as(deeAlt, () => voteOn(n, '3'))).toMatchObject({ poll: n });
    expect(ballots()).toHaveLength(1);
    // ⭐ D9: the row stores the account's slip, never the account.
    expect(ballots()[0]).toMatchObject({ vote: pathOf(n), slip: slipOf(n, 'dee'), answer: 3 });
    expect(ballots()[0]).not.toHaveProperty('voter');
    const row = (await as(cal, () => oneOf(n))) as PollRow;
    expect(row.tally).toBe('harbor 0 · mill 0 · bridge 1');
  });

  it('a changed vote moves the live tally', async () => {
    const n = await askHarbor();
    await as(dee, () => voteOn(n, '1'));
    await as(cal, () => voteOn(n, '1'));
    await as(dee, () => voteOn(n, '2'));
    const [row] = await as(bea, () => VoteApi.list());
    expect(row).toMatchObject({ poll: n, state: 'open', tally: 'harbor 1 · mill 1 · bridge 0', numbered: '1 harbor 1 · 2 mill 1 · 3 bridge 0' });
  });

  it('one account votes once on each vote — the ballot is keyed by (vote, slip), a different slip on each vote', async () => {
    const a = await askHarbor();
    const b = await askHarbor();
    await as(dee, () => voteOn(a, '1'));
    await as(dee, () => voteOn(b, '1'));
    expect(ballots().map((d) => [d.vote, d.slip])).toEqual([
      [pathOf(a), slipOf(a, 'dee')],
      [pathOf(b), slipOf(b, 'dee')],
    ]);
    expect(slipOf(a, 'dee')).not.toBe(slipOf(b, 'dee'));
  });

  it('a guest is refused; so are a missing answer, a missing poll and a closed one', async () => {
    const n = await askHarbor();
    expect(reasonOf(await as(guest, () => voteOn(n, '1')))).toBe('poll-needs-account');
    expect(await as(dee, () => voteOn(n, '9'))).toMatchObject({ reason: 'poll-no-such-answer', facts: { poll: n, answer: '9' } });
    expect(await as(dee, () => VoteApi.vote('12', '1'))).toMatchObject({ reason: 'poll-no-such-poll', facts: { poll: '12' } });
    await as(host, () => endOf(n));
    expect(await as(dee, () => voteOn(n, '2'))).toMatchObject({ reason: 'poll-closed', facts: { poll: n } });
    expect(ballots()).toHaveLength(0);
  });

  it('⭐ two racing first votes of one account resolve to ONE ballot — in the vote\'s turn, the second replaces the first', async () => {
    const n = await askHarbor();
    const [a, b] = await Promise.all([
      as(dee, () => voteOn(n, '1')),
      as(deeAlt, () => voteOn(n, '2')),
    ]);
    expect(a).toMatchObject({ poll: n });
    expect(b).toMatchObject({ poll: n });
    // Serialized in this process: the index is never asked to refuse one.
    expect(duplicateKeys).toBe(0);
    expect(ballots()).toHaveLength(1);
    expect(ballots()[0]).toMatchObject({ answer: 2 });
  });

  it('⭐ a duplicate key (another process\'s first vote) is handled, not swallowed: the write is retried as the update', async () => {
    const n = await askHarbor();
    // Another process's ballot for the account lands between this one's read
    // and its insert: the index refuses the insert with a duplicate key.
    const pm = PersistenceManager.get() as unknown as { saveMany: (...a: unknown[]) => Promise<number> };
    const write = vi.spyOn(pm, 'saveMany').mockImplementationOnce(async () => {
      ballots().push({ _id: 'other', vote: pathOf(n), slip: slipOf(n, 'dee'), answer: 3 });
      throw Object.assign(new Error('E11000 duplicate key error collection: ballots'), { code: 11000 });
    });
    expect(await as(dee, () => voteOn(n, '1'))).toMatchObject({ poll: n });
    expect(write).toHaveBeenCalledTimes(2);
    expect(ballots()).toHaveLength(1);
    expect(ballots()[0]).toMatchObject({ slip: slipOf(n, 'dee'), answer: 1 });
  });

  it('⭐ any other error from the write is thrown, sanitized — its class and code, never the driver\'s message (it names the voter)', async () => {
    const n = await askHarbor();
    const pm = PersistenceManager.get() as unknown as { saveMany: (...a: unknown[]) => Promise<number> };
    const leaky = (code: number): Error =>
      Object.assign(new Error('E11000 duplicate key error dup key: { voter: "account:dee" }'), { code, name: 'MongoBulkWriteError' });
    vi.spyOn(pm, 'saveMany').mockRejectedValueOnce(leaky(8));
    const first = await as(dee, () => voteOn(n, '1')).catch((e: unknown) => e as Error);
    expect(first).toBeInstanceOf(Error);
    expect((first as Error).message).toBe('VoteLogic: the ballot write failed (MongoBulkWriteError, code 8)');
    // A duplicate key whose retry fails too: the second failure, sanitized.
    vi.spyOn(pm, 'saveMany').mockRejectedValueOnce(leaky(11000)).mockRejectedValueOnce(leaky(11000));
    const second = await as(dee, () => voteOn(n, '1')).catch((e: unknown) => e as Error);
    expect((second as Error).message).toBe('VoteLogic: the ballot write failed (MongoBulkWriteError, code 11000)');
    for (const e of [first, second]) expect(JSON.stringify({ m: (e as Error).message, s: (e as Error).stack })).not.toContain('account:dee');
  });

  it('⭐ a vote racing the close: counted and reported voted, or refused with nothing written — never both', async () => {
    const n = await askHarbor();
    const [voted, totals] = await Promise.all([
      as(dee, () => voteOn(n, '1')),
      as(host, () => endOf(n)),
    ]);
    expect(voted).toMatchObject({ poll: n });
    expect((totals as PollTotals).counts).toEqual([1, 0, 0]);
    // After the close: refused, and nothing written (dee's ballot is kept, sealed).
    expect(reasonOf(await as(cal, () => voteOn(n, '2')))).toBe('poll-closed');
    expect(ballots()).toHaveLength(1);
    expect(ballots()[0]).toMatchObject({ answer: 1 });
    expect(polls()[0]).toMatchObject({ totals: [1, 0, 0] });
  });
});

describe('poll end — who asked it; only totals are recorded (D8)', () => {
  it('⭐ the totals are written to the poll and the ballots kept, sealed; `poll <#>` reads them closed', async () => {
    const n = await askHarbor();
    await as(dee, () => voteOn(n, '1'));
    await as(cal, () => voteOn(n, '2'));
    await as(bea, () => voteOn(n, '1'));
    const totals = (await as(host, () => endOf(n))) as PollTotals;
    expect(totals).toEqual({ poll: n, owner: 'the show', answers: ['harbor', 'mill', 'bridge'], counts: [2, 1, 0], words: 'harbor 2 · mill 1 · bridge 0' });
    expect(polls()[0]).toMatchObject({ totals: [2, 1, 0] });
    expect(polls()[0]!.closedAt).not.toBeNull();
    // Kept shuffled (D92): the order says nothing of who voted first.
    expect(ballots().map((b) => b.answer).sort()).toEqual([1, 1, 2]);
    expect(await as(bea, () => oneOf(n))).toMatchObject({ state: 'closed', tally: 'harbor 2 · mill 1 · bridge 0' });
    expect(await as(bea, () => VoteApi.list())).toEqual([]);
  });

  it('someone else, a second end and a missing poll are refused', async () => {
    const n = await askHarbor();
    expect(await as(otherHost, () => endOf(n))).toMatchObject({ reason: 'poll-not-yours', facts: { poll: n } });
    await as(host, () => endOf(n));
    expect(reasonOf(await as(host, () => endOf(n)))).toBe('poll-closed');
    expect(reasonOf(await as(host, () => VoteApi.end('x')))).toBe('poll-no-such-poll');
  });

  it("a jury's poll is the court's: refused to everyone, the host included", async () => {
    const n = await asCourt(() => VoteApi.askFor('Case 7 — uphold, lift, or vary?', ['uphold', 'lift', 'vary'], CASE_7));
    expect(await as(host, () => endOf(n))).toMatchObject({ reason: 'poll-the-courts', facts: { poll: 1, case: 7 } });
  });
});

describe("the clerk's advisory jury", () => {
  it('only the court asks, ends and reads one', async () => {
    await expect(async () => as(host, () => VoteApi.askFor('q', ['uphold', 'lift', 'vary'], CASE_7))).rejects.toThrow('denied');
    const n = await asCourt(() => VoteApi.askFor('q', ['uphold', 'lift', 'vary'], CASE_7));
    await expect(async () => as(host, () => VoteApi.totalsOf(n))).rejects.toThrow('denied');
    await expect(async () => as(host, () => VoteApi.endFor(n))).rejects.toThrow('denied');
  });

  it('⭐ the jury closes with its totals recorded; any account votes in it meanwhile', async () => {
    const n = await asCourt(() => VoteApi.askFor('Case 7 — uphold, lift, or vary?', ['uphold', 'lift', 'vary'], CASE_7));
    expect(polls()[0]).toMatchObject({ path: '/test/court/cases/7/jury', parent: '/test/court/cases/7', n: 1, owned: true, tallyWhileOpen: false, secrecy: 'secret-changeable', opener: null, host: null });
    await as(dee, () => voteOn(n, '2'));
    await as(cal, () => voteOn(n, '2'));
    await as(bea, () => voteOn(n, '1'));
    expect(await asCourt(() => VoteApi.totalsOf(n))).toBeNull();
    const totals = await asCourt(() => VoteApi.endFor(n));
    expect(totals).toMatchObject({ counts: [1, 2, 0], words: 'uphold 1 · lift 2 · vary 0' });
    expect(await asCourt(() => VoteApi.totalsOf(n))).toEqual(totals);
    expect(await asCourt(() => VoteApi.endFor(n))).toEqual(totals);
    expect(ballots()).toHaveLength(3);
    expect(await as(bea, () => oneOf(n))).toMatchObject({ state: 'closed', tally: 'uphold 1 · lift 2 · vary 0' });
  });

  it('⭐ two closes in one moment: the second returns the first\'s totals and touches nothing', async () => {
    const n = await asCourt(() => VoteApi.askFor('Case 7 — uphold, lift, or vary?', ['uphold', 'lift', 'vary'], CASE_7));
    await as(dee, () => voteOn(n, '2'));
    await as(cal, () => voteOn(n, '1'));
    const files = vi.mocked(DocumentApi.fileKept);
    files.mockClear();
    const [a, b] = await Promise.all([asCourt(() => VoteApi.endFor(n)), asCourt(() => VoteApi.endFor(n))]);
    expect(a.counts).toEqual([1, 1, 0]);
    expect(b).toEqual(a);
    // One close's writes — the stamp and the totals — and nothing from the second.
    expect(files.mock.calls.filter(([kind]) => kind === 'vote')).toHaveLength(2);
    expect(polls()[0]).toMatchObject({ totals: [1, 1, 0] });
  });

  it('⭐⭐ property: an OPEN jury poll’s tallies never leave VoteLogic — not through list, one, totalsOf or onAir', async () => {
    const accounts = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'];
    const voters = accounts.map((acct) => voter(`/test/agent/v-${acct}`, acct));
    await fc.assert(
      fc.asyncProperty(fc.array(fc.tuple(fc.integer({ min: 0, max: 5 }), fc.integer({ min: 1, max: 3 })), { maxLength: 12 }), async (votes) => {
        const n = await asCourt(() => VoteApi.askFor('Case 7 — uphold, lift, or vary?', ['uphold', 'lift', 'vary'], freshJury()));
        for (const [who, answer] of votes) await as(voters[who]!, () => voteOn(n, String(answer)));
        const reads: unknown[] = [
          ...(await as(bea, () => VoteApi.list())).filter((r) => r.jury && r.in === typed(n)[1]),
          await as(bea, () => oneOf(n)),
          await as(host, () => oneOf(n)),
          await asCourt(() => VoteApi.totalsOf(n)),
        ];
        // ⭐ W4: the overlay of the host in the jury pool shows it — hidden too.
        const aired = (await VoteApi.onAir(host.getPlayerId())).filter((p) => p.jury);
        expect(aired).toEqual([{ poll: 1, question: 'Case 7 — uphold, lift, or vary?', jury: true, tally: null }]);
        expect(reads[0]).toMatchObject({ poll: 1, jury: true, state: 'open', tally: null, numbered: null });
        expect(reads[1]).toMatchObject({ tally: null, numbered: null });
        expect(reads[3]).toBeNull();
        // Nothing read carries a count: the only digits are the poll's and the case's own numbers and the answers' order.
        for (const r of reads.slice(0, 3)) {
          expect(Object.keys(r as object).sort()).toEqual(['case', 'choices', 'in', 'jury', 'numbered', 'owner', 'poll', 'question', 'state', 'tally']);
          expect((r as PollRow).choices).toBe('1 uphold · 2 lift · 3 vary');
        }
        await asCourt(() => VoteApi.endFor(n));
      }),
      { numRuns: 25 },
    );
  });
});

describe('⭐ a secret vote never names a voter (D29)', () => {
  it('⭐⭐ property: no read and no refusal carries an account key or an account id — list, one, onAir, totalsOf, every refusal', async () => {
    // Account ids nothing else in a read could contain by accident.
    const accounts = ['zq-acct-1', 'zq-acct-2', 'zq-acct-3', 'zq-acct-4'];
    const voters = accounts.map((acct) => voter(`/test/agent/s-${acct}`, acct));
    const named = (out: unknown): string[] => {
      const text = JSON.stringify(out instanceof Refusal ? { reason: out.reason, facts: out.facts } : out) ?? '';
      return ['account:', ...accounts].filter((needle) => text.includes(needle));
    };
    // A positive control: the check does find a voter when one is there.
    expect(named({ voter: 'account:zq-acct-1' })).toEqual(['account:', 'zq-acct-1']);
    expect(named(new Refusal('poll-closed', { who: 'zq-acct-2' }))).toEqual(['zq-acct-2']);
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.tuple(fc.integer({ min: 0, max: 3 }), fc.integer({ min: 0, max: 4 }), fc.boolean()), { maxLength: 10 }),
        async (acts) => {
          const show = await askHarbor();
          const jury = await asCourt(() => VoteApi.askFor('Case 7 — uphold, lift, or vary?', ['uphold', 'lift', 'vary'], freshJury()));
          const outs: unknown[] = [];
          // Votes, some of them refused (answer 0 and 4 are no answer).
          for (const [who, answer, onJury] of acts) {
            outs.push(await as(voters[who]!, () => voteOn(onJury ? jury : show, String(answer))));
          }
          outs.push(await as(voters[0]!, () => VoteApi.vote('999', '1')));
          outs.push(await as(guest, () => voteOn(show, '1')));
          outs.push(await as(voters[1]!, () => endOf(show)));
          outs.push(await as(voters[1]!, () => endOf(jury)));
          outs.push(await as(voters[2]!, () => VoteApi.ask('Best?', 'a b')));
          outs.push(await as(voters[3]!, () => VoteApi.list()));
          outs.push(await as(voters[3]!, () => oneOf(show)));
          outs.push(await as(voters[3]!, () => oneOf(jury)));
          outs.push(await VoteApi.onAir(host.getPlayerId()));
          outs.push(await asCourt(() => VoteApi.totalsOf(jury)));
          // Closed: the totals, the closed reads, and the refusals of a closed vote.
          outs.push(await as(host, () => endOf(show)));
          outs.push(await asCourt(() => VoteApi.endFor(jury)));
          outs.push(await asCourt(() => VoteApi.totalsOf(jury)));
          outs.push(await as(voters[0]!, () => oneOf(show)));
          outs.push(await as(voters[0]!, () => voteOn(show, '1')));
          outs.push(await as(host, () => endOf(show)));
          for (const out of outs) expect(named(out)).toEqual([]);
          // ⭐ D9: and the store names nobody either, open or closed.
          expect(named(ballots())).toEqual([]);
        },
      ),
      { numRuns: 25 },
    );
    // 25 runs take ~4.4 s alone — under the default 5 s, but not with the
    // box loaded by a full suite (it timed out there and its leftover polls
    // failed the next test). A property's budget is its runs, not the clock.
  }, 30_000);
});

describe('⭐⭐ paths D8 — a vote is kept under what asked it; a ballot is never a document', () => {
  it('numbers per parent: the show\'s polls 1, 2; two juries are each poll 1 under their own case', async () => {
    const a = await askHarbor();
    const b = await askHarbor();
    const j7 = await asCourt(() => VoteApi.askFor('Case 7 — uphold, lift, or vary?', ['uphold', 'lift', 'vary'], juryAt(7)));
    const j8 = await asCourt(() => VoteApi.askFor('Case 8 — uphold, lift, or vary?', ['uphold', 'lift', 'vary'], juryAt(8)));
    expect([a, b]).toEqual([1, 2]);
    expect(polls().map((v) => [v.n, v.parent])).toEqual([
      [1, polls()[0]!.parent],
      [2, polls()[0]!.parent],
      [1, '/test/court/cases/7'],
      [1, '/test/court/cases/8'],
    ]);
    expect([j7, j8]).toEqual(['/test/court/cases/7/jury', '/test/court/cases/8/jury']);
    // `--in` names the parent; the number is its own.
    expect(await as(dee, () => VoteApi.vote('1', '2', 'cases/8'))).toMatchObject({ poll: 1, owner: 'case 8 at the court', answer: 'lift' });
    expect(reasonOf(await as(dee, () => VoteApi.vote('1', '2', 'nowhere')))).toBe('poll-no-such-parent');
    expect(reasonOf(await as(dee, () => VoteApi.vote('1', '2', 'cases')))).toBe('poll-no-such-parent');
  });

  it('⭐ no path under a vote leads to a ballot: the only document there is the vote — question, answers, totals', async () => {
    const n = await askHarbor();
    const j = await asCourt(() => VoteApi.askFor('Case 7 — uphold, lift, or vary?', ['uphold', 'lift', 'vary'], juryAt(7)));
    for (const [who, answer] of [[dee, '1'], [cal, '2'], [bea, '3']] as const) {
      await as(who, () => voteOn(n, answer));
      await as(who, () => voteOn(j, answer));
    }
    await as(host, () => endOf(n));
    for (const path of [pathOf(n), j]) {
      const under = [...kept.docs.keys()].filter((p) => p === path || p.startsWith(`${path}/`));
      expect(under).toEqual([path]);
      const doc = kept.docs.get(path)!;
      expect(doc.kind).toBe('vote');
      const text = JSON.stringify(doc.data);
      for (const needle of ['voter', 'slip', 'ballot', 'account:', 'urn']) expect(text).not.toContain(needle);
    }
    // The ballots are the `ballots` collection's, keyed by the vote's path.
    expect(new Set(ballots().map((b) => b.vote))).toEqual(new Set([pathOf(n), j]));
  });
});

describe('poll / poll <#> — the reads (G6)', () => {
  it('lists open polls lowest first; an unknown number is refused', async () => {
    const a = await askHarbor();
    const j = await asCourt(() => VoteApi.askFor('Case 7 — uphold, lift, or vary?', ['uphold', 'lift', 'vary'], CASE_7));
    const rows = await as(bea, () => VoteApi.list());
    expect(rows.map((r) => r.poll)).toEqual([a, numOf(j)]);
    expect(rows.map((r) => r.owner)).toEqual(['the show', 'case 7 at the court']);
    expect(rows[1]).toMatchObject({ jury: true, case: 7, tally: null });
    expect(await as(bea, () => VoteApi.one('12'))).toMatchObject({ reason: 'poll-no-such-poll', facts: { poll: '12' } });
  });
});

describe('W4 — on the overlay (D11, G5)', () => {
  it("⭐ onAir: a host's own polls on their own overlay only; the jury's only on a host in the jury pool", async () => {
    const mine = await askHarbor(host);
    const theirs = await askHarbor(otherHost);
    const j = await asCourt(() => VoteApi.askFor('Case 7 — uphold, lift, or vary?', ['uphold', 'lift', 'vary'], CASE_7));
    await as(dee, () => voteOn(mine, '1'));
    await as(dee, () => voteOn(j, '2'));
    expect(await VoteApi.onAir(host.getPlayerId())).toEqual([
      { poll: mine, question: 'What should we build next week?', jury: false, tally: 'harbor 1 · mill 0 · bridge 0' },
      { poll: numOf(j), question: 'Case 7 — uphold, lift, or vary?', jury: true, tally: null },
    ]);
    // A second host: their own poll only — neither the founder's nor the jury's.
    expect((await VoteApi.onAir(otherHost.getPlayerId())).map((p) => p.poll)).toEqual([theirs]);
    // Nobody resident: no jury, nothing of anyone else's.
    expect(await VoteApi.onAir('nobody-here')).toEqual([]);
    await as(host, () => endOf(mine));
    expect((await VoteApi.onAir(host.getPlayerId())).map((p) => p.poll)).toEqual([numOf(j)]);
  });

  it('⭐ P17: told locally — ask, vote and end re-publish ONLY the host\'s show; a jury\'s poll tells nothing of its own (the court does)', async () => {
    republished = [];
    vi.spyOn(MixinApi, 'isBroadcastHost').mockImplementation(((s: unknown) => hosts.has(s as Voter)) as never);
    vi.spyOn(MixinApi, 'isAetherHost').mockImplementation(((s: unknown) => hosts.has(s as Voter)) as never);
    const n = await askHarbor(host);
    await as(dee, () => voteOn(n, '1'));
    await as(host, () => endOf(n));
    const j = await asCourt(() => VoteApi.askFor('Case 7 — uphold, lift, or vary?', ['uphold', 'lift', 'vary'], CASE_7));
    await as(dee, () => voteOn(j, '1'));
    await asCourt(() => VoteApi.endFor(j));
    // A refused act tells nothing.
    await as(bea, () => VoteApi.ask('Best snack?', 'chips dip'));
    const pid = host.getPlayerId();
    expect(republished).toEqual([pid, pid, pid]);
  });
});

/** ⭐ A shipped reason row, worded as the game words it — so a test asserts the transcript's words. */
function wordRow(code: string, facts: Readonly<Record<string, unknown>>): string {
  // A reason sits in its subsystem's folder (row-folders W3): find the shipped row by its word.
  const dir = fileURLToPath(new URL('../../../../../content/platform/content/reasons/', import.meta.url));
  const rel = (readdirSync(dir, { recursive: true }) as string[]).find((r) => r === `${code}.yaml` || r.endsWith(`/${code}.yaml`));
  if (!rel) throw new Error(`no shipped reason '${code}'`);
  const file = `${dir}${rel}`;
  const data = parseYaml(readFileSync(file, 'utf8')) as Record<string, unknown>;
  return Mml.flatten(makeStuff(() => new ReasonCatalogue()).parse(data, `/platform/reasons/${rel.slice(0, -5)}`).say(facts).toString());
}

describe("the rows say the requirements' transcript", () => {
  const q = 'What should we build next week?';
  const jq = 'Case 7 — uphold, lift, or vary?';
  it.each([
    ['poll-asked', { poll: 4, question: q, choices: '1 harbor · 2 mill · 3 bridge' }, 'Poll 4 is open: What should we build next week? — 1 harbor · 2 mill · 3 bridge.'],
    // ⭐ paths W7: each line names whose poll it is, and its number there.
    ['poll-list-line', { owner: 'case 1 at the court', poll: 1, question: jq }, 'Case 1 at the court — poll 1 (advisory jury): tallies hidden until close'],
    ['poll-list-line', { owner: 'the show', poll: 1, question: q, tally: 'harbor 3 · mill 5 · bridge 1' }, 'The show — poll 1: "What should we build next week?" harbor 3 · mill 5 · bridge 1'],
    ['poll-one', { poll: 4, question: q, state: 'open', tally: 'harbor 4 · mill 2 · bridge 1', numbered: '1 harbor 4 · 2 mill 2 · 3 bridge 1' }, 'Poll 4 — What should we build next week?   open\n  1 harbor 4 · 2 mill 2 · 3 bridge 1'],
    ['poll-one', { poll: 4, question: q, state: 'closed', tally: 'harbor 4 · mill 2 · bridge 1', numbered: '1 harbor 4 · 2 mill 2 · 3 bridge 1' }, 'Poll 4 — What should we build next week?   closed\n  harbor 4 · mill 2 · bridge 1'],
    ['poll-one', { poll: 3, question: jq, state: 'open' }, 'Poll 3 — Case 7 — uphold, lift, or vary?   open (advisory jury · tallies hidden until close)'],
    ['poll-voted', { poll: 1, owner: 'the show', answer: 'mill' }, 'You voted for "mill" in the show\'s poll 1.'],
    ['poll-no-such-parent', { word: 'nowhere' }, 'There is no poll kept under nowhere.'],
    ['poll-parent-ambiguous', { word: '1', paths: '/a/cases/1, /b/cases/1' }, '1 names more than one place polls are kept: /a/cases/1, /b/cases/1. Give the path.'],
    ['poll-asked-under-show', {}, 'A poll is asked under the show. Ask it without --in.'],
    ['poll-ended', { poll: 4, tally: 'harbor 4 · mill 2 · bridge 1' }, 'Poll 4 is closed: harbor 4 · mill 2 · bridge 1.'],
    ['poll-not-host', {}, 'Only the host of a show asks a poll.'],
    ['poll-too-many-answers', {}, 'A poll takes at most six answers.'],
    ['poll-needs-two-answers', {}, 'A poll needs at least two answers.'],
    ['poll-no-such-answer', { poll: 4, answer: '9' }, 'Poll 4 has no answer 9.'],
    ['poll-needs-account', {}, 'A poll needs an account — sign in to vote.'],
    ['poll-not-yours', { poll: 4 }, "Poll 4 isn't yours to end."],
    ['poll-the-courts', { poll: 3, case: 7 }, "Poll 3 is the court's; it ends when case 7 is decided."],
    ['poll-no-such-poll', { poll: '12' }, 'There is no poll 12.'],
    ['poll-closed', { poll: 3 }, 'Poll 3 is closed.'],
    ['poll-none-open', {}, 'No polls are open.'],
  ])('%s', (code, facts, line) => {
    expect(wordRow(code, facts)).toBe(line);
  });
});

/* ─── privacy-holes W6 — each secrecy mode stored honestly (D9) ─── */

describe('⭐⭐ W6 — each secrecy mode is stored honestly (D9)', () => {
  const ANSWERS = ['harbor', 'mill', 'bridge'];
  /** A poll staged under the show — its number there (its path is the kept vote's). */
  const askIn = async (secrecy: 'public' | 'secret-final' | 'secret-changeable'): Promise<number> =>
    Number((await as(host, () => VoteApi.askForTest('What should we build next week?', ANSWERS, secrecy))).split('/').pop());
  const stored = (n: number): Promise<Record<string, unknown>[]> => as(host, () => VoteApi.storedBallotsForTest(pathOf(n)));
  const rollOf = (rows: Record<string, unknown>[]): Record<string, unknown>[] => rows.filter((r) => typeof r.voter === 'string' && r.answer === undefined);
  const urnOf = (rows: Record<string, unknown>[]): number[] => {
    const urns = rows.filter((r) => Array.isArray(r.urn));
    expect(urns).toHaveLength(1);
    return urns[0]!.urn as number[];
  };

  it('⭐⭐ property: the STORED rows of every mode, open and closed — no secret row names a voter beside an answer; rows total to the totals', async () => {
    const accounts = ['zq-w6-1', 'zq-w6-2', 'zq-w6-3', 'zq-w6-4'];
    const voters = accounts.map((acct) => voter(`/test/agent/w6-${acct}`, acct));
    const named = (out: unknown): string[] => ['account:', ...accounts].filter((needle) => (JSON.stringify(out) ?? '').includes(needle));
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('public' as const, 'secret-final' as const, 'secret-changeable' as const),
        fc.array(fc.tuple(fc.integer({ min: 0, max: 3 }), fc.integer({ min: 1, max: 3 })), { maxLength: 10 }),
        async (secrecy, acts) => {
          const n = await askIn(secrecy);
          const expected = new Map<number, number>();
          for (const [who, answer] of acts) {
            const out = await as(voters[who]!, () => voteOn(n, String(answer)));
            if (secrecy === 'secret-final' && expected.has(who)) {
              expect(reasonOf(out)).toBe('poll-final');
              continue;
            }
            expect(out).toMatchObject({ poll: n });
            expected.set(who, answer);
          }
          const totals = ANSWERS.map((_, i) => [...expected.values()].filter((a) => a === i + 1).length);
          const open = await stored(n);
          // ⭐ The count first — an empty store passes any "names nobody" check.
          if (secrecy === 'secret-final') {
            expect(rollOf(open)).toHaveLength(expected.size);
            expect(open).toHaveLength(expected.size + 1);
            for (const r of open) expect(typeof r.voter === 'string' && (r.answer !== undefined || r.urn !== undefined)).toBe(false);
            expect([...urnOf(open)].sort()).toEqual([...expected.values()].sort());
          } else {
            expect(open).toHaveLength(expected.size);
          }
          if (secrecy === 'secret-changeable') {
            expect(named(open)).toEqual([]);
            for (const r of open) expect(Object.keys(r).filter((k) => ['voter', 'slip', 'answer', 'urn', 'rev'].includes(k)).sort()).toEqual(['answer', 'slip']);
          }
          if (secrecy === 'public') {
            // ⭐ The positive control: the check sees a voter where the mode keeps one.
            expect(named(open).length > 0).toBe(expected.size > 0);
            for (const r of open) expect(typeof r.voter === 'string' && typeof r.answer === 'number').toBe(true);
          }

          const ended = (await as(host, () => endOf(n))) as PollTotals;
          expect(ended.counts).toEqual(totals);
          const closed = await stored(n);
          if (secrecy === 'public') {
            expect(closed).toEqual(open);
          } else {
            // A closed secret vote names nobody, by any key.
            expect(named(closed)).toEqual([]);
            for (const r of closed) expect(r).not.toHaveProperty('voter');
          }
          if (secrecy === 'secret-final') {
            expect(closed).toHaveLength(1);
            expect([...urnOf(closed)].sort()).toEqual([...urnOf(open)].sort());
          }
          if (secrecy === 'secret-changeable') {
            expect(closed).toHaveLength(open.length);
            const keyed = new Set([...expected.keys()].map((who) => slipOf(n, accounts[who]!)));
            for (const r of closed) expect(keyed.has(r.slip as string)).toBe(false);
          }
          // Rows total to the totals, in every mode.
          const answers = secrecy === 'secret-final' ? urnOf(closed) : closed.map((r) => r.answer as number);
          expect(ANSWERS.map((_, i) => answers.filter((a) => a === i + 1).length)).toEqual(totals);
        },
      ),
      { numRuns: 30 },
    );
  });

  it('⭐ secret, changeable: voting again replaces the slip row; at close each answer is re-inserted with no slip under a fresh id (D92)', async () => {
    const n = await askIn('secret-changeable');
    await as(dee, () => voteOn(n, '1'));
    await as(cal, () => voteOn(n, '2'));
    await as(deeAlt, () => voteOn(n, '3'));
    const open = await stored(n);
    expect(open.map((r) => [r.slip, r.answer])).toEqual([
      [slipOf(n, 'dee'), 3],
      [slipOf(n, 'cal'), 2],
    ]);
    // ⭐ A secret row carries no time: when it was written is when somebody voted.
    for (const r of open) {
      expect(r).not.toHaveProperty('createdAt');
      expect(r).not.toHaveProperty('updatedAt');
    }
    await as(host, () => endOf(n));
    const closed = await stored(n);
    expect(closed.map((r) => r.answer).sort()).toEqual([2, 3]);
    for (const r of closed) {
      expect(Object.keys(r).sort()).toEqual(['_id', 'answer', 'vote']);
      expect(open.map((o) => o._id)).not.toContain(r._id);
    }
  });

  it('⭐ secret, final: neither the roll nor the urn carries a time (D92)', async () => {
    const n = await askIn('secret-final');
    await as(dee, () => voteOn(n, '1'));
    for (const r of await stored(n)) {
      expect(r).not.toHaveProperty('createdAt');
      expect(r).not.toHaveProperty('updatedAt');
    }
  });

  it('a public ballot keeps its time — nothing about it is hidden', async () => {
    const n = await askIn('public');
    await as(dee, () => voteOn(n, '1'));
    expect((await stored(n))[0]).toHaveProperty('createdAt');
  });

  it('⭐ secret, changeable: after close the id order is independent of the cast order (statistical, D92)', async () => {
    const voters = ['o1', 'o2', 'o3'].map((acct) => voter(`/test/agent/ord-${acct}`, acct));
    const RUNS = 150;
    // Where the FIRST ballot cast (answer 1) lands in id order, over many runs.
    const firstAt = [0, 0, 0];
    for (let run = 0; run < RUNS; run++) {
      const n = await askIn('secret-changeable');
      for (const [i, v] of voters.entries()) await as(v, () => voteOn(n, String(i + 1)));
      await as(host, () => endOf(n));
      const byId = (await stored(n)).sort((a, b) => Number(a._id) - Number(b._id)).map((r) => r.answer);
      expect([...byId].sort()).toEqual([1, 2, 3]);
      firstAt[byId.indexOf(1)]! += 1;
    }
    // Uniform: 50 each, σ ≈ 5.8; a band of ±30 is ~5σ.
    for (const count of firstAt) expect(count).toBeGreaterThan(20);
    for (const count of firstAt) expect(count).toBeLessThan(80);
  }, 60_000);

  it('⭐ secret, final: a second ballot from the account is refused (`poll-final`) and changes nothing; the roll goes at close, the urn stays', async () => {
    const n = await askIn('secret-final');
    expect(await as(dee, () => voteOn(n, '1'))).toMatchObject({ poll: n });
    expect(await as(deeAlt, () => voteOn(n, '2'))).toMatchObject({ reason: 'poll-final', facts: { poll: n } });
    expect(await as(cal, () => voteOn(n, '3'))).toMatchObject({ poll: n });
    const open = await stored(n);
    expect(rollOf(open).map((r) => r.voter).sort()).toEqual(['account:cal', 'account:dee']);
    expect([...urnOf(open)].sort()).toEqual([1, 3]);
    expect(open.find((r) => Array.isArray(r.urn))).toMatchObject({ rev: 2 });
    expect(open.find((r) => Array.isArray(r.urn))).not.toHaveProperty('voter');
    expect(((await as(host, () => endOf(n))) as PollTotals).counts).toEqual([1, 0, 1]);
    const closed = await stored(n);
    expect(rollOf(closed)).toEqual([]);
    expect([...urnOf(closed)].sort()).toEqual([1, 3]);
    expect(wordRow('poll-final', { poll: n })).toBe('Your ballot on this vote is already cast, and a secret, final ballot cannot be changed.');
  });

  it('⭐ secret, final: the urn’s order is independent of the cast order (statistical, over many runs)', async () => {
    const voters = ['u1', 'u2', 'u3'].map((acct) => voter(`/test/agent/urn-${acct}`, acct));
    const RUNS = 150;
    // Where the FIRST ballot cast (answer 1) lands, over many runs.
    const firstAt = [0, 0, 0];
    for (let run = 0; run < RUNS; run++) {
      const n = await askIn('secret-final');
      for (const [i, v] of voters.entries()) await as(v, () => voteOn(n, String(i + 1)));
      const urn = urnOf(await stored(n));
      expect([...urn].sort()).toEqual([1, 2, 3]);
      firstAt[urn.indexOf(1)]! += 1;
    }
    // Uniform: 50 each, σ ≈ 5.8; a band of ±30 is ~5σ.
    for (const count of firstAt) expect(count).toBeGreaterThan(20);
    for (const count of firstAt) expect(count).toBeLessThan(80);
  }, 60_000);

  it('⭐ secret, final: two processes racing the urn both land — the loser re-reads and retries over the new revision', async () => {
    const n = await askIn('secret-final');
    const pm = PersistenceManager.get() as unknown as { saveMany: (c: string, w: Array<{ where?: unknown }>) => Promise<number> };
    const real = pm.saveMany.bind(pm);
    let raced = false;
    const write = vi.spyOn(pm, 'saveMany').mockImplementation(async (c, writes) => {
      if (!raced && writes[0]?.where !== undefined) {
        raced = true;
        // Another process drops its ballot in first: the urn moves on a revision.
        const urn = ballots().find((b) => Array.isArray(b.urn))!;
        urn.urn = [...(urn.urn as number[]), 2];
        urn.rev = (urn.rev as number) + 1;
      }
      return real(c, writes);
    });
    expect(await as(dee, () => voteOn(n, '3'))).toMatchObject({ poll: n });
    expect(raced).toBe(true);
    // Two urn writes: the first matched nothing, the retry landed.
    expect(write.mock.calls.filter(([, w]) => w[0]?.where !== undefined)).toHaveLength(2);
    const urn = ballots().find((b) => Array.isArray(b.urn))!;
    expect([...(urn.urn as number[])].sort()).toEqual([2, 3]);
    expect(urn.rev).toBe(2);
  });

  it('⭐ public: the voter is stored beside the answer, voting again replaces it, and the rows are kept at close', async () => {
    const n = await askIn('public');
    await as(dee, () => voteOn(n, '1'));
    await as(deeAlt, () => voteOn(n, '2'));
    await as(cal, () => voteOn(n, '3'));
    const open = await stored(n);
    expect(open.map((r) => [r.voter, r.answer])).toEqual([
      ['account:dee', 2],
      ['account:cal', 3],
    ]);
    for (const r of open) expect(r).not.toHaveProperty('slip');
    await as(host, () => endOf(n));
    expect(await stored(n)).toEqual(open);
  });

  it('⭐ an old-shape ballot (voter and answer together, before the modes) is re-keyed to its slip once, at the vote\'s first cast — and any left at close', async () => {
    const n = await askHarbor();
    ballots().push({ _id: 'old-1', vote: pathOf(n), voter: 'account:cal', answer: 2 });
    await as(dee, () => voteOn(n, '1'));
    expect(ballots().map((b) => [b.voter, b.slip, b.answer])).toEqual([
      [undefined, slipOf(n, 'cal'), 2],
      [undefined, slipOf(n, 'dee'), 1],
    ]);
    // Cal voting again now replaces the re-keyed row — one ballot, not two.
    await as(cal, () => voteOn(n, '3'));
    expect(ballots()).toHaveLength(2);
    // Once: a later cast does not look again.
    ballots().push({ _id: 'old-2', vote: pathOf(n), voter: 'account:bea', answer: 1 });
    await as(dee, () => voteOn(n, '2'));
    expect(ballots().find((b) => b._id === 'old-2')).toMatchObject({ voter: 'account:bea' });
    // The close re-keys what is left before it seals: nobody is named after it.
    expect(((await as(host, () => endOf(n))) as PollTotals).counts).toEqual([1, 1, 1]);
    expect(ballots()).toHaveLength(3);
    for (const b of ballots()) expect(b).not.toHaveProperty('voter');
  });

  it('⭐ keyedDigest is the vote logic\'s alone — anyone else computing a slip is refused (D101)', () => {
    expect(() => PersistApi.keyedDigest('ballot', '1:account:dee')).toThrow(/denied PersistApi\.keyedDigest/);
    const court = makeStuff(() => new CourtLogic());
    expect(() => ExecutionContextApi.run(null, court, 'test', undefined, () => PersistApi.keyedDigest('ballot', '1:account:dee'))).toThrow(
      /denied PersistApi\.keyedDigest/,
    );
    expect(() => ExecutionContextApi.run(null, dee, 'test', undefined, () => PersistApi.keyedDigest('ballot', '1:account:dee'))).toThrow(
      /denied PersistApi\.keyedDigest/,
    );
  });

  it('askForTest refuses what is not a mode; keyedDigest throws, naming no key material, when SESSION_SECRET is not set', async () => {
    await expect(as(host, () => VoteApi.askForTest('q', ANSWERS, 'secretish' as never))).rejects.toThrow('is not a secrecy mode');
    const a = asVoteLogic(() => PersistApi.keyedDigest('ballot', '1:account:dee'));
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(asVoteLogic(() => PersistApi.keyedDigest('ballot', '1:account:dee'))).toBe(a);
    expect(asVoteLogic(() => PersistApi.keyedDigest('other', '1:account:dee'))).not.toBe(a);
    vi.stubEnv('SESSION_SECRET', '');
    PersistApi._resetEncryptionKeyForTest();
    let thrown: unknown = null;
    try {
      asVoteLogic(() => PersistApi.keyedDigest('ballot', '1:account:dee'));
    } catch (err) {
      thrown = err;
    }
    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as Error).message).toBe('PersistApi: SESSION_SECRET is not set — cannot make a keyed digest.');
    expect((thrown as Error).message).not.toContain('vote-test-secret');
    // A changeable vote cast without it fails loudly — never a ballot stored unkeyed.
    const n = await askHarbor();
    await expect(as(dee, () => voteOn(n, '1'))).rejects.toThrow('SESSION_SECRET is not set');
    expect(ballots()).toHaveLength(0);
  });
});

describe('⭐ a poll embed (forums, owner after W8/W9) — read and vote by the substrate’s own checks', () => {
  /** The logic, past its gate (the gate is the Api's: the stamp and the `poll` component). */
  const embedAs = (actor: Stuff, path: string) =>
    as(actor, () => (ProxyApi.unwrap(makeStuff(() => new VoteLogic())) as unknown as VoteLogic).embed(path));

  it('a reader with an account votes in an open poll; a guest and everyone after the end read the tally only', async () => {
    vi.spyOn(AccessApi, 'mayRead').mockResolvedValue(true);
    const n = await askHarbor();
    await as(dee, () => voteOn(n, '2'));
    const path = pathOf(n);
    const forDee = await embedAs(dee, path);
    expect(forDee).toMatchObject({ parent: '/compact/executive/show', answers: ['harbor', 'mill', 'bridge'], votable: true });
    expect(forDee?.row.tally).toBe('harbor 0 · mill 1 · bridge 0');
    expect((await embedAs(guest, path))?.votable).toBe(false);
    await as(host, () => endOf(n));
    expect((await embedAs(dee, path))?.votable).toBe(false);
  });

  it('⭐ one answer — null — for a poll the reader may not read and for no poll at all', async () => {
    const n = await askHarbor();
    vi.spyOn(AccessApi, 'mayRead').mockResolvedValue(false);
    expect(await embedAs(dee, pathOf(n))).toBeNull();
    vi.spyOn(AccessApi, 'mayRead').mockResolvedValue(true);
    expect(await embedAs(dee, '/compact/executive/show/polls/999')).toBeNull();
  });
});
