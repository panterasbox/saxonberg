/**
 * ⭐⭐ Coffers by hand (alpha-money W5): putting in, taking out, paying a
 * player and reading the book, and every no. The words are the reason rows';
 * the drive reads those. And what a seat may buy off a player.
 *
 * Every test ends by proving the total.
 */

import '../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BankingApi, Money, type CoffersAct, type CoffersBook, type CoffersRefusal } from '../../../api/banking';
import { CompactApi } from '../../../api/compact';
import { ContainmentApi } from '../../../api/containment';
import { ExecutionContextApi } from '../../../api/execution-context';
import { GrammarApi } from '../../../api/grammar';
import { GroupApi } from '../../../api/group';
import { ParcelApi } from '../../../api/parcel';
import { PlayerApi } from '../../../api/player';
import { StuffApi } from '../../../api/stuff';
import { EmployedMixin } from '../../employment/Employed';
import { ContainableMixin } from '../../spatial/Containable';
import { ContainerMixin } from '../../spatial/Container';
import { Collections } from '../../persistence/Collections';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { asModule, asSystem, makeStuff, makeStuffAtPath, withRootContext } from '../../security/__tests__/test-setup';
import { Idea } from '../../stuff/Idea';
import type { Stuff } from '../../stuff/Stuff';
import BusinessEntity from '../../../platform/idea/Business';
import Coin from '../../../platform/thing/Coin';
import PaymentCard from '../../../platform/thing/PaymentCard';
import { Account } from '../Account';
import type LedgerEntry from '../LedgerEntry';
import { DOOR_CALLERS, col, installBankingHarness, onGround, teardownBankingHarness } from './banking-test-harness';

const BAR = '/test/old-mill';
const GROUP = '/test/groups/bar';
const AVATAR = '/platform/agent/Avatar';
const CUR = (): string => BankingApi.compactCurrency();
const zm = (units: number): Money => BankingApi.money(units);

class Person extends EmployedMixin(ContainerMixin(ContainableMixin(Idea))) {
  static _mixinName = 'CoffersByHandPerson';
}
class Room extends ContainerMixin(Idea) {}

const ledger = (): LedgerEntry[] => [...col(Collections.BankLedger).values()] as unknown as LedgerEntry[];
const held = (accountId: string): number => asSystem(() => BankingApi.balanceOf(accountId)).minor;

let bar: string;
let roll: string[];
let put: number;
let room: Stuff;
let offices: Set<string>;

const person = (name: string): Stuff => {
  const p = makeStuffAtPath(() => new Person(), `${AVATAR}/${name}`, `${AVATAR}/${name}`) as unknown as Stuff;
  ContainmentApi.move(p as never, room as never);
  return p;
};

/** Typed at `who`'s own keyboard, by the controller of `verb`. */
const types = <T,>(who: Stuff, verb: string, fn: () => Promise<T>): Promise<T> =>
  withRootContext(null, 'coffers-by-hand.test', () =>
    asModule(`/platform/idea/cmd/banking/coffers/Coffers${verb}Controller`, () => {
      ExecutionContextApi.tagActingAuthor(who);
      return fn();
    }),
  );
const puts = (who: Stuff, amount: string, why = 'for the roof', at = BAR) => types(who, 'Put', () => BankingApi.coffersPut(at, { amount, why }));
const takes = (who: Stuff, amount: string, why = '"a new sign"', at = BAR) => types(who, 'Take', () => BankingApi.coffersTake(at, { amount, why }));
const pays = (who: Stuff, payee: Stuff, amount: string, why = 'found the missing keg') =>
  types(who, 'Pay', () => BankingApi.coffersPay(BAR, payee, { amount, why }));
const reads = (who: Stuff, span: 'today' | 'all' = 'today', at = BAR) => types(who, 'Show', () => BankingApi.coffersBook(at, span));
const opens = (who: Stuff): Promise<string> => types(who, 'Put', () => BankingApi.openAccount('goodkin', '', CUR()));
const said = (a: CoffersAct): object => (a.ok ? { ...a.facts, payee: undefined } : a);

/** Coin in `who`'s hand. */
async function hands(who: Stuff, units: number): Promise<void> {
  await BankingApi.issueCash(who as never, zm(units));
  put += units * 100;
}
const inHand = (who: Stuff): number => asSystem(() => BankingApi.cashOnHand(who)).minor;

beforeEach(async () => {
  installV1QuantityMarshallers();
  installBankingHarness();
  onGround(BAR);
  vi.spyOn(ParcelApi, 'coveringParcelOfSync').mockImplementation(((path: string) => ({ extent: path.startsWith(BAR) ? BAR : path })) as never);
  vi.spyOn(ParcelApi, 'ownerOf').mockResolvedValue({ kind: 'group', path: GROUP });
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation(((s: Stuff | null) => s?.getIdentityPath()?.startsWith(AVATAR) ?? false) as never);
  vi.spyOn(PlayerApi, 'nameInFullOf').mockImplementation(async (id) => GrammarApi.cap(id));
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
    if (path.startsWith('/test')) throw new Error(`no row at ${path}`);
    return makeStuffAtPath(() => new Coin(), path);
  }) as never);
  offices = new Set();
  vi.spyOn(CompactApi, 'holdsOffice').mockImplementation(async (who, office) => offices.has(`${(who as Stuff | null)?.getIdentityPath()} ${office}`));
  vi.spyOn(CompactApi, 'isCommitteeMember').mockImplementation(async (who) => roll.includes(who.getIdentityPath() ?? ''));
  roll = [`${AVATAR}/mara`];
  vi.spyOn(GroupApi, 'rollOf').mockImplementation(async () => roll);
  const real = ExecutionContextApi.captureContinuation.bind(ExecutionContextApi);
  vi.spyOn(ExecutionContextApi, 'captureContinuation').mockImplementation(() => {
    const c = real();
    return c && { ...c, played: ExecutionContextApi.getActor() };
  });
  room = makeStuff(() => new Room()) as unknown as Stuff;
  bar = (await BankingApi.coffersOf(BAR))!.accountId;
  await BankingApi.mint(bar, zm(1_000), 'harness');
  put = 100_000;
});

afterEach(async () => {
  const full = await asModule(DOOR_CALLERS.supplyController, () => BankingApi.fullReconcile(CUR()));
  vi.restoreAllMocks();
  teardownBankingHarness();
  expect(full.fullyBalanced).toBe(true);
  expect(full.supply).toBe(put);
});

describe('coffers put', () => {
  it('⭐ anybody puts in, out of their bank', async () => {
    const ben = person('ben');
    const his = await opens(ben);
    await BankingApi.mint(his, zm(50), 'harness');
    put += 5_000;
    expect(said(await puts(ben, '20'))).toEqual({ amount: '20', why: 'the roof', ground: 'old mill', holds: '1,020', payee: undefined });
    expect([held(his), held(bar)]).toEqual([3_000, 102_000]);
    expect(ledger().at(-1)).toMatchObject({ fromParty: `${AVATAR}/ben`, memo: 'for the roof', right: '' });
  });

  it('⭐ or out of their hand, where the bank cannot cover it', async () => {
    const ben = person('ben');
    const his = await opens(ben);
    await BankingApi.mint(his, zm(5), 'harness');
    put += 500;
    await hands(ben, 30);
    expect((await puts(ben, '20')).ok).toBe(true);
    expect([held(his), inHand(ben), held(bar)]).toEqual([500, 1_000, 102_000]);
  });

  it('⛔ with too little in either, they are told the most either holds', async () => {
    const ben = person('ben');
    expect(await puts(ben, '20')).toEqual({ ok: false, reason: 'coffers-you-have', facts: { have: '0' } });
    await hands(ben, 12);
    expect(await puts(ben, '20')).toMatchObject({ reason: 'coffers-you-have', facts: { have: '12' } });
  });

  it('the treasury takes it as any coffers do, and charges nothing', async () => {
    vi.mocked(ParcelApi.coffersOf).mockReturnValue({ extent: Account.TREASURY_OWNER, parcel: null });
    const ben = person('ben');
    const his = await opens(ben);
    await BankingApi.mint(his, zm(50), 'harness');
    put += 5_000;
    expect(said(await puts(ben, '20'))).toMatchObject({ ground: 'the treasury', holds: '20' });
    expect(held(his)).toBe(3_000);
  });
});

describe('coffers take and pay', () => {
  it('⭐ its one holder takes, into their bank, or their hand if they have none', async () => {
    const mara = person('mara');
    expect(said(await takes(mara, '200'))).toMatchObject({ amount: '200', why: 'a new sign', ground: 'old mill', holds: '800' });
    expect(inHand(mara)).toBe(20_000);
    const hers = await opens(mara);
    await takes(mara, '0.5');
    expect(held(hers)).toBe(50);
    expect(ledger().at(-1)).toMatchObject({ right: 'holder', memo: 'a new sign', toParty: `${AVATAR}/mara` });
  });

  it('⭐ and pays a player: their bank, coin if they are here, else not at all', async () => {
    const mara = person('mara');
    const ben = person('ben');
    expect(said(await pays(mara, ben, '20'))).toMatchObject({ amount: '20', why: 'finding the missing keg', holds: '980' });
    expect(inHand(ben)).toBe(2_000);
    ContainmentApi.move(ben as never, makeStuff(() => new Room()) as never);
    expect(await pays(mara, ben, '20')).toMatchObject({ reason: 'coffers-no-bank', facts: { payee: ben } });
    const his = await opens(ben);
    await pays(mara, ben, '20');
    expect([held(his), held(bar)]).toEqual([2_000, 96_000]);
  });

  it('⛔ no more than there is, and never without a reason or a sum', async () => {
    const mara = person('mara');
    expect(await takes(mara, '5,000')).toEqual({ ok: false, reason: 'coffers-hold', facts: { ground: 'old mill', holds: '1,000' } });
    expect(await takes(mara, '20', '')).toMatchObject({ reason: 'coffers-no-reason' });
    expect(await takes(mara, '20', '""')).toMatchObject({ reason: 'coffers-no-reason' });
    for (const typed of ['', 'lots', '-5', '0', '0.001']) expect(await takes(mara, typed)).toMatchObject({ reason: 'reserve-bad-amount' });
    expect(ledger()).toHaveLength(1);
  });

  it('⛔ nobody off the roll, and they are not told what there is', async () => {
    const ben = person('ben');
    expect(await takes(ben, '5000')).toEqual({ ok: false, reason: 'coffers-not-member', facts: {} });
    expect(await reads(ben)).toEqual({ ok: false, reason: 'coffers-not-member', facts: {} });
    expect(await takes(ben, '1', 'x', '/nowhere')).toMatchObject({ reason: 'coffers-not-member' });
  });

  it('⛔ with two on the roll it waits for the other’s yes, which nobody can give yet', async () => {
    roll.push(`${AVATAR}/away`);
    expect(await takes(person('mara'), '200')).toMatchObject({ reason: 'coffers-another-yes' });
  });

  it('⛔ nor the treasury by anybody, the Minister with the rest', async () => {
    vi.mocked(ParcelApi.coffersOf).mockReturnValue({ extent: Account.TREASURY_OWNER, parcel: null });
    const mara = person('mara');
    offices.add(`${AVATAR}/mara minister-of-finance`);
    expect(await takes(mara, '1')).toMatchObject({ ok: false, reason: 'coffers-elsewhere', facts: { ground: 'the treasury' } });
  });

  it('⛔ a script’s or a token’s take is stopped at the ledger', async () => {
    const mara = person('mara');
    vi.spyOn(ExecutionContextApi, 'getCommandStack').mockReturnValue([{ forced: true }] as never);
    await expect(takes(mara, '200')).rejects.toThrow(/asking for themselves/);
  });
});

describe('the book', () => {
  it('⭐⭐ today’s lines, with what came straight back in one sum', async () => {
    const mara = person('mara');
    await takes(mara, '200');
    await BankingApi.payWage(bar, `${BAR}/agent/tolla`, zm(8));
    await BankingApi.payWage(bar, `${BAR}/agent/tolla`, zm(4));
    const book = (await reads(mara)) as CoffersBook;
    expect(book.holds.minor).toBe(80_000);
    expect(book.back).toEqual({ amount: '12', for: ['wages'] });
    expect(book.lines.map((l) => [l.who, l.why, l.amount])).toEqual([
      ['', 'harness', '+1,000'],
      ['Mara', 'a new sign', '-200'],
    ]);
    const all = (await reads(mara, 'all')) as CoffersBook;
    expect(all.lines.map((l) => l.amount)).toEqual(['+1,000', '-200', '8', '4']);
  });

  it('ground with none of its own says whose it pays from', async () => {
    vi.mocked(ParcelApi.coffersOf).mockReturnValue({ extent: BAR, parcel: null });
    const ben = person('ben');
    expect(await reads(ben, 'today', '/test/street')).toEqual({ ok: false, reason: 'coffers-elsewhere', facts: { ground: 'old mill' } } satisfies CoffersRefusal);
    expect(await reads(person('mara'), 'today', '/test/street')).toMatchObject({ ok: true, elsewhere: true });
  });

  it('⭐ the treasury is read by the Minister, and nobody else', async () => {
    vi.mocked(ParcelApi.coffersOf).mockReturnValue({ extent: Account.TREASURY_OWNER, parcel: null });
    const mara = person('mara');
    expect(await reads(mara)).toMatchObject({ ok: false });
    offices.add(`${AVATAR}/mara minister-of-finance`);
    expect(await reads(mara)).toMatchObject({ ok: true, ground: 'the treasury' });
  });
});

describe('⭐ a seat buying what a player is selling', () => {
  const HOUSE = `${BAR}/idea/business`;
  let keeper: Stuff;
  let ben: Stuff;
  let his: string;
  let good: Stuff;
  let worth: number | null;

  beforeEach(async () => {
    const b = makeStuffAtPath(() => new BusinessEntity(), HOUSE, HOUSE);
    b.banksAt = '';
    b.positions = [{ key: 'buyer', label: 'buying', wageRate: 0, purchases: true }] as never;
    keeper = makeStuffAtPath(() => new Person(), `${BAR}/agent/keeper`, `${BAR}/agent/keeper`) as unknown as Stuff;
    (keeper as unknown as Person).employments = [{ organizationPath: HOUSE, positionKey: 'buyer', status: 'employed', hiredAt: 0, onShiftSince: null }] as never;
    const c = makeStuff(() => new PaymentCard());
    const pay = c.ensureCredential('payment');
    pay.linkAccount(bar);
    pay.setActiveAccount(bar);
    ContainmentApi.move(c as never, keeper as never);
    ben = person('ben');
    his = await opens(ben);
    good = makeStuff(() => new Coin()) as unknown as Stuff;
    worth = null;
    vi.spyOn(b, 'stockWorth').mockImplementation(async (item) => (item === good ? worth : null));
  });

  const buys = (units: number, more: object = { good }): Promise<unknown> =>
    withRootContext(null, 'seat.test', () => {
      ExecutionContextApi.tagActingAuthor(keeper);
      return BankingApi.settle(
        {
          amount: zm(units), reason: 'a purchase', presented: true, payeeAccountId: bar, category: 'sales',
          splits: [{ accountId: his, amount: zm(units), category: 'consignment' }], ...more,
        },
        { kind: 'any' },
      );
    });

  it('buys a line the place is short of, at the usual supplier’s price or under', async () => {
    worth = 500;
    await buys(5);
    await buys(4);
    expect([held(his), held(bar)]).toEqual([900, 99_100]);
  });

  it('⛔ and nothing it has enough of, nothing dearer, and no person for nothing', async () => {
    await expect(buys(5)).rejects.toMatchObject({ reason: 'house-card-declined' });
    worth = 499;
    await expect(buys(5)).rejects.toMatchObject({ reason: 'house-card-declined' });
    worth = 500;
    await expect(buys(5, {})).rejects.toThrow(/never pays a person/);
    expect([held(his), held(bar)]).toEqual([0, 100_000]);
  });
});

describe('⭐⭐ new money goes straight into a place’s coffers (alpha-money D13)', () => {
  const governor = (fn: () => Promise<string | null>): Promise<string | null> =>
    withRootContext(null, 'override.test', () =>
      asModule(DOOR_CALLERS.overrideController, () => {
        ExecutionContextApi.tagActingAuthor(person('gov'));
        return fn();
      }),
    );
  beforeEach(() => void offices.add(`${AVATAR}/gov central-bank-governor`));

  it('by a path on the ground, and the line has whose they are; nobody else’s purse is in it', async () => {
    const to = await BankingApi.receivingAccountOf(`${BAR}/place/cellar`);
    expect(to).toBe(bar);
    expect(await governor(() => BankingApi.override(to!, zm(1_000), 'to open with'))).toBe('old mill');
    put += 100_000;
    expect(held(bar)).toBe(200_000);
    expect(ledger().at(-1)).toMatchObject({ category: 'override', memo: 'to open with', right: '' });
  });

  it('and into nobody’s but theirs: a person’s own account has no ground to name', async () => {
    const his = await opens(person('ben'));
    expect(await governor(() => BankingApi.override(his, zm(5), 'a prize'))).toBeNull();
    put += 500;
    expect([held(his), held(bar)]).toEqual([500, 100_000]);
  });
});

describe('a reason as it reads after “for”', () => {
  it.each([
    ['a new sign', 'a new sign'],
    ['for the roof', 'the roof'],
    ['found the missing keg', 'finding the missing keg'],
    ['Fixed the door.', 'fixing the door'],
    ['carried it up', 'carrying it up'],
    ['helped out', 'helping out'],
    ['used chairs', 'used chairs'],
    ['seed the hens like', 'seed the hens like'],
    ['rent', 'rent'],
    ['to fix the roof', 'fixing the roof'],
    ['to make a door', 'making a door'],
    ['to run a tab', 'running a tab'],
    ['to open with', 'opening with'],
    ['to the lads', 'to the lads'],
  ])('%s', (typed, reads_) => expect(GrammarApi.asCause(typed)).toBe(reads_));
});
