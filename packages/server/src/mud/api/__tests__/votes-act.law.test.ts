/**
 * The Votes Act 4.1 — the double majority (standing W10): a house passes a
 * measure only when yea outweighs nay by its standing AND outnumbers it by
 * head. What the world does: one heavy member for, five lighter ones over
 * the head floor against — yea by standing, nay by head — fails, and the
 * count says by head; the same ballots counted by standing alone carry.
 * Bound on the floor's `doubleMajority`, the count a house citing 4.1 is
 * counted by.
 *
 * The Votes Act 4.4 — by standing: a house passes a measure when, among
 * the ballots cast, yea outweighs nay by the house's standing (standing
 * W8, a clause test). What the world does: one member heavy in standing
 * outweighs two light ones who oppose — heads do not count here — and the
 * same three ballots reversed fail. Bound on `VoteLogic.houseCount`, the
 * count every standing-counted house reads.
 *
 * ⚠ The probe's plan named the double majority (4.1); the floor does not
 * count heads until W10, so its test could not pass here — swapped for the
 * provision the shipped count enforces (plan § Drive record).
 */

import '../../../test-bootstrap';
import { describe, expect, beforeEach, afterEach, vi } from 'vitest';
import { Idea } from '../../lib/stuff/Idea';
import { StuffApi } from '../stuff';
import { ExecutionContextApi } from '../execution-context';
import { PlayerApi } from '../player';
import { WorldClockApi } from '../worldclock';
import { StandingApi } from '../standing';
import { PersistApi } from '../persist';
import { VoteApi, type OwnedVoteSpec } from '../vote';
import type { RollRef } from '../../lib/vote/Vote';
import { Document } from '../../lib/persistence/Document';
import { Collections } from '../../lib/persistence/Collections';
import { makeStuff, makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import { installRecordTestDb, type RecordTestDb } from '../../lib/persistence/__tests__/record-test-db';
import { installKeptFake } from '../../lib/document/__tests__/kept-fake';
import { FloorLogic } from '../../platform/idea/api/FloorLogic';
import type { User } from '../../lib/identity/User';
import type { Stuff } from '../../lib/stuff/Stuff';
import { lawTest } from '../../lib/governance/__tests__/law-test';
import { LawClause } from '../../lib/governance/LawBinding';
import { HouseCount, type HouseBallot, type HouseMember, type HouseRule } from '../../lib/vote/HouseCount';

const AVATAR = '/platform/agent/Avatar/';
const WEEK = 7 * 86_400;
const RULE = { carryShare: 1 / 3, quorumShare: 1 / 3, buildPeriodS: WEEK };

class Member extends Idea {
  public account = '';
  public getUser(): User | undefined {
    const id = this.account;
    return { _id: id, anonymous: false, compactCharacterId: () => `${id}-1` } as unknown as User;
  }
  public getIsGuest(): boolean {
    return false;
  }
  public getPlayerId(): string {
    return `${this.account}-1`;
  }
}

let db: RecordTestDb;
let nowS = 1_000_000;

function member(account: string, standing: number): Member {
  const m = makeStuffAtPath(() => new Member(), `${AVATAR}${account}-1`);
  m.account = account;
  db.seed(Collections.Users, [{ _id: account, playerIds: [`${account}-1`] }]);
  StandingApi.stageStandingForTest(`${AVATAR}${account}-1`, 'capital', standing);
  return m;
}

function asFloor<T>(actor: Stuff | null, fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(makeStuff(() => new FloorLogic()), 'test', fn, actor ? { acting: { actor } } : { acting: { system: 'test' } });
}

const roll: RollRef = { source: { kind: 'stock', stock: 'capital' }, weighs: 'standing' };
const bill = (n: number): OwnedVoteSpec => ({
  question: `Bill ${n}, version 1`,
  answers: ['support', 'oppose'],
  where: { under: `/test/body/bills/${n}`, as: { folder: 'votes', n: 1 } },
  secrecy: 'public',
  counting: 'standing',
  electorate: 'compact',
  wipedWithAccounts: true,
});

describe('the Votes Act 4.4 — by standing', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    db = installRecordTestDb();
    db.reset();
    installKeptFake();
    Document.setMarshallerResolver(() => undefined, async () => undefined);
    vi.stubEnv('SESSION_SECRET', 'votes-act-law-test-secret');
    PersistApi._resetEncryptionKeyForTest();
    nowS = 1_000_000;
    // The floor's votes run on the WALL clock (front-page D1): `nowS` is a real second.
    vi.spyOn(WorldClockApi, 'wallNowMs').mockImplementation(() => nowS * 1000);
    vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation(((s: unknown) => s instanceof Member) as never);
  });
  afterEach(() => {
    for (const who of ['wren', 'juno', 'moss']) StandingApi.stageStandingForTest(`${AVATAR}${who}-1`, 'capital', null);
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    PersistApi._resetEncryptionKeyForTest();
    StuffApi.clearAll();
  });

  lawTest(LawClause.ByStanding, 'yea outweighs nay by standing, not by head', async (play) => {
    const wren = member('wren', 900);
    const juno = member('juno', 300);
    const moss = member('moss', 300);
    const passes = await asFloor(null, () => VoteApi.askOwned(bill(12)));
    const fails = await asFloor(null, () => VoteApi.askOwned(bill(13)));
    await asFloor(wren, () => VoteApi.cast(passes, 1));
    await asFloor(juno, () => VoteApi.cast(passes, 2));
    await asFloor(moss, () => VoteApi.cast(passes, 2));
    await asFloor(wren, () => VoteApi.cast(fails, 2));
    await asFloor(juno, () => VoteApi.cast(fails, 1));
    await asFloor(moss, () => VoteApi.cast(fails, 1));
    nowS += WEEK; // every position has built to its full weight

    const floor = makeStuff(() => new FloorLogic());
    const count = (n: string) => play.as(juno, () => VoteApi.houseCount(n, roll, RULE), floor);
    const one = await count(passes);
    expect(one).toMatchObject({ total: 1500, support: 900, oppose: 600 });
    expect(one.carries()).toBe(true); // one yea outweighs two nays
    const other = await count(fails);
    expect(other).toMatchObject({ support: 600, oppose: 900 });
    expect(other.carries()).toBe(false); // two yeas do not outweigh one nay
  });

  lawTest(LawClause.DoubleMajority, 'yea by standing, nay by head: fails, and says which', async (play) => {
    const juno = member('juno', 3400);
    const floor = makeStuff(() => new FloorLogic()) as unknown as {
      doubleMajority(ballots: readonly HouseBallot[], roll: readonly HouseMember[], rule: HouseRule): HouseCount;
    };
    const labor: HouseMember[] = [{ subject: 'juno', scalar: 3400 }, ...['a', 'b', 'c', 'd', 'e'].map((subject) => ({ subject, scalar: 240 }))];
    const ballots: HouseBallot[] = [
      { subject: 'juno', answer: 1, sinceS: 0 },
      ...['a', 'b', 'c', 'd', 'e'].map((subject) => ({ subject, answer: 2, sinceS: 0 })),
    ];
    const rule: HouseRule = { ...RULE, atS: WEEK, method: { kind: 'double-majority', headFloor: 100 } };
    const count = await play.as(juno, () => floor.doubleMajority(ballots, labor, rule), floor);
    expect(count).toMatchObject({ support: 3400, oppose: 1200, headsFor: 1, headsAgainst: 5 });
    expect(count.carries()).toBe(false); // yea by standing, nay by head
    expect(count.failedBy()).toBe('head');
    expect(new HouseCount(ballots, labor, { ...RULE, atS: WEEK }).carries()).toBe(true); // by standing alone
  });
});
