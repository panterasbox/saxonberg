/**
 * Employment wage settlement — the shift-end payout, over the real banking
 * ledger (the shared in-memory harness). A completed shift pays a lump of
 * `rate × shift-hours` once, from the Business account to the worker; an
 * early clock-out pays the partial; a proprietor's own cover pays nothing;
 * a zero-length (paused-clock) shift pays nothing.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { BankingApi } from '../../../api/banking';
import { EmploymentApi } from '../../../api/employment';
import { Employment } from '../../employment/Employment';
import BusinessEntity from '../../../platform/idea/Business';
import Company from '../../../platform/idea/Company';
import { WorldClockApi } from '../../../api/worldclock';
import { Quantity } from '../../quantity';
import { ExecutionContextApi } from '../../../api/execution-context';
import { Idea } from '../../stuff/Idea';
import type { Stuff } from '../../stuff/Stuff';
import {
  makeStuffAtPath,
  withRootContext,
  asSystem,
} from '../../security/__tests__/test-setup';
import {
  installBankingHarness,
  teardownBankingHarness,
} from './banking-test-harness';
import { Currency } from "../Currency";
import { CompactApi } from '../../../api/compact';
import { GroupApi } from '../../../api/group';
import { MessageApi } from '../../../api/message';
import { Mml } from '../../../api/mml';
import { PlayerApi } from '../../../api/player';
import { SocialApi } from '../../../api/social';
import { StuffApi } from '../../../api/stuff';

const BUSINESS = '/world/lounge/idea/business';
const BANK = '/world/terminus/city/counting-houses/bank-counter';
const DAVE = '/world/lounge/agent/dave';
const TOLLA = '/world/lounge/agent/tolla';
const HOUR = 3_600;

class Person extends Idea {
  static _mixinName = 'Person';
}

/**
 * Pin the **game** clock directly (the harness's real-time provider is
 * scaled by the game-rate, so we override `getNow` to a known game-second
 * instant — the same technique as the roster-tick tests).
 */
function setGameClock(gameSeconds: number): void {
  vi.spyOn(WorldClockApi, 'getNow').mockReturnValue(
    Quantity.of(gameSeconds, 's'),
  );
}

async function asOwner<T>(owner: Stuff, fn: () => Promise<T>): Promise<T> {
  return withRootContext(null, 'employment.test', () => {
    ExecutionContextApi.tagActingAuthor(owner);
    return fn();
  });
}

function seedBusiness(make: () => BusinessEntity = () => new BusinessEntity()): BusinessEntity {
  const b = makeStuffAtPath(make, BUSINESS);
  b.proprietorPath = DAVE;
  b.banksAt = 'goodkin';
  b.positions = [
    { key: 'bartender', label: 'tending bar', wageRate: 12, fulfills: ['bartending'] },
  ];
  return b;
}

/** An employment on shift since `onSince`. */
function shift(onSince: number): Employment {
  return Employment.of({
    organizationPath: BUSINESS,
    positionKey: 'bartender',
    status: 'on-shift',
    hiredAt: 0,
    onShiftSince: onSince,
  });
}

/** Fund the house (a harness mint) — a wage is solvency-checked since the economic bootstrap. */
async function fundHouse(biz: BusinessEntity, units: number): Promise<void> {
  const acct = await EmploymentApi.operatingAccountOf(biz);
  await BankingApi.mint(acct, BankingApi.money(units), 'harness');
}

async function balanceOf(ownerKey: string): Promise<number> {
  const acct = await BankingApi.primaryAccountIdOf(ownerKey);
  return acct ? asSystem(() => BankingApi.balanceOf(acct)).minor : 0;
}

describe('employment shift-wage settlement', () => {
  beforeEach(() => {
    installBankingHarness();
    setGameClock(8 * HOUR); // "now" = 8 game-hours in
  });

  afterEach(() => {
    teardownBankingHarness();
  });

  it('pays rate × shift-hours once, at the boundary', async () => {
    const biz = seedBusiness();
    const tolla = makeStuffAtPath(() => new Person(), TOLLA);
    await asOwner(tolla, () => BankingApi.openAccount('goodkin', '', BankingApi.compactCurrency()));

    await fundHouse(biz, 200);
    // onShiftSince = 0, now = 8h  →  8 game-hours × 12 = 96
    await EmploymentApi.settleShiftWage(biz, TOLLA, shift(0));

    expect(await balanceOf(TOLLA)).toBe(9600); // 8h × 12 z, in minor
    const acct = await BankingApi.primaryAccountIdOf(biz.getAccountPath());
    const pnl = await asSystem(() => BankingApi.profitAndLoss(acct!));
    expect(pnl.lines.wages).toBe(-9600);
  });

  it('pays the partial for an early clock-out', async () => {
    const biz = seedBusiness();
    const tolla = makeStuffAtPath(() => new Person(), TOLLA);
    await asOwner(tolla, () => BankingApi.openAccount('goodkin', '', BankingApi.compactCurrency()));

    await fundHouse(biz, 200);
    // onShiftSince = 5h, now = 8h  →  3 game-hours × 12 = 36
    await EmploymentApi.settleShiftWage(biz, TOLLA, shift(5 * HOUR));
    expect(await balanceOf(TOLLA)).toBe(3600);
  });

  it('pays a proprietor-held cover nothing (no self-wage)', async () => {
    const biz = seedBusiness();
    const dave = makeStuffAtPath(() => new Person(), DAVE);
    await asOwner(dave, () => BankingApi.openAccount('goodkin', '', BankingApi.compactCurrency()));

    await EmploymentApi.settleShiftWage(biz, DAVE, shift(0));
    expect(await balanceOf(DAVE)).toBe(0);
  });

  it('pays nothing for a zero-length (paused-clock) shift', async () => {
    const biz = seedBusiness();
    const tolla = makeStuffAtPath(() => new Person(), TOLLA);
    await asOwner(tolla, () => BankingApi.openAccount('goodkin', '', BankingApi.compactCurrency()));

    // onShiftSince == now → zero hours
    await EmploymentApi.settleShiftWage(biz, TOLLA, shift(8 * HOUR));
    expect(await balanceOf(TOLLA)).toBe(0);
  });
});

describe('the arrears are claimed before the wage moves (money-sweep D3)', () => {
  beforeEach(() => {
    installBankingHarness();
    setGameClock(8 * HOUR);
  });
  afterEach(() => {
    teardownBankingHarness();
  });

  it('⭐ two settlements for one worker at once pay what is owed ONCE', async () => {
    const biz = seedBusiness();
    const tolla = makeStuffAtPath(() => new Person(), TOLLA);
    await asOwner(tolla, () => BankingApi.openAccount('goodkin', '', BankingApi.compactCurrency()));
    await fundHouse(biz, 500);
    biz.addPayrollArrear({ workerKey: TOLLA, amountMinor: 1000, at: 0 });
    await Promise.all([
      EmploymentApi.settleShiftWage(biz, TOLLA, shift(0)), // 8h × 12 = 9600
      EmploymentApi.settleShiftWage(biz, TOLLA, shift(4 * HOUR)), // 4h × 12 = 4800
    ]);
    expect(await balanceOf(TOLLA)).toBe(9600 + 4800 + 1000);
    expect(biz.arrearsOwedTo(TOLLA)).toBeNull();
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);
  });

  it('⚠ a wage the house cannot pay puts the arrears back as they were, and adds the new one', async () => {
    const biz = seedBusiness();
    const tolla = makeStuffAtPath(() => new Person(), TOLLA);
    await asOwner(tolla, () => BankingApi.openAccount('goodkin', '', BankingApi.compactCurrency()));
    biz.addPayrollArrear({ workerKey: TOLLA, amountMinor: 1000, at: 3 });
    vi.spyOn(BankingApi, 'branchOf').mockReturnValue(null as never);
    await EmploymentApi.settleShiftWage(biz, TOLLA, shift(0));
    expect(await balanceOf(TOLLA)).toBe(0);
    expect(biz.arrearsOwedTo(TOLLA)).toEqual({ amountMinor: 1000 + 9600, oldestAtS: 3 });
  });
});

describe('⭐ a wage the house cannot pay — whoever runs it is told (Commerce Act 2.2)', () => {
  const BEA = '/platform/agent/Avatar/bea';
  const CAL = '/platform/agent/Avatar/cal';
  const PARCEL = '/world/lounge';
  const LINE = '/stuff/idea/line';
  let sent: { to: string; from: string; text: string }[];
  let said: string[];

  /** Eight hours at twelve, from a house that holds nothing. */
  async function unpaid(authority: unknown, over: Partial<Company> = {}, make: () => BusinessEntity = () => new BusinessEntity()): Promise<BusinessEntity> {
    const biz = seedBusiness(make);
    biz.setName('the lounge');
    biz.appointingAuthority = authority as never;
    Object.assign(biz, over);
    const tolla = makeStuffAtPath(() => new Person(), TOLLA);
    await asOwner(tolla, () => BankingApi.openAccount('goodkin', '', BankingApi.compactCurrency()));
    await EmploymentApi.settleShiftWage(biz, TOLLA, shift(0));
    return biz;
  }

  beforeEach(() => {
    installBankingHarness();
    setGameClock(8 * HOUR);
    sent = [];
    said = [];
    vi.spyOn(SocialApi, 'message').mockImplementation(async (to, spec) => {
      sent.push({ to, from: spec.who, text: `${spec.reason} ${String(spec.facts.house)} ${String(spec.facts.owed)}` });
    });
    vi.spyOn(MessageApi, 'scene').mockImplementation((() => {
      const b: Record<string, unknown> = {};
      b.topic = () => b;
      b.toSelf = (line: Mml) => (said.push(Mml.flatten(line.toString())), b);
      b.send = () => undefined;
      return b;
    }) as never);
    vi.spyOn(PlayerApi, 'connectedAvatars').mockReturnValue([]);
  });
  afterEach(() => teardownBankingHarness());

  it('a named proprietor who is away has a message from the house', async () => {
    await unpaid({ kind: 'entity', path: BEA });
    expect(sent).toEqual([{ to: BEA, from: 'the lounge', text: expect.stringMatching(/^payroll-unpaid-notice the lounge 96/) }]);
    expect(said).toEqual([]);
  });

  it('one who is there hears the line it ships with, and no message', async () => {
    const bea = makeStuffAtPath(() => new Person(), BEA);
    vi.spyOn(PlayerApi, 'connectedAvatarAt').mockReturnValue(bea as never);
    await unpaid({ kind: 'entity', path: BEA });
    expect(said).toEqual([expect.stringContaining('Payroll refused')]);
    expect(sent).toEqual([]);
  });

  it('⭐ an office: its holder; with nobody seated, whoever carries its duties', async () => {
    const held = vi.spyOn(CompactApi, 'officeHolderOf').mockResolvedValue({ kind: 'seated', office: 'x', holderPlayerId: 'cal' });
    await unpaid({ kind: 'office', office: 'minister-of-trade' });
    expect(sent.map((m) => m.to)).toEqual([CAL]);
    sent = [];
    held.mockImplementation(async (office) =>
      office === 'minister-of-trade'
        ? { kind: 'vacant', office, dutiesWith: 'prime-minister' }
        : { kind: 'seated', office, holderPlayerId: 'bea' },
    );
    StuffApi.clearAll();
    await unpaid({ kind: 'office', office: 'minister-of-trade' });
    expect(sent.map((m) => m.to)).toEqual([BEA]);
  });

  it('⭐ a committee: everyone on it, in the world or not', async () => {
    vi.spyOn(CompactApi, 'committeeOf').mockResolvedValue({ kind: 'group', name: 'staff', groupRef: '/groups/staff', subdivisionPath: PARCEL } as never);
    vi.spyOn(GroupApi, 'rollOf').mockResolvedValue([BEA, CAL]);
    await unpaid({ kind: 'committee', parcel: PARCEL });
    expect(sent.map((m) => m.to)).toEqual([BEA, CAL]);
  });

  it('⭐ several owners: whoever holds the majority, through a company that holds it; split evenly, everyone tied for the most of it', async () => {
    const table = (rows: unknown[]) => ({ capTable: { units: 100, transfer: 'free', rows } }) as never;
    await unpaid({ kind: 'owners' }, table([{ holder: { kind: 'player', path: BEA }, units: 60 }, { holder: { kind: 'player', path: CAL }, units: 40 }]), () => new Company());
    expect(sent.map((m) => m.to)).toEqual([BEA]);

    sent = [];
    StuffApi.clearAll();
    const line = makeStuffAtPath(() => new BusinessEntity(), LINE);
    line.appointingAuthority = { kind: 'entity', path: CAL };
    await unpaid({ kind: 'owners' }, table([{ holder: { kind: 'organization', path: LINE }, units: 100 }]), () => new Company());
    expect(sent.map((m) => m.to)).toEqual([CAL]);

    sent = [];
    StuffApi.clearAll();
    await unpaid({ kind: 'owners' }, table([{ holder: { kind: 'player', path: BEA }, units: 50 }, { holder: { kind: 'player', path: CAL }, units: 50 }]), () => new Company());
    expect(sent.map((m) => m.to), 'both owners, ruling 16').toEqual([BEA, CAL]);

    sent = [];
    StuffApi.clearAll();
    const DEE = '/platform/agent/Avatar/dee';
    await unpaid(
      { kind: 'owners' },
      table([{ holder: { kind: 'player', path: BEA }, units: 40 }, { holder: { kind: 'player', path: DEE }, units: 20 }, { holder: { kind: 'player', path: CAL }, units: 40 }]),
      () => new Company(),
    );
    expect(sent.map((m) => m.to), 'a smaller owner is not').toEqual([BEA, CAL]);
  });
});
