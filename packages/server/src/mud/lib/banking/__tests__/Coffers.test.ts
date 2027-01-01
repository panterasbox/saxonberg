/**
 * ⭐⭐ Coffers (alpha-money D1, D2): a piece of ground's money is one account,
 * kept at the Land Bank, that every house on that ground with no bank of its
 * own is paid into and pays from. The Compact's coffers ARE the treasury's
 * account, which is kept at the Central Bank and opened once.
 *
 * Every test ends by proving the total: what was put in is what stands.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { BankingApi } from '../../../api/banking';
import { CompactApi } from '../../../api/compact';
import { EmploymentApi } from '../../../api/employment';
import { ExecutionContextApi } from '../../../api/execution-context';
import { ParcelApi } from '../../../api/parcel';
import { WorldClockApi } from '../../../api/worldclock';
import BusinessEntity from '../../../platform/idea/Business';
import ParcelRegistry from '../../../platform/idea/registry/ParcelRegistry';
import BankCounter from '../../../platform/thing/BankCounter';
import { Employment } from '../../employment/Employment';
import { Collections } from '../../persistence/Collections';
import { Quantity } from '../../quantity';
import { SecurityError } from '../../security/errors';
import { asModule, asSystem, makeStuffAtPath, withRootContext } from '../../security/__tests__/test-setup';
import { Idea } from '../../stuff/Idea';
import { Account } from '../Account';
import { DOOR_CALLERS, col, heldAccountIds, installBankingHarness, rewarmAccounts, teardownBankingHarness } from './banking-test-harness';

const BAR = '/test/bar';
const STREET = '/test/street';
const TPA = '/test/tpa';
const HELD_BY = { kind: 'group', path: '/test/groups/bar' };
const WORKER = '/test/agent/tolla';
const CUR = (): string => BankingApi.compactCurrency();

class Person extends Idea {}

interface Row {
  accountId: string;
  owner: string;
  bank: string;
  balance: number;
}
const rows = (): Row[] => [...col(Collections.BankAccounts).values()] as unknown as Row[];
const rowOf = (accountId: string): Row => rows().find((r) => r.accountId === accountId)!;
const held = (accountId: string): number => asSystem(() => BankingApi.balanceOf(accountId)).minor;

function ground(extent: string, more: Record<string, unknown> = {}): void {
  col(Collections.Parcels).set(extent, {
    _id: extent,
    extent,
    zonePath: extent,
    owner: HELD_BY,
    parentParcel: null,
    grants: [],
    ...more,
  });
}

/** A house at `path`, with no bank of its own unless one is named. */
function house(path: string, banksAt = ''): BusinessEntity {
  const b = makeStuffAtPath(() => new BusinessEntity(), path, path);
  b.banksAt = banksAt;
  b.positions = [{ key: 'hand', label: 'working', wageRate: 2 }];
  return b;
}

/** Act as a person, the way a command does. */
function as<T>(path: string, fn: () => Promise<T>): Promise<T> {
  const who = makeStuffAtPath(() => new Person(), path, path);
  return withRootContext(null, 'coffers.test', () => {
    ExecutionContextApi.tagActingAuthor(who);
    return fn();
  });
}

beforeEach(async () => {
  installBankingHarness();
  ParcelApi._resetRegistryRefForReload();
  ground(BAR, { coffersServe: [STREET] });
  ground(`${BAR}/cellar`, { parentParcel: BAR });
  ground(STREET, { coffers: BAR });
  ground(Account.TREASURY_OWNER, { coffersServe: [TPA] });
  ground(TPA, { coffers: Account.TREASURY_OWNER });
  const registry = makeStuffAtPath(() => new ParcelRegistry(), '/platform/idea/registry/ParcelRegistry');
  await registry.onCreate();
});

afterEach(() => {
  // ⭐ The accounts add up to what was put in, whoever's they are.
  const total = rows().reduce((sum, r) => sum + r.balance, 0);
  const supply = BankingApi.moneySupply(CUR()).minor;
  teardownBankingHarness();
  ParcelApi._resetRegistryRefForReload();
  expect(total).toBe(supply);
});

describe('a house with no bank of its own', () => {
  it("⭐⭐ is paid into its ground's coffers, one account for every house there", async () => {
    const bar = house(`${BAR}/idea/business`);
    const cellar = house(`${BAR}/cellar/idea/business`);
    const grocer = house(`${STREET}/grocer/idea/business`);
    const [a, b, c] = await Promise.all([bar, cellar, grocer].map((h) => EmploymentApi.operatingAccountOf(h)));
    expect(b).toBe(a);
    expect(c).toBe(a);
    expect(rows()).toHaveLength(1);
    expect(rowOf(a!)).toMatchObject({ owner: `coffers:${BAR}`, bank: 'land-bank', balance: 0 });
  });

  it('pays its wages out of them', async () => {
    const HOUR = 3_600;
    vi.spyOn(WorldClockApi, 'getNow').mockReturnValue(Quantity.of(8 * HOUR, 's'));
    const bar = house(`${BAR}/idea/business`);
    const coffers = await EmploymentApi.operatingAccountOf(bar);
    await BankingApi.mint(coffers, BankingApi.money(100), 'harness');
    const own = await as(WORKER, () => BankingApi.openAccount('goodkin', '', CUR()));
    const shift = Employment.of({
      organizationPath: `${BAR}/idea/business`,
      positionKey: 'hand',
      status: 'on-shift',
      hiredAt: 0,
      onShiftSince: 0,
    });
    await EmploymentApi.settleShiftWage(bar, WORKER, shift);
    expect(held(own)).toBe(1_600);
    expect(held(coffers)).toBe(8_400);
  });

  it('a house that names a bank is a company still, with an account of its own there', async () => {
    const company = house(`${BAR}/idea/company`, 'goodkin');
    const account = await EmploymentApi.operatingAccountOf(company);
    expect(rowOf(account)).toMatchObject({ owner: `${BAR}/idea/company`, bank: 'goodkin' });
  });

  it('⛔ on ground nobody holds there is no account, and nothing is opened', async () => {
    await expect(EmploymentApi.operatingAccountOf(house('/nowhere/idea/business'))).rejects.toThrow(/nobody holds/);
    expect(await BankingApi.coffersOf('/nowhere')).toBeNull();
    expect(rows()).toEqual([]);
  });

  it("an appropriation to it lands in its ground's coffers", async () => {
    house(`${BAR}/idea/business`);
    const treasury = await BankingApi.treasuryAccountId(CUR());
    await BankingApi.mint(treasury, BankingApi.money(50), 'harness');
    vi.spyOn(CompactApi, 'holdsOffice').mockResolvedValue(true);
    await as('/test/agent/minister', () => BankingApi.appropriate(`${BAR}/idea/business`, BankingApi.money(20), 'a new roof'));
    expect(held((await BankingApi.coffersOf(BAR))!.accountId)).toBe(2_000);
  });

  it("⭐ a bank's branch on ground that uses the treasury's earns its fees into the treasury", async () => {
    await BankingApi.mint(await BankingApi.treasuryAccountId(CUR()), BankingApi.money(50), 'harness');
    const branch = house(`${TPA}/idea/branch`);
    vi.spyOn(EmploymentApi, 'ensureOperatorAt').mockResolvedValue(branch);
    makeStuffAtPath(() => {
      const counter = new BankCounter();
      counter.bank = 'goodkin';
      counter.terms = { wireFee: 2 };
      return counter;
    }, `${TPA}/thing/counter`);
    const elsewhere = await BankingApi.ensureVenueAccount('/test/company', 'central-bank', '', CUR());
    let payer = '';
    await as(WORKER, async () => {
      payer = await BankingApi.openAccount('goodkin', '', CUR());
      await BankingApi.mint(payer, BankingApi.money(5), 'harness');
      await BankingApi.transfer(payer, elsewhere, BankingApi.money(1));
    });
    expect(held(elsewhere)).toBe(100);
    expect(held(payer)).toBe(200);
    expect(held(await BankingApi.treasuryAccountId(CUR()))).toBe(5_200);
  });
});

describe("⭐⭐ the Compact's coffers are the treasury's one account", () => {
  const treasuries = (): Row[] => rows().filter((r) => r.owner.includes(Account.TREASURY_OWNER));

  it('a house on ground that cites the treasury is paid into it; asked every way at once, one row', async () => {
    const network = house(`${TPA}/idea/business`);
    const got = await Promise.all([
      EmploymentApi.operatingAccountOf(network),
      BankingApi.treasuryAccountId(CUR()),
      BankingApi.coffersOf(Account.TREASURY_OWNER).then((c) => c!.accountId),
      BankingApi.coffersOf(TPA).then((c) => c!.accountId),
      BankingApi.ensureVenueAccount(Account.TREASURY_OWNER, 'goodkin', '', CUR()),
    ]);
    expect(new Set(got).size).toBe(1);
    expect(treasuries()).toHaveLength(1);
    expect(treasuries()[0]).toMatchObject({ owner: Account.TREASURY_OWNER, bank: 'central-bank' });
  });

  it('⭐ asked for first by somebody who names another bank, it still opens where it is kept', async () => {
    const got = await BankingApi.ensureVenueAccount(Account.TREASURY_OWNER, 'goodkin', '', CUR());
    expect(rowOf(got).bank).toBe('central-bank');
    expect(await BankingApi.treasuryAccountId(CUR())).toBe(got);
    expect(treasuries()).toHaveLength(1);
  });

  it('⚠ it is not at the Land Bank, and its owner key does not say coffers: both are answered', async () => {
    const compact = (await BankingApi.coffersOf(TPA))!;
    expect(compact).toMatchObject({ extent: Account.TREASURY_OWNER, bank: 'central-bank' });
    expect(rowOf(compact.accountId).owner).toBe(Account.TREASURY_OWNER);
    const bar = (await BankingApi.coffersOf(BAR))!;
    expect(bar).toMatchObject({ extent: BAR, bank: 'land-bank' });
    expect(rowOf(bar.accountId).owner).toBe(`coffers:${BAR}`);
  });

  it('⛔ nobody opens a second, under its own name or as coffers', async () => {
    await expect(
      BankingApi.ensureVenueAccount(`coffers:${Account.TREASURY_OWNER}`, 'central-bank', '', CUR()),
    ).rejects.toThrow(SecurityError);
    await expect(as(Account.TREASURY_OWNER, () => BankingApi.openAccount('goodkin', '', CUR()))).rejects.toThrow(
      SecurityError,
    );
    expect(treasuries()).toEqual([]);
  });
});

describe('the Land Bank', () => {
  it('⛔ keeps ground’s coffers and nobody else’s account', async () => {
    await expect(as(WORKER, () => BankingApi.openAccount('land-bank', '', CUR()))).rejects.toThrow(SecurityError);
    await expect(BankingApi.ensureVenueAccount(`${BAR}/idea/company`, 'land-bank', '', CUR())).rejects.toThrow(
      SecurityError,
    );
    await expect(BankingApi.ensureCorpoTreasury('goodkin', 'land-bank', CUR())).rejects.toThrow(SecurityError);
    await expect(EmploymentApi.operatingAccountOf(house(`${BAR}/idea/company`, 'land-bank'))).rejects.toThrow(
      SecurityError,
    );
    expect(rows()).toEqual([]);
  });

  it("⛔ nobody starts a ground's coffers at a bank they name", async () => {
    await expect(BankingApi.ensureVenueAccount(`coffers:${BAR}`, 'goodkin', '', CUR())).rejects.toThrow(SecurityError);
    expect(rows()).toEqual([]);
  });

  it('⭐ coffers kept somewhere else are the same coffers: found by whose they are, never by where', async () => {
    const before = (await BankingApi.coffersOf(BAR))!;
    await BankingApi.mint(before.accountId, BankingApi.money(10), 'harness');
    rowOf(before.accountId).bank = 'goodkin';
    await rewarmAccounts();
    expect(await BankingApi.coffersOf(BAR)).toEqual({ ...before, bank: 'goodkin' });
    expect(await EmploymentApi.operatingAccountOf(house(`${BAR}/idea/business`))).toBe(before.accountId);
    expect(heldAccountIds()).toEqual([before.accountId]);
  });

  it("holds no escrow: a stake out of coffers is kept at a bank, and comes back whole", async () => {
    const coffers = (await BankingApi.coffersOf(BAR))!.accountId;
    await BankingApi.mint(coffers, BankingApi.money(10), 'harness');
    await asModule(DOOR_CALLERS.contractLogic, () => BankingApi.escrowHold(coffers, 'c-1', BankingApi.money(4)));
    expect(rowOf(Account.escrowAccountFor('c-1'))).toMatchObject({ bank: 'goodkin', balance: 400 });
    await BankingApi.escrowRevert('c-1', coffers, BankingApi.money(4));
    await BankingApi.escrowClose('c-1');
    expect(held(coffers)).toBe(1_000);
  });
});
