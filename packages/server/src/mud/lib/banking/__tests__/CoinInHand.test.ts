/**
 * ⭐⭐ Coin of one currency in one place is one purse, and what somebody has on
 * them is all of it: in their hands, their pockets and their bags (#486). On a
 * real body, with hands and a pocket: a bare container never showed it.
 */

import '../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BankingApi, type Money } from '../../../api/banking';
import { ContainmentApi } from '../../../api/containment';
import { ExecutionContextApi } from '../../../api/execution-context';
import { MixinApi } from '../../../api/mixin';
import { StuffApi } from '../../../api/stuff';
import ChattelRegistry from '../../../platform/idea/registry/ChattelRegistry';
import BankCounter from '../../../platform/thing/BankCounter';
import Coin from '../../../platform/thing/Coin';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import Location from '../../place/Location';
import { asModule, asSystem, makeStuff, makeStuffAtPath, withRootContext } from '../../security/__tests__/test-setup';
import { Body, carry, handsSpecies, hold, tool, wornBag, wornGarment } from '../../slot/__tests__/carrying-fixture';
import { installShapes } from '../../spatial/__tests__/size-fixture';
import { EstateMixin } from '../../chattel/Estate';
import { PersistableMixin } from '../../persistence/Persistable';
import type { Stuff } from '../../stuff/Stuff';
import { DOOR_CALLERS, installBankingHarness, teardownBankingHarness } from './banking-test-harness';

const WHO = '/platform/agent/Avatar/mara';
const PAYEE = '/test/somebody';
const POCKET = { member: '/platform/placements/in', mouth: { width: 0.12, height: 0.05 }, volumeM3: 0.0006 };
const zm = (units: number): Money => BankingApi.money(units);

/** Somebody who carries, and whose goods are theirs: what a player's body is. */
class Carrier extends EstateMixin(PersistableMixin(Body)) {}

let me: Body;
let plan: string;
let room: Location;

const settled = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r));
};
const purses = (): Coin[] => me.getCarriedContents().filter((x): x is Coin => MixinApi.isCash(x));
const sizes = (): number[] => purses().map((p) => p.getValueMinor());
const counted = (): number => asSystem(() => BankingApi.cashOnHand(me as unknown as Stuff)).minor;
async function paid(units: number): Promise<void> {
  await BankingApi.issueCash(me as never, zm(units));
  await settled();
}
const asMe = <T,>(fn: () => Promise<T>): Promise<T> =>
  withRootContext(null, 'coin-in-hand.test', () => {
    ExecutionContextApi.tagActingAuthor(me as unknown as Stuff);
    return fn();
  });
const pays = (units: number): Promise<unknown> =>
  asMe(() => BankingApi.settle({ amount: zm(units), reason: 'a drink', presented: false, payeeAccountId: till }, { kind: 'cash' }));
let till: string;

beforeEach(async () => {
  installV1QuantityMarshallers();
  installBankingHarness();
  installShapes();
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => makeStuffAtPath(() => new Coin(), path)) as never);
  // Titles are kept: without the registry nothing is anybody's, and the fault never shows.
  const registry = makeStuffAtPath(() => new ChattelRegistry(), '/platform/idea/registry/ChattelRegistry');
  await registry.onCreate();
  till = await BankingApi.ensureVenueAccount(PAYEE, 'goodkin', '', BankingApi.compactCurrency());
  const biped = handsSpecies();
  plan = biped.plan;
  me = makeStuffAtPath(() => new Carrier(), WHO, WHO);
  me.setSpecies(biped.species);
  room = makeStuff(() => new Location());
  ContainmentApi.move(me, room);
});

afterEach(async () => {
  const full = await asModule(DOOR_CALLERS.supplyController, () => BankingApi.fullReconcile(BankingApi.compactCurrency()));
  vi.restoreAllMocks();
  teardownBankingHarness();
  expect(full.fullyBalanced).toBe(true);
});

describe('⭐⭐ coin paid to somebody goes into the purse they have', () => {
  it('paid three times, one purse in one hand', async () => {
    for (const units of [1, 1, 0.02]) await paid(units);
    expect(sizes()).toEqual([202]);
    expect(me.freeHands()).toBe(1);
  });

  it('a purse in a pocket takes it, and no hand does', async () => {
    const shirt = await wornGarment(me, plan, 'shirt', 'torso', [{ ...POCKET, name: 'breast pocket' }]);
    await paid(1);
    ContainmentApi.move(purses()[0]!, shirt, 'breast pocket');
    await paid(2);
    expect(sizes()).toEqual([300]);
    expect(purses()[0]!.getContainer()).toBe(shirt);
    expect(me.freeHands()).toBe(2);
  });

  it('⭐ money is nobody’s by title: one penny of it is no more titled than a purse', async () => {
    await paid(0.01);
    expect(purses()[0]!.getChattelId()).toBe('');
  });
});

describe('⭐⭐ what they have is all of it', () => {
  beforeEach(async () => {
    // A purse packed away meets no other until it is taken out: two purses, honestly.
    const pack = wornBag(me, plan, 'rucksack', 'back');
    await paid(5);
    ContainmentApi.move(purses()[0]!, pack);
    await paid(3);
    expect(sizes()).toEqual([300, 500]);
  });

  it('counted, in a hand and in a pack', () => {
    expect(counted()).toBe(800);
  });

  it('and spent, the nearest first', async () => {
    await pays(7);
    expect(sizes()).toEqual([100]);
    await expect(pays(2)).rejects.toMatchObject({ reason: 'insufficient-coin', facts: { have: '⊙1.00' } });
  });

  it('⭐ banked: a sum comes out of all of it, and a purse named is that purse', async () => {
    const branch = makeStuffAtPath(() => {
      const b = new BankCounter();
      b.setCorpoKey('goodkin');
      return b;
    }, '/test/goodkin-counter');
    const mine = await asMe(() => BankingApi.openAccount('goodkin', '', BankingApi.compactCurrency()));
    const near = purses()[0]!;
    await asMe(() => branch.deposit(near, 7));
    expect([asSystem(() => BankingApi.balanceOf(mine)).minor, sizes()]).toEqual([700, [100]]);
    await expect(asMe(() => branch.deposit(purses()[0]!, 2))).rejects.toMatchObject({ facts: { have: '⊙1.00' } });
    await asMe(() => branch.deposit(purses()[0]!));
    expect(sizes()).toEqual([]);
  });

  it('with both hands full they are paid into the pack', async () => {
    await pays(3);
    hold(me, plan, tool('knife', 0.5), 'hand:right');
    hold(me, plan, tool('pole', 0.5), 'hand:left');
    await paid(2);
    expect(counted()).toBe(700);
  });
});

it('a thing somebody else carries is not theirs to count', async () => {
  const other = makeStuff(() => new Body());
  other.setSpecies(handsSpecies().species);
  ContainmentApi.move(other, room);
  carry(other, tool('cup', 0.1));
  await BankingApi.issueCash(other as never, zm(4));
  expect(counted()).toBe(0);
});
