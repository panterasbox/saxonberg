/**
 * ⭐⭐ The floor's standing wave (standing W10, D35–D40), white-box over the
 * raw logic (`ProxyApi.RAW_TARGET`, the sanctioned seam):
 *
 * - each house's method is bound from the law it cites — its head floor and
 *   cap the law's numbers — and a citation that names no method, or a
 *   method by standing over a seat's roll, is refused when the body is read;
 * - a house counts a stamped bill by its method: a recused ballot counts in
 *   neither test, a silent member's ballot follows their delegate, the cap
 *   scales a delegate evenly; an unstamped bill counts as before (no
 *   delegation, by standing alone);
 * - `recuse` files a `recused` event and answers with the houses, the stake
 *   and the houses the member keeps; `hold` ends it;
 * - `delegate` files the body's delegation record and names the delegate;
 *   an unknown name is refused;
 * - a delegation that yields a position on the bill costs the veto; a
 *   recusal does not.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { FloorLogic } from '../FloorLogic';
import { StuffApi } from '../../../../api/stuff';
import { ProxyApi } from '../../../../api/proxy';
import { DocumentApi } from '../../../../api/document';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { StandingApi } from '../../../../api/standing';
import { VoteApi } from '../../../../api/vote';
import { Body } from '../../../../lib/governance/Body';
import { BillLedger, type BillRecord, type SecondedEvent, type StampedMethod } from '../../../../lib/governance/BillLedger';
import { CountingMethod, LawParameter } from '../../../../lib/governance/Law';
import { Delegations, type DelegationEvent } from '../../../../lib/governance/Delegations';
import type { HouseCount } from '../../../../lib/vote/HouseCount';
import { makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';

const AVATAR = '/platform/agent/Avatar/';
const who = (name: string) => `${AVATAR}${name}-1`;
const WEEK = 604_800;

const stockHouse = (key: 'capital' | 'labor' | 'consumer', counts: string) => ({
  key,
  name: `${key[0]!.toUpperCase()}${key.slice(1)} House`,
  short: `${key[0]!.toUpperCase()}${key.slice(1)}`,
  roll: { kind: 'stock' as const, stock: key },
  counts,
  seat: { title: 'Speaker', name: null, office: `speaker-${key}-house` },
});

const COMPACT = new Body('/compact/legislature', {
  name: 'legislature',
  calendarName: 'the Compact',
  houses: [stockHouse('capital', 'votes-act/4.4'), stockHouse('labor', 'votes-act/4.1'), stockHouse('consumer', 'votes-act/4.4')],
  passes: 2,
  rule: {},
  executive: { office: 'prime-minister', veto: true },
  attests: { office: 'clerk-of-the-courts' },
  laws: '/compact/law',
  crawl: true,
  resultsFeed: null,
});

const DOUBLE: StampedMethod = { citation: 'votes-act/4.1', version: 'v1', kind: 'double-majority', headFloor: 100, delegationCap: 0.1 };
const STANDING: StampedMethod = { citation: 'votes-act/4.4', version: 'v1', kind: 'standing', headFloor: null, delegationCap: 0.1 };
const METHODS = { capital: STANDING, labor: DOUBLE, consumer: STANDING };

/** The raw logic, each method run in a frame rooted at its own proxy (as the facade's call runs it). */
function logic(): FloorLogic {
  StuffApi.clearAll();
  const proxy = makeStuffAtPath(() => new FloorLogic(), '/platform/idea/api/floor');
  const raw = (proxy as never as Record<symbol, FloorLogic>)[ProxyApi.RAW_TARGET]!;
  return new Proxy(raw, {
    get(target, key) {
      const value = Reflect.get(target, key, target) as unknown;
      if (typeof value !== 'function') return value;
      return (...args: unknown[]) =>
        ExecutionContextApi.runRoot(proxy, 'test', () => (value as (...a: unknown[]) => unknown).apply(target, args), {
          acting: { system: 'test' },
        });
    },
  });
}

const proto = (): Record<string, unknown> => FloorLogic.prototype as unknown as Record<string, unknown>;

/** The Votes Act as the law catalogue reads it: 4.1, 4.4, 4.5, the head floor and the cap. */
function rigLaw(): void {
  const ref = (id: string) => ({ citation: `votes-act/${id}`, provision: id, title: 'The Votes Act', version: 'v1', text: '' });
  const methods = new Map([
    ['votes-act/4.1', new CountingMethod(ref('4.1'), 'double-majority', 'votes.labor.headFloor', 'votes.delegation.cap')],
    ['votes-act/4.4', new CountingMethod(ref('4.4'), 'standing', null, 'votes.delegation.cap')],
    ['votes-act/4.5', new CountingMethod(ref('4.5'), 'heads', null, null)],
  ]);
  const param = (key: string, setting: string) => ({ getKey: () => key, getSetting: () => setting }) as unknown as LawParameter;
  const parameters = new Map([
    ['votes.labor.headFloor', param('votes.labor.headFloor', '100')],
    ['votes.delegation.cap', param('votes.delegation.cap', '0.1')],
  ]);
  vi.spyOn(proto() as never, 'laws' as never).mockImplementation((async () => ({
    getCompactRoot: () => '/compact/law',
    method: async (c: string) => methods.get(c) ?? null,
    parameter: async (k: string) => parameters.get(k) ?? null,
    titleOf: async () => 'The Votes Act',
  })) as never);
}

/** A bill on the floor: version 1 seconded with these methods (or none), its vote 9. */
function billOf(methods?: Record<string, StampedMethod>, more: BillRecord['events'] = []): BillRecord {
  const second: SecondedEvent = { kind: 'seconded', version: 1, by: who('ash'), atS: 0, vote: '/v/9', ...(methods ? { methods } : {}) };
  return {
    n: 12,
    title: 'Tune the meter',
    target: '/compact/law/standing-act',
    amends: '/compact/law/standing-act',
    author: who('ash'),
    filedAtS: 0,
    versions: [{ version: 1, body: {}, author: who('ash'), filedAtS: 0 }],
    events: [second, ...more],
    wipedWithAccounts: true,
  };
}

/** Labor's roll: Juno heavy, five over the head floor, Wren under it. */
const LABOR = [
  { accountKey: 'account:juno', subject: who('juno'), scalar: 3400 },
  ...['a', 'b', 'c', 'd', 'e'].map((n) => ({ accountKey: `account:${n}`, subject: who(n), scalar: 240 })),
  { accountKey: 'account:wren', subject: who('wren'), scalar: 50 },
];

function rigFloor(positions: Array<{ subject: string; answer: number; sinceS: number }>, delegations = new Delegations([])) {
  vi.spyOn(proto() as never, 'nowS' as never).mockImplementation((() => WEEK) as never);
  vi.spyOn(proto() as never, 'positionsFor' as never).mockImplementation((async () => positions) as never);
  vi.spyOn(proto() as never, 'rollFor' as never).mockImplementation((async () => LABOR) as never);
  vi.spyOn(proto() as never, 'delegationsOf' as never).mockImplementation((async () => delegations) as never);
  vi.spyOn(proto() as never, 'nameOf' as never).mockImplementation((async (path: string) => path.slice(AVATAR.length, -2)) as never);
  vi.spyOn(proto() as never, 'numberSetting' as never).mockImplementation((() => 1 / 3) as never);
  vi.spyOn(proto() as never, 'ruleOf' as never).mockImplementation((() => ({ carryShare: 1 / 3, quorumShare: 1 / 3, buildPeriodS: 0 })) as never);
}

interface Raw {
  bindMethods(body: Body): Promise<void>;
  tally(
    body: Body,
    vote: number,
    house: Body extends never ? never : ReturnType<Body['houseOf']>,
    rule: { carryShare: number; quorumShare: number; buildPeriodS: number },
    counting?: unknown,
  ): Promise<{ count: HouseCount; carried: Array<{ delegate: string; delegators: string[] }>; uncounted: number }>;
  countingOf(body: Body, ledger: BillLedger, second: SecondedEvent): Promise<unknown>;
  followsOn(body: Body, ledger: BillLedger, second: SecondedEvent, subject: string): Promise<boolean>;
  floorOf(body: Body): { methods: Map<string, StampedMethod> };
}

const RULE = { carryShare: 1 / 3, quorumShare: 1 / 3, buildPeriodS: 0 };

afterEach(() => {
  vi.restoreAllMocks();
});

describe('a house cites its method (D35)', () => {
  it('⭐ each house is bound from its law, with the numbers the law sets', async () => {
    rigLaw();
    const raw = logic() as unknown as Raw;
    await raw.bindMethods(COMPACT);
    expect(Object.fromEntries(raw.floorOf(COMPACT).methods)).toEqual(METHODS);
  });

  it('a citation that names no method, or a method by standing over a seat, is a defect', async () => {
    rigLaw();
    vi.spyOn(DocumentApi, 'read').mockResolvedValue(null);
    const raw = logic() as unknown as Raw;
    const bad = new Body('/x/body', { ...COMPACT.toData(), laws: '/x/body/rules', houses: [stockHouse('capital', 'votes-act/9.9')] });
    await expect(raw.bindMethods(bad)).rejects.toThrow(/defines as a counting method/);
    const seat = { ...stockHouse('capital', 'votes-act/4.4'), roll: { kind: 'position' as const, position: 'member' } };
    await expect(raw.bindMethods(new Body('/x/body', { ...COMPACT.toData(), laws: '/x/body/rules', houses: [seat] }))).rejects.toThrow(
      /only a stock's roll has standing/,
    );
    const guild = { ...seat, counts: 'votes-act/4.5' };
    await expect(raw.bindMethods(new Body('/x/body', { ...COMPACT.toData(), laws: '/x/body/rules', houses: [guild] }))).resolves.toBeUndefined();
  });
});

describe('a house counts a stamped bill by its method (D36–D40)', () => {
  const labor = COMPACT.houseOf('labor');
  const against = ['a', 'b', 'c', 'd', 'e'].map((n) => ({ subject: who(n), answer: 2, sinceS: 0 }));

  it('⭐ yea by standing, nay by head: the Labor House fails, and says by head', async () => {
    rigFloor([{ subject: who('juno'), answer: 1, sinceS: 0 }, ...against]);
    const raw = logic() as unknown as Raw;
    const bill = billOf(METHODS);
    const counting = await raw.countingOf(COMPACT, new BillLedger(bill, COMPACT.shape()), bill.events[0] as SecondedEvent);
    const { count } = await raw.tally(COMPACT, 9, labor, RULE, counting);
    expect([count.support, count.oppose, count.headsFor, count.headsAgainst]).toEqual([3400, 1200, 1, 5]);
    expect(count.failedBy()).toBe('head');
  });

  it('⭐ an unstamped bill counts as before — by standing alone, and it carries', async () => {
    rigFloor([{ subject: who('juno'), answer: 1, sinceS: 0 }, ...against]);
    const raw = logic() as unknown as Raw;
    const bill = billOf();
    const counting = await raw.countingOf(COMPACT, new BillLedger(bill, COMPACT.shape()), bill.events[0] as SecondedEvent);
    expect((await raw.tally(COMPACT, 9, labor, RULE, counting)).count.carries()).toBe(true);
  });

  it('⭐ a recused ballot counts in neither test and toward no quorum', async () => {
    rigFloor([{ subject: who('juno'), answer: 1, sinceS: 0 }, ...against]);
    const raw = logic() as unknown as Raw;
    const bill = billOf(METHODS, [{ kind: 'recused', by: who('juno'), houses: ['labor'], atS: 5 }]);
    const counting = await raw.countingOf(COMPACT, new BillLedger(bill, COMPACT.shape()), bill.events[0] as SecondedEvent);
    const { count } = await raw.tally(COMPACT, 9, labor, RULE, counting);
    expect([count.support, count.headsFor, count.present]).toEqual([0, 0, 1200]);
    // … and only in the houses named: the Capital House still counts Juno.
    const capital = await raw.tally(COMPACT, 9, COMPACT.houseOf('capital'), RULE, counting);
    expect(capital.count.support).toBe(3400);
  });

  it('⭐ a silent member follows their delegate; a delegation costs the veto, a recusal does not', async () => {
    const delegations = new Delegations([{ kind: 'delegated', from: 'account:a', to: 'account:juno', house: 'labor', atS: 0 }]);
    rigFloor([{ subject: who('juno'), answer: 1, sinceS: 0 }], delegations);
    const raw = logic() as unknown as Raw;
    const bill = billOf(METHODS, [{ kind: 'recused', by: who('b'), houses: ['labor'], atS: 5 }]);
    const second = bill.events[0] as SecondedEvent;
    const ledger = new BillLedger(bill, COMPACT.shape());
    const { count, carried } = await raw.tally(COMPACT, 9, labor, RULE, await raw.countingOf(COMPACT, ledger, second));
    expect(carried).toMatchObject([{ delegate: who('juno'), delegators: [who('a')] }]);
    expect(count.headsFor).toBe(2);
    expect(await raw.followsOn(COMPACT, ledger, second, who('a'))).toBe(true);
    expect(await raw.followsOn(COMPACT, ledger, second, who('b'))).toBe(false);
  });

  it('an unstamped bill follows no delegation', async () => {
    const delegations = new Delegations([{ kind: 'delegated', from: 'account:a', to: 'account:juno', house: 'labor', atS: 0 }]);
    rigFloor([{ subject: who('juno'), answer: 1, sinceS: 0 }], delegations);
    const raw = logic() as unknown as Raw;
    const bill = billOf();
    const counting = await raw.countingOf(COMPACT, new BillLedger(bill, COMPACT.shape()), bill.events[0] as SecondedEvent);
    expect((await raw.tally(COMPACT, 9, labor, RULE, counting)).carried).toEqual([]);
  });
});

describe('recuse and delegate — the acts (D38, D40)', () => {
  function rigActs(bill: BillRecord) {
    rigFloor([{ subject: who('wren'), answer: 1, sinceS: 0 }]);
    vi.spyOn(proto() as never, 'member' as never).mockImplementation((() => ({
      body: { getIdentityPath: () => who('wren') },
      subject: who('wren'),
      homeKey: 'wren-1',
      compact: true,
      playerIds: ['wren-1'],
      accountKey: 'account:wren',
    })) as never);
    vi.spyOn(proto() as never, 'body' as never).mockImplementation((async () => COMPACT) as never);
    vi.spyOn(proto() as never, 'reconcile' as never).mockImplementation((async () => {}) as never);
    vi.spyOn(proto() as never, 'windows' as never).mockImplementation((() => ({ secondLapseS: WEEK, floorLapseS: 9 * WEEK, certifyWindowS: 3600, vetoWindowS: 3600 })) as never);
    vi.spyOn(proto() as never, 'billTyped' as never).mockImplementation((async () => bill) as never);
    vi.spyOn(proto() as never, 'arm' as never).mockImplementation((() => {}) as never);
    vi.spyOn(proto() as never, 'nextDeadline' as never).mockImplementation((async () => null) as never);
    vi.spyOn(proto() as never, 'written' as never).mockImplementation((() => {}) as never);
    const append = vi.spyOn(proto() as never, 'append' as never).mockImplementation((async () => bill) as never);
    vi.spyOn(proto() as never, 'stakesOn' as never).mockImplementation((async () => ({ [who('wren')]: 0.99 })) as never);
    return { append };
  }

  it('⭐ `bill recuse 12 labor` — the transcript: the house, the stake, the houses kept', async () => {
    const bill = billOf(METHODS);
    const { append } = rigActs(bill);
    const answer = await logic().recuse('12', ['labor']);
    expect(answer).toEqual({ ok: true, reason: 'floor-recused', facts: { n: 12, houses: 'Labor House', stake: 99, kept: 'Capital and Consumer Houses' } });
    expect(append.mock.calls[0]![2]).toEqual([{ kind: 'recused', by: who('wren'), houses: ['labor'], atS: WEEK }]);
    expect((await logic().recuse('12', ['bogus'])).reason).toBe('floor-no-such-house');
  });

  it('⭐ `bill delegate juno labor` files the record and names the delegate; an unknown name is refused', async () => {
    rigActs(billOf(METHODS));
    vi.spyOn(proto() as never, 'delegationRecord' as never).mockImplementation((async () => null) as never);
    const file = vi.spyOn(DocumentApi, 'fileKept').mockResolvedValue({ path: '/compact/legislature/delegations/1', n: 1 });
    const answer = await logic().delegate('juno', ['labor']);
    expect(answer).toEqual({ ok: true, reason: 'floor-delegated', facts: { houses: 'Labor House', name: 'juno' } });
    expect(file).toHaveBeenCalledWith(
      'delegation',
      '/compact/legislature',
      { n: 1, wipedWithAccounts: true, events: [{ kind: 'delegated', from: 'account:wren', to: 'account:juno', house: 'labor', atS: WEEK }] },
      { n: 1 },
    );
    expect(await logic().delegate('nobody', ['labor'])).toEqual({
      ok: false,
      reason: 'floor-no-such-delegate',
      facts: { name: 'nobody', houses: 'Labor House' },
    });
    // Never your own account.
    expect(await logic().delegate('wren', ['labor'])).toEqual({
      ok: false,
      reason: 'floor-no-such-delegate',
      facts: { name: 'wren', houses: 'Labor House' },
    });
    // No one named: the view's shape.
    expect((await logic().delegate('', ['labor'])).reason).toBe('shape-fall-through');
  });

  it('⭐ `bill delegate --clear` files one `cleared` per house followed in — none named, every one; none followed, none', async () => {
    rigActs(billOf(METHODS));
    const record = {
      n: 1,
      wipedWithAccounts: true,
      events: [
        { kind: 'delegated', from: 'account:wren', to: 'account:juno', house: 'labor', atS: 1 },
        { kind: 'delegated', from: 'account:wren', to: 'account:juno', house: 'consumer', atS: 1 },
      ],
    };
    vi.spyOn(proto() as never, 'delegationRecord' as never).mockImplementation((async () => record) as never);
    vi.spyOn(proto() as never, 'delegationsOf' as never).mockImplementation((async () => new Delegations(record.events as DelegationEvent[])) as never);
    const file = vi.spyOn(DocumentApi, 'fileKept').mockResolvedValue({ path: '/compact/legislature/delegations/1', n: 1 });
    expect(await logic().undelegate([])).toEqual({ ok: true, houses: ['Labor House', 'Consumer House'] });
    expect(file.mock.calls[0]![2]).toEqual({
      ...record,
      events: [
        ...record.events,
        { kind: 'cleared', from: 'account:wren', house: 'labor', atS: WEEK },
        { kind: 'cleared', from: 'account:wren', house: 'consumer', atS: WEEK },
      ],
    });
    file.mockClear();
    expect(await logic().undelegate(['capital'])).toEqual({ ok: true, houses: [] });
    expect(file).not.toHaveBeenCalled();
    expect((await logic().undelegate(['bogus'])) as { reason?: string }).toMatchObject({ reason: 'floor-no-such-house' });
  });

  it('⭐ `bill delegates` — whom you follow (by delegate, with the houses) and who follows you (by house)', async () => {
    rigActs(billOf(METHODS));
    const events: DelegationEvent[] = [
      { kind: 'delegated', from: 'account:wren', to: 'account:juno', house: 'labor', atS: 1 },
      { kind: 'delegated', from: 'account:wren', to: 'account:juno', house: 'consumer', atS: 1 },
      { kind: 'delegated', from: 'account:a', to: 'account:wren', house: 'labor', atS: 1 },
      { kind: 'delegated', from: 'account:b', to: 'account:wren', house: 'labor', atS: 1 },
      { kind: 'delegated', from: 'account:c', to: 'account:juno', house: 'labor', atS: 1 },
      { kind: 'delegated', from: 'account:d', to: 'account:wren', house: 'labor', atS: 1 },
      { kind: 'cleared', from: 'account:d', house: 'labor', atS: 2 },
    ];
    vi.spyOn(proto() as never, 'delegationsOf' as never).mockImplementation((async () => new Delegations(events)) as never);
    expect(await logic().delegations()).toEqual({
      follow: [{ name: 'juno', houses: 'Labor and Consumer Houses' }],
      following: [{ house: 'Labor House', names: ['a', 'b'] }],
    });
  });

  it('⭐ the stake is a share of last week by the provisions a bill changes — none, none shown', async () => {
    const raw = logic() as unknown as { stakesOn(body: Body, bill: BillRecord, subjects: string[]): Promise<Record<string, number> | null> };
    vi.spyOn(proto() as never, 'nowS' as never).mockImplementation((() => 0) as never);
    vi.spyOn(proto() as never, 'windows' as never).mockImplementation((() => ({ secondLapseS: WEEK, floorLapseS: 9 * WEEK, certifyWindowS: 3600, vetoWindowS: 3600 })) as never);
    const law = (contentRate: number) => ({
      articles: [{ id: 'A', provisions: [{ id: 'A.2', parameter: { key: 'standing.make.contentRate', value: contentRate } }, { id: 'A.9', text: 'a note' }] }],
    });
    vi.spyOn(DocumentApi, 'read').mockResolvedValue({ getData: () => law(10) } as never);
    const stakes = vi.spyOn(StandingApi, 'stakes').mockResolvedValue({ [who('wren')]: 0.99 });
    const changed = { ...billOf(METHODS), versions: [{ version: 1, body: law(12), author: who('ash'), filedAtS: 0 }] };
    expect(await raw.stakesOn(COMPACT, changed, [who('wren')])).toEqual({ [who('wren')]: 0.99 });
    expect(stakes).toHaveBeenCalledWith(['standing-act/A.2'], [who('wren')]);
    const same = { ...billOf(METHODS), versions: [{ version: 1, body: law(10), author: who('ash'), filedAtS: 0 }] };
    expect(await raw.stakesOn(COMPACT, same, [who('wren')])).toBeNull();
  });
});

describe('`hold` ends a recusal, `drop` does not (D38, the Votes Act 4.3)', () => {
  it('the same answer again is not refused while recused, and files an end', async () => {
    const bill = billOf(METHODS, [{ kind: 'recused', by: who('wren'), houses: ['labor'], atS: 5 }]);
    vi.spyOn(proto() as never, 'member' as never).mockImplementation((() => ({
      body: { getIdentityPath: () => who('wren') },
      subject: who('wren'),
      homeKey: 'wren-1',
      compact: true,
      playerIds: ['wren-1'],
      accountKey: 'account:wren',
    })) as never);
    vi.spyOn(proto() as never, 'body' as never).mockImplementation((async () => COMPACT) as never);
    vi.spyOn(proto() as never, 'reconcile' as never).mockImplementation((async () => {}) as never);
    vi.spyOn(proto() as never, 'onFloorTyped' as never).mockImplementation((async () => ({ kind: 'on-the-floor', n: 12, vote: 9 })) as never);
    vi.spyOn(proto() as never, 'billNumbered' as never).mockImplementation((async () => bill) as never);
    vi.spyOn(proto() as never, 'nowS' as never).mockImplementation((() => WEEK) as never);
    vi.spyOn(proto() as never, 'written' as never).mockImplementation((() => {}) as never);
    vi.spyOn(proto() as never, 'arm' as never).mockImplementation((() => {}) as never);
    vi.spyOn(proto() as never, 'nextDeadline' as never).mockImplementation((async () => null) as never);
    vi.spyOn(VoteApi, 'positionsOf').mockResolvedValue([{ subject: who('wren'), answer: 1, sinceS: 0 }]);
    const cast = vi.spyOn(VoteApi, 'cast');
    const append = vi.spyOn(proto() as never, 'append' as never).mockImplementation((async () => bill) as never);
    expect(await logic().hold('12', 'support')).toEqual({ ok: true, reason: 'floor-supported', facts: { n: 12 } });
    expect(cast).not.toHaveBeenCalled();
    expect(append.mock.calls[0]![2]).toEqual([{ kind: 'recused', by: who('wren'), houses: [], atS: WEEK }]);
  });

  it('⭐ `drop` holds no position, so a recusal stands (the Votes Act 4.3); with nothing to drop it is refused', async () => {
    const bill = billOf(METHODS, [{ kind: 'recused', by: who('wren'), houses: ['labor'], atS: 5 }]);
    vi.spyOn(proto() as never, 'member' as never).mockImplementation((() => ({
      body: { getIdentityPath: () => who('wren') },
      subject: who('wren'),
      homeKey: 'wren-1',
      compact: true,
      playerIds: ['wren-1'],
      accountKey: 'account:wren',
    })) as never);
    vi.spyOn(proto() as never, 'body' as never).mockImplementation((async () => COMPACT) as never);
    vi.spyOn(proto() as never, 'reconcile' as never).mockImplementation((async () => {}) as never);
    vi.spyOn(proto() as never, 'onFloorTyped' as never).mockImplementation((async () => ({ kind: 'on-the-floor', n: 12, vote: 9 })) as never);
    vi.spyOn(proto() as never, 'billNumbered' as never).mockImplementation((async () => bill) as never);
    vi.spyOn(proto() as never, 'written' as never).mockImplementation((() => {}) as never);
    vi.spyOn(proto() as never, 'arm' as never).mockImplementation((() => {}) as never);
    vi.spyOn(proto() as never, 'nextDeadline' as never).mockImplementation((async () => null) as never);
    const append = vi.spyOn(proto() as never, 'append' as never).mockImplementation((async () => bill) as never);
    vi.spyOn(VoteApi, 'drop').mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect(await logic().drop('12')).toEqual({ ok: true, reason: 'floor-dropped', facts: { n: 12 } });
    expect(append).not.toHaveBeenCalled();
    expect((await logic().drop('12')).reason).toBe('floor-no-position');
    expect(append).not.toHaveBeenCalled();
  });
});
