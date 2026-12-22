/**
 * Play earns (standing plan W2, D12, D17–D19): milestones by first walk,
 * Schedule C by trope match, and debt.
 *
 *  - a milestone pays once per account, matched by path prefix, and is said
 *    once; a walker with no account (an NPC) pays nothing;
 *  - a scheduled trope pays its chooser only between two accounts — never
 *    between one account's characters, never with an NPC counterparty;
 *  - only the adopted version pays (an edited trope's digest does not);
 *  - the weekly caps cut, and the cut line says `capped`;
 *  - a debt is recorded (to the ceiling) and said once; later earnings pay it
 *    first; membership never pays it;
 *  - Keeping the Peace pays a private seat's resolver, never a seat the law
 *    pays Make for, never a resolver who owns the place.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StandingApi } from '../standing';
import type { StandingFact, TropeMatch } from '../standing';
import { CompactApi } from '../compact';
import { DocumentApi } from '../document';
import { PersistApi } from '../persist';
import { StuffApi } from '../stuff';
import { AccessApi } from '../access';
import { AppApi } from '../app';
import { PlayerApi } from '../player';
import { ParcelApi } from '../parcel';
import { CommandApi } from '../command';
import { MessageApi } from '../message';
import { MixinApi } from '../mixin';
import { Mml } from '../mml';
import { ExecutionContextApi } from '../execution-context';
import LedgerStandings from '../../platform/idea/standings/LedgerStandings';
import { StandingLogic } from '../../platform/idea/api/StandingLogic';
import LawCatalogue from '../../platform/idea/catalogue/LawCatalogue';
import { AwardClause, ScheduleEntry } from '../../lib/governance/Law';
import StandingLine from '../../lib/standing/StandingLine';
import { User } from '../../lib/identity/User';
import { AccountLink } from '../../lib/identity/AccountLink';
import { Stuff } from '../../lib/stuff/Stuff';
import { makeStuffAtPath } from '../../lib/security/__tests__/test-setup';

const AV = '/platform/agent/Avatar/';
const A = `${AV}a`;
const B = `${AV}b`;
const B2 = `${AV}b2`;
const DAVE = '/test/lounge/agent/dave'; // an NPC: no account
const H = 14 * 86_400;

const ref = (provision: string, text = '') => ({
  citation: `standing-act/${provision}`,
  provision,
  title: 'The Standing Act',
  version: 'v1',
  text,
});
const MEMBERSHIP = new AwardClause(ref('B.4'), 'first-arrival', 'play', 10, null, true, false, null, null, [], null, null);
const BAR = new AwardClause(ref('B.2'), 'first-walk', 'play', 2, null, true, true, '/test/lounge/place/bar', "Dave's Bar", [], null, null);
const MARKET = new AwardClause(ref('B.2'), 'first-walk', 'play', 3, null, true, true, '/test/market', 'Market Street', [], null, null);
const MOD_PAY = new AwardClause(ref('B.1'), 'report-resolved', 'make', 20, 400, false, true, null, null, ['/compact/executive/organization/constabulary'], null, null);
const WORD = new ScheduleEntry(ref('C.3'), 'the-word-kept', 'morality-commons', 'promiser', 'every', 3, 15, false, 'w1');
const BROKEN = new ScheduleEntry(ref('C.8'), 'the-broken-promise', 'morality-commons', 'promiser', 'every', 3, null, true, 'b1');
const PEACE = new ScheduleEntry(ref('C.7'), 'keeping-the-peace', 'morality-commons', 'resolver', 'every', 3, 15, false, 'p1');

function user(id: string, playerIds: string[]): User {
  const u = new User();
  u._id = id as never;
  u.playerIds = playerIds;
  u.compactPlayerId = playerIds[0];
  return u;
}
const USERS = [user('u1', ['a']), user('u2', ['b', 'b2'])];

let saved: StandingLine[];
let now: number;
let standings: LedgerStandings;
let told: Array<{ reason: string; facts: Record<string, unknown> }>;

const logic = (): StandingLogic => StuffApi.singletonSync('/platform/idea/api/standing', () => new StandingLogic());
const asApi = <T>(fn: () => Promise<T>): Promise<T> =>
  ExecutionContextApi.runRoot(StandingApi, 'test', fn, { acting: { system: 'test' } }) as Promise<T>;
const fact = (f: StandingFact): Promise<number> => asApi(() => logic().fact(f));
const match = (m: Partial<TropeMatch> & Pick<TropeMatch, 'key' | 'binding'>): Promise<number> =>
  asApi(() =>
    logic().tropeMatched({
      title: 'The Word Kept',
      digest: 'w1',
      beat: 'keep',
      params: {},
      factor: 1,
      actId: `act-${Math.random()}`,
      at: 1,
      ...m,
    }),
  );
const play = (subject = A): number => StandingApi.standingOf(subject, 'consumer').scalar;

beforeEach(async () => {
  // No account here has an outside account linked (D31): the ledger's
  // re-answer reads the account's links and finds none.
  vi.spyOn(AccountLink, 'find').mockResolvedValue([]);
  StuffApi.clearAll();
  saved = [];
  told = [];
  now = Date.UTC(2026, 11, 21, 12); // Monday 2026-12-21 — the week of 12-19
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  vi.spyOn(PersistApi, 'isConnected').mockReturnValue(true);
  vi.spyOn(StandingLine, 'all').mockImplementation(async () => [...saved]);
  vi.spyOn(StandingLine, 'lastNumber').mockImplementation(async () => saved.reduce((m, l) => Math.max(m, l.n), 0));
  vi.spyOn(StandingLine.prototype, 'save').mockImplementation(async function (this: StandingLine) {
    saved.push(this);
  });
  vi.spyOn(StandingLine, 'ofHolders').mockImplementation(async (holders) =>
    saved.filter((l) => l.holder !== undefined && holders.includes(l.holder)).sort((a, b) => b.n - a.n));
  vi.spyOn(AppApi, 'setting').mockImplementation(((key: string) => {
    if (key === 'standing.halfLifeSeconds') return String(H);
    if (key === 'standing.week.opens') return JSON.stringify({ day: 'saturday', hour: 10, zone: 'America/Los_Angeles' });
    if (key === 'standing.play.weeklyCap') return '35';
    if (key === 'standing.play.debtCeiling') return '35';
    return undefined;
  }) as never);
  vi.spyOn(LawCatalogue.prototype, 'awards').mockImplementation(async (trigger?: string) =>
    [MEMBERSHIP, BAR, MARKET, MOD_PAY].filter((c) => trigger === undefined || c.getTrigger() === trigger));
  vi.spyOn(LawCatalogue.prototype, 'schedule').mockImplementation(async (key?: string) =>
    [WORD, BROKEN, PEACE].filter((e) => key === undefined || e.getTrope() === key));
  vi.spyOn(User, 'findById').mockImplementation((async (id: string) => USERS.find((u) => String(u._id) === id) ?? null) as never);
  vi.spyOn(User, 'find').mockImplementation((async (q: { playerIds?: string }) =>
    USERS.filter((u) => q.playerIds !== undefined && u.playerIds.includes(q.playerIds))) as never);
  vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockReturnValue(undefined);
  vi.spyOn(CompactApi, 'charterBeneficiary').mockResolvedValue(null);
  vi.spyOn(DocumentApi, 'read').mockResolvedValue(null);
  vi.spyOn(AccessApi, 'requireShown').mockImplementation(() => undefined);
  vi.spyOn(AccessApi, 'requireReader').mockImplementation(() => undefined);
  vi.spyOn(ParcelApi, 'ownerOf').mockResolvedValue(null);
  // Telling: every character is "in the world"; record what the row would say.
  const body = { getPresentation: () => 'Dave' } as unknown as Stuff;
  vi.spyOn(StuffApi, 'findByIdentityPath').mockReturnValue([body]);
  vi.spyOn(MixinApi, 'isSensor').mockReturnValue(true);
  vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (reason, facts) => {
    told.push({ reason, facts: { ...facts } });
    return { line: Mml.text(reason), topic: 'self.standing' };
  });
  const scene = { topic: () => scene, toSelf: () => scene, send: () => undefined };
  vi.spyOn(MessageApi, 'scene').mockReturnValue(scene as never);
  standings = makeStuffAtPath(() => new LedgerStandings(), '/platform/idea/standings/LedgerStandings');
  await asApi(() => standings.warm());
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('milestones (B.2) — a first walk', () => {
  it("⭐ pays once per account by path prefix, and is said once: \"You've found Dave's Bar.\"", async () => {
    expect(await fact({ kind: 'first-walk', subject: A, place: '/test/lounge/place/bar' })).toBe(1);
    expect(saved[0]).toMatchObject({ stock: 'consumer', kind: 'award', holder: A, units: 200, rule: 'standing-act/B.2', label: "Dave's Bar" });
    expect(told).toEqual([{ reason: 'standing-milestone', facts: { place: "Dave's Bar" } }]);
    // Out and in again — and a second character of the same account: nothing, said nothing.
    expect(await fact({ kind: 'first-walk', subject: A, place: '/test/lounge/place/bar' })).toBe(0);
    expect(told).toHaveLength(1);
    // A place under a milestone's prefix is that milestone; a look-alike path is not.
    expect(await fact({ kind: 'first-walk', subject: A, place: '/test/market/place/street' })).toBe(1);
    expect(await fact({ kind: 'first-walk', subject: A, place: '/test/lounge/place/barn' })).toBe(0);
    expect(play()).toBeCloseTo(5, 9);
  });

  it('a walker with no account — an NPC — pays nothing', async () => {
    expect(await fact({ kind: 'first-walk', subject: DAVE, place: '/test/lounge/place/bar' })).toBe(0);
    expect(saved).toHaveLength(0);
    expect(told).toHaveLength(0);
  });
});

describe('Schedule C — a trope match (D18)', () => {
  it('⭐ the Word Kept pays its promiser between two accounts, and says nothing', async () => {
    expect(await match({ key: 'the-word-kept', binding: { promiser: A, promisee: B } })).toBe(1);
    expect(saved[0]).toMatchObject({ kind: 'trope', holder: A, units: 300, rule: 'standing-act/C.3', week: '2026-12-19', label: 'The Word Kept' });
    expect(told).toHaveLength(0);
  });

  it('⭐ one account\'s characters pay each other nothing (B2 completes B\'s run)', async () => {
    expect(await match({ key: 'the-word-kept', binding: { promiser: B2, promisee: B } })).toBe(0);
    expect(saved).toHaveLength(0);
  });

  it('⭐ an NPC counterparty pays nothing', async () => {
    vi.mocked(StuffApi.findByIdentityPath).mockReturnValue([]);
    expect(await match({ key: 'the-word-kept', binding: { promiser: A, promisee: DAVE } })).toBe(0);
    expect(saved).toHaveLength(0);
  });

  it('⭐ an edited trope stops paying until the law adopts it (the digest is the version)', async () => {
    expect(await match({ key: 'the-word-kept', digest: 'w2', binding: { promiser: A, promisee: B } })).toBe(0);
    expect(saved).toHaveLength(0);
  });

  it('⭐ the weekly caps cut, and the cut says so', async () => {
    for (let i = 0; i < 6; i++) await match({ key: 'the-word-kept', binding: { promiser: A, promisee: B } });
    expect(saved.map((l) => l.units)).toEqual([300, 300, 300, 300, 300, 0]);
    expect(saved[5]!.outcome).toBe('capped');
    expect(play()).toBeCloseTo(15, 9);
    // `standing --ledger --chamber play`: one row for the week — units summed, matches counted.
    const me = Object.assign(Object.create(Stuff.prototype) as Stuff, { getUser: () => USERS[0] });
    vi.spyOn(ExecutionContextApi, 'getActor').mockReturnValue(me);
    vi.spyOn(PlayerApi, 'isAvatarStuff').mockReturnValue(true);
    const answer = await asApi(() => logic().ledger('ledger', 'play'));
    expect(answer).toEqual({ ok: true, lines: ['#p-0001  week of 12-19  the Word Kept  +15  Schedule C.3 · 6 matches'] });
  });

  it('the all-tropes cap (C.1) cuts across entries', async () => {
    vi.mocked(AppApi.setting).mockImplementation(((key: string) =>
      key === 'standing.week.opens' ? JSON.stringify({ day: 'saturday', hour: 10, zone: 'America/Los_Angeles' })
      : key === 'standing.play.weeklyCap' ? '4'
      : key === 'standing.play.debtCeiling' ? '35'
      : undefined) as never);
    await match({ key: 'the-word-kept', binding: { promiser: A, promisee: B } });
    await match({ key: 'keeping-the-peace', title: 'Keeping the Peace', digest: 'p1', beat: 'resolve', binding: { resolver: A }, params: { seat: '/test/post/idea/post', node: 'channel:help' } });
    expect(saved.map((l) => [l.units, l.outcome])).toEqual([[300, undefined], [100, 'capped']]);
  });

  it('the week is the Standing Act\'s: a match after Saturday 10:00 Pacific is the next week\'s', async () => {
    now = Date.UTC(2026, 11, 26, 18, 30); // Saturday 2026-12-26 10:30 PST
    await match({ key: 'the-word-kept', binding: { promiser: A, promisee: B } });
    expect(saved[0]!.week).toBe('2026-12-26');
  });
});

describe('debt (D19)', () => {
  it('⭐ the Broken Promise records a debt, said once; the next word kept pays it first; membership is untouched', async () => {
    await fact({ kind: 'first-arrival', subject: A, account: 'account:u1' });
    expect(await match({ key: 'the-broken-promise', title: 'The Broken Promise', digest: 'b1', beat: 'break', binding: { promiser: A, promisee: B } })).toBe(1);
    expect(saved[1]).toMatchObject({ kind: 'trope', units: 0, debt: 300 });
    expect(told).toEqual([{ reason: 'standing-debt-break', facts: { counterparty: 'Dave', debt: 3 } }]);
    expect(play()).toBe(10); // debt never shrinks your voice
    let parts = await asApi(() => logic().playParts([A]));
    expect(parts.debt).toBe(3);
    // The next word kept pays the debt first.
    await match({ key: 'the-word-kept', binding: { promiser: A, promisee: B } });
    expect(saved[2]).toMatchObject({ units: 300, debtPaid: 300 });
    expect(told).toHaveLength(1); // a payment is never told
    expect(play()).toBe(10);
    parts = await asApi(() => logic().playParts([A]));
    expect(parts).toMatchObject({ membership: 10, debt: 0 });
    // A replayed fold agrees.
    await asApi(() => standings.warm());
    expect(play()).toBe(10);
  });

  it('a debt fades at the half-life, and stops at the ceiling', async () => {
    vi.mocked(AppApi.setting).mockImplementation(((key: string) =>
      key === 'standing.halfLifeSeconds' ? String(H)
      : key === 'standing.week.opens' ? JSON.stringify({ day: 'saturday', hour: 10, zone: 'America/Los_Angeles' })
      : key === 'standing.play.weeklyCap' ? '35'
      : key === 'standing.play.debtCeiling' ? '4'
      : undefined) as never);
    await match({ key: 'the-broken-promise', title: 'The Broken Promise', digest: 'b1', beat: 'break', binding: { promiser: A, promisee: B } });
    await match({ key: 'the-broken-promise', title: 'The Broken Promise', digest: 'b1', beat: 'break', binding: { promiser: A, promisee: B } });
    expect(saved.map((l) => [l.debt, l.outcome])).toEqual([[300, undefined], [100, 'capped']]);
    now += H * 1000;
    expect((await asApi(() => logic().playParts([A]))).debt).toBe(2);
  });
});

describe('Keeping the Peace (D16, D17)', () => {
  const resolve = (seat: string, node = 'channel:/test/post/channels/help') =>
    match({ key: 'keeping-the-peace', title: 'Keeping the Peace', digest: 'p1', beat: 'resolve', binding: { resolver: A }, params: { entry: 7, seat, node } });

  it('⭐ a private seat\'s resolution pays its resolver Play', async () => {
    expect(await resolve('/test/post/idea/post')).toBe(1);
    expect(saved[0]).toMatchObject({ kind: 'trope', holder: A, units: 300, rule: 'standing-act/C.7' });
  });

  it("⭐ drive 8: one Post resolution in Help — a Play line, no Make and no pledge (standing W4)", async () => {
    // The two writes a resolution makes: the ledger's fact, then the beat's match.
    expect(await fact({ kind: 'report-resolved', subject: A, act: 'moderation:7', seat: '/test/post/idea/post', final: false })).toBe(0);
    expect(await resolve('/test/post/idea/post')).toBe(1);
    expect(saved.map((l) => [l.kind, l.stock, l.rule])).toEqual([['trope', 'consumer', 'standing-act/C.7']]);
    expect(saved.some((l) => l.kind === 'pledge' || l.stock === 'labor')).toBe(false);
  });

  it('⭐ a constable\'s resolution pays no Play — the seat earns Make (one act, one chamber)', async () => {
    expect(await resolve('/compact/executive/organization/constabulary')).toBe(0);
    expect(saved).toHaveLength(0);
  });

  it('a resolver who holds title to the place earns no Play', async () => {
    vi.mocked(ParcelApi.ownerOf).mockResolvedValue({ kind: 'player', templatePath: A });
    expect(await resolve('/test/post/idea/post', 'place:/test/post')).toBe(0);
  });
});
