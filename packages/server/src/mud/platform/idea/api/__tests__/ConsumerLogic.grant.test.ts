/**
 * ⭐ The consumer grant (floor D29, G22) and the projection it joins (D28):
 * `standingOf = grant + max(0, renown) × participation`. One grant per
 * ACCOUNT, on its Compact character, written when a character first arrives;
 * a second character and every re-entry add nothing; it never decays; and
 * only the arriving body may grant, for its own account — only `CompactLogic`
 * moves it (the move itself is driven through `player compact` in
 * `PlayerCompactController.test.ts`).
 *
 * The store is the in-memory record db; renown is stubbed.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StandingApi } from '../../../../api/standing';
import { RenownApi } from '../../../../api/renown';
import { StuffApi } from '../../../../api/stuff';
import { WorldClockApi } from '../../../../api/worldclock';
import ParticipationStanding, {
  PARTICIPATION_WIDE,
} from '../../../../lib/standing/ParticipationStanding';
import Avatar from '../../../agent/PrimaryAvatar';
import { User } from '../../../../lib/identity/User';
import { makeStuffAtPath, withRootContext, asSystem } from '../../../../lib/security/__tests__/test-setup';
import { installRecordTestDb, type RecordTestDb } from '../../../../lib/persistence/__tests__/record-test-db';

const DAY = 86_400_000;
const T0 = 1_800_000_000_000;
const P1 = '/platform/agent/Avatar/p1';
const P2 = '/platform/agent/Avatar/p2';

let db: RecordTestDb;
let now = T0;

/** A saved account owning `playerIds`, and its key. */
async function account(playerIds: string[]): Promise<{ user: User; key: string }> {
  const user = Object.assign(new User(), { playerIds: [...playerIds] });
  await user.save();
  return { user, key: `account:${String(user._id ?? '')}` };
}

function body(playerId: string, user: User): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${playerId}`);
  av.setPlayerId(playerId);
  av.setUser(user);
  return av;
}

/** The grant, called as the arriving body's first arrival calls it. */
async function arrive(av: Avatar, subject: string, key: string): Promise<boolean> {
  return withRootContext(av, 'recordFirstArrival', () => StandingApi.grant('consumer', subject, key));
}

const scalar = (subject: string): number => asSystem(() => StandingApi.standingOf(subject, 'consumer').scalar);
const grantRows = (): Array<Record<string, unknown>> =>
  db.all('participation_events').filter((r) => r.kind === 'grant');

beforeEach(() => {
  StuffApi.clearAll();
  db = installRecordTestDb();
  now = T0;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  WorldClockApi._setNowProviderForTesting(() => 4242);
  ParticipationStanding._resetForTesting();
  vi.spyOn(RenownApi, 'renownOf').mockReturnValue(0);
});

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
  ParticipationStanding._resetForTesting();
  db.reset();
  StuffApi.clearAll();
});

describe('the consumer grant', () => {
  it('⭐ a first character’s first arrival grants its account 1, on the Compact character', async () => {
    const { user, key } = await account(['p1']);
    expect(await arrive(body('p1', user), P1, key)).toBe(true);
    expect(scalar(P1)).toBe(1);
    expect(grantRows()).toEqual([expect.objectContaining({ subject: P1, account: key, kind: 'grant' })]);
  });

  it('⭐ a second character adds nothing — the account already has its grant', async () => {
    const { user, key } = await account(['p1', 'p2']);
    await arrive(body('p1', user), P1, key);
    // p2 arrives for the first time; its account's Compact character is still p1.
    expect(await arrive(body('p2', user), P1, key)).toBe(false);
    expect(scalar(P1)).toBe(1);
    expect(scalar(P2)).toBe(0);
    expect(grantRows()).toHaveLength(1);
  });

  it('re-entry is a no-op', async () => {
    const { user, key } = await account(['p1']);
    const av = body('p1', user);
    await arrive(av, P1, key);
    expect(await arrive(av, P1, key)).toBe(false);
    expect(await arrive(av, P1, key)).toBe(false);
    expect(grantRows()).toHaveLength(1);
    expect(scalar(P1)).toBe(1);
  });

  it('two arrivals of one account at once write one grant (the queue)', async () => {
    const { user, key } = await account(['p1', 'p2']);
    const [a, b] = await Promise.all([arrive(body('p1', user), P1, key), arrive(body('p2', user), P1, key)]);
    expect([a, b].filter(Boolean)).toHaveLength(1);
    expect(grantRows()).toHaveLength(1);
  });

  it('never decays: a year on, and through a full pass, it still reads 1', async () => {
    const { user, key } = await account(['p1']);
    await arrive(body('p1', user), P1, key);
    now = T0 + 365 * DAY;
    expect(scalar(P1)).toBe(1);
    await StandingApi.recompute('consumer', { full: true });
    expect(scalar(P1)).toBe(1);
    // …and is rebuildable: drop the aggregate, replay the log.
    ParticipationStanding._resetForTesting();
    await StandingApi.recompute('consumer', { full: true });
    expect(scalar(P1)).toBe(1);
  });

  it('a body may grant only its own account, on its own Compact character', async () => {
    const { user, key } = await account(['p1']);
    const other = await account(['p9']);
    const av = body('p1', user);
    await expect(arrive(av, P1, other.key)).rejects.toThrow();
    await expect(arrive(av, '/platform/agent/Avatar/p9', key)).rejects.toThrow();
    await expect(async () => asSystem(() => StandingApi.grant('consumer', P1, key))).rejects.toThrow();
    expect(grantRows()).toHaveLength(0);
  });

  it('only CompactLogic moves a grant', async () => {
    const { user, key } = await account(['p1', 'p2']);
    await arrive(body('p1', user), P1, key);
    await expect(async () => asSystem(() => StandingApi.regrant('consumer', key, P2))).rejects.toThrow();
    expect(grantRows()[0]?.subject).toBe(P1);
  });
});

describe('standingOf = grant + max(0, renown) × participation (floor D28)', () => {
  /** A played figure, flat (the test seam: a point with no instant). */
  const played = (subject: string, value: number): void =>
    ParticipationStanding._putForTesting(ParticipationStanding.key(subject, PARTICIPATION_WIDE), value);

  it('adds the grant to the played term', async () => {
    const { user, key } = await account(['p1']);
    await arrive(body('p1', user), P1, key);
    played(P1, 3);
    vi.spyOn(RenownApi, 'renownOf').mockReturnValue(2);
    expect(scalar(P1)).toBe(1 + 2 * 3);
  });

  it('negative renown clamps the played term to zero, never the grant', async () => {
    const { user, key } = await account(['p1']);
    await arrive(body('p1', user), P1, key);
    played(P1, 3);
    vi.spyOn(RenownApi, 'renownOf').mockReturnValue(-5);
    expect(scalar(P1)).toBe(1);
  });

  it('with no grant and no play, it is zero', () => {
    expect(scalar(P2)).toBe(0);
  });
});
