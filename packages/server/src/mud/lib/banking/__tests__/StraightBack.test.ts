/**
 * ⭐⭐ Out and straight back (alpha-money D6–D8): nobody but a player, a house
 * or a piece of ground keeps an account. What is paid to anybody else goes
 * into the coffers of the ground they work on, and where it is paid OUT of
 * those same coffers it is one line in the ledger that moves nothing.
 *
 * Every test ends by proving the total, and that the boot audit, which reads
 * the ledger alone, finds the world in balance.
 */

import '../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BankingApi, Money, type Charge, type SettlementMethod } from '../../../api/banking';
import { AppApi } from '../../../api/app';
import { ContainmentApi } from '../../../api/containment';
import { EmploymentApi } from '../../../api/employment';
import { ExecutionContextApi } from '../../../api/execution-context';
import { MixinApi } from '../../../api/mixin';
import { PlayerApi } from '../../../api/player';
import { StuffApi } from '../../../api/stuff';
import { AppSettingKeys } from '../../config/AppSettings';
import { ContainableMixin } from '../../spatial/Containable';
import { ContainerMixin } from '../../spatial/Container';
import { NPC } from '../../npc/NPC';
import { EmployedMixin } from '../../employment/Employed';
import { Idea } from '../../stuff/Idea';
import type { Stuff } from '../../stuff/Stuff';
import { Collections } from '../../persistence/Collections';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { asModule, asSystem, makeStuff, makeStuffAtPath, withRootContext } from '../../security/__tests__/test-setup';
import BankCounter from '../../../platform/thing/BankCounter';
import BusinessEntity from '../../../platform/idea/Business';
import Coin from '../../../platform/thing/Coin';
import PaymentCard from '../../../platform/thing/PaymentCard';
import { Quantity } from '../../quantity';
import { handsSpecies } from '../../slot/__tests__/carrying-fixture';
import { Account } from '../Account';
import type LedgerEntry from '../LedgerEntry';
import { BankTransaction } from '../Transaction';
import { DOOR_CALLERS, col, installBankingHarness, onGround, teardownBankingHarness } from './banking-test-harness';

const BAR = '/test/bar';
const MINE = '/test/mine';
const HOUSE = `${BAR}/idea/business`;
const COMPANY = `${BAR}/idea/company`;
const TOLLA = `${BAR}/agent/tolla`;
const MARA = '/platform/agent/Avatar/mara';
const CUR = (): string => BankingApi.compactCurrency();
const zm = (minor: number): Money => Money.of(minor, CUR());

/** A body that can hold a seat and a purse. */
class Person extends EmployedMixin(ContainerMixin(ContainableMixin(Idea))) {
  static _mixinName = 'StraightBackPerson';
}

const ledger = (): LedgerEntry[] => [...col(Collections.BankLedger).values()] as unknown as LedgerEntry[];
const held = (accountId: string): number => asSystem(() => BankingApi.balanceOf(accountId)).minor;
const coffersOf = async (path: string): Promise<string> => (await BankingApi.coffersOf(path))!.accountId;
const accountOwners = (): unknown[] => [...col(Collections.BankAccounts).values()].map((r) => r.owner);

/** The one body at `path`, holding `positionKey` at `house` when it is named. */
function person(path: string, house?: string, positionKey = 'hand'): Person {
  const p = makeStuffAtPath(() => new Person(), path, path);
  if (house) p.employments = [{ organizationPath: house, positionKey, status: 'employed', hiredAt: 0, onShiftSince: null }] as never;
  return p;
}

function house(path: string, banksAt = ''): BusinessEntity {
  const b = makeStuffAtPath(() => new BusinessEntity(), path, path);
  b.banksAt = banksAt;
  b.positions = [
    { key: 'hand', label: 'working', wageRate: 2 },
    { key: 'buyer', label: 'buying', wageRate: 0, purchases: true },
  ] as never;
  return b;
}

const as = <T,>(who: Stuff, fn: () => Promise<T>): Promise<T> =>
  withRootContext(null, 'straight-back.test', () => {
    ExecutionContextApi.tagActingAuthor(who);
    return fn();
  });

const sale = (payee: string, minor: number, more: Partial<Charge> = {}): Charge => ({
  amount: zm(minor),
  reason: 'supper',
  presented: true,
  payeeAccountId: payee,
  category: 'sales',
  taxableMinor: minor,
  ...more,
});
const buy = (who: Stuff, charge: Charge, method: SettlementMethod = { kind: 'any' }) =>
  as(who, () => BankingApi.settle(charge, method));

/** A card that draws on `account`, in `who`'s hands. */
function card(who: Stuff, account: string): void {
  const c = makeStuff(() => new PaymentCard());
  const pay = c.ensureCredential('payment');
  pay.linkAccount(account);
  pay.setActiveAccount(account);
  ContainmentApi.move(c as never, who as never);
}

const coinOn = (holder: Person): number => asSystem(() => BankingApi.cashOnHand(holder as unknown as Stuff)).minor;

beforeEach(() => {
  installV1QuantityMarshallers();
  installBankingHarness();
  onGround(BAR, MINE);
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation(((s: Stuff | null) => s?.getIdentityPath() === MARA) as never);
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => makeStuffAtPath(() => new Coin(), path)) as never);
  const at = AppApi.settingAt.bind(AppApi);
  vi.spyOn(AppApi, 'settingAt').mockImplementation(async (k: string, p: string) =>
    k === AppSettingKeys.bankingSalesTaxRate ? '0.1' : at(k, p),
  );
});

afterEach(async () => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
  await coffersOf(BAR); // the account index stands, whatever the test touched
  const reports = await ExecutionContextApi.runRoot(null, 'straight-back.test', () => BankingApi.bootAudit({ dryRun: true }), {
    acting: { system: 'boot' },
  });
  const audit = reports.find((r) => r.currency === CUR());
  const full = await asModule(DOOR_CALLERS.supplyController, () => BankingApi.fullReconcile(CUR()));
  vi.restoreAllMocks();
  teardownBankingHarness();
  expect(audit?.outcome, audit?.reason ?? '').toBe('balanced');
  expect(full.fullyBalanced).toBe(true);
});

describe('a wage to somebody who is not a player', () => {
  it('⭐⭐ out of coffers holding nothing is one line that moves nothing', async () => {
    const bar = house(HOUSE);
    person(TOLLA, HOUSE);
    const coffers = await coffersOf(BAR);
    const paid = await EmploymentApi.payHouseWage(bar, TOLLA, 800);
    expect(paid).toMatchObject({ ok: true, paidMinor: 800, drewMinor: 0, inCoin: false });
    expect(ledger()).toHaveLength(1);
    expect(ledger()[0]).toMatchObject({
      kind: 'wage',
      category: 'wages',
      fromAccount: coffers,
      toAccount: coffers,
      amount: 800,
      toParty: TOLLA,
      fromParty: `coffers:${BAR}`,
    });
    expect(held(coffers)).toBe(0);
    expect(accountOwners()).toEqual([`coffers:${BAR}`]);
  });

  it('every reader of an account treats it as nothing, and the book still lists it once', async () => {
    const coffers = await coffersOf(BAR);
    await BankingApi.mint(coffers, zm(1_000), 'harness');
    person(TOLLA);
    await BankingApi.payWage(coffers, TOLLA, zm(300));
    expect(held(coffers)).toBe(1_000);
    expect((await asSystem(() => BankingApi.rebuildBalance(coffers))).minor).toBe(1_000);
    const pnl = await asSystem(() => BankingApi.profitAndLoss(coffers));
    expect(pnl.lines.wages).toBeUndefined();
    const book = (await asSystem(() => BankingApi.entriesFor(coffers))).filter((r) => r.category === 'wages');
    expect(book).toHaveLength(1);
    expect(book[0]!.cameStraightBack()).toBe(true);
    expect(book[0]!.deltaFor(coffers)).toBe(0);
    // No side, so no sign; and no beat: nobody gave anybody anything.
    expect(await book[0]!.bookLineFor(coffers)).toBe('3.00  wage');
    expect(book[0]!.occurrences()).toEqual([]);
  });

  it('from a company it is paid for real, into the ground it stands on, and the row says who earned it', async () => {
    const company = house(COMPANY, 'goodkin');
    person(TOLLA, COMPANY);
    const own = await EmploymentApi.operatingAccountOf(company);
    await BankingApi.mint(own, zm(1_000), 'harness');
    await EmploymentApi.payHouseWage(company, TOLLA, 300);
    expect(held(own)).toBe(700);
    expect(held(await coffersOf(BAR))).toBe(300);
    expect(ledger().at(-1)).toMatchObject({ fromParty: COMPANY, toParty: TOLLA });
    // A company that holds less than the wage still cannot pay it.
    const short = await EmploymentApi.payHouseWage(company, TOLLA, 900);
    expect(short).toMatchObject({ ok: false, reason: 'insufficient-funds' });
  });

  it('a player’s is paid out for real, and refused where the coffers are short', async () => {
    const bar = house(HOUSE);
    const mara = person(MARA, HOUSE);
    const own = await as(mara, () => BankingApi.openAccount('goodkin', '', CUR()));
    const coffers = await coffersOf(BAR);
    await BankingApi.mint(coffers, zm(500), 'harness');
    expect(await EmploymentApi.payHouseWage(bar, MARA, 400)).toMatchObject({ ok: true });
    expect([held(coffers), held(own)]).toEqual([100, 400]);
    expect(await EmploymentApi.payHouseWage(bar, MARA, 400)).toMatchObject({ ok: false, reason: 'insufficient-funds' });
  });
});

describe('only coffers pay themselves', () => {
  it('⛔ a leg to itself that does not say who it was for is refused', () => {
    const leg = { from: 'a', to: 'a', amount: 1, currency: CUR() };
    expect(() => BankTransaction.assertConserving('wage', [leg])).toThrow(/cannot move money to itself/);
    expect(() => BankTransaction.assertConserving('wage', [{ ...leg, toParty: TOLLA }])).not.toThrow();
    // Saying so makes no money out of a sentinel.
    for (const from of [Account.ISSUANCE, Account.CASH_BRIDGE]) {
      for (const kind of ['mint', 'drain', 'deposit', 'withdraw', 'transfer'] as const) {
        expect(() => BankTransaction.assertConserving(kind, [{ ...leg, from, to: from, toParty: TOLLA }])).toThrow();
      }
    }
  });

  it('⛔ a company buying at its own counter is refused, as it always was', async () => {
    const company = house(COMPANY, 'goodkin');
    const buyer = person(TOLLA, COMPANY, 'buyer');
    const own = await EmploymentApi.operatingAccountOf(company);
    await BankingApi.mint(own, zm(1_000), 'harness');
    card(buyer as unknown as Stuff, own);
    await expect(buy(buyer as unknown as Stuff, sale(own, 300), { kind: 'credential' })).rejects.toThrow(/to itself/);
    expect(held(own)).toBe(1_000);
  });
});

describe("⭐ what the bar's people have for supper", () => {
  it('at the bar it is a line, with nothing in the coffers, no card, no coin and no tax', async () => {
    house(HOUSE);
    const tolla = person(TOLLA, HOUSE) as unknown as Stuff;
    const coffers = await coffersOf(BAR);
    expect(await as(tolla, () => BankingApi.canSettle(zm(300), null, coffers))).toBe(true);
    const receipt = await buy(tolla, sale(coffers, 300));
    expect(receipt).toMatchObject({ method: 'credential', accountId: coffers });
    expect(ledger()).toHaveLength(1);
    expect(ledger()[0]).toMatchObject({ kind: 'payment', category: 'sales', fromAccount: coffers, toAccount: coffers, toParty: TOLLA });
    // Nobody sold anybody anything: no exchange for a trope to read.
    expect((await asSystem(() => BankingApi.entriesFor(coffers)))[0]!.occurrences()).toEqual([]);
    expect(accountOwners()).toEqual([`coffers:${BAR}`]);
  });

  it('⭐ but they ride: nobody is a player at either end of a fare, so it is a line in their own ground’s book, and the network has none of it', async () => {
    const bar = await coffersOf(BAR);
    const network = await coffersOf(MINE);
    const carter = person(TOLLA);
    house(HOUSE);
    const fare = sale(network, 120, { category: 'fare', reason: 'TPA fare', taxableMinor: 0, splits: [{ accountId: network, amount: zm(100), category: 'networkFee' }] });
    expect(await buy(carter, fare)).toMatchObject({ method: 'credential', accountId: bar });
    expect([held(bar), held(network)]).toEqual([0, 0]);
    expect(ledger().at(-1)).toMatchObject({ fromAccount: bar, toAccount: bar, amount: 120, category: 'fare', toParty: TOLLA, right: 'engine:returned' });
  });

  it('⛔ next door they buy nothing, whatever their own ground holds', async () => {
    house(HOUSE);
    const tolla = person(TOLLA, HOUSE) as unknown as Stuff;
    await BankingApi.mint(await coffersOf(BAR), zm(1_000), 'harness');
    for (const next of [await coffersOf(MINE), await EmploymentApi.operatingAccountOf(house(COMPANY, 'goodkin'))]) {
      expect(await as(tolla, () => BankingApi.canSettle(zm(300), null, next))).toBe(false);
      await expect(buy(tolla, sale(next, 300))).rejects.toMatchObject({ reason: 'insufficient-coin' });
    }
    expect(held(await coffersOf(BAR))).toBe(1_000);
  });

  it('⛔ nor what would cost the ground something: a player’s good left there to sell', async () => {
    house(HOUSE);
    const tolla = person(TOLLA, HOUSE) as unknown as Stuff;
    const coffers = await coffersOf(BAR);
    await BankingApi.mint(coffers, zm(1_000), 'harness');
    const mara = await as(person(MARA) as unknown as Stuff, () => BankingApi.openAccount('goodkin', '', CUR()));
    const consigned = sale(coffers, 300, { splits: [{ accountId: mara, amount: zm(255), category: 'consignment' }] });
    await expect(buy(tolla, consigned)).rejects.toMatchObject({ reason: 'insufficient-coin' });
    expect([held(coffers), held(mara)]).toEqual([1_000, 0]);
  });

  it('a share of the sale is nobody’s when nothing was sold', async () => {
    house(HOUSE);
    const tolla = person(TOLLA, HOUSE) as unknown as Stuff;
    const coffers = await coffersOf(BAR);
    const mara = await as(person(MARA) as unknown as Stuff, () => BankingApi.openAccount('goodkin', '', CUR()));
    await buy(tolla, sale(coffers, 300, { splits: [{ accountId: mara, amount: zm(30), category: 'commission' }] }));
    expect(held(mara)).toBe(0);
    expect(ledger()).toHaveLength(1);
    expect(ledger()[0]!.amount).toBe(300);
  });

  it('a player pays at the same counter as ever: out of their own, and taxed', async () => {
    const mara = person(MARA) as unknown as Stuff;
    const coffers = await coffersOf(BAR);
    const own = await as(mara, () => BankingApi.openAccount('goodkin', '', CUR()));
    await BankingApi.mint(own, zm(1_000), 'harness');
    card(mara, own);
    await buy(mara, sale(coffers, 300));
    expect([held(own), held(coffers), held(await BankingApi.treasuryAccountId(CUR()))]).toEqual([700, 270, 30]);
  });
});

describe('the seat that buys, at a house on coffers', () => {
  it('buys next door for real, and at home for a line, on the one card', async () => {
    house(HOUSE);
    const keeper = person(TOLLA, HOUSE, 'buyer') as unknown as Stuff;
    const coffers = await coffersOf(BAR);
    const mine = await coffersOf(MINE);
    card(keeper, coffers);
    await buy(keeper, sale(coffers, 300), { kind: 'any' });
    await expect(buy(keeper, sale(mine, 300))).rejects.toMatchObject({ reason: 'insufficient-coin' });
    await BankingApi.mint(coffers, zm(1_000), 'harness');
    await buy(keeper, sale(mine, 300));
    expect(held(coffers)).toBe(700);
    expect(held(mine)).toBe(270);
  });

  it('⛔ the same card in the hand of somebody with no such seat pays nobody', async () => {
    house(HOUSE);
    const thief = person('/nowhere/agent/thief') as unknown as Stuff;
    const coffers = await coffersOf(BAR);
    await BankingApi.mint(coffers, zm(1_000), 'harness');
    card(thief, coffers);
    await expect(buy(thief, sale(await coffersOf(MINE), 300))).rejects.toMatchObject({ reason: 'house-card-declined' });
  });
});

describe('what a player gives somebody who is not one', () => {
  /** Mara, banked at Goodkin, whose Terms charge for moving money to another bank. */
  async function mara(): Promise<{ who: Stuff; own: string }> {
    makeStuffAtPath(() => {
      const counter = new BankCounter();
      counter.bank = 'goodkin';
      counter.terms = { wireFee: 2, crossCorpoFee: 2 };
      return counter;
    }, '/test/bank/thing/counter');
    const who = person(MARA) as unknown as Stuff;
    const own = await as(who, () => BankingApi.openAccount('goodkin', 'goodkin', CUR()));
    await BankingApi.mint(own, zm(1_000), 'harness');
    return { who, own };
  }

  it('⭐ a tip by transfer costs what was tipped, no fee with it, and lands in the coffers', async () => {
    house(HOUSE);
    person(TOLLA, HOUSE);
    const { who, own } = await mara();
    const to = (await BankingApi.receivingAccountOf(TOLLA))!;
    expect(to).toBe(await coffersOf(BAR));
    await as(who, () => BankingApi.transfer(own, to, zm(500), 'a tip', TOLLA));
    expect([held(own), held(to)]).toEqual([500, 500]);
    expect(ledger().at(-1)).toMatchObject({ fromParty: MARA, toParty: TOLLA });
  });

  it('⛔ a payer may not name somebody the money does not reach', async () => {
    person(TOLLA);
    const { who, own } = await mara();
    const mine = await coffersOf(MINE);
    await as(who, () => BankingApi.transfer(own, mine, zm(100), '', TOLLA));
    expect(ledger().at(-1)).toMatchObject({ toParty: `coffers:${MINE}` });
  });

  it('a payment by card is still a gift to THEM', async () => {
    person(TOLLA);
    const { who, own } = await mara();
    card(who, own);
    await buy(who, sale(await coffersOf(BAR), 100, { category: 'transfer', taxableMinor: 0, payeeKey: TOLLA }), { kind: 'credential' });
    const row = (await asSystem(() => BankingApi.entriesFor(own))).find((r) => r.category === 'transfer')!;
    expect(row.occurrences()).toMatchObject([{ beat: 'give', roles: { giver: MARA, receiver: TOLLA } }]);
  });

  it('⭐ coin paid into their hand goes into the coffers; into a player’s it stays in the hand', async () => {
    const tolla = person(TOLLA);
    const { who } = await mara();
    const other = person('/platform/agent/Avatar/ben');
    vi.mocked(PlayerApi.isAvatarStuff).mockImplementation(((s: Stuff | null) => s?.getIdentityPath() !== TOLLA) as never);
    await BankingApi.issueCash(who as never, zm(1_000));
    const hand = (payee: Person): Charge => ({ amount: zm(300), reason: 'a fee', presented: true, payeeAccountId: '', payeeContainer: payee as never });
    await buy(who, hand(tolla), { kind: 'cash' });
    await buy(who, hand(other), { kind: 'cash' });
    expect(coinOn(tolla)).toBe(0);
    expect(held(await coffersOf(BAR))).toBe(300);
    expect(coinOn(other)).toBe(300);
  });

  describe('coin handed over by `give`', () => {
    /** One of the bar's people, as the game stands them up. */
    const npc = (path: string): NPC => {
      const p = makeStuffAtPath(() => new NPC(), path, path) as NPC;
      p.setMass(Quantity.of(70, 'kg'));
      p.setSpecies(handsSpecies().species);
      return p;
    };
    const coin = (p: NPC): number => asSystem(() => BankingApi.cashOnHand(p)).minor;

    it('⭐ goes into the coffers, that sum and no more', async () => {
      const tolla = npc(TOLLA);
      await BankingApi.issueCash(tolla as never, zm(1_000));
      await withRootContext(null, 'give', () => tolla.passOn(zm(400)));
      expect(coin(tolla)).toBe(600);
      expect(held(await coffersOf(BAR))).toBe(400);
      expect(ledger().at(-1)).toMatchObject({ kind: 'deposit', fromAccount: Account.CASH_BRIDGE, toParty: TOLLA });
    });

    it('a player is asked nothing, and anybody on ground nobody holds keeps it', async () => {
      expect(MixinApi.isPatron(person(MARA) as unknown as Stuff)).toBe(false);
      const lost = npc('/nowhere/agent/hermit');
      await BankingApi.issueCash(lost as never, zm(500));
      await withRootContext(null, 'give', () => lost.passOn(zm(500)));
      expect(coin(lost)).toBe(500);
    });

    it('⛔ a posting that fails leaves the coin where it was', async () => {
      const tolla = npc(TOLLA);
      await BankingApi.issueCash(tolla as never, zm(500));
      const coffers = await coffersOf(BAR);
      vi.spyOn(PersistenceManager.get(), 'save').mockRejectedValueOnce(new Error('the store went'));
      await expect(withRootContext(null, 'give', () => tolla.passOn(zm(500)))).rejects.toThrow(/the store went/);
      expect(coin(tolla)).toBe(500);
      expect(held(coffers)).toBe(0);
    });
  });
});

describe("a posted job's pay", () => {
  it('⭐ earned by one of their own people it is back in the coffers, and the row names them', async () => {
    person(TOLLA);
    const coffers = await coffersOf(BAR);
    await BankingApi.mint(coffers, zm(1_000), 'harness');
    await asModule(DOOR_CALLERS.contractLogic, () => BankingApi.escrowHold(coffers, 'c-1', zm(400)));
    expect(held(coffers)).toBe(600);
    await BankingApi.escrowRelease('c-1', (await BankingApi.receivingAccountOf(TOLLA))!, zm(400), TOLLA);
    await BankingApi.escrowClose('c-1');
    expect(held(coffers)).toBe(1_000);
    expect(ledger().at(-1)).toMatchObject({ kind: 'escrow-release', toParty: TOLLA });
  });
});

describe('where money sent to somebody lands', () => {
  it('a player’s own or nowhere, a house’s own or its ground’s, anybody else’s the ground they work on', async () => {
    const company = house(COMPANY, 'goodkin');
    house(HOUSE);
    person(TOLLA, HOUSE);
    person(`${MINE}/agent/moe`, HOUSE);
    person(`${MINE}/agent/idle`);
    const [bar, mine] = [await coffersOf(BAR), await coffersOf(MINE)];
    const to = (key: string, at?: string) => BankingApi.receivingAccountOf(key, at);
    expect(await to(MARA)).toBeNull();
    expect(await to(COMPANY)).toBe(await EmploymentApi.operatingAccountOf(company));
    expect(await to(HOUSE)).toBe(bar);
    expect(await to(TOLLA)).toBe(bar);
    expect(await to(`${MINE}/agent/moe`)).toBe(bar);
    expect(await to(`${MINE}/agent/idle`)).toBe(mine);
    // Paid for work at one house, it is that one's ground, whoever else employs them.
    expect(await to(TOLLA, `${MINE}/idea/works`)).toBe(mine);
    expect(await to('/nowhere/agent/hermit')).toBeNull();
  });
});
