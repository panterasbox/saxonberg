/**
 * ⭐⭐ A chamber's roll is TRACKED, and a roll can be read as of an instant
 * (sweep-2 K15, D16, #319).
 *
 *  - the roll a count reads now equals the whole ledger replayed by a plain
 *    walk of every line and every account (the shipped read's own answer);
 *  - everything that moves it keeps it: a line written, an account linking
 *    and unlinking an outside identity, a refold, a stage;
 *  - it reads the accounts that are on it, never every account;
 *  - ⭐ as of an instant: what was earned since is not on it, and what was
 *    held then is, whatever became of it.
 *
 * Every step ends in a recount (`recountTracked`).
 */

import '../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StandingApi, type RollMember, type StandingFact } from '../standing';
import { recountTracked } from './tracked-recount';
import { VoteApi } from '../vote';
import { CompactApi } from '../compact';
import { DocumentApi } from '../document';
import { PersistApi } from '../persist';
import { StuffApi } from '../stuff';
import { AppApi } from '../app';
import { AccessApi } from '../access';
import { ExecutionContextApi } from '../execution-context';
import LedgerStandings from '../../platform/idea/standings/LedgerStandings';
import { StandingLogic } from '../../platform/idea/api/StandingLogic';
import { VoteLogic } from '../../platform/idea/api/VoteLogic';
import LawCatalogue from '../../platform/idea/catalogue/LawCatalogue';
import { AwardClause } from '../../lib/governance/Law';
import StandingLine, { type StandingLineFields } from '../../lib/standing/StandingLine';
import type { Stock } from '../../lib/standing/InfluenceStanding';
import { AccountLink } from '../../lib/identity/AccountLink';
import { SocialApi } from '../social';
import { User } from '../../lib/identity/User';
import { Collections } from '../../lib/persistence/Collections';
import { installRecordTestDb, type RecordTestDb } from '../../lib/persistence/__tests__/record-test-db';
import { Stuff } from '../../lib/stuff/Stuff';
import { makeStuff, makeStuffAtPath } from '../../lib/security/__tests__/test-setup';

const AVATAR = '/platform/agent/Avatar/';
const DAY = 86_400_000;
const H = 14 * 86_400;
const FIRST = new AwardClause(
  { citation: 'standing-act/B.4', provision: 'B.4', title: 'The Standing Act', version: 'v1', text: 'x' },
  'first-arrival', 'play', 10, null, true, false, null, null, [], null, null,
);

let db: RecordTestDb;
let now: number;
let n: number;
/** Outside identity → the account it is linked to. */
let links: Map<string, string>;
let standings: LedgerStandings;

const line = (fields: Partial<StandingLineFields> & Pick<StandingLineFields, 'kind'>): void => {
  n += 1;
  const l = StandingLine.of({ n, day: 'd', at: now, ...fields } as StandingLineFields);
  db.seed(Collections.StandingLedger, [{ _id: `line-${n}`, ...l.toFields() }]);
};
const account = (id: string, ...characters: string[]): void => db.seed(Collections.Users, [{ _id: id, playerIds: characters }]);
const asSystem = <T>(fn: () => Promise<T>): Promise<T> => ExecutionContextApi.runRoot(Stuff, 'test', fn, { acting: { system: 'test' } }) as Promise<T>;
const asVotes = <T>(fn: () => Promise<T>): Promise<T> => ExecutionContextApi.runRoot(makeStuff(() => new VoteLogic()), 'test', fn, { acting: { system: 'test' } }) as Promise<T>;
const asStandingApi = <T>(fn: (logic: StandingLogic) => Promise<T>): Promise<T> => {
  const logic = StuffApi.singletonSync('/platform/idea/api/standing', () => new StandingLogic());
  return ExecutionContextApi.runRoot(StandingApi, 'test', () => fn(logic), { acting: { system: 'test' } }) as Promise<T>;
};
const fact = (f: StandingFact): Promise<number> => asStandingApi((l) => l.fact(f));
const refold = (): Promise<void> => asSystem(() => standings.warm());
const roll = (stock: Stock, at?: number): Promise<RollMember[]> => asVotes(() => StandingApi.rollOf(stock, at));
const who = (members: readonly RollMember[]): string[] => members.map((m) => m.accountKey.slice('account:'.length)).sort();

/** The whole ledger replayed by a plain walk: every line, every account — what the roll must equal. */
function replayed(stock: Stock, at = now): Map<string, number> {
  const rows = db.all(Collections.StandingLedger) as unknown as Array<StandingLineFields>;
  const out = new Map<string, number>();
  for (const user of db.all(Collections.Users) as Array<{ _id: string; playerIds: string[] }>) {
    let units = 0;
    for (const l of rows) {
      if ((l.stock ?? 'capital') !== stock || l.at > at || l.holder === undefined || l.units === undefined) continue;
      if (l.kind === 'pledge' || l.kind === 'release') continue;
      const mine = l.holder.startsWith(AVATAR) ? user.playerIds.includes(l.holder.slice(AVATAR.length)) : links.get(l.holder) === user._id;
      if (!mine) continue;
      const from = l.kind === 'reversal' ? rows.find((r) => r.n === l.cites)! : l;
      const fades = stock !== 'capital' && from.fades !== false;
      units += (l.units - (l.debtPaid ?? 0)) * (fades ? Math.pow(2, -(at - from.at) / 1000 / H) : 1);
    }
    if (units > 1e-9) out.set(user._id, units / 100);
  }
  return out;
}

async function same(at?: number): Promise<void> {
  for (const stock of ['consumer', 'labor', 'capital'] as const) {
    const tracked = new Map((await roll(stock, at)).filter((m) => m.scalar > 1e-9).map((m) => [m.accountKey.slice(8), m.scalar]));
    const plain = replayed(stock, at ?? now);
    expect([...tracked.keys()].sort(), stock).toEqual([...plain.keys()].sort());
    for (const [id, scalar] of plain) expect(tracked.get(id), `${stock} ${id}`).toBeCloseTo(scalar, 9);
  }
  const audit = await recountTracked(StandingLogic, StandingLogic.ROLL);
  expect({ missing: audit.missing, extra: audit.extra }).toEqual({ missing: [], extra: 0 });
}

beforeEach(async () => {
  StuffApi.clearAll();
  // What a holder is told is the inbox's own test.
  vi.spyOn(SocialApi, 'notice').mockResolvedValue(undefined);
  db = installRecordTestDb();
  db.reset();
  now = Date.UTC(2026, 11, 21, 12);
  n = 0;
  links = new Map();
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  vi.spyOn(PersistApi, 'isConnected').mockReturnValue(true);
  vi.spyOn(AppApi, 'setting').mockImplementation(((key: string) => (key === 'standing.halfLifeSeconds' ? String(H) : undefined)) as never);
  vi.spyOn(LawCatalogue.prototype, 'awards').mockImplementation(async (trigger?: string) => (trigger === undefined || trigger === 'first-arrival' ? [FIRST] : []));
  vi.spyOn(CompactApi, 'charterBeneficiary').mockResolvedValue(null);
  vi.spyOn(DocumentApi, 'read').mockResolvedValue(null);
  vi.spyOn(AccessApi, 'requireShown').mockImplementation(() => undefined);
  vi.spyOn(AccountLink, 'of').mockImplementation(async (service, id) => {
    const userId = links.get(`${service}:${id}`);
    return userId === undefined ? null : ({ userId, isFor: (p: string) => p === 'broadcast' } as unknown as AccountLink);
  });
  vi.spyOn(AccountLink, 'forUser').mockImplementation(async (userId) =>
    [...links].filter(([, u]) => u === String(userId)).map(([key]) => {
      const [provider, externalId] = key.split(':');
      return { provider, externalId, emails: [], isFor: (p: string) => p === 'broadcast' } as unknown as AccountLink;
    }));
  standings = makeStuffAtPath(() => new LedgerStandings(), '/platform/idea/standings/LedgerStandings');
  account('ash', 'ash-1', 'ash-2');
  account('bea', 'bea-1');
  account('cal', 'cal-1');
  account('dee', 'dee-1');
  await refold();
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

/** Every kind of line that moves a figure, over the three chambers, on characters and outside identities. */
async function mixed(): Promise<void> {
  line({ stock: 'labor', kind: 'award', holder: `${AVATAR}ash-1`, units: 40_000 });
  line({ stock: 'labor', kind: 'trope', holder: `${AVATAR}ash-2`, units: 700 });
  line({ stock: 'labor', kind: 'award', holder: `${AVATAR}bea-1`, units: 900 });
  now += 2 * DAY;
  line({ stock: 'labor', kind: 'reversal', cites: 3, holder: `${AVATAR}bea-1`, units: -900 });
  line({ stock: 'consumer', kind: 'trope', holder: `${AVATAR}cal-1`, units: 500, debt: 0 });
  line({ stock: 'consumer', kind: 'award', holder: `${AVATAR}bea-1`, units: 1000, fades: false });
  line({ stock: 'consumer', kind: 'award', holder: `${AVATAR}bea-1`, units: 300, debtPaid: 100 });
  line({ stock: 'labor', kind: 'pledge', holder: `${AVATAR}dee-1`, units: 5000, body: '/compact/executive', rule: 'r' });
  line({ stock: 'capital', kind: 'gift', holder: 'twitch:77', units: 500, outcome: 'minted' });
  line({ stock: 'capital', kind: 'gift', holder: 'twitch:88', units: 200, outcome: 'minted' });
  line({ stock: 'capital', kind: 'gift', holder: 'twitch:99', outcome: 'off-air' });
  now += 3 * DAY;
  await refold();
}

describe('the roll — tracked, and equal to the ledger replayed', () => {
  it('⭐⭐ over a mixed ledger, then as each thing that moves it happens', async () => {
    await same();
    await mixed();
    await same();
    expect(who(await roll('labor'))).toEqual(['ash']);
    expect(who(await roll('capital'))).toEqual([]);

    // An identity is linked: what it was given counts from here.
    links.set('twitch:77', 'dee');
    await asStandingApi((l) => l.accountChanged('dee'));
    expect(who(await roll('capital'))).toEqual(['dee']);
    await same();

    // …and unlinked again.
    links.delete('twitch:77');
    await asStandingApi((l) => l.accountChanged('dee'));
    expect(who(await roll('capital'))).toEqual([]);
    await same();

    // A line written as the world runs, for somebody who had none.
    expect(await fact({ kind: 'first-arrival', subject: `${AVATAR}dee-1`, account: 'account:dee' })).toBe(1);
    expect(who(await roll('consumer'))).toEqual(['bea', 'cal', 'dee']);
    await same();

    // The accounts are gone in the night, and the ledger is folded again.
    db.reset();
    account('eve', 'eve-1');
    await refold();
    for (const stock of ['consumer', 'labor', 'capital'] as const) expect(await roll(stock)).toEqual([]);
    await same();
  });

  it('⭐ a stage puts somebody on it and takes them off, and a refold keeps the stage', async () => {
    StandingApi.stageStandingForTest(`${AVATAR}cal-1`, 'capital', 100);
    expect(await roll('capital')).toEqual([{ accountKey: 'account:cal', subject: `${AVATAR}cal-1`, scalar: 100 }]);
    await refold();
    expect(who(await roll('capital'))).toEqual(['cal']);
    StandingApi.stageStandingForTest(`${AVATAR}cal-1`, 'capital', null);
    expect(await roll('capital')).toEqual([]);
  });

  it('reads the accounts on it by their characters, never every account', async () => {
    await mixed();
    const find = vi.spyOn(User, 'find');
    await roll('labor');
    expect(find).toHaveBeenCalledTimes(1);
    const filter = find.mock.calls[0]![0] as { playerIds: { $in: string[] } };
    expect(filter.playerIds.$in.sort()).toEqual(['ash-1', 'ash-2', 'bea-1']);
    find.mockClear();
    await roll('capital');
    expect(find).not.toHaveBeenCalled();
  });

  it('is nobody else’s to read', async () => {
    await expect(asSystem(async () => StandingApi.rollOf('labor'))).rejects.toThrow(/denied/);
    expect(typeof VoteApi.rollOf).toBe('function');
  });
});

describe('⭐⭐ #319 — the roll as it stood at an instant', () => {
  it('leaves out what was earned since, and keeps what was held then and lost since', async () => {
    line({ stock: 'labor', kind: 'award', holder: `${AVATAR}ash-1`, units: 10_000 });
    line({ stock: 'labor', kind: 'award', holder: `${AVATAR}bea-1`, units: 6000 });
    now += DAY;
    const close = now;
    now += 1000;
    // After the close: Bea's award is reversed, Cal earns his first, Ash earns more.
    line({ stock: 'labor', kind: 'reversal', cites: 2, holder: `${AVATAR}bea-1`, units: -6000 });
    line({ stock: 'labor', kind: 'award', holder: `${AVATAR}cal-1`, units: 90_000 });
    line({ stock: 'labor', kind: 'award', holder: `${AVATAR}ash-1`, units: 50_000 });
    now += 10 * DAY;
    await refold();

    expect(who(await roll('labor'))).toEqual(['ash', 'cal']);
    const then = new Map((await roll('labor', close)).map((m) => [m.accountKey, m.scalar]));
    expect([...then.keys()].sort()).toEqual(['account:ash', 'account:bea']);
    // Faded to the close, not to now: a day of a fourteen-day half-life.
    expect(then.get('account:ash')).toBeCloseTo(100 * Math.pow(2, -1 / 14), 9);
    expect(then.get('account:bea')).toBeCloseTo(60 * Math.pow(2, -1 / 14), 9);
  });

  it('as of now it is the tracked roll, over the mixed ledger', async () => {
    await mixed();
    links.set('twitch:77', 'dee');
    await asStandingApi((l) => l.accountChanged('dee'));
    await same(now);
    await same(now - 4 * DAY);
  });

  it('a staged figure is read as it stood then', async () => {
    StandingApi.stageStandingForTest(`${AVATAR}cal-1`, 'labor', 40);
    const close = now;
    now += 1000;
    StandingApi.stageStandingForTest(`${AVATAR}cal-1`, 'labor', null);
    StandingApi.stageStandingForTest(`${AVATAR}bea-1`, 'labor', 70);
    expect((await roll('labor', close)).map((m) => [m.accountKey, m.scalar])).toEqual([['account:cal', 40]]);
    expect((await roll('labor')).map((m) => [m.accountKey, m.scalar])).toEqual([['account:bea', 70]]);
  });
});
