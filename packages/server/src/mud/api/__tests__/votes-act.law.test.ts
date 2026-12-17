/**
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
import { Quantity } from '../../lib/quantity';
import { Document } from '../../lib/persistence/Document';
import { Collections } from '../../lib/persistence/Collections';
import { makeStuff, makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import { installRecordTestDb, type RecordTestDb } from '../../lib/persistence/__tests__/record-test-db';
import { FloorLogic } from '../../platform/idea/api/FloorLogic';
import type { User } from '../../lib/identity/User';
import type { Stuff } from '../../lib/stuff/Stuff';
import { lawTest } from '../../lib/governance/__tests__/law-test';
import { LawClause } from '../../lib/governance/LawBinding';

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
  about: `floor:bill:${n}:1`,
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
    Document.setMarshallerResolver(() => undefined, async () => undefined);
    vi.stubEnv('SESSION_SECRET', 'votes-act-law-test-secret');
    PersistApi._resetEncryptionKeyForTest();
    nowS = 1_000_000;
    vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => Quantity.of(nowS, 's'));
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
    const count = (n: number) => play.as(juno, () => VoteApi.houseCount(n, roll, RULE), floor);
    const one = await count(passes);
    expect(one).toMatchObject({ total: 1500, support: 900, oppose: 600 });
    expect(one.carries()).toBe(true); // one yea outweighs two nays
    const other = await count(fails);
    expect(other).toMatchObject({ support: 600, oppose: 900 });
    expect(other.carries()).toBe(false); // two yeas do not outweigh one nay
  });
});
