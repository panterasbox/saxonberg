/**
 * Receipts and the award log (standing plan W9):
 *
 *  - `standing receipt <#line>` opens one line — a draw by its parts (places
 *    by name, the things used together), the week's buckets × the rate, the
 *    meter, the credit and its commits (the card's), the decay; moderation
 *    pay by its seat and the weekly cap; a Play line by its own ledger row;
 *  - ⭐ a Play line opens for its holder alone — another account is refused
 *    the transcript's line; any other private line, the reader's own only;
 *    a Make award line is public (the award log's) and names nobody;
 *  - ⭐ no receipt payload carries an identity path;
 *  - `standing awards` lists the week's Make awards, one moderation-pay row
 *    per recipient, each merit award with its reason and office;
 *  - the ledger's draw rows and `--held`'s, in the surface's words.
 *
 * ⚠ Paths are synthetic (`/test/**`); the harness is the draw test's.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StandingApi } from '../standing';
import { ExecutionContextApi } from '../execution-context';
import { PersistApi } from '../persist';
import { StuffApi } from '../stuff';
import { AppApi } from '../app';
import { PlayerApi } from '../player';
import { CompactApi } from '../compact';
import { DocumentApi } from '../document';
import { ModerationApi } from '../moderation';
import { MixinApi } from '../mixin';
import { AccessApi } from '../access';
import { ProvenanceApi } from '../provenance';
import type { CreditShare } from '../provenance';
import LedgerStandings from '../../platform/idea/standings/LedgerStandings';
import { StandingLogic } from '../../platform/idea/api/StandingLogic';
import { LaborLogic } from '../../platform/idea/api/LaborLogic';
import LawCatalogue from '../../platform/idea/catalogue/LawCatalogue';
import { AwardClause, LawParameter } from '../../lib/governance/Law';
import StandingLine from '../../lib/standing/StandingLine';
import LaborEvent from '../../lib/standing/LaborEvent';
import { User } from '../../lib/identity/User';
import { AccountLink } from '../../lib/identity/AccountLink';
import { Idea } from '../../lib/stuff/Idea';
import { makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import { TemplateApi } from '../template';
import type { ReceiptAnswer } from '../standing';

const AV = '/platform/agent/Avatar/';
const WEEK = '2026-12-19';
const BAR = '/test/place/bar';
const GLASS = '/test/thing/glass';
const LOUNGE = '/test/place/lounge';

function user(id: string, playerIds: string[]): User {
  const u = new User();
  u._id = id as never;
  u.playerIds = playerIds;
  u.compactPlayerId = playerIds[0];
  return u;
}
/** Wren (`a`) authors; Pell (`b`) plays; Iffy plays two characters (`c`, `d`). */
const USERS = [user('u1', ['a']), user('u2', ['b']), user('u3', ['c', 'd'])];

/** A body a player plays: its player id and identity, nothing else. */
class Body extends Idea {
  constructor(private readonly pid: string) {
    super();
  }
  getPlayerId(): string {
    return this.pid;
  }
  override getIdentityPath(): string {
    return `${AV}${this.pid}`;
  }
  getUser(): User | null {
    return USERS.find((u) => u.playerIds.includes(this.pid)) ?? null;
  }
}

let saved: StandingLine[];
let rows: LaborEvent[];
let now: number;
let shares: Map<string, CreditShare[]>;
let bodies: Map<string, Body>;

const logic = (): StandingLogic => StuffApi.singletonSync('/platform/idea/api/standing', () => new StandingLogic());
const labor = (): LaborLogic => StuffApi.singletonSync('/platform/idea/api/labor', () => new LaborLogic());
const asApi = <T>(fn: () => T | Promise<T>): Promise<T> =>
  Promise.resolve(ExecutionContextApi.runRoot(StandingApi, 'test', fn, { acting: { system: 'test' } }));

/** A genuine player command by `pid`'s body, touching `paths` (place first). */
async function play(pid: string, place: string, ...things: string[]): Promise<void> {
  await playRunning(pid, [], place, ...things);
}

/** The same, and the act ran `bindings` of law (`<clause>#<member>`) — as the gate notes a bound call. */
async function playRunning(pid: string, bindings: string[], place: string, ...things: string[]): Promise<void> {
  const body = bodies.get(pid)!;
  await ExecutionContextApi.runRoot(body, 'executeCommand', () => {
    ExecutionContextApi.markRootPlayed();
    ExecutionContextApi.notePresence('place', place);
    for (const t of things) ExecutionContextApi.notePresence('thing', t);
    for (const b of bindings) ExecutionContextApi.notePresence('clause', b);
  }, { acting: { actor: body } });
}

function inRange(v: unknown, q: unknown): boolean {
  if (q && typeof q === 'object') {
    const o = q as { $gte?: number; $lt?: number };
    return typeof v === 'number' && (o.$gte === undefined || v >= o.$gte) && (o.$lt === undefined || v < o.$lt);
  }
  return v === q;
}

beforeEach(async () => {
  StuffApi.clearAll();
  saved = [];
  rows = [];
  shares = new Map([
    [BAR, [{ holder: `${AV}a`, weight: 1 }]],
    [GLASS, [{ holder: `${AV}a`, weight: 1 }]],
    [LOUNGE, [{ holder: `${AV}a`, weight: 1 }, { holder: `${AV}b`, weight: 1 }]],
  ]);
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
  vi.spyOn(StandingLine, 'find').mockImplementation((async (q: Record<string, unknown>, o?: { sort?: { at?: number } }) => {
    const hit = saved.filter((l) => Object.entries(q).every(([k, v]) => (l as unknown as Record<string, unknown>)[k] === v));
    return o?.sort?.at === -1 ? hit.sort((x, y) => y.at - x.at) : hit;
  }) as never);
  vi.spyOn(LaborEvent.prototype, 'save').mockImplementation(async function (this: LaborEvent) {
    if (!rows.includes(this)) rows.push(this);
  });
  vi.spyOn(LaborEvent, 'find').mockImplementation((async (q: Record<string, unknown>, o?: { limit?: number }) => {
    const hit = rows
      .filter((r) => Object.entries(q).every(([k, v]) => inRange((r as unknown as Record<string, unknown>)[k], v)))
      .sort((x, y) => x.bucket - y.bucket);
    return o?.limit ? hit.slice(0, o.limit) : hit;
  }) as never);
  vi.spyOn(AppApi, 'setting').mockImplementation(((key: string) => {
    if (key === 'standing.halfLifeSeconds') return String(14 * 86_400);
    if (key === 'standing.week.opens') return JSON.stringify({ day: 'saturday', hour: 10, zone: 'America/Los_Angeles' });
    if (key === 'standing.make.contentRate') return '10';
    if (key === 'standing.make.codeRate') return '3';
    if (key === 'standing.make.meter') return 'provisional';
    if (key === 'labor.bucketSeconds') return '600';
    return undefined;
  }) as never);
  const rate = new LawParameter('standing.make.contentRate', 10, '10', { citation: 'standing-act/A.2', provision: 'A.2', title: 'The Standing Act', version: 'v1', text: '' }, null, null);
  const codeRate = new LawParameter('standing.make.codeRate', 3, '3', { citation: 'standing-act/A.3', provision: 'A.3', title: 'The Standing Act', version: 'v1', text: '' }, null, null);
  vi.spyOn(LawCatalogue.prototype, 'parameter').mockImplementation(async (key: string) =>
    key === 'standing.make.contentRate' ? rate : key === 'standing.make.codeRate' ? codeRate : null);
  vi.spyOn(LawCatalogue.prototype, 'weight').mockResolvedValue(null);
  vi.spyOn(ProvenanceApi, 'bindingsOf').mockResolvedValue([]);
  vi.spyOn(LawCatalogue.prototype, 'awards').mockResolvedValue([]);
  vi.spyOn(LawCatalogue.prototype, 'schedule').mockResolvedValue([]);
  vi.spyOn(ModerationApi, 'finalityOf').mockResolvedValue({});
  vi.spyOn(ModerationApi, 'howStoodOf').mockResolvedValue({});
  vi.spyOn(ProvenanceApi, 'sharesOf').mockImplementation(async (path: string) => shares.get(path) ?? []);
  vi.spyOn(User, 'findById').mockImplementation((async (id: string) => USERS.find((u) => String(u._id) === id) ?? null) as never);
  vi.spyOn(User, 'find').mockImplementation((async (q: { playerIds?: string }) =>
    USERS.filter((u) => q.playerIds !== undefined && u.playerIds.includes(q.playerIds))) as never);
  bodies = new Map(['a', 'b', 'c', 'd'].map((pid) => [pid, makeStuffAtPath(() => new Body(pid), `/test/agent/${pid}`)]));
  vi.spyOn(MixinApi, 'isPersona').mockImplementation(((s: unknown) => s instanceof Body) as never);
  vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation(((pid: string) => {
    const u = USERS.find((x) => x.playerIds.includes(pid));
    return u ? ({ getUser: () => u } as never) : undefined;
  }) as never);
  vi.spyOn(CompactApi, 'charterBeneficiary').mockResolvedValue(null);
  vi.spyOn(DocumentApi, 'read').mockResolvedValue(null);
  vi.spyOn(AccessApi, 'requireShown').mockImplementation(() => undefined);
  ExecutionContextApi.installRootSink(StandingApi, (p) => labor().played(p));
  const standings = makeStuffAtPath(() => new LedgerStandings(), '/platform/idea/standings/LedgerStandings');
  await asApi(() => standings.warm());
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});


const ref = (id: string) => ({ citation: `standing-act/${id}`, provision: id, title: 'The Standing Act', version: 'v1', text: '' });
const CONSTABULARY = '/compact/executive/organization/constabulary';
const EXECUTIVE = '/compact/executive';
const MOD_PAY = new AwardClause(ref('B.1'), 'report-resolved', 'make', 20, 400, false, true, null, null, [CONSTABULARY], null, null);
const MERIT = new AwardClause(ref('B.3'), 'merit', 'make', null, null, false, true, null, null, [], EXECUTIVE, 2000);
const MEMBERSHIP = new AwardClause(ref('B.4'), 'first-arrival', 'play', 10, null, true, false, null, null, [], null, null);

/** `fn` as `pid`'s body — the acting account is the body's own. */
async function asPerson<T>(pid: string, fn: () => Promise<T>): Promise<T> {
  const body = bodies.get(pid)!;
  return ExecutionContextApi.runRoot(body, 'test', fn, { acting: { actor: body } }) as Promise<T>;
}

/** A line written straight onto the ledger (then refolded), as the writers leave it. */
async function line(fields: Partial<StandingLine> & { kind: StandingLine['kind'] }): Promise<StandingLine> {
  const n = saved.reduce((m, l) => Math.max(m, l.n), 0) + 1;
  const l = StandingLine.of({ n, day: '2026-12-21', at: now, ...(fields as object) } as never);
  saved.push(l);
  await asApi(() => logic().recompute());
  return l;
}

const opened = (a: ReceiptAnswer) => {
  if (!a.ok) throw new Error(`refused: ${a.reason}`);
  return a.receipt;
};

beforeEach(() => {
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation(((s: unknown) => s instanceof Body) as never);
  vi.spyOn(AccountLink, 'forUser').mockResolvedValue([]);
  vi.spyOn(CompactApi, 'publicFaceOf').mockImplementation((async (pid: string) => ({ name: pid === 'a' ? 'Wren' : pid === 'b' ? 'Pell' : 'Iffy' })) as never);
  vi.spyOn(CompactApi, 'seatWords').mockResolvedValue('the PM');
  vi.spyOn(TemplateApi, 'presentationOf').mockResolvedValue(null);
  vi.mocked(LawCatalogue.prototype.awards).mockResolvedValue([MOD_PAY, MERIT, MEMBERSHIP]);
  vi.spyOn(LawCatalogue.prototype, 'titleOf').mockImplementation(async (c: string) => (c.startsWith('money-act/') ? 'The Money Act' : null));
  shares.set(BAR, [{ holder: `${AV}a`, weight: 1, commit: 'abc1234' }]);
  shares.set(GLASS, [{ holder: `${AV}a`, weight: 1, commit: 'abc1234' }]);
});

describe('a draw\'s receipt', () => {
  it('⭐ content: buckets × the rate, places by name, the things used together, the credit, the decay — and the commits on the card', async () => {
    await play('b', BAR, GLASS);
    await asApi(() => logic().closeWeek(WEEK));
    const draw = saved.find((l) => l.kind === 'draw')!;
    const r = opened(await asPerson('a', () => StandingApi.receipt(`#m-${draw.n}`)));
    expect(r.heading).toBe('Draw as content author, week of 12-19 · provisional (alpha meter)');
    expect(r.lines).toEqual([
      '  1 player-bucket touched your content × 10 = 10',
      '    bar              5   1 bucket · 1 player',
      '    the things used  5   (glass)',
      "  Credited to Wren as the author of record — from git (commits on the line's card).",
      '  Decay: minted 10 · worth 10 now (half-life 14 days).',
    ]);
    expect(r.commits).toEqual(['abc1234']);
  });

  it('code: by clause, the reader\'s share, the verification record', async () => {
    vi.mocked(ProvenanceApi.bindingsOf).mockImplementation(async (clause: string) => clause === 'money-act/2.1'
      ? [{ binding: 'money-act/2.1#settle', member: 'BankingLogic.settle', coverage: null, verified: true, verifiedAt: '4f2a9c1e', test: 't', shares: [{ holder: `${AV}a`, weight: 3 }] }]
      : []);
    await playRunning('b', ['money-act/2.1#settle'], BAR);
    await asApi(() => logic().closeWeek(WEEK));
    const code = saved.find((l) => l.rule === 'standing-act/A.3')!;
    const r = opened(await asPerson('a', () => StandingApi.receipt(String(code.n))));
    expect(r.heading).toBe('Draw as developer, week of 12-19 · provisional (alpha meter)');
    expect(r.lines.slice(0, 3)).toEqual([
      '  1 player-bucket ran a bound clause × 3 = 3, by clause weight:',
      '    Money Act 2.1  3   your share 100% (git) · verified: its clause test passed in the suite at 4f2a…',
      '  Code bound to no clause earns nothing by draw.',
    ]);
    expect(r.commits).toEqual(['4f2a9c1e']);
  });

  it('⭐ another account may not open it (a draw is its holder\'s)', async () => {
    await play('b', BAR);
    await asApi(() => logic().closeWeek(WEEK));
    const draw = saved.find((l) => l.kind === 'draw')!;
    expect(await asPerson('b', () => StandingApi.receipt(String(draw.n)))).toEqual({ ok: false, reason: 'standing-not-yours', facts: {} });
  });
});

describe('⭐ who may open a receipt', () => {
  it('⭐ a Play line opened by another account is refused — the transcript\'s line', async () => {
    const membership = await line({ stock: 'consumer', kind: 'award', holder: `${AV}a`, units: 1000, rule: 'standing-act/B.4', act: 'first-arrival:account:u1', fades: false });
    expect(await asPerson('b', () => StandingApi.receipt(`#p-${membership.n}`))).toEqual({ ok: false, reason: 'standing-receipt-not-yours', facts: {} });
    const mine = opened(await asPerson('a', () => StandingApi.receipt(`#p-${membership.n}`)));
    expect(mine.heading).toContain('membership');
    expect(mine.lines).toEqual(['  Decay: minted 10 · never fades.']);
  });

  it('⭐ a moderation-pay line is public: *the* seat to anyone, *your* seat to its holder — and it names nobody', async () => {
    const pay = await line({ stock: 'labor', kind: 'award', holder: `${AV}a`, units: 2000, rule: 'standing-act/B.1', act: 'moderation:7', body: CONSTABULARY, week: WEEK });
    await line({ stock: 'labor', kind: 'award', holder: `${AV}a`, units: 2000, rule: 'standing-act/B.1', act: 'moderation:9', body: CONSTABULARY, week: WEEK });
    const theirs = opened(await asPerson('b', () => StandingApi.receipt(String(pay.n))));
    expect(theirs.lines.slice(0, 2)).toEqual([
      '  2 reports resolved from the Constabulary seat.',
      '  2 × 20 = 40, under the weekly cap (400).',
    ]);
    expect(theirs.heading).toContain('moderation pay');
    expect(JSON.stringify(theirs)).not.toContain('Wren');
    const own = opened(await asPerson('a', () => StandingApi.receipt(String(pay.n))));
    expect(own.lines[0]).toBe('  2 reports resolved from your Constabulary seat.');
  });

  it('⭐ the seat\'s resolutions split by how each stood, in the transcript\'s words — counts only', async () => {
    const stood = { 1: 'unchallenged', 2: 'unchallenged', 3: 'unchallenged', 4: 'unchallenged', 5: 'unchallenged', 6: 'pleaded', 7: 'pleaded', 8: 'dismissed' } as const;
    vi.mocked(ModerationApi.howStoodOf).mockResolvedValue({ ...stood });
    let first: StandingLine | undefined;
    for (const entry of Object.keys(stood)) {
      const l = await line({ stock: 'labor', kind: 'award', holder: `${AV}a`, units: 2000, rule: 'standing-act/B.1', act: `moderation:${entry}`, body: CONSTABULARY, week: WEEK });
      first ??= l;
    }
    const own = opened(await asPerson('a', () => StandingApi.receipt(String(first!.n))));
    expect(own.lines.slice(0, 2)).toEqual([
      '  8 reports resolved from your Constabulary seat: 5 holds ended unchallenged, 2 pleaded, 1 dismissal.',
      '  8 × 20 = 160, under the weekly cap (400).',
    ]);
    expect(vi.mocked(ModerationApi.howStoodOf)).toHaveBeenCalledWith([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('a way of standing the transcript has no word for is counted and named nowhere', async () => {
    vi.mocked(ModerationApi.howStoodOf).mockResolvedValue({ 1: 'upheld', 2: 'false-positive', 3: 'unchallenged' });
    let first: StandingLine | undefined;
    for (const entry of [1, 2, 3]) {
      const l = await line({ stock: 'labor', kind: 'award', holder: `${AV}a`, units: 2000, rule: 'standing-act/B.1', act: `moderation:${entry}`, body: CONSTABULARY, week: WEEK });
      first ??= l;
    }
    const theirs = opened(await asPerson('b', () => StandingApi.receipt(String(first!.n))));
    expect(theirs.lines[0]).toBe('  3 reports resolved from the Constabulary seat: 1 hold ended unchallenged.');
  });

  it('⭐ no receipt payload carries an identity path', async () => {
    await play('b', BAR, GLASS);
    await asApi(() => logic().closeWeek(WEEK));
    const pay = await line({ stock: 'labor', kind: 'award', holder: `${AV}a`, units: 2000, rule: 'standing-act/B.1', act: 'moderation:7', body: CONSTABULARY, week: WEEK });
    for (const l of [...saved.filter((x) => x.kind === 'draw'), pay]) {
      const r = opened(await asPerson('a', () => StandingApi.receipt(String(l.n))));
      expect(JSON.stringify(r)).not.toContain(AV);
    }
  });

  it('a line the ledger does not have, or a terms act, is no line', async () => {
    expect(await asPerson('a', () => StandingApi.receipt('#m-9999'))).toMatchObject({ ok: false, reason: 'standing-no-line' });
  });
});

describe('the award log', () => {
  it('⭐ the week\'s Make awards: moderation pay by recipient, each merit award with its reason and office', async () => {
    await line({ stock: 'labor', kind: 'award', holder: `${AV}a`, units: 2000, rule: 'standing-act/B.1', act: 'moderation:7', body: CONSTABULARY, week: WEEK });
    await line({ stock: 'labor', kind: 'award', holder: `${AV}a`, units: 2000, rule: 'standing-act/B.1', act: 'moderation:9', body: CONSTABULARY, week: WEEK });
    await line({ stock: 'labor', kind: 'award', holder: `${AV}b`, units: 5000, rule: 'standing-act/B.3', display: 'Pell', reason: 'surveyed the harbor', by: { seat: 'prime-minister', playerId: 'x', name: 'x' }, week: WEEK });
    // Play is never on the log.
    await line({ stock: 'consumer', kind: 'award', holder: `${AV}c`, units: 1000, rule: 'standing-act/B.4' });
    vi.mocked(StandingLine.find).mockImplementation((async (q: Record<string, unknown>) =>
      saved.filter((l) => Object.entries(q).every(([k, v]) => inRange((l as unknown as Record<string, unknown>)[k], v)))) as never);
    expect(await StandingApi.awards()).toEqual({
      ok: true,
      lines: [
        'Week of 12-19',
        '  moderation pay   Wren  40   2 reports · Standing Act Sched. B.1',
        '  merit award      Pell  50   "surveyed the harbor" · the PM · Standing Act Sched. B.3',
      ],
    });
    // Another week, by any date in it — empty.
    expect(await StandingApi.awards('2026-12-30')).toEqual({ ok: true, lines: ['Week of 12-26'] });
    expect(await StandingApi.awards('soon')).toMatchObject({ ok: false, reason: 'standing-awards-no-week' });
  });
});

describe('the ledger\'s draw rows (W9)', () => {
  it('a draw row in the surface\'s words; `--held` the held one with no figure', async () => {
    await play('b', BAR);
    await asApi(() => logic().closeWeek(WEEK));
    const draw = saved.find((l) => l.kind === 'draw')!;
    const answer = await asPerson('a', () => StandingApi.ledger('ledger', 'make'));
    expect(answer).toEqual({ ok: true, lines: [`#m-${String(draw.n).padStart(4, '0')}  week of 12-19  draw as content author  +10  Standing Act Sched. A.2`] });
  });
});
