/**
 * Votes — one substrate for every vote (court-plan D29; § W1; D8, D10, G2,
 * G6). *Poll* is the player's word: the `poll` verb reads and words these.
 *
 *   - the host asks (`StreamApi.programGate` — the logic's gate, D10); two
 *     to six answers; a quoted phrase is one answer;
 *   - one vote per account across two characters of one account; a changed
 *     vote replaces it; a guest is refused; the ballot stores the account
 *     (`account:<userId>`, D29) and nothing read out names it;
 *   - `end`: only who asked it; the totals are recorded and the ballots
 *     deleted; a jury's poll is the court's;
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
import { StreamApi } from '../stream';
import { CompactApi } from '../compact';
import { VoteApi, type PollRow, type PollTotals } from '../vote';
import { Refusal } from '../../lib/errors';
import { PersistenceManager } from '../../../backend/PersistenceManager';
import { withSaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { Document } from '../../lib/persistence/Document';
import { makeStuff, makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import { CourtLogic } from '../../platform/idea/api/CourtLogic';
import { Stuff } from '../../lib/stuff/Stuff';
import type { User } from '../../lib/identity/User';
import ReasonCatalogue from '../../platform/idea/catalogue/ReasonCatalogue';
import { Mml } from '../mml';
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
  return Object.entries(query).every(([k, v]) => (v === null ? doc[k] === null || doc[k] === undefined : doc[k] === v));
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
    // ⭐ The unique `(vote, voter)` index, as Mongo keeps it: a second
    // INSERT of one pair is a duplicate key.
    if (collection === 'ballots' && !doc._id && arr.some((d) => d.vote === doc.vote && d.voter === doc.voter)) {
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
const polls = (): Doc[] => col('votes');

/** The about key the court's clerk asks case 7's jury with. */
const CASE_7 = 'court:case:7';

beforeEach(() => {
  installStore();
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
  vi.spyOn(StreamApi, 'programGate').mockImplementation(async (s) => (hosts.has(s as Voter) ? 'ok' : 'no-program'));
  // The jury pool: the host's body, found by its playerId (onAir asks it).
  vi.spyOn(CompactApi, 'inJuryPool').mockImplementation(async (s) => s === host);
  vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation(((pid: string) =>
    [host, otherHost].find((v) => v.getPlayerId() === pid)) as never);
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

async function askHarbor(by: Stuff = host): Promise<number> {
  const asked = await as(by, () => VoteApi.ask('What should we build next week?', 'harbor mill bridge'));
  if (asked instanceof Refusal) throw new Error(`asked refused: ${asked.reason}`);
  return asked.poll;
}

const reasonOf = (r: unknown): string | null => (r instanceof Refusal ? r.reason : null);

describe('poll ask — the host asks (D10, G2)', () => {
  it('⭐ the host opens an ordinary poll: numbered answers, no tallies recorded yet', async () => {
    const asked = await as(host, () => VoteApi.ask('What should we build next week?', 'harbor mill bridge'));
    expect(asked).toEqual({ poll: 1, question: 'What should we build next week?', choices: '1 harbor · 2 mill · 3 bridge' });
    expect(polls()[0]).toMatchObject({
      n: 1,
      about: null,
      tallyWhileOpen: true,
      secret: true,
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
    expect(await as(dee, () => VoteApi.vote(String(n), '1'))).toEqual({ poll: n });
    expect(await as(deeAlt, () => VoteApi.vote(String(n), '3'))).toEqual({ poll: n });
    expect(ballots()).toHaveLength(1);
    // ⭐ D29: the row stores the account (as moderation writes it); secrecy is the projection's.
    expect(ballots()[0]).toMatchObject({ vote: n, voter: 'account:dee', answer: 3 });
    const row = (await as(cal, () => VoteApi.one(String(n)))) as PollRow;
    expect(row.tally).toBe('harbor 0 · mill 0 · bridge 1');
  });

  it('a changed vote moves the live tally', async () => {
    const n = await askHarbor();
    await as(dee, () => VoteApi.vote(String(n), '1'));
    await as(cal, () => VoteApi.vote(String(n), '1'));
    await as(dee, () => VoteApi.vote(String(n), '2'));
    const [row] = await as(bea, () => VoteApi.list());
    expect(row).toMatchObject({ poll: n, state: 'open', tally: 'harbor 1 · mill 1 · bridge 0', numbered: '1 harbor 1 · 2 mill 1 · 3 bridge 0' });
  });

  it('one account votes once on each vote — the ballot is keyed by (vote, voter)', async () => {
    const a = await askHarbor();
    const b = await askHarbor();
    await as(dee, () => VoteApi.vote(String(a), '1'));
    await as(dee, () => VoteApi.vote(String(b), '1'));
    expect(ballots().map((d) => [d.vote, d.voter])).toEqual([
      [a, 'account:dee'],
      [b, 'account:dee'],
    ]);
  });

  it('a guest is refused; so are a missing answer, a missing poll and a closed one', async () => {
    const n = await askHarbor();
    expect(reasonOf(await as(guest, () => VoteApi.vote(String(n), '1')))).toBe('poll-needs-account');
    expect(await as(dee, () => VoteApi.vote(String(n), '9'))).toMatchObject({ reason: 'poll-no-such-answer', facts: { poll: n, answer: '9' } });
    expect(await as(dee, () => VoteApi.vote('12', '1'))).toMatchObject({ reason: 'poll-no-such-poll', facts: { poll: '12' } });
    await as(host, () => VoteApi.end(String(n)));
    expect(await as(dee, () => VoteApi.vote(String(n), '2'))).toMatchObject({ reason: 'poll-closed', facts: { poll: n } });
    expect(ballots()).toHaveLength(0);
  });

  it('⭐ two racing first votes of one account resolve to ONE ballot — in the vote\'s turn, the second replaces the first', async () => {
    const n = await askHarbor();
    const [a, b] = await Promise.all([
      as(dee, () => VoteApi.vote(String(n), '1')),
      as(deeAlt, () => VoteApi.vote(String(n), '2')),
    ]);
    expect(a).toEqual({ poll: n });
    expect(b).toEqual({ poll: n });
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
      ballots().push({ _id: 'other', vote: n, voter: 'account:dee', answer: 3 });
      throw Object.assign(new Error('E11000 duplicate key error collection: ballots'), { code: 11000 });
    });
    expect(await as(dee, () => VoteApi.vote(String(n), '1'))).toEqual({ poll: n });
    expect(write).toHaveBeenCalledTimes(2);
    expect(ballots()).toHaveLength(1);
    expect(ballots()[0]).toMatchObject({ voter: 'account:dee', answer: 1 });
  });

  it('⭐ any other error from the write is thrown, sanitized — its class and code, never the driver\'s message (it names the voter)', async () => {
    const n = await askHarbor();
    const pm = PersistenceManager.get() as unknown as { saveMany: (...a: unknown[]) => Promise<number> };
    const leaky = (code: number): Error =>
      Object.assign(new Error('E11000 duplicate key error dup key: { voter: "account:dee" }'), { code, name: 'MongoBulkWriteError' });
    vi.spyOn(pm, 'saveMany').mockRejectedValueOnce(leaky(8));
    const first = await as(dee, () => VoteApi.vote(String(n), '1')).catch((e: unknown) => e as Error);
    expect(first).toBeInstanceOf(Error);
    expect((first as Error).message).toBe('VoteLogic: the ballot write failed (MongoBulkWriteError, code 8)');
    // A duplicate key whose retry fails too: the second failure, sanitized.
    vi.spyOn(pm, 'saveMany').mockRejectedValueOnce(leaky(11000)).mockRejectedValueOnce(leaky(11000));
    const second = await as(dee, () => VoteApi.vote(String(n), '1')).catch((e: unknown) => e as Error);
    expect((second as Error).message).toBe('VoteLogic: the ballot write failed (MongoBulkWriteError, code 11000)');
    for (const e of [first, second]) expect(JSON.stringify({ m: (e as Error).message, s: (e as Error).stack })).not.toContain('account:dee');
  });

  it('⭐ a vote racing the close: counted and reported voted, or refused with nothing written — never both', async () => {
    const n = await askHarbor();
    const [voted, totals] = await Promise.all([
      as(dee, () => VoteApi.vote(String(n), '1')),
      as(host, () => VoteApi.end(String(n))),
    ]);
    expect(voted).toEqual({ poll: n });
    expect((totals as PollTotals).counts).toEqual([1, 0, 0]);
    // After the close: refused, and nothing written.
    expect(reasonOf(await as(cal, () => VoteApi.vote(String(n), '2')))).toBe('poll-closed');
    expect(ballots()).toHaveLength(0);
    expect(polls()[0]).toMatchObject({ totals: [1, 0, 0] });
  });
});

describe('poll end — who asked it; only totals are recorded (D8)', () => {
  it('⭐ the totals are written to the poll and the ballots deleted; `poll <#>` reads them closed', async () => {
    const n = await askHarbor();
    await as(dee, () => VoteApi.vote(String(n), '1'));
    await as(cal, () => VoteApi.vote(String(n), '2'));
    await as(bea, () => VoteApi.vote(String(n), '1'));
    const totals = (await as(host, () => VoteApi.end(String(n)))) as PollTotals;
    expect(totals).toEqual({ poll: n, answers: ['harbor', 'mill', 'bridge'], counts: [2, 1, 0], words: 'harbor 2 · mill 1 · bridge 0' });
    expect(polls()[0]).toMatchObject({ totals: [2, 1, 0] });
    expect(polls()[0]!.closedAt).not.toBeNull();
    expect(ballots()).toHaveLength(0);
    expect(await as(bea, () => VoteApi.one(String(n)))).toMatchObject({ state: 'closed', tally: 'harbor 2 · mill 1 · bridge 0' });
    expect(await as(bea, () => VoteApi.list())).toEqual([]);
  });

  it('someone else, a second end and a missing poll are refused', async () => {
    const n = await askHarbor();
    expect(await as(otherHost, () => VoteApi.end(String(n)))).toMatchObject({ reason: 'poll-not-yours', facts: { poll: n } });
    await as(host, () => VoteApi.end(String(n)));
    expect(reasonOf(await as(host, () => VoteApi.end(String(n))))).toBe('poll-closed');
    expect(reasonOf(await as(host, () => VoteApi.end('x')))).toBe('poll-no-such-poll');
  });

  it("a jury's poll is the court's: refused to everyone, the host included", async () => {
    const n = await asCourt(() => VoteApi.askFor('Case 7 — uphold, lift, or vary?', ['uphold', 'lift', 'vary'], CASE_7));
    expect(await as(host, () => VoteApi.end(String(n)))).toMatchObject({ reason: 'poll-the-courts', facts: { poll: n, case: 7 } });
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
    expect(polls()[0]).toMatchObject({ about: CASE_7, tallyWhileOpen: false, secret: true, opener: null, host: null });
    await as(dee, () => VoteApi.vote(String(n), '2'));
    await as(cal, () => VoteApi.vote(String(n), '2'));
    await as(bea, () => VoteApi.vote(String(n), '1'));
    expect(await asCourt(() => VoteApi.totalsOf(n))).toBeNull();
    const totals = await asCourt(() => VoteApi.endFor(n));
    expect(totals).toMatchObject({ counts: [1, 2, 0], words: 'uphold 1 · lift 2 · vary 0' });
    expect(await asCourt(() => VoteApi.totalsOf(n))).toEqual(totals);
    expect(await asCourt(() => VoteApi.endFor(n))).toEqual(totals);
    expect(ballots()).toHaveLength(0);
    expect(await as(bea, () => VoteApi.one(String(n)))).toMatchObject({ state: 'closed', tally: 'uphold 1 · lift 2 · vary 0' });
  });

  it('⭐ two closes in one moment: the second returns the first\'s totals and touches nothing', async () => {
    const n = await asCourt(() => VoteApi.askFor('Case 7 — uphold, lift, or vary?', ['uphold', 'lift', 'vary'], CASE_7));
    await as(dee, () => VoteApi.vote(String(n), '2'));
    await as(cal, () => VoteApi.vote(String(n), '1'));
    const pm = PersistenceManager.get() as unknown as { save: (c: string, d: unknown) => Promise<string> };
    const saves = vi.spyOn(pm, 'save');
    const [a, b] = await Promise.all([asCourt(() => VoteApi.endFor(n)), asCourt(() => VoteApi.endFor(n))]);
    expect(a.counts).toEqual([1, 1, 0]);
    expect(b).toEqual(a);
    // One close's writes — the stamp and the totals — and nothing from the second.
    expect(saves.mock.calls.filter(([c]) => c === 'votes')).toHaveLength(2);
    expect(polls()[0]).toMatchObject({ totals: [1, 1, 0] });
  });

  it('⭐⭐ property: an OPEN jury poll’s tallies never leave VoteLogic — not through list, one, totalsOf or onAir', async () => {
    const accounts = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'];
    const voters = accounts.map((acct) => voter(`/test/agent/v-${acct}`, acct));
    await fc.assert(
      fc.asyncProperty(fc.array(fc.tuple(fc.integer({ min: 0, max: 5 }), fc.integer({ min: 1, max: 3 })), { maxLength: 12 }), async (votes) => {
        const n = await asCourt(() => VoteApi.askFor('Case 7 — uphold, lift, or vary?', ['uphold', 'lift', 'vary'], CASE_7));
        for (const [who, answer] of votes) await as(voters[who]!, () => VoteApi.vote(String(n), String(answer)));
        const reads: unknown[] = [
          ...(await as(bea, () => VoteApi.list())).filter((r) => r.poll === n),
          await as(bea, () => VoteApi.one(String(n))),
          await as(host, () => VoteApi.one(String(n))),
          await asCourt(() => VoteApi.totalsOf(n)),
        ];
        // ⭐ W4: the overlay of the host in the jury pool shows it — hidden too.
        const aired = (await VoteApi.onAir(host.getPlayerId())).filter((p) => p.poll === n);
        expect(aired).toEqual([{ poll: n, question: 'Case 7 — uphold, lift, or vary?', jury: true, tally: null }]);
        expect(reads[0]).toMatchObject({ poll: n, jury: true, state: 'open', tally: null, numbered: null });
        expect(reads[1]).toMatchObject({ tally: null, numbered: null });
        expect(reads[3]).toBeNull();
        // Nothing read carries a count: the only digits are the poll's and the case's own numbers and the answers' order.
        for (const r of reads.slice(0, 3)) {
          expect(Object.keys(r as object).sort()).toEqual(['case', 'choices', 'jury', 'numbered', 'poll', 'question', 'state', 'tally']);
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
          const jury = await asCourt(() => VoteApi.askFor('Case 7 — uphold, lift, or vary?', ['uphold', 'lift', 'vary'], CASE_7));
          const outs: unknown[] = [];
          // Votes, some of them refused (answer 0 and 4 are no answer).
          for (const [who, answer, onJury] of acts) {
            outs.push(await as(voters[who]!, () => VoteApi.vote(String(onJury ? jury : show), String(answer))));
          }
          outs.push(await as(voters[0]!, () => VoteApi.vote('999', '1')));
          outs.push(await as(guest, () => VoteApi.vote(String(show), '1')));
          outs.push(await as(voters[1]!, () => VoteApi.end(String(show))));
          outs.push(await as(voters[1]!, () => VoteApi.end(String(jury))));
          outs.push(await as(voters[2]!, () => VoteApi.ask('Best?', 'a b')));
          outs.push(await as(voters[3]!, () => VoteApi.list()));
          outs.push(await as(voters[3]!, () => VoteApi.one(String(show))));
          outs.push(await as(voters[3]!, () => VoteApi.one(String(jury))));
          outs.push(await VoteApi.onAir(host.getPlayerId()));
          outs.push(await asCourt(() => VoteApi.totalsOf(jury)));
          // Closed: the totals, the closed reads, and the refusals of a closed vote.
          outs.push(await as(host, () => VoteApi.end(String(show))));
          outs.push(await asCourt(() => VoteApi.endFor(jury)));
          outs.push(await asCourt(() => VoteApi.totalsOf(jury)));
          outs.push(await as(voters[0]!, () => VoteApi.one(String(show))));
          outs.push(await as(voters[0]!, () => VoteApi.vote(String(show), '1')));
          outs.push(await as(host, () => VoteApi.end(String(show))));
          for (const out of outs) expect(named(out)).toEqual([]);
          // The ballots that did store the accounts are gone at close.
          expect(ballots()).toHaveLength(0);
        },
      ),
      { numRuns: 25 },
    );
  });
});

describe('poll / poll <#> — the reads (G6)', () => {
  it('lists open polls lowest first; an unknown number is refused', async () => {
    const a = await askHarbor();
    const j = await asCourt(() => VoteApi.askFor('Case 7 — uphold, lift, or vary?', ['uphold', 'lift', 'vary'], CASE_7));
    const rows = await as(bea, () => VoteApi.list());
    expect(rows.map((r) => r.poll)).toEqual([a, j]);
    expect(rows[1]).toMatchObject({ jury: true, case: 7, tally: null });
    expect(await as(bea, () => VoteApi.one('12'))).toMatchObject({ reason: 'poll-no-such-poll', facts: { poll: '12' } });
  });
});

describe('W4 — on the overlay (D11, G5)', () => {
  it("⭐ onAir: a host's own polls on their own overlay only; the jury's only on a host in the jury pool", async () => {
    const mine = await askHarbor(host);
    const theirs = await askHarbor(otherHost);
    const j = await asCourt(() => VoteApi.askFor('Case 7 — uphold, lift, or vary?', ['uphold', 'lift', 'vary'], CASE_7));
    await as(dee, () => VoteApi.vote(String(mine), '1'));
    await as(dee, () => VoteApi.vote(String(j), '2'));
    expect(await VoteApi.onAir(host.getPlayerId())).toEqual([
      { poll: mine, question: 'What should we build next week?', jury: false, tally: 'harbor 1 · mill 0 · bridge 0' },
      { poll: j, question: 'Case 7 — uphold, lift, or vary?', jury: true, tally: null },
    ]);
    // A second host: their own poll only — neither the founder's nor the jury's.
    expect((await VoteApi.onAir(otherHost.getPlayerId())).map((p) => p.poll)).toEqual([theirs]);
    // Nobody resident: no jury, nothing of anyone else's.
    expect(await VoteApi.onAir('nobody-here')).toEqual([]);
    await as(host, () => VoteApi.end(String(mine)));
    expect((await VoteApi.onAir(host.getPlayerId())).map((p) => p.poll)).toEqual([j]);
  });

  it('⭐ P17: told locally — ask, vote and end re-publish ONLY the host\'s show; a jury\'s poll tells nothing of its own (the court does)', async () => {
    republished = [];
    vi.spyOn(MixinApi, 'isBroadcastHost').mockImplementation(((s: unknown) => hosts.has(s as Voter)) as never);
    const n = await askHarbor(host);
    await as(dee, () => VoteApi.vote(String(n), '1'));
    await as(host, () => VoteApi.end(String(n)));
    const j = await asCourt(() => VoteApi.askFor('Case 7 — uphold, lift, or vary?', ['uphold', 'lift', 'vary'], CASE_7));
    await as(dee, () => VoteApi.vote(String(j), '1'));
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
    ['poll-list', {}, 'Open polls:'],
    ['poll-list-line', { poll: 3, question: jq }, '  3  Case 7 — uphold, lift, or vary?   (advisory jury · tallies hidden until close)'],
    ['poll-list-line', { poll: 4, question: q, tally: 'harbor 4 · mill 2 · bridge 1' }, '  4  What should we build next week?   harbor 4 · mill 2 · bridge 1'],
    ['poll-one', { poll: 4, question: q, state: 'open', tally: 'harbor 4 · mill 2 · bridge 1', numbered: '1 harbor 4 · 2 mill 2 · 3 bridge 1' }, 'Poll 4 — What should we build next week?   open\n  1 harbor 4 · 2 mill 2 · 3 bridge 1'],
    ['poll-one', { poll: 4, question: q, state: 'closed', tally: 'harbor 4 · mill 2 · bridge 1', numbered: '1 harbor 4 · 2 mill 2 · 3 bridge 1' }, 'Poll 4 — What should we build next week?   closed\n  harbor 4 · mill 2 · bridge 1'],
    ['poll-one', { poll: 3, question: jq, state: 'open' }, 'Poll 3 — Case 7 — uphold, lift, or vary?   open (advisory jury · tallies hidden until close)'],
    ['poll-voted', { poll: 3 }, 'Voted on poll 3. You can change it until it closes.'],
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
