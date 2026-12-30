/**
 * The legislature's votes on the one substrate (floor W1; D6, D10, D13,
 * D14, D16, D30, D32; G5, G8):
 *
 *   - a bill version's vote — public, standing-counted, Compact-only: the
 *     position and its ramp (`sinceS` kept on the same answer, restarted
 *     on a change), `drop` leaving the row answerless (it counts nothing;
 *     `everCast` still true), the house count through the roll, the lock's
 *     `holdsOpenPosition`, a non-Compact character refused;
 *   - a Speaker election — secret, ranked, closing on read at its game
 *     second: the weight measured at the close (a member's standing staged
 *     between the cast and the close), the rounds kept, the rankings
 *     sealed; ⭐ the secrecy property — no stored row, open or closed,
 *     holds a weight or pairs an account with a ranking, and
 *     `rankedResult` carries neither;
 *   - the poll surfaces never see a floor vote;
 *   - the roll reads every member as the world, and is no one else's;
 *   - ⭐ C-a4's vote half: a seeded poll and jury survive the nightly wipe,
 *     a marked vote and its ballots do not, and a dry run reads the same
 *     predicate.
 *
 * ⚠ Paths are synthetic (`/test/**`), but for the bodies: a ballot's
 * `subject` is the Compact character's identity path, which the roll builds
 * from the account (`/platform/agent/Avatar/<playerId>`).
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fc from 'fast-check';
import { Idea } from '../../lib/stuff/Idea';
import { StuffApi } from '../stuff';
import { ExecutionContextApi } from '../execution-context';
import { PlayerApi } from '../player';
import { ModuleApi } from '../module';
import { WorldClockApi } from '../worldclock';
import { Quantity } from '../../lib/quantity';
import { StandingApi } from '../standing';
import { RecordApi } from '../record';
import { PackApi } from '../pack';
import { BankingApi } from '../banking';
import { AccessApi } from '../access';
import { PersistApi } from '../persist';
import { VoteApi, type OwnedVoteSpec } from '../vote';
import { DocumentApi } from '../document';
import { EmploymentApi } from '../employment';
import type { RollRef } from '../../lib/vote/Vote';
import { Refusal } from '../../lib/errors';
import { Document } from '../../lib/persistence/Document';
import { Collections } from '../../lib/persistence/Collections';
import { makeStuff, makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import { installRecordTestDb, type RecordTestDb } from '../../lib/persistence/__tests__/record-test-db';
import { CourtLogic } from '../../platform/idea/api/CourtLogic';
import { installKeptFake, type KeptFake } from '../../lib/document/__tests__/kept-fake';
import { FloorLogic } from '../../platform/idea/api/FloorLogic';
import type { User } from '../../lib/identity/User';
import type { Stuff } from '../../lib/stuff/Stuff';

const AVATAR = '/platform/agent/Avatar/';
const DAY = 86_400;
const WEEK = 7 * DAY;
const RULE = { carryShare: 1 / 3, quorumShare: 1 / 3, buildPeriodS: WEEK };

/** A player's body: its account, its character, and which of the account's characters takes part in the Compact. */
class Body extends Idea {
  public account = 'dee';
  public character = '1';
  public compact = '1';
  public guest = false;
  public getUser(): User | undefined {
    const compactId = `${this.account}-${this.compact}`;
    return { _id: this.account, anonymous: this.guest, compactCharacterId: () => compactId } as unknown as User;
  }
  public getIsGuest(): boolean {
    return this.guest;
  }
  public getPlayerId(): string {
    return `${this.account}-${this.character}`;
  }
}

let db: RecordTestDb;
let nowS = 1_000_000;
let dee: Body;
let deeAlt: Body;
let cal: Body;
let bea: Body;

function body(account: string, character = '1', compact = '1'): Body {
  const b = makeStuffAtPath(() => new Body(), `${AVATAR}${account}-${character}`);
  b.account = account;
  b.character = character;
  b.compact = compact;
  return b;
}

/** An account row, its first character its Compact character. */
function account(id: string, ...characters: string[]): void {
  db.seed(Collections.Users, [{ _id: id, playerIds: characters.map((c) => `${id}-${c}`) }]);
}

/** Run `fn` as the floor's logic, `actor` acting (null: nobody, the floor's own reconcile). */
function asFloor<T>(actor: Stuff | null, fn: () => Promise<T>): Promise<T> {
  const floor = makeStuff(() => new FloorLogic());
  return ExecutionContextApi.runRoot(floor, 'test', fn, actor ? { acting: { actor } } : { acting: { system: 'test' } });
}

const stage = (who: string, stock: 'consumer' | 'capital' | 'labor', scalar: number | null): void =>
  StandingApi.stageStandingForTest(`${AVATAR}${who}-1`, stock, scalar);

/** A house's roll by its stock's standing (bodies W10's `RollRef`). */
const stockRoll = (stock: 'consumer' | 'capital' | 'labor'): RollRef => ({ source: { kind: 'stock', stock }, weighs: 'standing' });

const BILL: OwnedVoteSpec = {
  question: 'Bill 12, version 1',
  answers: ['support', 'oppose'],
  where: { under: '/test/body/bills/12', as: { folder: 'votes', n: 1 } },
  secrecy: 'public',
  counting: 'standing',
  electorate: 'compact',
  wipedWithAccounts: true,
};

const election = (closesAtS: number): OwnedVoteSpec => ({
  question: 'Speaker of the Capital House',
  answers: ['Wren', 'Ash', 'Moss'],
  where: { under: '/test/body/elections/capital/1', as: { leaf: 'vote' } },
  secrecy: 'secret-changeable',
  counting: 'standing',
  electorate: 'compact',
  method: 'ranked',
  weighs: stockRoll('capital'),
  closesAtS,
  wipedWithAccounts: true,
});

const ballots = (): Array<Record<string, unknown>> => db.all(Collections.Ballots);
/** The kept votes (paths D8) — each one's path beside its document's data, oldest first. */
let kept: KeptFake;
const votes = (): Array<Record<string, unknown>> =>
  [...kept.docs]
    .filter(([, d]) => d.kind === 'vote')
    .map(([path, d]): Record<string, unknown> => ({ path, ...d.data }))
    .sort((a, b) => Number(a.openedAt) - Number(b.openedAt));
const reasonOf = (r: unknown): string | null => (r instanceof Refusal ? r.reason : null);

beforeEach(() => {
  vi.restoreAllMocks();
  db = installRecordTestDb();
  kept = installKeptFake();
  db.reset();
  Document.setMarshallerResolver(() => undefined, async () => undefined);
  vi.stubEnv('SESSION_SECRET', 'vote-owned-test-secret');
  PersistApi._resetEncryptionKeyForTest();
  // The floor's votes run on the WALL clock (front-page D1): `nowS` is a real second.
  vi.spyOn(WorldClockApi, 'wallNowMs').mockImplementation(() => nowS * 1000);
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation(((s: unknown) => s instanceof Body) as never);
  nowS = 1_000_000;
  dee = body('dee');
  deeAlt = body('dee', '2');
  cal = body('cal');
  bea = body('bea');
  account('dee', '1', '2');
  account('cal', '1');
  account('bea', '1');
});

afterEach(() => {
  for (const who of ['dee', 'cal', 'bea']) for (const s of ['consumer', 'capital', 'labor'] as const) stage(who, s, null);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  PersistApi._resetEncryptionKeyForTest();
  StuffApi.clearAll();
});

describe("a bill version's vote — public, standing-counted, Compact-only (D6, D10, D14)", () => {
  it('⭐ a position is stored with its holder and the game second it was taken; the same answer keeps it, a change restarts it', async () => {
    const n = await asFloor(null, () => VoteApi.askOwned(BILL));
    expect(votes()[0]).toMatchObject({ path: n, n: 1, parent: '/test/body/bills/12', counting: 'standing', electorate: 'compact', secrecy: 'public', wipedWithAccounts: true });
    expect(votes()[0]).not.toHaveProperty('method');
    expect(votes()[0]).not.toHaveProperty('closesAtS');

    expect(await asFloor(dee, () => VoteApi.cast(n, 1))).toBeNull();
    expect(ballots()).toEqual([
      expect.objectContaining({ vote: n, voter: 'account:dee', subject: `${AVATAR}dee-1`, answer: 1, sinceS: 1_000_000, wipedWithAccounts: true }),
    ]);
    nowS += DAY;
    await asFloor(dee, () => VoteApi.cast(n, 1));
    expect(ballots()[0]).toMatchObject({ answer: 1, sinceS: 1_000_000 });
    await asFloor(dee, () => VoteApi.cast(n, 2));
    expect(ballots()[0]).toMatchObject({ answer: 2, sinceS: 1_000_000 + DAY });
    expect(ballots()).toHaveLength(1);
  });

  it('⭐ the house count weighs by standing, through the roll, at the game second asked', async () => {
    stage('dee', 'capital', 600);
    stage('cal', 'capital', 600);
    const n = await asFloor(null, () => VoteApi.askOwned(BILL));
    await asFloor(dee, () => VoteApi.cast(n, 1));
    const now = await asFloor(null, () => VoteApi.houseCount(n, stockRoll('capital'), RULE));
    expect(now).toMatchObject({ total: 1200, present: 600, support: 0 });
    const later = await asFloor(null, () => VoteApi.houseCount(n, stockRoll('capital'), RULE, nowS + WEEK / 2));
    expect(later.support).toBeCloseTo(300);
    expect(now.nextCrossingS()).toBe(nowS + Math.ceil((2 / 3) * WEEK));
    // The consumer house: nobody has standing there — an empty house.
    expect(await asFloor(null, () => VoteApi.houseCount(n, stockRoll('consumer'), RULE))).toMatchObject({ total: 0, present: 0 });
  });

  it('positionsOf names whose position it is and since when — a public vote only', async () => {
    const n = await asFloor(null, () => VoteApi.askOwned(BILL));
    await asFloor(dee, () => VoteApi.cast(n, 1));
    await asFloor(cal, () => VoteApi.cast(n, 2));
    expect(await asFloor(null, () => VoteApi.positionsOf(n))).toEqual([
      { subject: `${AVATAR}dee-1`, answer: 1, sinceS: nowS },
      { subject: `${AVATAR}cal-1`, answer: 2, sinceS: nowS },
    ]);
    const secret = await asFloor(null, () => VoteApi.askOwned(election(nowS + WEEK)));
    await expect(asFloor(null, () => VoteApi.positionsOf(secret))).rejects.toThrow(/secret/);
  });

  it('⭐ a character that is not its account\'s Compact character is refused, and so is a guest (D14)', async () => {
    const n = await asFloor(null, () => VoteApi.askOwned(BILL));
    expect(reasonOf(await asFloor(deeAlt, () => VoteApi.cast(n, 1)))).toBe('floor-not-compact');
    const guest = body('visitor');
    guest.guest = true;
    expect(reasonOf(await asFloor(guest, () => VoteApi.cast(n, 1)))).toBe('floor-not-compact');
    expect(ballots()).toHaveLength(0);
  });

  it('⭐ drop keeps the row answerless: it counts nothing, the lock lets go, and everCast stays true (G8, D16)', async () => {
    stage('dee', 'capital', 100);
    const n = await asFloor(null, () => VoteApi.askOwned(BILL));
    const other = await asFloor(null, () => VoteApi.askOwned({ ...BILL, where: { under: '/test/body/bills/13', as: { folder: 'votes', n: 1 } } }));
    expect(await asFloor(dee, () => VoteApi.drop(n))).toBe(false);
    await asFloor(dee, () => VoteApi.cast(n, 1));
    const asCompact = <T>(fn: () => Promise<T>): Promise<T> => {
      class FakeCompact extends Idea {}
      ModuleApi._stampForTest(FakeCompact, '/platform/idea/api/CompactLogic#CompactLogic');
      return ExecutionContextApi.runRoot(makeStuff(() => new FakeCompact()), 'test', fn, { acting: { system: 'test' } });
    };
    expect(await asCompact(() => VoteApi.holdsOpenPosition('account:dee'))).toBe(true);

    expect(await asFloor(dee, () => VoteApi.drop(n))).toBe(true);
    expect(ballots()).toEqual([expect.objectContaining({ vote: n, voter: 'account:dee', wipedWithAccounts: true })]);
    expect(ballots()[0]).not.toHaveProperty('answer');
    expect(ballots()[0]).not.toHaveProperty('sinceS');
    expect(await asFloor(null, () => VoteApi.positionsOf(n))).toEqual([]);
    expect((await asFloor(null, () => VoteApi.houseCount(n, stockRoll('capital'), RULE))).present).toBe(0);
    expect(await asCompact(() => VoteApi.holdsOpenPosition('account:dee'))).toBe(false);
    expect(await asFloor(null, () => VoteApi.everCast([n], 'account:dee'))).toBe(true);
    expect(await asFloor(null, () => VoteApi.everCast([other], 'account:dee'))).toBe(false);
    expect(await asFloor(null, () => VoteApi.everCast([n], 'account:cal'))).toBe(false);
  });

  it('a closed vote takes no position, and the lock does not count it', async () => {
    const n = await asFloor(null, () => VoteApi.askOwned(BILL));
    await asFloor(dee, () => VoteApi.cast(n, 1));
    await asFloor(null, () => VoteApi.closeOwned(n));
    expect(votes()[0]).toMatchObject({ totals: [1, 0] });
    expect(reasonOf(await asFloor(cal, () => VoteApi.cast(n, 1)))).toBe('floor-vote-not-open');
    expect(ballots()).toHaveLength(1);
  });

  it('only the floor asks, casts and counts; only the Compact logic asks the lock', async () => {
    const asDee = <T>(fn: () => Promise<T>): Promise<T> => (async () => ExecutionContextApi.runRoot(dee, 'test', fn, { acting: { actor: dee } }))();
    await expect(asDee(() => VoteApi.askOwned(BILL))).rejects.toThrow(/denied/);
    await expect(asDee(() => VoteApi.cast('/test/body/bills/12/votes/1', 1))).rejects.toThrow(/denied/);
    await expect(asDee(() => VoteApi.ownRanking('/test/body/bills/12/votes/1'))).rejects.toThrow(/denied/);
    await expect((async () => asFloor(null, () => VoteApi.holdsOpenPosition('account:dee')))()).rejects.toThrow(/denied/);
  });
});

describe('the poll surfaces never see a floor vote', () => {
  it('`poll` lists, reads and votes in polls and juries only', async () => {
    const n = await asFloor(null, () => VoteApi.askOwned(BILL));
    const as = <T>(fn: () => Promise<T>): Promise<T> => ExecutionContextApi.runRoot(dee, 'test', fn, { acting: { actor: dee } });
    expect(await as(() => VoteApi.list())).toEqual([]);
    // Its number under its bill is 1 — and the poll surfaces see no vote there at all (paths D8).
    expect(n).toBe('/test/body/bills/12/votes/1');
    expect(reasonOf(await as(() => VoteApi.one('1')))).toBe('poll-no-such-poll');
    expect(reasonOf(await as(() => VoteApi.vote('1', '1')))).toBe('poll-no-such-poll');
    expect(reasonOf(await as(() => VoteApi.end('1')))).toBe('poll-no-such-poll');
    expect(reasonOf(await as(() => VoteApi.vote('1', '1', 'bills/12')))).toBe('poll-no-such-parent');
  });

  it('⭐ finalize #16: a poll act reads the polls of one parent — the show\'s — never every vote ever filed', async () => {
    const as = <T>(fn: () => Promise<T>): Promise<T> => ExecutionContextApi.runRoot(dee, 'test', fn, { acting: { actor: dee } });
    const asked: unknown[] = [];
    const real = DocumentApi.findKept.bind(DocumentApi);
    const spy = vi.spyOn(DocumentApi, 'findKept').mockImplementation(async (kind, key, q) => {
      if (kind === 'vote' && key === 'parent') asked.push(q);
      return real(kind, key, q);
    });
    try {
      await as(() => VoteApi.one('1'));
      await as(() => VoteApi.vote('1', '1'));
      await as(() => VoteApi.end('1'));
    } finally {
      spy.mockRestore();
    }
    expect(asked.length).toBeGreaterThan(0);
    for (const q of asked) expect(q).toEqual({ eq: '/compact/executive/show' });
  });

  it("the court's jury is asked as before — through askOwned, hidden, secret and changeable, no legislature field", async () => {
    const court = makeStuff(() => new CourtLogic());
    const n = await ExecutionContextApi.runRoot(court, 'test', () => VoteApi.askFor('Case 7 — uphold, lift, or vary?', ['uphold', 'lift', 'vary'], { under: '/test/court/cases/7', as: { leaf: 'jury' } }), {
      acting: { system: 'test' },
    });
    expect(votes()[0]).toMatchObject({ path: n, n: 1, parent: '/test/court/cases/7', owned: true, electorate: 'account', tallyWhileOpen: false, secrecy: 'secret-changeable', opener: null, host: null });
    for (const f of ['counting', 'method', 'weighs', 'closesAtS', 'rounds', 'wipedWithAccounts']) {
      expect(votes()[0]).not.toHaveProperty(f);
    }
  });
});

describe('a Speaker election — secret, ranked, weighed at the close (D30, G5)', () => {
  it('⭐ the weight is measured at the close, not the cast; the rounds are kept; it closes on read at its game second', async () => {
    stage('dee', 'capital', 10);
    stage('cal', 'capital', 30);
    stage('bea', 'capital', 25);
    const n = await asFloor(null, () => VoteApi.askOwned(election(nowS + WEEK)));
    expect(await asFloor(dee, () => VoteApi.cast(n, [1, 2]))).toBeNull();
    expect(await asFloor(cal, () => VoteApi.cast(n, [2]))).toBeNull();
    expect(await asFloor(bea, () => VoteApi.cast(n, [3, 1]))).toBeNull();
    expect(await asFloor(null, () => VoteApi.rankedResult(n))).toBeNull();

    // Between the cast and the close, Dee's standing grows: the close weighs it as it stands then.
    stage('dee', 'capital', 40);
    nowS += WEEK;
    expect(reasonOf(await asFloor(cal, () => VoteApi.cast(n, [1])))).toBe('floor-vote-not-open');
    const result = await asFloor(null, () => VoteApi.rankedResult(n));
    expect(result).not.toBeNull();
    // Round 1: Wren 40, Ash 30, Moss 25 of 95 — no majority; Moss drops; Bea's ballot moves to Wren: 65 of 95.
    expect(result!.rounds.map((r) => r.totals)).toEqual([
      [40, 30, 25],
      [65, 30, 0],
    ]);
    expect(result!.winner).toBe(1);
    expect(result!.tied).toEqual([]);
    expect(result!.rankings.map((r) => r.join(',')).sort()).toEqual(['1,2', '2', '3,1']);
    expect(votes()[0]).toMatchObject({ totals: [1, 1, 1] });
    expect(votes()[0]!.closedAt).not.toBeNull();
  });

  it('⭐⭐ #319: read late, it is weighed by the roll at its close — not by who stands when somebody asks', async () => {
    stage('dee', 'capital', 40);
    stage('cal', 'capital', 30);
    const n = await asFloor(null, () => VoteApi.askOwned(election(nowS + WEEK)));
    await asFloor(dee, () => VoteApi.cast(n, [1]));
    await asFloor(cal, () => VoteApi.cast(n, [2]));
    await asFloor(bea, () => VoteApi.cast(n, [3]));
    // A week of REAL time: the close passes on the wall clock, and nobody reads it.
    nowS += WEEK;
    const closedAt = nowS * 1000;
    // A day on: Dee has lost what she held, and Bea has more than both.
    nowS += DAY;
    stage('dee', 'capital', null);
    stage('bea', 'capital', 500);
    const result = await asFloor(null, () => VoteApi.rankedResult(n));
    expect(result!.rounds.map((r) => r.totals)).toEqual([[40, 30, 0]]);
    expect(result!.winner).toBe(1);
    // It keeps the instant the roll was read as of — its own close, never the read's — and never a weight.
    expect(votes()[0]!.rollAt).toBe(closedAt);
    expect(JSON.stringify(votes()[0])).not.toContain('account:');

    // ⭐ A close cut off after it was stamped is finished against the same roll, whatever the clock says then.
    const again = await asFloor(null, () => VoteApi.askOwned({ ...election(nowS + DAY), where: { under: '/test/body/elections/capital/3', as: { leaf: 'vote' } } }));
    await asFloor(cal, () => VoteApi.cast(again, [2]));
    await asFloor(bea, () => VoteApi.cast(again, [3]));
    stage('bea', 'capital', null);
    nowS += 5;
    const doc = kept.docs.get(again)!;
    Object.assign(doc.data, { closedAt: nowS * 1000, open: false, rollAt: nowS * 1000 });
    nowS += 5;
    stage('bea', 'capital', 900);
    nowS += 9 * DAY;
    await asFloor(null, () => VoteApi.closeOwned(again));
    expect((votes().find((v) => v.path === again) as { rounds: Array<{ totals: number[] }> }).rounds[0]!.totals).toEqual([0, 30, 0]);
  });

  it('⭐⭐ front-page D1: a 7-day vote survives a 30-game-day jump and closes on the first read after a 7-day WALL jump', async () => {
    stage('dee', 'capital', 10);
    stage('cal', 'capital', 5);
    const n = await asFloor(null, () => VoteApi.askOwned(election(nowS + WEEK)));
    expect(await asFloor(dee, () => VoteApi.cast(n, [1]))).toBeNull();
    // The game clock jumps thirty game days; the wall clock does not move.
    const gameNow = WorldClockApi.getNow().value;
    const game = vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => Quantity.of(gameNow + 30 * 86_400, 's'));
    expect(await asFloor(cal, () => VoteApi.cast(n, [2]))).toBeNull();
    expect(await asFloor(null, () => VoteApi.rankedResult(n))).toBeNull();
    expect(votes()[0]!.closedAt).toBeNull();
    game.mockRestore();
    // A week of REAL time: the first read at or after the close counts it.
    nowS += WEEK;
    expect(reasonOf(await asFloor(cal, () => VoteApi.cast(n, [1])))).toBe('floor-vote-not-open');
    expect(votes()[0]!.closedAt).not.toBeNull();
    expect((await asFloor(null, () => VoteApi.rankedResult(n)))?.winner).toBe(1);
  });

  it('a tie, an empty ballot box, an exhausted ballot', async () => {
    stage('dee', 'capital', 50);
    stage('cal', 'capital', 50);
    const tie = await asFloor(null, () => VoteApi.askOwned(election(nowS + DAY)));
    await asFloor(dee, () => VoteApi.cast(tie, [1]));
    await asFloor(cal, () => VoteApi.cast(tie, [2]));
    const empty = await asFloor(null, () => VoteApi.askOwned({ ...election(nowS + DAY), where: { under: '/test/body/elections/capital/2', as: { leaf: 'vote' } } }));
    nowS += DAY;
    expect(await asFloor(null, () => VoteApi.rankedResult(tie))).toMatchObject({ winner: null, tied: [1, 2] });
    expect(await asFloor(null, () => VoteApi.rankedResult(empty))).toMatchObject({ rounds: [], rankings: [], winner: null, tied: [] });
  });

  it('a ballot of an account off the roll weighs nothing', async () => {
    stage('dee', 'capital', 10);
    const n = await asFloor(null, () => VoteApi.askOwned(election(nowS + DAY)));
    await asFloor(dee, () => VoteApi.cast(n, [2]));
    await asFloor(cal, () => VoteApi.cast(n, [1]));
    nowS += DAY;
    const result = await asFloor(null, () => VoteApi.rankedResult(n));
    expect(result!.rounds[0]!.totals).toEqual([0, 10, 0]);
    expect(result!.winner).toBe(2);
  });

  it('⭐⭐ the secrecy property: no stored row, open or closed, holds a weight or pairs an account with a ranking; rankedResult carries neither', async () => {
    const people = [dee, cal, bea];
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.record({ who: fc.integer({ min: 0, max: 2 }), ranking: fc.uniqueArray(fc.integer({ min: 1, max: 3 }), { minLength: 1, maxLength: 3 }) }), {
          minLength: 1,
          maxLength: 8,
        }),
        fc.array(fc.integer({ min: 1, max: 999 }), { minLength: 3, maxLength: 3 }),
        async (casts, scalars) => {
          db.reset();
          kept.docs.clear();
          for (const id of ['dee', 'cal', 'bea']) account(id, '1');
          ['dee', 'cal', 'bea'].forEach((who, i) => stage(who, 'capital', scalars[i]!));
          const n = await asFloor(null, () => VoteApi.askOwned(election(nowS + DAY)));
          const check = (): void => {
            for (const row of ballots()) {
              const text = JSON.stringify(row);
              expect(row).not.toHaveProperty('voter');
              expect(row).not.toHaveProperty('weight');
              expect(row).not.toHaveProperty('subject');
              expect(row).not.toHaveProperty('createdAt');
              // A slip is hex; an account or a character would read as one of these.
              expect(text).not.toContain('account:');
              expect(text).not.toContain(AVATAR);
            }
          };
          const last = new Map<number, number[]>();
          for (const c of casts) {
            await asFloor(people[c.who]!, () => VoteApi.cast(n, c.ranking));
            last.set(c.who, c.ranking);
            check();
          }
          // ⭐ W8b: each reads back their OWN last ranking (or nothing), and the read stores nothing.
          const before = JSON.stringify(ballots());
          for (let who = 0; who < people.length; who++) {
            expect(await asFloor(people[who]!, () => VoteApi.ownRanking(n))).toEqual(last.get(who) ?? null);
          }
          expect(JSON.stringify(ballots())).toBe(before);
          check();
          nowS += DAY;
          const result = await asFloor(null, () => VoteApi.rankedResult(n));
          check();
          expect(ballots().every((r) => !('slip' in r))).toBe(true);
          const text = JSON.stringify(result);
          expect(text).not.toContain('account:');
          expect(text).not.toContain(AVATAR);
          expect(text).not.toContain('weight');
          expect(text).not.toContain('voter');
          expect(text).not.toContain('slip');
          nowS -= DAY;
        },
      ),
      { numRuns: 25 },
    );
  });

  it("⭐ ownRanking reads the ACTOR's own ballot back, by their own slip — nobody else's, and nothing once it closes (W8b)", async () => {
    const n = await asFloor(null, () => VoteApi.askOwned(election(nowS + DAY)));
    expect(await asFloor(dee, () => VoteApi.ownRanking(n))).toBeNull();
    await asFloor(dee, () => VoteApi.cast(n, [2, 1]));
    await asFloor(cal, () => VoteApi.cast(n, [3]));
    const stored = JSON.stringify(ballots());
    expect(await asFloor(dee, () => VoteApi.ownRanking(n))).toEqual([2, 1]);
    expect(await asFloor(cal, () => VoteApi.ownRanking(n))).toEqual([3]);
    expect(await asFloor(bea, () => VoteApi.ownRanking(n))).toBeNull();
    // A character that is not the account's Compact character reads nothing (it cannot cast either).
    expect(await asFloor(deeAlt, () => VoteApi.ownRanking(n))).toBeNull();
    // Nobody acting reads nothing.
    expect(await asFloor(null, () => VoteApi.ownRanking(n))).toBeNull();
    // Reading writes nothing.
    expect(JSON.stringify(ballots())).toBe(stored);
    // Voting again replaces it, and the read follows.
    await asFloor(dee, () => VoteApi.cast(n, [1]));
    expect(await asFloor(dee, () => VoteApi.ownRanking(n))).toEqual([1]);
    nowS += DAY;
    expect(await asFloor(dee, () => VoteApi.ownRanking(n))).toBeNull();
    nowS -= DAY;
    // A public vote has no ranking to read back: a defect to ask.
    const bill = await asFloor(null, () => VoteApi.askOwned(BILL));
    await expect(asFloor(dee, () => VoteApi.ownRanking(bill))).rejects.toThrow(/not ranked/);
  });

  it('a ranking must be one of the answers, once each (the floor words a repeat; here it is a defect)', async () => {
    const n = await asFloor(null, () => VoteApi.askOwned(election(nowS + DAY)));
    await expect(asFloor(dee, () => VoteApi.cast(n, [1, 1]))).rejects.toThrow(/not a ranking/);
    await expect(asFloor(dee, () => VoteApi.cast(n, [4]))).rejects.toThrow(/not a ranking/);
    await expect(asFloor(dee, () => VoteApi.cast(n, 1))).rejects.toThrow(/ranked/);
  });
});

describe('the roll (D13)', () => {
  it("⭐ reads every member's standing as the world, inside another person's command; keeps only the non-zero", async () => {
    stage('dee', 'labor', 3);
    stage('bea', 'labor', 0);
    // Whose standing may be shown to whom is never asked of a count: a private one still weighs.
    const shown = vi.spyOn(AccessApi, 'requireShown').mockImplementation(() => { throw new Error('asked'); });
    const reader = vi.spyOn(AccessApi, 'requireReader').mockImplementation(() => { throw new Error('asked'); });
    const n = await asFloor(null, () => VoteApi.askOwned(BILL));
    await asFloor(cal, () => VoteApi.cast(n, 1));
    const count = await asFloor(cal, () => VoteApi.houseCount(n, stockRoll('labor'), RULE));
    expect(count.total).toBe(3);
    expect(shown).not.toHaveBeenCalled();
    expect(reader).not.toHaveBeenCalled();
  });

  it('is refused to anyone but the counts', async () => {
    await expect((async () => ExecutionContextApi.runRoot(dee, 'test', () => StandingApi.rollOf('capital'), { acting: { actor: dee } }))()).rejects.toThrow(/denied/);
  });
});

describe('⭐ every roll through one door — VoteApi.rollOf (bodies W10, D124, D125)', () => {
  const seat: RollRef = { source: { kind: 'position', organization: '/world/testbed/idea/assembly', position: 'member' }, weighs: 'heads' };

  it("a heads house counts one each: support 3 of 9 present, a quorum by heads", async () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
    for (const id of ids) account(id, '1');
    vi.spyOn(EmploymentApi, 'rollOf').mockResolvedValue(ids.map((id) => `${AVATAR}${id}-1`));
    const n = await asFloor(null, () => VoteApi.askOwned({ ...BILL, electorate: 'account' }));
    for (const id of ['a', 'b', 'c']) await asFloor(body(id), () => VoteApi.cast(n, 1));
    const count = await asFloor(null, () => VoteApi.houseCount(n, seat, { ...RULE, buildPeriodS: 0 }));
    expect(count).toMatchObject({ total: 9, present: 3, support: 3 });
    expect(Math.round(1 / 3 * count.total)).toBe(3);
  });

  it('an off-roll ballot weighs nothing', async () => {
    account('x', '1');
    vi.spyOn(EmploymentApi, 'rollOf').mockResolvedValue([`${AVATAR}dee-1`]);
    const n = await asFloor(null, () => VoteApi.askOwned({ ...BILL, electorate: 'account' }));
    await asFloor(body('x'), () => VoteApi.cast(n, 1));
    expect(await asFloor(null, () => VoteApi.houseCount(n, seat, { ...RULE, buildPeriodS: 0 }))).toMatchObject({ total: 1, present: 0, support: 0 });
  });

  it('⭐ a member signed out is on the roll — the record, not the live bodies; two characters of one account are one row; a gone account is off', async () => {
    StuffApi.clearAll();
    vi.spyOn(EmploymentApi, 'rollOf').mockResolvedValue([`${AVATAR}dee-2`, `${AVATAR}dee-1`, `${AVATAR}cal-1`, `${AVATAR}gone-1`]);
    const roll = await asFloor(null, () => VoteApi.rollOf(seat));
    expect(roll).toEqual([
      { accountKey: 'account:cal', subject: `${AVATAR}cal-1`, scalar: 1 },
      { accountKey: 'account:dee', subject: `${AVATAR}dee-1`, scalar: 1 },
    ]);
  });

  it('a stock roll by heads gives each member with standing one', async () => {
    stage('dee', 'capital', 600);
    stage('cal', 'capital', 2);
    const roll = await asFloor(null, () => VoteApi.rollOf({ source: { kind: 'stock', stock: 'capital' }, weighs: 'heads' }));
    expect(roll.map((m) => m.scalar)).toEqual([1, 1]);
  });

  it('a group roll reads a group kept at a path only; a holder roll that claims standing is a defect', async () => {
    await expect(asFloor(null, () => VoteApi.rollOf({ source: { kind: 'group', group: 'party:7' }, weighs: 'heads' }))).rejects.toThrow(/not a group kept at a path/);
    await expect(asFloor(null, () => VoteApi.rollOf({ ...seat, weighs: 'standing' }))).rejects.toThrow(/by heads/);
  });

  it('is the floor\'s alone; a seat\'s durable roll is the vote substrate\'s alone', async () => {
    await expect((async () => ExecutionContextApi.runRoot(dee, 'test', () => VoteApi.rollOf(seat), { acting: { actor: dee } }))()).rejects.toThrow(/denied/);
    await expect((async () => asFloor(null, () => EmploymentApi.rollOf('/world/testbed/idea/assembly', 'member')))()).rejects.toThrow(/denied/);
  });
});

describe("⭐ C-a4's vote half — the nightly wipe (D32)", () => {
  beforeEach(() => {
    vi.spyOn(AccessApi, 'reseedSystemGroups').mockResolvedValue(undefined);
    vi.spyOn(PackApi, 'reprovision').mockResolvedValue([]);
    vi.spyOn(BankingApi, 'rewarm').mockResolvedValue(undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    RecordApi._clearAllForTesting();
  });

  async function seedVotes(): Promise<{ bill: string; jury: string; poll: string }> {
    const court = makeStuff(() => new CourtLogic());
    const jury = await ExecutionContextApi.runRoot(court, 'test', () => VoteApi.askFor('Case 7?', ['uphold', 'lift'], { under: '/test/court/cases/7', as: { leaf: 'jury' } }), {
      acting: { system: 'test' },
    });
    const poll = await ExecutionContextApi.runRoot(dee, 'test', () => VoteApi.askForTest('Best?', ['a', 'b'], 'public'), { acting: { actor: dee } });
    await ExecutionContextApi.runRoot(cal, 'test', () => VoteApi.vote(poll.split('/').pop() ?? '', '1'), { acting: { actor: cal } });
    const bill = await asFloor(null, () => VoteApi.askOwned(BILL));
    await asFloor(dee, () => VoteApi.cast(bill, 1));
    await asFloor(cal, () => VoteApi.cast(bill, 2));
    await asFloor(cal, () => VoteApi.drop(bill));
    return { bill, jury, poll };
  }

  it('a poll, a jury and their ballots survive; a marked vote and its ballots — held and dropped — do not', async () => {
    const { bill, jury, poll } = await seedVotes();
    expect(ballots().filter((b) => b.vote === bill)).toHaveLength(2);
    // ⭐ paths D8: the votes are documents — `documents` resets `wipe-except
    // { data.wipedWithAccounts: null }`, so exactly the marked one goes.
    expect(votes().filter((v) => v.wipedWithAccounts === true).map((v) => v.path)).toEqual([bill]);
    expect(votes().filter((v) => v.wipedWithAccounts === undefined).map((v) => v.path).sort()).toEqual([jury, poll].sort());
    await RecordApi.wipe({ dryRun: false });
    expect(ballots().map((b) => b.vote)).toEqual([poll]);
  });

  it('a dry run counts the same rows the enforced run removes, and removes none', async () => {
    await seedVotes();
    const before = ballots().length;
    const dry = await RecordApi.wipe({ dryRun: true });
    expect(ballots().length).toEqual(before);
    const line = (r: typeof dry, c: string): number => r.lines.find((l) => l.collection === c)?.count ?? -2;
    expect(line(dry, Collections.Ballots)).toBe(2);
    const enforced = await RecordApi.wipe({ dryRun: false });
    expect(line(enforced, Collections.Ballots)).toBe(2);
  });
});
