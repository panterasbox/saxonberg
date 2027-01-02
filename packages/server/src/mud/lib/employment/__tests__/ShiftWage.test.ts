/**
 * ⭐⭐ A player's wage is set aside before it is worked (alpha-money D9): an hour
 * at a time, out of the coffers their house is paid from, and held until the shift
 * ends. Nobody works an hour and then goes unpaid, and what was not worked comes back.
 *
 * Every test ends by proving the total, and that the boot audit, which reads the
 * ledger alone, finds the world in balance.
 */

import '../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BankingApi, Money } from '../../../api/banking';
import { CommandApi } from '../../../api/command';
import { EmploymentApi } from '../../../api/employment';
import { ExecutionContextApi } from '../../../api/execution-context';
import { MessageApi } from '../../../api/message';
import { ParcelApi } from '../../../api/parcel';
import { PlayerApi } from '../../../api/player';
import { StuffApi } from '../../../api/stuff';
import { WorldClockApi } from '../../../api/worldclock';
import { Mml } from '../../../api/mml';
import { BankTransaction } from '../../banking/Transaction';
import type LedgerEntry from '../../banking/LedgerEntry';
import { DOOR_CALLERS, col, installBankingHarness, onGround, rewarmAccounts, teardownBankingHarness } from '../../banking/__tests__/banking-test-harness';
import { Collections } from '../../persistence/Collections';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { asModule, asSystem, makeStuffAtPath, withRootContext } from '../../security/__tests__/test-setup';
import { ContainableMixin } from '../../spatial/Containable';
import { ContainerMixin } from '../../spatial/Container';
import { Idea } from '../../stuff/Idea';
import type { Stuff } from '../../stuff/Stuff';
import BusinessEntity from '../../../platform/idea/Business';
import Coin from '../../../platform/thing/Coin';
import EventRegistry from '../../../platform/idea/registry/EventRegistry';
import { EmployedMixin } from '../Employed';
import type { EmploymentData } from '../Employment';

const BAR = '/test/bar';
const HOUSE = `${BAR}/idea/business`;
const TOLLA = `${BAR}/agent/tolla`;
const MARA = '/platform/agent/Avatar/mara';
/** A game hour, on the wall clock the world's is read from. */
const HOUR = (3600 / WorldClockApi.DEFAULT_SCALE) * 1000;
/** Two zorkmids an hour. */
const RATE = 200;
const CUR = (): string => BankingApi.compactCurrency();
const zm = (minor: number): Money => Money.of(minor, CUR());

class Person extends EmployedMixin(ContainerMixin(ContainableMixin(Idea))) {
  static _mixinName = 'ShiftWagePerson';
  live = true;
  saved = 0;
  hasLiveSession(): boolean {
    return this.live;
  }
  async save(): Promise<void> {
    this.saved += 1;
  }
}

const ledger = (): LedgerEntry[] => [...col(Collections.BankLedger).values()] as unknown as LedgerEntry[];
const held = (accountId: string): number => asSystem(() => BankingApi.balanceOf(accountId)).minor;
const holds = (): Record<string, unknown>[] => [...col(Collections.BankAccounts).values()].filter((r) => String(r.owner).startsWith('contract:'));
const places = async (): Promise<Record<string, number>> =>
  ({ ...(await asModule(DOOR_CALLERS.supplyController, () => BankingApi.fullReconcile(CUR()))).places }) as never;
const settled = async (): Promise<void> => {
  for (let i = 0; i < 40; i++) await new Promise((r) => setImmediate(r));
};

let now: number;
let bar: BusinessEntity;
let mara: Person;
let coffers: string;
/** Mara's own account, where she has one. */
let hers: string;
let said: string[];

const as = <T,>(who: Stuff, fn: () => Promise<T>): Promise<T> =>
  withRootContext(null, 'shift-wage.test', () => {
    ExecutionContextApi.tagActingAuthor(who);
    return fn();
  });
const clock = (sub: 'on' | 'off', who: Person = mara) => as(who as unknown as Stuff, () => (sub === 'on' ? who.clockOn('') : who.clockOff('')));
/** Time goes by, and whatever was arranged for a moment in it happens; no roster pass. */
async function wait(hours: number): Promise<void> {
  now += hours * HOUR;
  WorldClockApi._advanceForTesting(0);
  WorldClockApi._setNowProviderForTesting(() => now);
  await settled();
}
/** The world's hour: the clock, and the roster's pass over it. */
async function pass(hours: number): Promise<void> {
  await wait(hours);
  EmploymentApi.tickRoster();
  await settled();
}
const fund = async (minor: number): Promise<void> => (minor > 0 ? BankingApi.mint(coffers, zm(minor), 'harness') : undefined);
const coinOn = (who: Person): number => asSystem(() => BankingApi.cashOnHand(who as unknown as Stuff)).minor;

function person(path: string): Person {
  const p = makeStuffAtPath(() => new Person(), path, path);
  p.employments = [{ organizationPath: HOUSE, positionKey: 'hand', status: 'employed', hiredAt: 0, onShiftSince: null }] as never;
  return p;
}

beforeEach(async () => {
  installV1QuantityMarshallers();
  installBankingHarness();
  onGround(BAR);
  // A wake ends with whoever holds it, which it hears of from here.
  makeStuffAtPath(() => new EventRegistry(), '/platform/idea/registry/EventRegistry');
  now = 100 * HOUR;
  WorldClockApi._setNowProviderForTesting(() => now);
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation(((s: Stuff | null) => s?.getIdentityPath() === MARA) as never);
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => makeStuffAtPath(() => new Coin(), path)) as never);
  vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (code) => ({ line: Mml.text(code), topic: '' }));
  said = [];
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const b: Record<string, unknown> = {};
    for (const k of ['topic', 'toPeers', 'meta']) b[k] = () => b;
    b.toSelf = (body: Mml) => (said.push(Mml.flatten(body.toString())), b);
    b.send = () => {};
    return b as never;
  });
  bar = makeStuffAtPath(() => new BusinessEntity(), HOUSE, HOUSE);
  bar.setName("Dave's Bar");
  bar.positions = [{ key: 'hand', noun: 'hand', label: 'working', wageRate: 2, headcount: 3 }] as never;
  coffers = (await BankingApi.coffersOf(BAR))!.accountId;
  mara = person(MARA);
  hers = await BankingApi.ensureVenueAccount(MARA, 'goodkin', '', CUR());
});

afterEach(async () => {
  await settled();
  const reports = await ExecutionContextApi.runRoot(null, 'shift-wage.test', () => BankingApi.bootAudit({ dryRun: true }), {
    acting: { system: 'boot' },
  });
  const audit = reports.find((r) => r.currency === CUR());
  const full = await asModule(DOOR_CALLERS.supplyController, () => BankingApi.fullReconcile(CUR()));
  const rows = ledger();
  vi.restoreAllMocks();
  teardownBankingHarness();
  expect(audit?.outcome, audit?.reason ?? '').toBe('balanced');
  expect(full.fullyBalanced).toBe(true);
  for (const r of rows) expect(() => BankTransaction.assertConserving(r.kind, [{ from: r.fromAccount, to: r.toAccount, amount: r.amount, currency: r.currency, toParty: r.toParty }])).not.toThrow();
});

describe('⭐⭐ an hour is set aside before it is worked', () => {
  it('the first as the shift starts, and it is held for a job', async () => {
    await fund(1_000);
    expect(await clock('on')).toMatchObject({ ok: true });
    expect(mara.isOnShift()).toBe(true);
    expect(await places()).toMatchObject({ coffers: 800, jobs: RATE, players: 0, elsewhere: 0 });
    // The shift is kept as soon as its wage is.
    expect(mara.saved).toBe(1);
    await clock('off');
  });

  it('and each after it once, on the hour, however often anybody looks', async () => {
    await fund(1_000);
    now += HOUR / 2;
    await clock('on');
    await pass(0.5);
    expect((await places()).jobs).toBe(1.5 * RATE);
    await pass(0);
    await pass(0);
    expect((await places()).jobs).toBe(1.5 * RATE);
    await pass(1);
    expect((await places()).jobs).toBe(2.5 * RATE);
    now += HOUR / 4;
    expect(await clock('off')).toMatchObject({ ok: true, settledMinor: 1.75 * RATE });
    expect([held(coffers), held(hers)]).toEqual([1_000 - 350, 350]);
    expect(holds()).toEqual([]);
  });

  it('⛔ with less than an hour in them there is no shift, and nothing moves', async () => {
    await fund(RATE - 1);
    await expect(clock('on')).rejects.toMatchObject({ reason: 'shift-unfunded' });
    expect(mara.isOnShift()).toBe(false);
    expect(held(coffers)).toBe(RATE - 1);
    expect(holds()).toEqual([]);
  });

  it('⛔ nor on ground nobody holds', async () => {
    vi.mocked(ParcelApi.coffersOf).mockReturnValue({ extent: null, parcel: null });
    await expect(clock('on')).rejects.toMatchObject({ reason: 'shift-unfunded' });
    expect(mara.isOnShift()).toBe(false);
  });

  it('⭐ when the next cannot be covered the shift ends, paid for all of what was worked', async () => {
    await fund(3 * RATE);
    await clock('on');
    await pass(1);
    await pass(1);
    expect(mara.isOnShift()).toBe(true);
    expect(held(coffers)).toBe(0);
    await pass(1);
    expect(mara.isOnShift()).toBe(false);
    expect(held(hers)).toBe(3 * RATE);
    expect(said).toEqual(['shift-ended-unfunded']);
    await pass(1);
    expect(held(hers)).toBe(3 * RATE);
    expect(said).toHaveLength(1);
  });
});

describe('⭐⭐ an hour already held is theirs to work', () => {
  /** On shift with one hour held and no more to come, and a pass has found that out, five minutes in. */
  async function lastHour(more = 0): Promise<void> {
    await fund(RATE);
    await clock('on');
    await fund(more);
    await pass(1 / 12);
    expect(mara.isOnShift()).toBe(true);
    expect((await places()).jobs).toBe(RATE);
  }
  const wakes = (): number => WorldClockApi.cancelByTag(`last-hour:${HOUSE}`, mara as unknown as Stuff);

  it('⭐ it is worked to its last minute, paid, and then they are told', async () => {
    await lastHour();
    await wait(10 / 12);
    expect(mara.isOnShift()).toBe(true);
    expect(said).toEqual([]);
    await wait(1 / 12);
    expect(mara.isOnShift()).toBe(false);
    expect([held(coffers), held(hers)]).toEqual([0, RATE]);
    expect(said).toEqual(['shift-ended-unfunded']);
    await pass(1);
    expect(held(hers)).toBe(RATE);
    expect(said).toHaveLength(1);
  });

  it('with too little in the coffers for an hour it ends the same, and leaves that be', async () => {
    await lastHour(10);
    await wait(11 / 12);
    expect(mara.isOnShift()).toBe(false);
    expect([held(coffers), held(hers)]).toEqual([10, RATE]);
  });

  it('⭐ money put in by then carries them on', async () => {
    await lastHour();
    await wait(0.5);
    await fund(5 * RATE);
    await wait(5 / 12);
    expect(mara.isOnShift()).toBe(true);
    expect((await places()).jobs).toBe(2 * RATE);
    await pass(0.5);
    expect(await clock('off')).toMatchObject({ settledMinor: 1.5 * RATE });
    expect(said).toEqual([]);
  });

  it('⭐ or by the next pass, and then there is nothing left to do at that moment', async () => {
    await lastHour();
    await fund(5 * RATE);
    await pass(0.5);
    const rows = ledger().length;
    await wait(5 / 12);
    expect(mara.isOnShift()).toBe(true);
    expect(ledger()).toHaveLength(rows);
    await clock('off');
    expect(held(hers)).toBe(RATE);
  });

  it('one wake, however many passes find the same', async () => {
    await lastHour();
    await pass(0.1);
    await pass(0.1);
    expect(wakes()).toBe(1);
    await clock('off');
  });

  it('⭐ clocked off first, and on again: the moment is nothing to the next shift', async () => {
    await lastHour();
    await clock('off');
    await fund(5 * RATE);
    await clock('on');
    await wait(11 / 12);
    expect(mara.isOnShift()).toBe(true);
    expect((await places()).jobs).toBe(RATE);
    await clock('off');
    await wait(2);
    expect(said).toEqual([]);
  });

  it('⭐ the clock jumps over the moment: paid for what was held, and no more', async () => {
    await lastHour();
    await pass(6);
    expect(mara.isOnShift()).toBe(false);
    expect([held(coffers), held(hers)]).toEqual([0, RATE]);
    expect(said).toEqual(['shift-ended-unfunded']);
  });
});

describe('⭐ the clock jumps', () => {
  it('over several hours: each is set aside and paid once', async () => {
    await fund(5_000);
    await clock('on');
    await pass(6);
    expect((await places()).jobs).toBe(7 * RATE);
    expect(await clock('off')).toMatchObject({ settledMinor: 6 * RATE });
    expect([held(coffers), held(hers)]).toEqual([5_000 - 6 * RATE, 6 * RATE]);
  });

  it('and they clock off before the hour’s pass has run', async () => {
    await fund(5_000);
    await clock('on');
    now += 6 * HOUR;
    EmploymentApi.tickRoster();
    expect(await clock('off')).toMatchObject({ settledMinor: 6 * RATE });
    await settled();
    expect([held(coffers), held(hers)]).toEqual([5_000 - 6 * RATE, 6 * RATE]);
    expect(holds()).toEqual([]);
  });

  it('further than the coffers reach: paid what there is', async () => {
    await fund(4 * RATE);
    await clock('on');
    await pass(6);
    expect(mara.isOnShift()).toBe(false);
    expect([held(coffers), held(hers)]).toEqual([0, 4 * RATE]);
  });
});

describe('⭐⭐ it comes back, however the shift ends', () => {
  const half = async (end: () => Promise<unknown>): Promise<void> => {
    await fund(1_000);
    await clock('on');
    now += HOUR / 2;
    await end();
    await settled();
    expect([held(coffers), held(hers)]).toEqual([900, 100]);
    expect(holds()).toEqual([]);
    expect(ledger().filter((r) => r.kind === 'wage')).toHaveLength(1);
  };

  it('part way through an hour', () => half(() => clock('off')));
  it('quitting', () => half(() => as(mara as unknown as Stuff, () => mara.quitJob(HOUSE))));
  it('dismissed', () => half(() => bar.dismiss(mara as unknown as Stuff)));
  it('dying, or the line dropping: both leave their shifts', () => half(() => Promise.all([mara.leaveShifts(), mara.leaveShifts()])));
  it('the body unloaded', () => half(async () => mara.onDestruct()));

  it('⭐ as the hour’s pass is at it: what it set aside is never left behind', async () => {
    await fund(1_000);
    await clock('on');
    now += HOUR;
    EmploymentApi.tickRoster();
    await mara.leaveShifts();
    await settled();
    expect([held(coffers), held(hers)]).toEqual([1_000 - RATE, RATE]);
    expect(holds()).toEqual([]);
  });

  it('⭐ and if the pass is slower than the end of the shift, it sets nothing aside', async () => {
    await fund(1_000);
    await clock('on');
    now += HOUR;
    const find = BankingApi.coffersOf.bind(BankingApi);
    let go: () => void = () => undefined;
    const gate = new Promise<void>((r) => (go = r));
    vi.spyOn(BankingApi, 'coffersOf').mockImplementationOnce(async (path) => gate.then(() => find(path)));
    EmploymentApi.tickRoster();
    await clock('off');
    go();
    await settled();
    expect([held(coffers), held(hers)]).toEqual([1_000 - RATE, RATE]);
    expect(holds()).toEqual([]);
  });

  it('⭐ two `clock on`s at once: one shift, one hour held', async () => {
    await fund(1_000);
    const both = await Promise.all([clock('on'), clock('on')]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect(both.find((r) => !r.ok)).toMatchObject({ reason: 'already-on-shift' });
    expect((await places()).jobs).toBe(RATE);
    await clock('off');
  });

  it('⭐ the job goes while the first hour is being set aside', async () => {
    await fund(1_000);
    const set = BankingApi.setWageAside.bind(BankingApi);
    vi.spyOn(BankingApi, 'setWageAside').mockImplementation(async (req) => {
      const r = await asModule('/platform/idea/api/EmploymentLogic#EmploymentLogic', () => set(req));
      mara.employments = [];
      return r;
    });
    expect(await clock('on')).toMatchObject({ ok: false, reason: 'not-employed-here' });
    expect(held(coffers)).toBe(1_000);
    expect(holds()).toEqual([]);
  });
});

describe('⭐⭐ the world stops in the middle of a shift', () => {
  /** What was saved, stood up again in a world that has read its accounts afresh. */
  async function restart(saved: EmploymentData[]): Promise<void> {
    WorldClockApi.cancelByHost(mara as unknown as Stuff);
    mara.employments = null;
    StuffApi.unregister(mara as unknown as Stuff);
    await rewarmAccounts();
    mara = person(MARA);
    mara.employments = structuredClone(saved) as never;
  }
  const record = (): EmploymentData[] => mara.getEmployments().map((e) => e.serialize());

  it('back at once, the shift goes on and is paid once', async () => {
    await fund(1_000);
    await clock('on');
    await pass(1);
    await restart(record());
    now += HOUR / 2;
    expect(await mara.resumeShifts()).toEqual([]);
    expect(mara.isOnShift()).toBe(true);
    await pass(0.5);
    await clock('off');
    expect([held(coffers), held(hers)]).toEqual([1_000 - 2 * RATE, 2 * RATE]);
  });

  it('⭐ in their last hour: back, they work the rest of it, and it ends there with no pass at all', async () => {
    await fund(RATE);
    await clock('on');
    await pass(0.25);
    await restart(record());
    expect(await mara.resumeShifts()).toEqual([]);
    await wait(0.5);
    expect(mara.isOnShift()).toBe(true);
    await wait(0.25);
    expect(mara.isOnShift()).toBe(false);
    expect([held(coffers), held(hers)]).toEqual([0, RATE]);
    expect(said).toEqual(['shift-ended-unfunded']);
  });

  it('⛔ back much later, they are paid what was set aside, and not the hours away', async () => {
    await fund(5_000);
    await clock('on');
    await pass(1);
    await restart(record());
    // Nobody is in the body yet: no pass takes its absence for work.
    mara.live = false;
    await pass(20);
    mara.live = true;
    expect(await mara.resumeShifts()).toEqual([expect.stringMatching(/^You clock off at Dave's Bar\. The wage settles/)]);
    expect(mara.isOnShift()).toBe(false);
    expect([held(coffers), held(hers)]).toEqual([5_000 - 2 * RATE, 2 * RATE]);
    await pass(1);
    expect(held(hers)).toBe(2 * RATE);
  });

  it('⛔ paid before it stopped, and the record never saved it: not paid again', async () => {
    await fund(1_000);
    await clock('on');
    const saved = record();
    await pass(1);
    await clock('off');
    await restart(saved);
    now += HOUR;
    expect(await mara.resumeShifts()).toEqual(["You clock off at Dave's Bar."]);
    expect(mara.isOnShift()).toBe(false);
    expect([held(coffers), held(hers)]).toEqual([1_000 - RATE, RATE]);
  });
});

describe('a worker with no account', () => {
  beforeEach(async () => {
    for (const [id, r] of col(Collections.BankAccounts)) if (r.owner === MARA) col(Collections.BankAccounts).delete(id);
    await rewarmAccounts();
  });

  it('is paid in coin', async () => {
    await fund(1_000);
    await clock('on');
    now += HOUR / 2;
    expect(await clock('off')).toMatchObject({ paidInCoinMinor: 100 });
    expect([held(coffers), coinOn(mara)]).toEqual([900, 100]);
    expect(holds()).toEqual([]);
  });

  it('⭐ and not there to take it, has it held for them until they next clock on', async () => {
    await fund(RATE);
    await clock('on');
    now += HOUR / 2;
    await mara.leaveShifts();
    expect([held(coffers), coinOn(mara)]).toEqual([100, 0]);
    expect((await places()).jobs).toBe(100);
    expect(bar.getPayrollArrears()).toEqual([]);
    await fund(RATE);
    expect(await clock('on')).toMatchObject({ ok: true, paidInCoinMinor: 100 });
    expect(coinOn(mara)).toBe(100);
    expect((await places()).jobs).toBe(RATE);
    await clock('off');
    expect(held(coffers)).toBe(100 + RATE);
    expect(coinOn(mara)).toBe(100);
  });
});

describe('a wage that waits for somebody', () => {
  it('⭐ goes with them when they quit instead', async () => {
    for (const [id, r] of col(Collections.BankAccounts)) if (r.owner === MARA) col(Collections.BankAccounts).delete(id);
    await rewarmAccounts();
    await fund(RATE);
    await clock('on');
    now += HOUR / 2;
    await mara.leaveShifts();
    await as(mara as unknown as Stuff, () => mara.quitJob(HOUSE));
    expect([held(coffers), coinOn(mara)]).toEqual([100, 100]);
    expect(said).toEqual([expect.stringMatching(/is paid to you in coin/)]);
    expect(holds()).toEqual([]);
  });
});

describe('who it is not done for', () => {
  it('⭐ somebody who is not a player works on, with nothing in the coffers and nothing set aside', async () => {
    const tolla = person(TOLLA);
    expect(await clock('on', tolla)).toMatchObject({ ok: true });
    await pass(1);
    expect(tolla.isOnShift()).toBe(true);
    await clock('off', tolla);
    expect(ledger().map((r) => [r.kind, r.amount, r.fromAccount === r.toAccount])).toEqual([['wage', RATE, true]]);
  });

  it('a company sets nothing aside, and owes what it cannot pay, as ever', async () => {
    bar.banksAt = 'goodkin';
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await clock('on')).toMatchObject({ ok: true });
    await pass(1);
    expect(mara.isOnShift()).toBe(true);
    await clock('off');
    expect(ledger()).toEqual([]);
    expect(bar.arrearsOwedTo(MARA)).toMatchObject({ amountMinor: RATE });
  });
});

describe('what is offered, and what the page says', () => {
  it('⛔ a seat there is no money for is on no board as a job', async () => {
    vi.spyOn(EmploymentApi, 'operatorsAt').mockReturnValue([bar] as never);
    bar.operatingLocations = [BAR];
    const at = makeStuffAtPath(() => new Person(), BAR, BAR) as unknown as Stuff;
    const lines = async (): Promise<string[]> => (await EmploymentApi.noticesAt(at)).map((o) => o.describe());
    expect(await lines()).toEqual(['Not hiring: the coffers are empty.']);
    const paid = bar.positions;
    bar.positions = [{ key: 'hand', noun: 'hand', label: 'working', wageRate: 0, headcount: 3 }] as never;
    expect(await lines()).toEqual([expect.stringMatching(/^HELP WANTED/)]);
    bar.positions = paid;
    await fund(RATE);
    expect(await lines()).toEqual([expect.stringMatching(/^HELP WANTED — hand, /)]);
  });

  it('⭐ a shift is one line on the day’s page, and every hour of it is in the book', async () => {
    vi.spyOn(ParcelApi, 'ownerOf').mockResolvedValue({ kind: 'player', templatePath: MARA } as never);
    vi.spyOn(PlayerApi, 'nameInFullOf').mockResolvedValue('Mara Voss');
    await fund(10_000);
    const read = async (span: 'today' | 'all'): Promise<string[]> => {
      const book = await withRootContext(null, 'shift-wage.test', () =>
        asModule('/platform/idea/cmd/banking/coffers/CoffersBookController', () => {
          ExecutionContextApi.tagActingAuthor(mara as unknown as Stuff);
          return BankingApi.coffersBook(BAR, span);
        }),
      );
      if (!book.ok) throw new Error(book.reason);
      return book.lines.filter((l) => l.why === 'a shift').map((l) => `${l.who}, ${l.why} ${l.amount}`);
    };
    await clock('on');
    await pass(1);
    expect(await read('today')).toEqual(['Mara Voss, a shift -4']);
    now += HOUR;
    await clock('off');
    expect(await read('today')).toEqual(['Mara Voss, a shift -4']);
    expect(await read('all')).toEqual(['Mara Voss, a shift -2', 'Mara Voss, a shift -2']);
    now += HOUR;
    await clock('on');
    now += HOUR / 2;
    await clock('off');
    expect(await read('today')).toEqual(['Mara Voss, a shift -4', 'Mara Voss, a shift -1']);
  });
});
