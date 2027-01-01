/**
 * What a hungry hand has, and what a regular has at the bar. ⭐ A loaf is several
 * meals, so it finishes the one it bought before it buys
 * another; and of what the boards sell it takes what it expects to like best, at
 * a quarter of its purse and under. The verbs are stubbed; what this proves
 * is the choice.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NPC } from '../NPC';
import Dish from '../../../platform/thing/Dish';
import Business from '../../../platform/idea/Business';
import PortionedFood from '../../../platform/thing/PortionedFood';
import { Grade } from '../../craft/Grade';
import Provision from '../../../platform/thing/Provision';
import SolidFood from '../../../platform/idea/material/SolidFood';
import type Material from '../../material/Material';
import { StuffApi } from '../../../api/stuff';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { Quantity } from '../../quantity';
import { PerceptionApi } from '../../../api/perception';
import { effectiveRow, inheritanceIndex } from '../../../../../scripts/pack-roots';
import { BankingApi } from '../../../api/banking';
import { DiagnosticApi } from '../../../api/diagnostics';
import { ContainmentApi } from '../../../api/containment';
import { WorldClockApi } from '../../../api/worldclock';
import { buildAllModalities } from '../../perception/modalities/__tests__/test-helpers';
import { PricedOfferMixin, type Fare } from '../../commerce/PricedOffer';
import { ContainerMixin } from '../../spatial/Container';
import Good from '../../stuff/Good';
import Location from '../../place/Location';
import type { Stuff } from '../../stuff/Stuff';

const HAND = '/test/npc-meal/agent/hand';

describe('a hungry hand and the loaf in its pocket', () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  function hungry(ownerPath: string): { p: NPC; loaf: Provision; lines: string[] } {
    const bread = makeStuffAtPath(() => {
      const m = new SolidFood();
      m.setName('bread');
      m.setTags(['food', 'bread']);
      return m;
    }, '/test/npc-meal/idea/material/bread') as unknown as Material;
    const p = makeStuffAtPath(() => new NPC(), HAND) as NPC;
    p.setMass(Quantity.of(70, 'kg'));
    const loaf = makeStuff(() => new Provision());
    loaf.setShortDescription('loaf');
    loaf.setMass(Quantity.of(0.6, 'kg'));
    loaf.setMaterial(bread);
    vi.spyOn(p, 'getCarriedContents').mockReturnValue([loaf]);
    vi.spyOn(loaf, 'stampedOwner').mockReturnValue({ kind: 'player', templatePath: ownerPath });
    const lines: string[] = [];
    vi.spyOn(p, 'forceCommand').mockImplementation(async (line: string) => {
      lines.push(line);
      return { ok: true } as never;
    });
    return { p, loaf, lines };
  }

  it('eats the rest of its own', async () => {
    const { p, loaf, lines } = hungry(HAND);
    expect(await p.seeTo('hunger')).toBe(true);
    expect(lines).toEqual([`eat #${loaf.stuffId}`]);
  });

  it('never the loaf it is carrying for somebody else', async () => {
    const { p, lines } = hungry('/test/npc-meal/idea/the-bakery');
    await p.seeTo('hunger');
    expect(lines).toEqual([]);
  });
});

const SHIPPED = inheritanceIndex();

/** A board that sells what it is told to. */
class Board extends PricedOfferMixin(ContainerMixin(Good)) {
  public selling: readonly Fare[] = [];
  public override fare(): readonly Fare[] {
    return this.selling;
  }
}

const drink = (recipeId: string, price: number): Fare => ({ kind: 'dish', recipeId, price, eaten: false });
const dish = (recipeId: string, price: number): Fare => ({ kind: 'dish', recipeId, price, eaten: true });

describe('⭐⭐ what they would have', () => {
  let bar: Location;
  let menu: Board;
  let lines: string[];
  let now: number;
  let linked: string[];
  let paysFrom: string;
  let paid: string[];
  /** A card: theirs, when `acct` is on it, though it may have bought for the house last. */
  const card = {
    hasAccount: (id: string) => linked.includes(id),
    setActiveAccount: (id: string) => {
      paysFrom = id;
    },
  };

  beforeEach(() => {
    installV1QuantityMarshallers();
    buildAllModalities();
    now = 5000;
    vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => Quantity.of(now, 's'));
    // Forty in the bank: ten is the most a round may cost.
    vi.spyOn(BankingApi, 'primaryAccountIdOf').mockResolvedValue('acct');
    vi.spyOn(BankingApi, 'balanceOf').mockReturnValue({ minor: 40 } as never);
    vi.spyOn(BankingApi, 'activeCredential').mockReturnValue(card as never);
    vi.spyOn(BankingApi, 'cashOnHand').mockReturnValue({ minor: 0 } as never);
    linked = ['acct', 'house'];
    paysFrom = 'acct';
    paid = [];
    bar = makeStuffAtPath(() => new Location(), '/test/npc-fare/place/bar');
    menu = makeStuff(() => new Board());
    ContainmentApi.move(menu as never, bar as never);
    lines = [];
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  /** Somebody at the bar; `serves` is what an order puts on the bar in front of them. */
  function patron(serves: (line: string) => Stuff | null = () => null): NPC {
    const p = makeStuffAtPath(() => new NPC(), HAND) as NPC;
    p.setMass(Quantity.of(70, 'kg'));
    ContainmentApi.move(p as never, bar as never);
    const run = async (line: string) => {
      lines.push(line);
      paid.push(paysFrom);
      const came = serves(line);
      if (came) ContainmentApi.move(came as never, bar as never);
      return { ok: true } as never;
    };
    vi.spyOn(p, 'forceCommand').mockImplementation(run);
    vi.spyOn(p, 'executeCommand').mockImplementation(run);
    return p;
  }

  /** What the author has been told of people with no way to pay. */
  function cardless(): () => unknown[] {
    const told = vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined as never);
    return () => told.mock.calls.map(([d]) => d).filter((d) => d.message.includes('/platform/thing/issued/PaymentCard'));
  }

  function plate(of = 'supper'): Provision {
    const food = makeStuffAtPath(() => {
      const m = new SolidFood();
      m.setTags(['food']);
      return m;
    }, `/test/npc-fare/idea/material/${of}`) as unknown as Material;
    const p = makeStuff(() => new Provision());
    p.setMass(Quantity.of(0.3, 'kg'));
    p.setMaterial(food);
    return p;
  }

  it('passes over the dearer drink it likes less, and orders the one it likes', async () => {
    menu.selling = [drink('negroni', 9), drink('gin-tonic', 6), drink('coffee', 3)];
    const p = patron();
    p.recordExposure([], { dish: 'negroni', liked: 0.2 });
    p.recordExposure([], { dish: 'gin-tonic', liked: 0.8 });
    p.recordExposure([], { dish: 'coffee', liked: 0.1 });
    await p.orderRound();
    expect(lines).toEqual([`order gin-tonic off #${menu.stuffId}`]);
  });

  it('⭐ says whose money it is before it spends it: its own card pays from its own account, whatever it bought for last', async () => {
    menu.selling = [drink('coffee', 3)];
    paysFrom = 'house';
    await patron().orderRound();
    expect(paid).toEqual(['acct']);
  });

  it('⛔ with only the house’s card it buys nothing on it, and with no card and no coin it is refused; the author is told of both', async () => {
    menu.selling = [drink('coffee', 3)];
    const ofCards = cardless();
    linked = ['house'];
    paysFrom = 'house';
    expect(await patron().orderRound()).toBeNull();
    expect(lines).toEqual([]);
    expect(ofCards()).toHaveLength(1);
    // Not every beat: the board is left alone for a while.
    const hand = patron();
    await hand.orderRound();
    await hand.orderRound();
    expect(ofCards()).toHaveLength(2);
    lines = [];
    vi.mocked(BankingApi.activeCredential).mockReturnValue(null);
    expect(await patron().orderRound()).toBeNull();
    // It asks, as anybody would, and the bar says no.
    expect(lines).toEqual([`order coffee off #${menu.stuffId}`]);
    expect(ofCards()).toHaveLength(3);
    expect(ofCards()[2]).toMatchObject({ path: HAND, severity: 'warning' });
  });

  it('⭐ with coin and no card it pays in coin, and there is nothing to tell', async () => {
    menu.selling = [drink('coffee', 3)];
    const ofCards = cardless();
    vi.mocked(BankingApi.activeCredential).mockReturnValue(null);
    vi.mocked(BankingApi.primaryAccountIdOf).mockResolvedValue(null);
    vi.mocked(BankingApi.cashOnHand).mockReturnValue({ minor: 20 } as never);
    await patron().orderRound();
    expect(lines).toEqual([`order coffee off #${menu.stuffId}`]);
    expect(ofCards()).toEqual([]);
  });

  it('takes nothing off the menu it cannot afford, however much it likes it', async () => {
    menu.selling = [drink('champagne', 11), drink('coffee', 3)];
    const p = patron();
    p.recordExposure([], { dish: 'champagne', liked: 1 });
    p.recordExposure([], { dish: 'coffee', liked: 0.1 });
    await p.orderRound();
    expect(lines).toEqual([`order coffee off #${menu.stuffId}`]);
    menu.selling = [drink('champagne', 11)];
    expect(await p.orderRound()).toBeNull();
    expect(lines).toHaveLength(1);
  });

  it('between two it likes alike, the cheaper', async () => {
    menu.selling = [drink('one', 9), drink('other', 6)];
    const p = patron();
    for (const d of ['one', 'other']) p.recordExposure([], { dish: d, liked: 0.5 });
    await p.orderRound();
    expect(lines).toEqual([`order other off #${menu.stuffId}`]);
  });

  it('⭐ hungry, it orders a dish off a menu and eats it; a drink is no supper', async () => {
    menu.selling = [drink('gin-tonic', 6), dish('hearty-stew', 5)];
    const stew = plate();
    const p = patron((line) => (line.startsWith('order') ? stew : null));
    p.recordExposure([], { dish: 'gin-tonic', liked: 1 });
    vi.spyOn(p, 'dishOf').mockReturnValue('hearty-stew');
    vi.spyOn(p as unknown as { entitledPlaces(): Promise<Stuff[]> }, 'entitledPlaces').mockResolvedValue([bar]);
    expect(await p.seeTo('hunger')).toBe(true);
    expect(lines).toEqual([`order hearty-stew off #${menu.stuffId}`, `eat #${stew.stuffId}`]);
  });

  it('a board that serves nothing is left alone for an hour', async () => {
    menu.selling = [dish('hearty-stew', 5)];
    const p = patron();
    expect(await p.orderRound()).toBeNull();
    expect(await p.orderRound()).toBeNull();
    expect(lines).toHaveLength(1);
    now += 3600;
    await p.orderRound();
    expect(lines).toHaveLength(2);
  });

  it('a made body orders nothing, whatever is on the board', async () => {
    menu.selling = [drink('gin-tonic', 6), dish('hearty-stew', 5)];
    const p = patron();
    vi.spyOn(p, 'isMadeBody').mockReturnValue(true);
    expect(await p.orderRound()).toBeNull();
    vi.spyOn(p as unknown as { entitledPlaces(): Promise<Stuff[]> }, 'entitledPlaces').mockResolvedValue([bar]);
    expect(await p.seeTo('hunger')).toBe(false);
    expect(lines).toEqual([]);
  });

  it('out of somebody’s hand, when it is hungry', async () => {
    const supper = plate();
    const p = patron();
    p.adjustReserve('satiation', Quantity.of(-90, '%'));
    expect(await p.wouldTake(supper, p, 'a chop')).toBe('taken');
  });

  /** What the row at `path` states, read as the game reads it. */
  const shipped = (path: string): Record<string, unknown> => effectiveRow(path, SHIPPED.rows, SHIPPED.rules).data;
  /** A good made of what ships at `path`. */
  function goodOf(path: string, of?: string): Provision {
    const good = plate(of);
    good.getMaterial()!.setTags(shipped(path).tags as string[]);
    return good;
  }
  /** Somebody who has what every person's row states. */
  function person(): NPC {
    const p = patron();
    p.setLastResort(shipped('/platform/agent/person').lastResort as string[]);
    return p;
  }

  it.each([
    ['raw meat', '/nature/idea/material/tissue/muscles/pork/loin'],
    ['a raw fish', '/trade/fishing/idea/material/food/meat/fish-flesh'],
    ['a beast’s feed', '/goods/cuisine/idea/material/cereal/oats'],
    ['a dog’s bread', '/goods/cuisine/idea/material/dog-bread'],
  ])('⭐ %s only when there is nothing else', async (_what, path) => {
    const good = goodOf(path);
    menu.selling = [{ kind: 'good', good, price: 1 }, dish('hearty-stew', 9)];
    const p = person();
    p.recordExposure([], { dish: 'hearty-stew', liked: -0.1 });
    await p.orderRound();
    expect(lines).toEqual([`order hearty-stew off #${menu.stuffId}`]);
    lines.length = 0;
    // The board served nothing, and is left alone for an hour.
    now += 3600;
    menu.selling = [{ kind: 'good', good, price: 1 }];
    await p.orderRound();
    expect(lines).toHaveLength(1);
  });

  it('of its own food it has a meal first, a last resort after, and never the salt', () => {
    const p = person();
    const [raw, bread, salt] = [goodOf('/trade/fishing/idea/material/food/meat/fish-flesh', 'raw'), goodOf('/trade/baking/idea/material/food/bread', 'bread'), plate('salt')];
    vi.spyOn(salt.getMaterial() as unknown as { getPinch(): unknown }, 'getPinch').mockReturnValue({ word: 'pinch', grams: 2 });
    const carrying = (...food: Provision[]): Stuff | null => {
      for (const f of food) vi.spyOn(f, 'stampedOwner').mockReturnValue({ kind: 'player', templatePath: p.getIdentityPath()! });
      vi.spyOn(p, 'getCarriedContents').mockReturnValue(food as never);
      return (p as unknown as { keptMeal(): Stuff | null }).keptMeal();
    };
    expect(carrying(salt, raw, bread)).toBe(bread);
    expect(carrying(salt, raw)).toBe(raw);
    expect(carrying(salt)).toBeNull();
  });

  it('somebody whose row says otherwise has it as they like it', async () => {
    menu.selling = [{ kind: 'good', good: goodOf('/trade/fishing/idea/material/food/meat/fish-flesh'), price: 1 }, dish('hearty-stew', 9)];
    const p = person();
    p.setLastResort([]);
    p.recordExposure([], { dish: 'hearty-stew', liked: -0.9 });
    await p.orderRound();
    expect(lines).not.toEqual([`order hearty-stew off #${menu.stuffId}`]);
  });

  it.each(['/trade/baking/idea/material/food/bread', '/goods/cuisine/idea/material/fruit/orange', '/goods/cuisine/idea/material/black-pudding'])(
    'a meal as it comes is chosen by taste, off a shelf as off a menu: %s',
    async (path) => {
      menu.selling = [{ kind: 'good', good: goodOf(path), price: 1 }, dish('hearty-stew', 9)];
      const p = person();
      p.recordExposure([], { dish: 'hearty-stew', liked: -0.9 });
      await p.orderRound();
      expect(lines).toHaveLength(1);
      expect(lines).not.toEqual([`order hearty-stew off #${menu.stuffId}`]);
    },
  );
});

describe('⭐ and how they eat it', () => {
  let hall: Location;
  let lines: string[];
  let hot: boolean;

  beforeEach(() => {
    installV1QuantityMarshallers();
    lines = [];
    hot = false;
    vi.spyOn(PerceptionApi, 'modalityByName').mockReturnValue({ scalds: () => hot, flavorOf: () => undefined } as never);
    hall = makeStuffAtPath(() => new Location(), '/test/npc-eats/place/hall');
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  function served(): { p: NPC; bowl: Dish } {
    const p = makeStuffAtPath(() => new NPC(), HAND) as NPC;
    p.setMass(Quantity.of(70, 'kg'));
    ContainmentApi.move(p as never, hall as never);
    const bowl = makeStuff(() => new Dish());
    vi.spyOn(bowl, 'getContainer').mockReturnValue(p as never);
    vi.spyOn(p, 'getCarriedContents').mockReturnValue([bowl]);
    vi.spyOn(p, 'forceCommand').mockImplementation(async (line: string) => void lines.push(line));
    return { p, bowl };
  }

  it('sitting, the plate stays in front of them until the meal is over', async () => {
    const { p, bowl } = served();
    p.setPosture('sit');
    const at = vi.spyOn(p, 'currentMeal').mockReturnValue({ food: bowl, named: 'a bowl of stew', noun: 'stew' });
    await p.haveServing({ thing: bowl, eaten: true });
    expect(lines).toEqual([`eat #${bowl.stuffId}`]);
    // Eating is what it is doing about its hunger; it does not go and buy another.
    p.adjustReserve('satiation', Quantity.of(-90, '%'));
    expect(p.discomfort('hunger').band).toBe('idle');
    at.mockReturnValue(null);
    expect(p.discomfort('hunger').band).toBe('critical');
    await p.onMealOver(bowl, 'finished');
    expect(lines).toEqual([`eat #${bowl.stuffId}`, `drop #${bowl.stuffId}`]);
  });

  it('⭐ at work it eats on its feet, and lets what would burn it stand', async () => {
    const { p, bowl } = served();
    vi.spyOn(p, 'shiftState').mockReturnValue('on-shift');
    p.adjustReserve('satiation', Quantity.of(-90, '%'));
    hot = true;
    await p.haveServing({ thing: bowl, eaten: true });
    expect(lines).toEqual([]);
    expect(await p.seeTo('hunger')).toBe(true);
    expect(lines).toEqual([]);
    hot = false;
    expect(await p.seeTo('hunger')).toBe(true);
    expect(lines[0]).toBe(`eat #${bowl.stuffId} --quick`);
  });
});

describe('⭐ a pizza standing in the house’s kitchen', () => {
  const KITCHEN = '/test/npc-setout/place/kitchen';
  let kitchen: Location;
  let hand: NPC;
  let lines: string[];

  beforeEach(() => {
    installV1QuantityMarshallers();
    buildAllModalities();
    const bar = makeStuffAtPath(() => new Location(), '/test/npc-setout/place/bar');
    kitchen = makeStuffAtPath(() => new Location(), KITCHEN);
    const house = makeStuffAtPath(() => new Business(), '/test/npc-setout/idea/house');
    vi.spyOn(house, 'getOperatingLocations').mockReturnValue(['/test/npc-setout/place/bar']);
    // The kitchen is the cook's station, and no place of this hand's own.
    vi.spyOn(house, 'getRosterAssignments').mockReturnValue([{ assignee: '/test/the-cook', station: KITCHEN }] as never);
    hand = makeStuffAtPath(() => new NPC(), HAND) as NPC;
    hand.setMass(Quantity.of(70, 'kg'));
    vi.spyOn(hand, 'getActiveEmployments').mockReturnValue([{ organizationPath: '/test/npc-setout/idea/house' }] as never);
    ContainmentApi.move(hand as never, bar as never);
    lines = [];
    vi.spyOn(hand, 'forceCommand').mockImplementation(async (line: string) => (lines.push(line), { ok: true }) as never);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  function pizza(maker = '/test/the-cook'): PortionedFood {
    const m = makeStuffAtPath(() => {
      const f = new SolidFood();
      f.setName('pizza');
      f.setTags(['food', 'pizza']);
      return f;
    }, `/test/npc-setout/idea/material/pizza-${maker.length}`);
    const p = makeStuff(() => new PortionedFood());
    p.setShortDescription('red pizza');
    p.setMaterial(m as never);
    p.setMass(Quantity.of(0.8, 'kg'));
    p.setPortions(8);
    p.setPortionNoun('slice');
    if (maker) p.stamp({ maker, grade: Grade.of('fair'), recipe: 'pizza', craftedAt: 0 } as never);
    ContainmentApi.move(p as never, kitchen as never);
    return p;
  }

  it('a hungry hand goes through and has a portion of it, and pays nobody', async () => {
    const p = pizza();
    expect(await hand.seeTo('hunger')).toBe(true);
    expect(lines[0]).toMatch(new RegExp(`^eat #${p.stuffId}`));
    expect(lines).toHaveLength(1);
    expect(hand.getContainer()).toBe(kitchen);
  });

  it('⭐ the staff’s pie is anybody’s of the house: a bartender behind the bar and the owner in his office both eat from the one', async () => {
    const p = pizza();
    const dave = makeStuffAtPath(() => new NPC(), '/test/npc-setout/agent/dave') as NPC;
    dave.setMass(Quantity.of(70, 'kg'));
    vi.spyOn(dave, 'getActiveEmployments').mockReturnValue([{ organizationPath: '/test/npc-setout/idea/house' }] as never);
    ContainmentApi.move(dave as never, makeStuffAtPath(() => new Location(), '/test/npc-setout/place/office') as never);
    vi.spyOn(dave, 'forceCommand').mockImplementation(async (line: string) => (lines.push(`dave: ${line}`), { ok: true }) as never);
    expect([await hand.seeTo('hunger'), await dave.seeTo('hunger')]).toEqual([true, true]);
    expect(lines).toEqual([`eat #${p.stuffId}`, `dave: eat #${p.stuffId}`]);
    expect([hand.getContainer(), dave.getContainer()]).toEqual([kitchen, kitchen]);
  });

  it('⛔ not one that is somebody’s, nor stock nobody made', async () => {
    const p = pizza();
    const owner = vi.spyOn(p, 'stampedOwner').mockReturnValue({ kind: 'player', templatePath: '/test/a-patron' });
    await hand.seeTo('hunger');
    owner.mockReturnValue(null);
    await StuffApi.destruct(p);
    pizza('');
    await hand.seeTo('hunger');
    expect(lines).toEqual([]);
  });
});
