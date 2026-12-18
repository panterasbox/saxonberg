/**
 * Draw (standing plan W5, D6–D11):
 *
 *  - a genuine player command's notes land in its ACCOUNT's open bucket —
 *    two characters of one account in one bucket are one row; an NPC acting
 *    inside the player's root, and a root nobody marked, note nothing;
 *  - the provisional meter: each bucket mints the content rate, split across
 *    the paths its acts touched by how many acts touched each; a path's part
 *    goes to its shares by weight; a share on the bucket's own account is
 *    dropped (own content earns nothing);
 *  - the week closes once, writes each author's draw line and the `close`
 *    line; a missed week closes when the close is next run with no week
 *    named (boot's reconcile);
 *  - the raw facts recompute the same line.
 *
 *  - authorship from git (W7, D11, D30): a git author no account has linked
 *    is held a draw with no units (`unlinked`) that `--held` shows once the
 *    account links the email — never claimed backward.
 *
 * ⚠ Paths are synthetic (`/test/**`).
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StandingApi } from '../standing';
import { AccessToken } from '../../lib/identity/AccessToken';
import { ExecutionContextApi } from '../execution-context';
import { SecurityApi } from '../security';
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
import type { ClauseBinding, CreditShare } from '../provenance';
import LedgerStandings from '../../platform/idea/standings/LedgerStandings';
import { StandingLogic } from '../../platform/idea/api/StandingLogic';
import { LaborLogic } from '../../platform/idea/api/LaborLogic';
import LawCatalogue from '../../platform/idea/catalogue/LawCatalogue';
import { LawParameter } from '../../lib/governance/Law';
import StandingLine from '../../lib/standing/StandingLine';
import LaborEvent from '../../lib/standing/LaborEvent';
import { User } from '../../lib/identity/User';
import { AccountLink } from '../../lib/identity/AccountLink';
import type { StandingAnswer } from '../standing';
import { Idea } from '../../lib/stuff/Idea';
import { makeStuffAtPath } from '../../lib/security/__tests__/test-setup';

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

describe('the play bucket (D6–D8)', () => {
  it('⭐ two characters of one account in one bucket are one row', async () => {
    await play('c', BAR, GLASS);
    await play('d', LOUNGE);
    expect(await asApi(() => labor().flush())).toBe(1);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ account: 'account:u3', seconds: 600, paths: [BAR, GLASS, LOUNGE] });
    expect(rows[0]!.actors.sort()).toEqual([`${AV}c`, `${AV}d`]);
    expect(rows[0]!.acts).toEqual([
      { place: 0, things: [1], texts: [], clauses: [] },
      { place: 2, things: [], texts: [], clauses: [] },
    ]);
  });

  it('a root nobody marked notes nothing; nor does an NPC acting inside a player\'s root', async () => {
    const body = bodies.get('b')!;
    await ExecutionContextApi.runRoot(body, 'x', () => ExecutionContextApi.notePresence('place', BAR), { acting: { actor: body } });
    const npc = makeStuffAtPath(() => new Idea(), '/test/agent/npc');
    await ExecutionContextApi.runRoot(body, 'x', () => {
      ExecutionContextApi.markRootPlayed();
      ExecutionContextApi.runRoot(npc, 'turn', () => ExecutionContextApi.notePresence('place', LOUNGE), { acting: { actor: npc } });
    }, { acting: { actor: body } });
    expect(await asApi(() => labor().flush())).toBe(0);
    expect(rows).toHaveLength(0);
  });

  it('⭐ players stay players: a command that arrived through an access token notes no play and no law clause', async () => {
    const body = bodies.get('b')!;
    const now0 = Date.now();
    const agent = new AccessToken('f'.repeat(64), {
      playerId: 'b', userId: 'u-1', name: 'laptop', scopes: ['run'], extent: null,
      issuedAt: now0, expiresAt: now0 + 86_400_000, lastUsedAt: null, revokedAt: null,
    }).toMark();
    await ExecutionContextApi.runRoot(body, 'executeCommand', () => {
      ExecutionContextApi.markRootPlayed();
      ExecutionContextApi.notePresence('place', BAR);
      ExecutionContextApi.notePresence('clause', 'money-act/2.1#settle');
    }, { acting: { actor: body, agent } });
    expect(await asApi(() => labor().flush())).toBe(0);
    expect(rows).toHaveLength(0);
  });

  it('⭐ a clause first run in a system frame nested in a player\'s root still notes the player\'s own run', async () => {
    class Bound extends Idea {
      public run(): number {
        return 1;
      }
    }
    SecurityApi._markLawMethod(Bound, 'run', 'money-act/2.1#settle');
    const bound = makeStuffAtPath(() => new Bound(), '/test/idea/bound');
    const body = bodies.get('b')!;
    await ExecutionContextApi.runRoot(body, 'executeCommand', () => {
      ExecutionContextApi.markRootPlayed();
      ExecutionContextApi.notePresence('place', BAR);
      ExecutionContextApi.runAsSystem('sweep', () => bound.run());
      bound.run();
    }, { acting: { actor: body } });
    await asApi(() => labor().flush());
    expect(rows).toHaveLength(1);
    expect(rows[0]!.acts[0]!.clauses).toHaveLength(1);
  });

  it('a bucket rolls when its time is up; a second flush of a kept bucket merges into its row', async () => {
    await play('b', BAR);
    await asApi(() => labor().flush());
    await play('b', LOUNGE);
    await asApi(() => labor().flush());
    expect(rows).toHaveLength(1);
    expect(rows[0]!.acts).toHaveLength(2);
    now += 600_000;
    await play('b', BAR);
    await asApi(() => labor().flush());
    expect(rows).toHaveLength(2);
    expect(rows[1]!.bucket - rows[0]!.bucket).toBe(600_000);
  });
});

describe('the week\'s close (D9–D11)', () => {
  it('⭐ the split: each bucket mints 10, by how many of its acts touched each path; own content earns nothing', async () => {
    // Pell's bucket: two acts in the bar (one with the glass), one in the
    // lounge → the bar touched by 2 acts, the glass 1, the lounge 1: 2/4, 1/4, 1/4 of 10.
    await play('b', BAR, GLASS);
    await play('b', BAR);
    await play('b', LOUNGE);
    // Wren's own bucket in her own bar earns her nothing.
    await play('a', BAR);
    const done = await asApi(() => logic().closeWeek(WEEK));
    expect(done).toEqual({ closed: [WEEK], minted: 0, drawn: 1 });
    const draw = saved.find((l) => l.kind === 'draw')!;
    // The lounge is shared with Pell himself: his half is dropped, Wren's half (¼ × ½) is hers.
    expect(draw).toMatchObject({ stock: 'labor', holder: `${AV}a`, units: 875, rule: 'standing-act/A.2', week: WEEK, meter: 'provisional' });
    expect(draw.parts).toEqual([
      { key: BAR, units: 500, count: 1, players: 1 },
      { key: GLASS, units: 250, count: 1, players: 1 },
      { key: LOUNGE, units: 125, count: 1, players: 1 },
    ]);
    expect(saved.at(-1)).toMatchObject({ kind: 'close', week: WEEK });
    expect(StandingApi.standingOf(`${AV}a`, 'labor').scalar).toBeCloseTo(8.75, 6);
    expect(StandingApi.standingOf(`${AV}b`, 'labor').scalar).toBe(0);
  });

  it('⭐ a week closes once', async () => {
    await play('b', BAR);
    await asApi(() => logic().closeWeek(WEEK));
    const lines = saved.length;
    await play('b', BAR);
    expect(await asApi(() => logic().closeWeek(WEEK))).toEqual({ closed: [], minted: 0, drawn: 0 });
    expect(saved).toHaveLength(lines);
  });

  it('⭐ a missed week closes when the close next runs (boot), oldest first, and only once', async () => {
    await play('b', BAR);
    await asApi(() => labor().flush());
    // The server was down over the Saturday: it is now the week after next.
    now = Date.UTC(2027, 0, 4, 12); // Monday 2027-01-04 — the week of 01-02
    const done = await asApi(() => logic().closeWeek());
    expect(done.closed).toEqual([WEEK, '2026-12-26']);
    expect(done.drawn).toBe(1);
    expect(saved.filter((l) => l.kind === 'close').map((l) => l.week)).toEqual([WEEK, '2026-12-26']);
    expect((await asApi(() => logic().closeWeek())).closed).toEqual([]);
  });

  it('⭐ the raw facts recompute the same line', async () => {
    await play('b', BAR, GLASS);
    await play('c', LOUNGE);
    await play('d', BAR);
    await asApi(() => logic().closeWeek(WEEK));
    const written = saved.filter((l) => l.kind === 'draw').map((l) => ({ holder: l.holder, parts: l.parts, units: l.units }));
    expect(written).toHaveLength(2); // Wren's, and Pell's half of the lounge Iffy played in
    expect(await asApi(() => logic().weekDraw(WEEK))).toEqual(written);
  });

  it('absent the law\'s rate, the close writes no draw (D4) — and still closes', async () => {
    vi.mocked(AppApi.setting).mockImplementation(((key: string) =>
      key === 'standing.week.opens' ? JSON.stringify({ day: 'saturday', hour: 10, zone: 'America/Los_Angeles' })
        : key === 'labor.bucketSeconds' ? '600' : undefined) as never);
    await play('b', BAR);
    expect(await asApi(() => logic().closeWeek(WEEK))).toEqual({ closed: [WEEK], minted: 0, drawn: 0 });
  });
});

describe('authorship from git (W7, D11, D30)', () => {
  const JUNO = 'git:juno@example.test';
  /** Wren's (`u1`) GitLab link, verifying Juno's address — made after the week closed. */
  const link = Object.assign(new AccountLink(), {
    userId: 'u1', provider: 'gitlab', externalId: 'e2e:wren', purposes: ['contribution'], emails: ['juno@example.test'],
  });

  /** `fn` as `pid`'s body (the acting account is the body's own). */
  async function asPerson(pid: string, fn: () => Promise<StandingAnswer>): Promise<string[] | StandingAnswer> {
    const body = bodies.get(pid)!;
    const answer = await (ExecutionContextApi.runRoot(body, 'test', fn, { acting: { actor: body } }) as Promise<StandingAnswer>);
    return answer.ok ? answer.lines : answer;
  }

  it('⭐ an unlinked author\'s share writes an `unlinked` line — held, no units — that `--held` shows after a link', async () => {
    let linked = false;
    vi.spyOn(AccountLink, 'forUser').mockImplementation(async (userId: string) => (linked && userId === 'u1' ? [link] : []));
    vi.spyOn(AccountLink, 'byEmail').mockImplementation(async (email: string) => (linked && email === 'juno@example.test' ? [link] : []));
    vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation(((s: unknown) => s instanceof Body) as never);
    shares.set(BAR, [{ holder: JUNO, weight: 1 }]);
    await play('b', BAR);
    expect(await asApi(() => logic().closeWeek(WEEK))).toEqual({ closed: [WEEK], minted: 0, drawn: 0 });
    const held = saved.find((l) => l.kind === 'draw')!;
    expect(held).toMatchObject({ stock: 'labor', holder: JUNO, outcome: 'unlinked', rule: 'standing-act/A.2', week: WEEK });
    expect(held.units).toBeUndefined();
    expect(held.parts).toEqual([{ key: BAR, units: 1000, count: 1, players: 1 }]);
    expect(held.act).not.toContain('juno'); // the act names no email
    // Nobody's --held shows it before a link.
    expect(await asPerson('a', () => StandingApi.ledger('held'))).toEqual(["Nothing held — your linked accounts' support is all counted."]);
    linked = true;
    expect(await asPerson('a', () => StandingApi.ledger('held'))).toEqual([`#m-${String(held.n).padStart(4, '0')}  week of 12-19  draw as content author  held for an unlinked author`]);
    // ⭐ Linking is not claimable backward: nothing counts, and the ledger does not list it.
    expect(StandingApi.standingOf(`${AV}a`, 'labor').scalar).toBe(0);
    expect(await asPerson('a', () => StandingApi.ledger('ledger', 'make'))).toMatchObject({ ok: false, reason: 'standing-ledger-empty' });
    // The raw facts recompute it, as held.
    expect(await asApi(() => logic().weekDraw(WEEK))).toEqual([{ holder: JUNO, parts: held.parts, units: 0, outcome: 'unlinked' }]);
  });

  it('a week\'s held draw is written once', async () => {
    shares.set(BAR, [{ holder: JUNO, weight: 1 }]);
    await play('b', BAR);
    await asApi(() => logic().closeWeek(WEEK));
    await asApi(() => logic().closeWeek(WEEK));
    expect(saved.filter((l) => l.kind === 'draw')).toHaveLength(1);
  });
});

describe('draw as developer (W8, D9, D11)', () => {
  const SETTLE = 'money-act/2.1#settle';
  const COUNT = 'votes-act/4.4#houseCount';
  const COOL = 'newton-cooling/1.1#getTemperature';
  /** A binding of `clause`, written by `holders` (one line each). */
  const bound = (binding: string, verified: boolean, ...holders: string[]): ClauseBinding => ({
    binding, member: binding.split('#')[1]!, coverage: null, verified, verifiedAt: verified ? 'c0ffee' : null, test: null,
    shares: holders.map((holder) => ({ holder, weight: 1 })),
  });
  let bindings: Map<string, ClauseBinding[]>;

  beforeEach(() => {
    bindings = new Map([
      ['money-act/2.1', [bound(SETTLE, true, `${AV}a`)]],
      ['votes-act/4.4', [bound(COUNT, true, `${AV}a`, `${AV}c`)]],
      ['newton-cooling/1.1', [bound(COOL, false, `${AV}a`)]], // its clause test never ran it
    ]);
    vi.mocked(ProvenanceApi.bindingsOf).mockImplementation(async (clause: string) => bindings.get(clause) ?? []);
  });

  it('⭐ an author who is also the developer gets two lines: content by path, code by clause', async () => {
    await playRunning('b', [SETTLE], BAR, GLASS);
    await playRunning('b', [SETTLE, COOL], BAR);
    expect(await asApi(() => logic().closeWeek(WEEK))).toEqual({ closed: [WEEK], minted: 0, drawn: 2 });
    const [content, code] = saved.filter((l) => l.kind === 'draw');
    expect(content).toMatchObject({ holder: `${AV}a`, rule: 'standing-act/A.2', act: `draw:content:${WEEK}:account:u1`, units: 1000 });
    // 3 for the bucket, all of it the verified clause's: the unverified one mints nothing.
    expect(code).toMatchObject({ stock: 'labor', holder: `${AV}a`, rule: 'standing-act/A.3', act: `draw:code:${WEEK}:account:u1`, units: 300, meter: 'provisional' });
    expect(code!.parts).toEqual([{ key: 'money-act/2.1', units: 300, count: 1, players: 1 }]);
  });

  it('⭐ a bucket that ran no verified clause mints no code units', async () => {
    await playRunning('b', [COOL], BAR);
    await asApi(() => logic().closeWeek(WEEK));
    expect(saved.filter((l) => l.kind === 'draw').map((l) => l.rule)).toEqual(['standing-act/A.2']);
  });

  it('the rate splits across the clauses by weight × the acts that ran each, then a binding by who wrote it; own code earns nothing', async () => {
    vi.mocked(LawCatalogue.prototype.weight).mockImplementation(async (c: string) => (c === 'votes-act/4.4' ? 2 : null));
    // Pell: the sale in one act, the count in another → scores 1 and 2 → 100 and 200 centi;
    // the count is Wren's and Iffy's, half each.
    await playRunning('b', [SETTLE], BAR);
    await playRunning('b', [COUNT], BAR);
    // Iffy's own bucket: the count she half wrote — her half is dropped, Wren's half is Wren's.
    await playRunning('c', [COUNT], LOUNGE);
    await asApi(() => logic().closeWeek(WEEK));
    const code = saved.filter((l) => l.rule === 'standing-act/A.3');
    const wren = code.find((l) => l.holder === `${AV}a`)!;
    const iffy = code.find((l) => l.holder === `${AV}c`)!;
    expect(wren.parts).toEqual([
      { key: 'votes-act/4.4', units: 250, count: 2, players: 2 },
      { key: 'money-act/2.1', units: 100, count: 1, players: 1 },
    ]);
    expect(wren.units).toBe(350);
    expect(iffy).toMatchObject({ units: 100, parts: [{ key: 'votes-act/4.4', units: 100, count: 1, players: 1 }] });
    // The raw facts recompute the same lines.
    const again = await asApi(() => logic().weekDraw(WEEK));
    expect(again.filter((d) => d.parts.some((p) => p.key.includes('-act/')))).toEqual(
      code.map((l) => ({ holder: l.holder, parts: l.parts, units: l.units })),
    );
  });
});
