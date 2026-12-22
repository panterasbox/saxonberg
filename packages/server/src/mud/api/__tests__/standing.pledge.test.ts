/**
 * Pledges and moderation pay (standing plan W3, D13–D15):
 *
 *  - a report resolved from a seat B.1 names pays its resolver's account
 *    Make — at once when it stands already (a dismissal, an act with no
 *    hold), else pledged by the seat's organization;
 *  - a pledge mints when its resolution stands — a hold ended unchallenged
 *    (found on the next read, never a timer), a case pleaded, upheld or
 *    varied — and is released when the act is lifted; a lifted act's Play
 *    line is reversed;
 *  - the weekly cap (400) applies in the week of the mint;
 *  - a merit award is pledged by the executive, refused past its ceiling
 *    with what is left, and minted at the week's close;
 *  - the pledge book reads by body, beside the ceiling and this week's mint;
 *  - a replayed fold has the same book.
 *
 * ⚠ Paths are synthetic (`/test/**`) beside the law's own bodies.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StandingApi } from '../standing';
import type { StandingFact } from '../standing';
import ModerationEvent from '../../lib/moderation/ModerationEvent';
import { ModerationApi } from '../moderation';
import type { Finality } from '../moderation';
import { CompactApi } from '../compact';
import { DocumentApi } from '../document';
import { PersistApi } from '../persist';
import { StuffApi } from '../stuff';
import { AccessApi } from '../access';
import { AppApi } from '../app';
import { PlayerApi } from '../player';
import { ExecutionContextApi } from '../execution-context';
import LedgerStandings from '../../platform/idea/standings/LedgerStandings';
import { StandingLogic } from '../../platform/idea/api/StandingLogic';
import LawCatalogue from '../../platform/idea/catalogue/LawCatalogue';
import { AwardClause } from '../../lib/governance/Law';
import StandingLine from '../../lib/standing/StandingLine';
import LaborEvent from '../../lib/standing/LaborEvent';
import { User } from '../../lib/identity/User';
import { AccountLink } from '../../lib/identity/AccountLink';
import { Idea } from '../../lib/stuff/Idea';
import type { Stuff } from '../../lib/stuff/Stuff';
import { makeStuffAtPath } from '../../lib/security/__tests__/test-setup';

const AV = '/platform/agent/Avatar/';
const A = `${AV}a`;
const B = `${AV}b`;
const H = 14 * 86_400;
const CONSTABULARY = '/compact/executive/organization/constabulary';
const EXECUTIVE = '/compact/executive';

const ref = (provision: string) => ({ citation: `standing-act/${provision}`, provision, title: 'The Standing Act', version: 'v1', text: '' });
const MOD_PAY = new AwardClause(ref('B.1'), 'report-resolved', 'make', 20, 400, false, true, null, null, [CONSTABULARY], null, null);
const MERIT = new AwardClause(ref('B.3'), 'merit', 'make', null, null, false, true, null, null, [], EXECUTIVE, 2000);

function user(id: string, playerIds: string[]): User {
  const u = new User();
  u._id = id as never;
  u.playerIds = playerIds;
  u.compactPlayerId = playerIds[0];
  return u;
}
const USERS = [user('u1', ['a']), user('u2', ['b'])];

let saved: StandingLine[];
let now: number;
let standings: LedgerStandings;
let finality: Record<number, Finality>;
let pm: Stuff;

const logic = (): StandingLogic => StuffApi.singletonSync('/platform/idea/api/standing', () => new StandingLogic());
const asApi = <T>(fn: () => Promise<T>, actor?: Stuff): Promise<T> =>
  ExecutionContextApi.runRoot(StandingApi, 'test', fn, actor ? { acting: { actor } } : { acting: { system: 'test' } }) as Promise<T>;
const resolved = (entry: number, final: boolean, subject = A): Promise<number> =>
  asApi(() => logic().fact({ kind: 'report-resolved', subject, act: `moderation:${entry}`, seat: CONSTABULARY, final } satisfies StandingFact));
const make = (subject = A): number => StandingApi.standingOf(subject, 'labor').scalar;
const book = async (body?: string): Promise<string[]> => {
  const answer = await asApi(() => logic().pledges(body));
  return answer.ok ? answer.lines : [];
};
const award = (units: string, who = 'wren') => asApi(() => logic().award('make', who, units, 'surveyed the harbor'), pm);

/** A query the logic makes of the ledger, answered from what was saved. */
function matches(line: StandingLine, q: Record<string, unknown>): boolean {
  return Object.entries(q).every(([k, v]) => {
    const got = (line as unknown as Record<string, unknown>)[k];
    if (v && typeof v === 'object') {
      const o = v as { $in?: unknown[]; $gte?: number; $lt?: number };
      if (o.$in) return o.$in.includes(got);
      return typeof got === 'number' && (o.$gte === undefined || got >= o.$gte) && (o.$lt === undefined || got < o.$lt);
    }
    return got === v;
  });
}

beforeEach(async () => {
  // No account here has an outside account linked (D31): the ledger's
  // re-answer reads the account's links and finds none.
  vi.spyOn(AccountLink, 'find').mockResolvedValue([]);
  StuffApi.clearAll();
  saved = [];
  finality = {};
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
  vi.spyOn(StandingLine, 'numbered').mockImplementation(async (n) => saved.find((l) => l.n === n) ?? null);
  vi.spyOn(StandingLine, 'find').mockImplementation((async (q: Record<string, unknown>) => saved.filter((l) => matches(l, q))) as never);
  vi.spyOn(AppApi, 'setting').mockImplementation(((key: string) => {
    if (key === 'standing.halfLifeSeconds') return String(H);
    if (key === 'standing.week.opens') return JSON.stringify({ day: 'saturday', hour: 10, zone: 'America/Los_Angeles' });
    return undefined;
  }) as never);
  vi.spyOn(LawCatalogue.prototype, 'awards').mockImplementation(async (trigger?: string) =>
    [MOD_PAY, MERIT].filter((c) => trigger === undefined || c.getTrigger() === trigger));
  vi.spyOn(LawCatalogue.prototype, 'schedule').mockResolvedValue([]);
  vi.spyOn(LawCatalogue.prototype, 'parameter').mockResolvedValue(null);
  vi.spyOn(LaborEvent, 'find').mockResolvedValue([]);
  vi.spyOn(ModerationApi, 'finalityOf').mockImplementation(async (entries) =>
    Object.fromEntries(entries.map((n) => [n, finality[n] ?? 'pending'])));
  vi.spyOn(User, 'findById').mockImplementation((async (id: string) => USERS.find((u) => String(u._id) === id) ?? null) as never);
  vi.spyOn(User, 'find').mockImplementation((async (q: { playerIds?: string }) =>
    USERS.filter((u) => q.playerIds !== undefined && u.playerIds.includes(q.playerIds))) as never);
  vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockReturnValue(undefined);
  vi.spyOn(CompactApi, 'charterBeneficiary').mockResolvedValue(null);
  vi.spyOn(DocumentApi, 'read').mockResolvedValue(null);
  vi.spyOn(AccessApi, 'requireShown').mockImplementation(() => undefined);
  vi.spyOn(AccessApi, 'requireReader').mockImplementation(() => undefined);
  // The Prime Minister keeps Make; Wren is in the world, her Compact character `a`.
  pm = makeStuffAtPath(() => new Idea(), '/test/agent/pm');
  vi.spyOn(CompactApi, 'offices').mockResolvedValue([{ getKey: () => 'prime-minister', getKeeps: () => ['make'] }] as never);
  vi.spyOn(CompactApi, 'holdsOffice').mockImplementation(async (who, office) => office === 'prime-minister' && who === pm);
  const wren = { getUser: () => USERS[0], getPresentation: () => 'Wren' };
  vi.spyOn(PlayerApi, 'findAvatarByName').mockImplementation(((n: string) => (n === 'wren' ? wren : undefined)) as never);
  standings = makeStuffAtPath(() => new LedgerStandings(), '/platform/idea/standings/LedgerStandings');
  await asApi(() => standings.warm());
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('moderation pay (B.1, D14)', () => {
  it('⭐ a dismissal pays at once; a hold is pledged by the seat\'s organization and counts toward nobody', async () => {
    expect(await resolved(10, true)).toBe(1);
    expect(saved[0]).toMatchObject({ stock: 'labor', kind: 'award', holder: A, units: 2000, rule: 'standing-act/B.1', act: 'moderation:10', week: '2026-12-19' });
    expect(await resolved(11, false)).toBe(1);
    expect(saved[1]).toMatchObject({ stock: 'labor', kind: 'pledge', holder: A, body: CONSTABULARY, units: 2000, act: 'moderation:11' });
    expect(make()).toBeCloseTo(20, 9);
    // One resolution pays once.
    expect(await resolved(10, true)).toBe(0);
    expect(await resolved(11, false)).toBe(0);
  });

  it('a seat the law does not name earns no Make; nor does a resolver with no account', async () => {
    expect(await asApi(() => logic().fact({ kind: 'report-resolved', subject: A, act: 'moderation:1', seat: '/test/post', final: true }))).toBe(0);
    expect(await resolved(2, true, '/test/agent/npc')).toBe(0);
    expect(saved).toHaveLength(0);
  });

  it('⭐ a hold that ends unchallenged mints at the next read of the pledge book — no timer', async () => {
    await resolved(11, false);
    expect((await book())[1]).toBe('  moderation   20   1 resolution awaiting its case or hold');
    finality[11] = 'stands';
    const lines = await book();
    expect(saved.at(-1)).toMatchObject({ kind: 'award', cites: 1, units: 2000, rule: 'standing-act/B.1', act: 'moderation:11' });
    expect(lines).toEqual([
      'Pledged Make, outstanding',
      '  moderation   0   0 resolutions awaiting their cases or holds',
      "  executive    0   of a 2,000 ceiling — 0 merit awards vesting at the week's close",
      'Minted this week: 20',
    ]);
    expect(make()).toBeCloseTo(20, 9);
  });

  it('⭐ the court settles it: a plea or an uphold mints; a lift releases, and reverses the beat\'s Play', async () => {
    await resolved(11, false);
    await resolved(12, false);
    saved.push(StandingLine.of({ stock: 'consumer', n: 3, day: '2026-12-21', at: now, kind: 'trope', holder: B, units: 300, rule: 'standing-act/C.7', act: 'beat-12' }));
    await asApi(() => standings.warm());
    await asApi(() => logic().settled('moderation:11', 'stands'));
    await asApi(() => logic().settled('moderation:12', 'lifted', 'beat-12'));
    expect(saved.slice(3).map((l) => [l.kind, l.cites, l.units])).toEqual([
      ['award', 1, 2000],
      ['release', 2, undefined],
      ['reversal', 3, -300],
    ]);
    expect(make()).toBeCloseTo(20, 9);
    expect(StandingApi.standingOf(B, 'consumer').scalar).toBeCloseTo(0, 9);
    // Settled once: a second word changes nothing.
    await asApi(() => logic().settled('moderation:12', 'stands'));
    expect(saved).toHaveLength(6);
  });

  it('⭐ a lift found on read releases the pledge AND reverses the beat\'s Play, as the court\'s word does', async () => {
    await resolved(13, false);
    saved.push(StandingLine.of({ stock: 'consumer', n: 2, day: '2026-12-21', at: now, kind: 'trope', holder: B, units: 300, rule: 'standing-act/C.7', act: 'beat-13' }));
    await asApi(() => standings.warm());
    vi.spyOn(ModerationEvent, 'find').mockResolvedValue([Object.assign(new ModerationEvent(), { n: 13, actId: 'beat-13' })] as never);
    finality[13] = 'lifted';
    await book();
    expect(saved.slice(2).map((l) => [l.kind, l.cites, l.units])).toEqual([
      ['release', 1, undefined],
      ['reversal', 2, -300],
    ]);
    expect(StandingApi.standingOf(B, 'consumer').scalar).toBeCloseTo(0, 9);
  });

  it('⭐ the weekly cap (400) applies in the week of the mint, and the cut says so', async () => {
    for (let i = 0; i < 21; i++) await resolved(100 + i, true);
    expect(saved.map((l) => l.units).slice(19)).toEqual([2000, 0]);
    expect(saved[20]!.outcome).toBe('capped');
    expect(make()).toBeCloseTo(400, 6);
    // A pledge minted next week mints under next week's cap.
    await resolved(200, false);
    now = Date.UTC(2026, 11, 27, 12);
    finality[200] = 'stands';
    await book();
    expect(saved.at(-1)).toMatchObject({ kind: 'award', units: 2000, week: '2026-12-26' });
  });

  it('`standing --ledger --chamber make` groups a week\'s moderation pay into one row', async () => {
    for (let i = 0; i < 3; i++) await resolved(100 + i, true);
    const me = Object.assign(Object.create(Idea.prototype) as Stuff, { getUser: () => USERS[0] });
    vi.spyOn(ExecutionContextApi, 'getActor').mockReturnValue(me);
    vi.spyOn(PlayerApi, 'isAvatarStuff').mockReturnValue(true);
    const answer = await asApi(() => logic().ledger('ledger', 'make'));
    expect(answer).toEqual({ ok: true, lines: ['#m-0001  week of 12-19  moderation pay  +60  Standing Act Sched. B.1 · 3 reports resolved and standing'] });
  });
});

describe('the merit award (B.3, D15)', () => {
  it('⭐ is pledged by the executive, refused past its ceiling with what is left, and minted at the week\'s close', async () => {
    const first = await award('50');
    expect(first.ok).toBe(true);
    expect(saved[0]).toMatchObject({ kind: 'pledge', body: EXECUTIVE, holder: A, units: 5000, rule: 'standing-act/B.3', reason: 'surveyed the harbor' });
    expect(make()).toBe(0);
    expect(await award('2000')).toEqual({
      ok: false,
      reason: 'standing-pledge-ceiling',
      facts: { body: 'executive', ceiling: '2,000', outstanding: '50', left: '1,950' },
    });
    expect((await book('executive'))).toEqual([
      'Pledged Make, outstanding',
      "  executive   50   of a 2,000 ceiling — 1 merit award vesting at the week's close",
      'Minted this week: 0',
    ]);
    // The current week, closed now (W5 — the harness's close); no play kept, so no draw.
    expect(await asApi(() => logic().closeWeek('2026-12-19'))).toEqual({ closed: ['2026-12-19'], minted: 1, drawn: 0 });
    expect(saved[1]).toMatchObject({ kind: 'award', cites: 1, holder: A, units: 5000, display: 'Wren', reason: 'surveyed the harbor' });
    expect(saved[2]).toMatchObject({ kind: 'close', week: '2026-12-19' });
    expect(make()).toBeCloseTo(50, 9);
    // A week closes once.
    expect(await asApi(() => logic().closeWeek('2026-12-19'))).toEqual({ closed: [], minted: 0, drawn: 0 });
  });

  it('reversing an unminted award releases it; the room comes back', async () => {
    await award('1500');
    const answer = await asApi(() => logic().reverse('1', 'ref-1', 'withdrawn'), pm);
    expect(answer.ok).toBe(true);
    expect(saved[1]).toMatchObject({ kind: 'release', cites: 1 });
    expect((await award('2000')).ok).toBe(true);
  });

  it("⭐ the book reads as the requirements' transcript", async () => {
    for (let i = 0; i < 6; i++) await resolved(10 + i, false);
    await award('50');
    expect(await book()).toEqual([
      'Pledged Make, outstanding',
      '  moderation   120   6 resolutions awaiting their cases or holds',
      "  executive     50   of a 2,000 ceiling — 1 merit award vesting at the week's close",
      'Minted this week: 0',
    ]);
    expect((await book('constabulary'))[1]).toMatch(/^ {2}moderation/);
  });

  it('⭐ a replayed fold has the same book', async () => {
    await award('50');
    await resolved(11, false);
    const before = await book();
    await asApi(() => standings.warm());
    expect(await book()).toEqual(before);
  });
});
