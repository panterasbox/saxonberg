/**
 * `order boots` — a piece made to one body (the craft stubbed at the Api; its
 * own suites and the drive prove it). Who cannot pay, whom nothing could be
 * cut for, and who has one coming already are refused before anything is made;
 * a paid one is the customer's, cut to them, and kept a game day.
 */
import '../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi, type MockInstance } from 'vitest';
import Tariff from '../../../../thing/Tariff';
import Locker from '../../../../thing/Locker';
import ChattelRegistry from '../../../registry/ChattelRegistry';
import MenuController from '../MenuController';
import type Fauna from '../../../../../lib/species/Fauna';
import { Creature } from '../../../../../lib/creature/Creature';
import { Recipe } from '../../../../../lib/craft/Recipe';
import Place from '../../../../../lib/stuff/Place';
import { Template } from '../../../../../lib/stuff/Template';
import { CraftingApi } from '../../../../../api/crafting';
import { EmploymentApi } from '../../../../../api/employment';
import { ContainmentApi } from '../../../../../api/containment';
import { MessageApi } from '../../../../../api/message';
import { Quantity } from '../../../../../lib/quantity';
import { WorldClockApi } from '../../../../../api/worldclock';
import { StuffApi } from '../../../../../api/stuff';
import { TestHarnessApi } from '../../../../../api/test-harness';
import type { OrderAnswer } from '../../../../../lib/commerce/PricedOffer';
import { makeStuff, makeStuffAtPath } from '../../../../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { installBankingHarness, teardownBankingHarness } from '../../../../../lib/banking/__tests__/banking-test-harness';
import { forgetFabrics } from '../../../../../lib/material/__tests__/fabrics';
import { PLAN, shoes, standPeoples, type People, type Piece } from '../../../../../lib/slot/__tests__/sized-people';

const RECIPE = '/test/recipes/pair';
let peoples: Record<People, Fauna>;
let slate: Tariff;
let rack: Locker;
let hand: Creature;
let customer: Creature;
let nowS: number;
let craft: MockInstance<typeof CraftingApi.craft>;
let made: Piece;

beforeEach(async () => {
  installBankingHarness();
  installV1QuantityMarshallers();
  nowS = 500_000;
  vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => Quantity.of(nowS, 's'));
  peoples = standPeoples();
  await makeStuffAtPath(() => new ChattelRegistry(), '/platform/idea/registry/ChattelRegistry').onCreate();
  const room = makeStuffAtPath(() => new Place(), '/test/shop');
  slate = makeStuffAtPath(() => new Tariff(), '/test/slate');
  slate.prices = { shoes: 12, boots: 20, resole: 3 };
  slate.services = { shoes: 'commission', boots: 'commission', resole: 'repair' };
  slate.serviceWords = { boots: 'Boots, made to your foot', shoes: 'Shoes, made to your foot', resole: 'Resoling' };
  slate.commissions = {
    boots: { makes: RECIPE, taken: 'takes {whose} foot on a sheet of paper. "Boots to {whose} foot. Come back tomorrow."' },
    shoes: { makes: '/test/recipes/gone', taken: '' },
  };
  slate.ordersKeptOn = '/test/rack';
  rack = makeStuffAtPath(() => new Locker(), '/test/rack');
  hand = makeStuffAtPath(() => new Creature(), '/test/hand');
  customer = makeStuffAtPath(() => new Creature(), '/test/customer');
  for (const p of [hand, customer]) p.setSpecies(peoples.human);
  customer.setBornFoot(0.281);
  for (const t of [slate, rack, hand, customer]) ContainmentApi.move(t as never, room);
  const recipe = Recipe.fromData(
    {
      name: 'Pair', keywords: ['pair'], toolCapabilities: [], outputTemplate: '/test/pair', outputApplication: 'tangible',
      inputSlots: [{ slot: 'stock', category: 'leather', minGrade: 'poor', kind: 'item', count: 1 }],
    },
    RECIPE,
  );
  vi.spyOn(CraftingApi, 'recipes').mockReturnValue({ getRecipeAt: (p: string) => (p === RECIPE ? recipe : null) } as never);
  vi.spyOn(Template, 'findByPath').mockResolvedValue({ data: { slotClaims: { [PLAN]: ['feet'] } } } as never);
  vi.spyOn(CraftingApi, 'fulfillingHand').mockResolvedValue(hand);
  vi.spyOn(EmploymentApi, 'ensureOperatorAt').mockResolvedValue(null as never);
  craft = vi.spyOn(CraftingApi, 'craft').mockImplementation(async () => {
    made = shoes();
    return { ok: true, output: made, maker: hand, grade: null, recipeId: 'pair' } as never;
  });
  vi.spyOn(slate, 'canSettle').mockResolvedValue(true);
});
afterEach(() => {
  vi.restoreAllMocks();
  forgetFabrics();
  teardownBankingHarness();
  StuffApi.clearAll();
});

const ask = (phrase: string, by = customer, subject: Creature | null = null): Promise<OrderAnswer> =>
  TestHarnessApi.actAs(by, () => slate.orderPlanFor({ by, phrase, key: phrase, subject, location: null }));

describe('order boots', () => {
  it('paid for, it is theirs, cut to them, and kept a game day', async () => {
    const collect = vi.spyOn(slate, 'collect').mockResolvedValue({ paid: true, note: '(20)' });
    const plan = await ask('boots');
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(craft, 'nothing is made until the plan runs').not.toHaveBeenCalled();
    const done = await TestHarnessApi.actAs(customer, async () => plan.onComplete());
    expect(done).toMatchObject({
      ok: true,
      facts: { kind: 'commission', who: hand.getPresentation(), paid: 2000, taken: 'takes your foot on a sheet of paper. "Boots to your foot. Come back tomorrow."' },
    });
    expect(collect).toHaveBeenCalledWith('boots', expect.any(String));
    expect(made.getCutToFoot()).toBe(0.281);
    expect(made.sizeLabel(), 'bespoke is no size').toBeNull();
    expect(made.getContainer()).toBe(rack);
    expect(made.stampedOwner()).toMatchObject({ templatePath: '/test/customer' });
    expect(rack.finishedFor(customer)).toEqual([]);
    nowS += 86_400;
    expect(rack.finishedFor(customer)).toEqual([made]);
  });

  it('⛔ nobody else leaves a thing on the rack in somebody\'s name', async () => {
    const mine = shoes();
    await TestHarnessApi.actAs(customer, async () => {
      expect(() => rack.keepForOwner(mine, hand, nowS)).toThrow();
      expect(() => rack.keepForOwner(mine, customer, nowS)).toThrow();
    });
    expect(rack.finishedFor(hand)).toEqual([]);
  });

  it('who cannot pay is refused before anything is made', async () => {
    vi.spyOn(slate, 'canSettle').mockResolvedValue(false);
    expect(await ask('boots')).toMatchObject({ ok: false, reason: 'cannot-pay' });
    expect(craft).not.toHaveBeenCalled();
  });

  it('a payment that falls through leaves no pair behind', async () => {
    vi.spyOn(slate, 'collect').mockResolvedValue({ paid: false, note: null });
    const plan = await ask('boots');
    if (!plan.ok) throw new Error('refused');
    expect(await TestHarnessApi.actAs(customer, async () => plan.onComplete())).toMatchObject({ ok: false, reason: 'cannot-pay' });
    expect(made.isDestroyed()).toBe(true);
    expect(rack.heldGoods).toEqual([]);
  });

  it('nobody at the last, nobody of a shape it could be cut for: refused, nothing made', async () => {
    vi.spyOn(Template, 'findByPath').mockResolvedValue({ data: { slotClaims: { '/other/plan': ['hoof'] } } } as never);
    await expect(ask('boots')).rejects.toMatchObject({ reason: 'nothing-cut-for-you' });
    vi.spyOn(CraftingApi, 'fulfillingHand').mockResolvedValue(null);
    expect(await ask('boots')).toMatchObject({ ok: false, reason: 'no-hand' });
    expect(craft).not.toHaveBeenCalled();
  });

  it('a slate that names no recipe is a broken row, said so', async () => {
    await expect(ask('shoes')).rejects.toThrow(/no recipe '\/test\/recipes\/gone'/);
  });
});

describe('the slate', () => {
  it('reads in its own words and order, with no heading over them', async () => {
    const said: string[] = [];
    vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
      const b: Record<string, unknown> = {};
      b.topic = () => b;
      b.toSelf = (m: unknown) => (said.push(String(m)), b);
      b.send = () => {};
      return b as never;
    });
    const context = { commandGiver: customer, note: () => {} } as never;
    await TestHarnessApi.actAs(customer, () =>
      makeStuff(() => new MenuController()).execute({ counter: { stuff: slate, raw: '' } } as never, context),
    );
    expect(said).toEqual([
      'Boots, made to your foot — 20 zorkmids, the next day.\nShoes, made to your foot — 12 zorkmids, the next day.\nResoling — 3 zorkmids.',
    ]);
  });

  it('a resoling is priced by the house\'s own word for it', () => {
    expect(slate.quoteFor([{ key: 'repair', label: 'sole', qty: 1 }], 'resole').total).toBe(300);
    expect(slate.quoteFor([{ key: 'repair', label: 'sole', qty: 1 }]).lines[0]!.price).toBeNull();
  });
});
