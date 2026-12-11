/**
 * The capital fold (capital-faucet D2, D3): the whole ledger folds into the
 * standing every reader reads synchronously. A line is keyed on a platform
 * identity; the account that has linked it answers for it, derived at the
 * fold — so the same ledger answers a new owner when the link moves.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { InfluenceApi } from '../influence';
import { CompactApi } from '../compact';
import { DocumentApi } from '../document';
import { PersistApi } from '../persist';
import { StuffApi } from '../stuff';
import { AccessApi } from '../access';
import { ExecutionContextApi } from '../execution-context';
import CapitalStandings from '../../platform/idea/standings/CapitalStandings';
import { CapitalLogic } from '../../platform/idea/api/CapitalLogic';
import CapitalLine from '../../lib/standing/CapitalLine';
import type { CapitalLineFields } from '../../lib/standing/CapitalLine';
import { User } from '../../lib/identity/User';
import { TwitchProfile } from '../../lib/identity/TwitchProfile';
import { Stuff } from '../../lib/stuff/Stuff';
import { makeStuffAtPath } from '../../lib/security/__tests__/test-setup';

const WREN = '/platform/agent/Avatar/wren';
const FOUNDER = '/platform/agent/Avatar/bob';

let ledger: CapitalLineFields[];
let standings: CapitalStandings;
/** Twitch id → user id. */
let links: Map<string, string>;
const users: Record<string, { compact: string; twitch?: string }> = {
  u1: { compact: 'wren', twitch: 'tp1' },
  founder: { compact: 'bob' },
};

function line(f: Partial<CapitalLineFields> & Pick<CapitalLineFields, 'n' | 'kind'>): CapitalLineFields {
  return { day: '2026-01-02', at: 1_000 + f.n, ...f };
}

function asSystem<T>(fn: () => Promise<T> | T): Promise<T> {
  return ExecutionContextApi.runRoot(Stuff, 'test', async () => fn(), { acting: { system: 'test' } }) as Promise<T>;
}

function userRow(id: string): User {
  const u = new User();
  u._id = id;
  u.playerIds = [users[id]!.compact];
  (u as unknown as { compactCharacterId: () => string }).compactCharacterId = () => users[id]!.compact;
  if (users[id]!.twitch) u.twitchProfileId = users[id]!.twitch;
  return u;
}

beforeEach(async () => {
  StuffApi.clearAll();
  ledger = [
    line({ n: 1, kind: 'post', version: 1, rate: 1, era: 'beta', edition: '/e/1' }),
    line({ n: 2, kind: 'plus-one', holder: 'charter:match', era: 'beta', units: 100 }),
    line({ n: 3, kind: 'gift', holder: 'twitch:111', outcome: 'minted', era: 'beta', units: 249 }),
    line({ n: 4, kind: 'match', holder: 'charter:match', cites: 3, era: 'beta', units: 249 }),
    line({ n: 5, kind: 'gift', holder: 'twitch:111', outcome: 'minted', era: 'beta', units: 500 }),
    line({ n: 6, kind: 'match', holder: 'charter:match', cites: 5, era: 'beta', units: 500 }),
    line({ n: 7, kind: 'reversal', holder: 'twitch:111', cites: 3, era: 'beta', units: -249 }),
    line({ n: 8, kind: 'reversal', holder: 'charter:match', cites: 4, era: 'beta', units: -249 }),
    line({ n: 9, kind: 'gift', holder: 'twitch:prime', outcome: 'minted', era: 'beta', units: 250 }),
    line({ n: 10, kind: 'gift', holder: 'twitch:999', outcome: 'off-air' }),
  ];
  links = new Map([['111', 'u1']]);
  vi.spyOn(PersistApi, 'isConnected').mockReturnValue(true);
  // The login listener needs the event registry; the login path has its own test.
  vi.spyOn(CapitalLogic.prototype, 'installLoginListener').mockImplementation(() => undefined);
  vi.spyOn(CapitalLine, 'all').mockImplementation(async () => ledger.map((f) => CapitalLine.of(f)));
  vi.spyOn(TwitchProfile, 'findByTwitchUserId').mockImplementation(async (id: string) => {
    const user = links.get(id);
    return user ? ({ _id: users[user]!.twitch } as TwitchProfile) : null;
  });
  vi.spyOn(User, 'find').mockImplementation((async (q: Record<string, unknown>) => {
    const id = Object.keys(users).find((k) => users[k]!.twitch !== undefined && users[k]!.twitch === q['twitchProfileId']);
    return id ? [userRow(id)] : [];
  }) as never);
  vi.spyOn(User, 'findById').mockImplementation((async (id: string) => (users[id] ? userRow(id) : null)) as never);
  vi.spyOn(TwitchProfile, 'findById').mockImplementation((async (id: string) =>
    id === 'tp1' ? ({ _id: 'tp1', twitchUserId: [...links].find(([, u]) => u === 'u1')?.[0] ?? '' } as TwitchProfile) : null) as never);
  vi.spyOn(CompactApi, 'charterBeneficiary').mockResolvedValue({ userId: 'founder' });
  vi.spyOn(DocumentApi, 'read').mockResolvedValue(null);
  vi.spyOn(AccessApi, 'requireShown').mockImplementation(() => undefined);
  vi.spyOn(AccessApi, 'requireReader').mockImplementation(() => undefined);
  standings = makeStuffAtPath(() => new CapitalStandings(), '/platform/idea/standings/CapitalStandings');
  await asSystem(() => standings.warm());
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('the fold', () => {
  it('a supporter answers for their linked identity: two gifts, one reversed', () => {
    expect(InfluenceApi.standingOf(WREN, 'capital').scalar).toBe(5);
  });

  it("the founder's match follows each mint and its reversal, plus one", () => {
    expect(InfluenceApi.standingOf(FOUNDER, 'capital').scalar).toBe(6);
    // supporters + 1 ≤ founder, always (the founder's majority).
    expect(InfluenceApi.standingOf(WREN, 'capital').scalar + 1).toBeLessThanOrEqual(InfluenceApi.standingOf(FOUNDER, 'capital').scalar);
  });

  it("an account's roll-up reads its Compact character", () => {
    expect(InfluenceApi.standingForAccount('account:u1', [WREN, '/platform/agent/Avatar/alt'], 'capital').scalar).toBe(5);
  });

  it('Prime subs and unlinked or off-air lines count for nobody', () => {
    expect(InfluenceApi.standingOf('/platform/agent/Avatar/anyone', 'capital').scalar).toBe(0);
  });

  it('linking moves a holder: the fold answers the new account at once', async () => {
    users['u2'] = { compact: 'ash', twitch: 'tp2' };
    links.set('999', 'u2');
    ledger.push(line({ n: 11, kind: 'gift', holder: 'twitch:999', outcome: 'minted', era: 'beta', units: 300 }));
    await asSystem(() => standings.warm());
    expect(InfluenceApi.standingOf('/platform/agent/Avatar/ash', 'capital').scalar).toBe(3);
    links.delete('999');
    await asSystem(() => standings.warm());
    expect(InfluenceApi.standingOf('/platform/agent/Avatar/ash', 'capital').scalar).toBe(0);
    delete users['u2'];
  });

  it("an era's weight scales what it counts", async () => {
    vi.spyOn(DocumentApi, 'read').mockResolvedValue({ data: { name: 'beta', weight: 0.5 } } as never);
    await asSystem(() => standings.warm());
    expect(InfluenceApi.standingOf(WREN, 'capital').scalar).toBe(2.5);
  });

  it('with no ledger singleton every read is zero', () => {
    StuffApi.clearAll();
    expect(InfluenceApi.standingOf(WREN, 'capital').scalar).toBe(0);
  });
});
