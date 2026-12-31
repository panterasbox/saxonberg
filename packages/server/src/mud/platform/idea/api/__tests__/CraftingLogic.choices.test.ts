/**
 * What a recipe leaves to the cook (food-and-drink D20–D25): choices, a dish as
 * an ingredient and whose dish it may not be, the fat that comes back, and a
 * dish worked in two stretches. The hand build is checked against the one-shot
 * wherever both can make the same thing.
 */

import "../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { CraftingApi } from '../../../../api/crafting';
import type { CraftOutcome, CraftRequest } from '../../../../api/crafting';
import { StuffApi } from '../../../../api/stuff';
import { ContainmentApi } from '../../../../api/containment';
import { MixinApi } from '../../../../api/mixin';
import { BiomeApi } from '../../../../api/biome';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { WorldClockApi } from '../../../../api/worldclock';
import { PersistenceManager } from '../../../../../backend/PersistenceManager';
import { Quantity } from '../../../../lib/quantity';
import type Material from '../../../../lib/material/Material';
import LiquidFood from '../../material/LiquidFood';
import SolidFood from '../../material/SolidFood';
import Fat from '../../material/Fat';
import Casting from '../../../thing/Casting';
import Provision from '../../../thing/Provision';
import PortionedFood from '../../../thing/PortionedFood';
import CraftVessel from '../../../thing/CraftVessel';
import Firebox from '../../../thing/Firebox';
import Tool from '../../../thing/Tool';
import Receptacle from '../../../thing/Receptacle';
import RecipeCatalogue from '../../catalogue/RecipeCatalogue';
import { Ingredient } from '../../../../lib/craft/Ingredient';
import type { BuildContribution } from '../../../../lib/craft/ManualBuild';
import type { BuildHeat } from '../../../../lib/craft/Recipe';
import type { BulkPayload } from '../../../../lib/bulk/Bulkable';
import { BulkableApi } from '../../../../api/bulk';
import { Idea } from '../../../../lib/stuff/Idea';
import { ContainerMixin } from '../../../../lib/spatial/Container';
import { ContainableMixin } from '../../../../lib/spatial/Containable';
import { ThermalMixin } from '../../../../lib/thermal/Thermal';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import type { MqlManyResult } from '../../../../api/mql';
import { namesListed, typed } from '../../../../lib/command/__tests__/typed-line';
import { makeStuff, makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';

class TestRoom extends ContainerMixin(Idea) {
  static _mixinName = 'TestRoomChoices';
}
class TestCook extends ThermalMixin(ContainerMixin(ContainableMixin(Idea))) {
  static _mixinName = 'TestCookChoices';
  public fireK = 0;
  reachableHeatK(): number {
    return this.fireK;
  }
}

const M = '/stuff/idea/material/food/ch-';
const BOWL = '/test/ch-bowl';
const PIE = '/test/ch-pie';
const WHOLE = '/test/ch-whole';
const BLEND = '/platform/idea/material/blend';
const COOKED = '/platform/idea/material/cooked';

let room: TestRoom;
let cook: TestCook;
let guest: TestCook;

function material(path: string, name: string, tags: string[], boilK = 0): void {
  makeStuffAtPath(() => {
    const wet = boilK > 0 ? new LiquidFood() : null;
    wet?.setBoilingPoint(Quantity.of(boilK, 'K'));
    const m = wet ?? new SolidFood();
    m.setName(name);
    m.setTags(tags);
    m.setDensity(Quantity.of(1000, 'kg/m³'));
    if (m instanceof SolidFood) m.setKinetics([
      { key: 'browning', order: 1, rate: [[415, 0], [450, 40], [500, 250]], flavor: { gains: [{ taste: 'umami', amount: 1 }] } },
    ]);
    return m;
  }, path);
}
const mat = (path: string): Material => StuffApi.findByTemplatePath<Material>(path)!;

function food(name: string, path: string, where: Stuff | null = room, kg = 0.2): Provision {
  const p = makeStuff(() => new Provision());
  p.setShortDescription(name);
  p.setMaterial(mat(path));
  p.setMass(Quantity.of(kg, 'kg'));
  if (where) ContainmentApi.move(p, where as never);
  return p;
}

function bottle(path: string, litres: number, payload?: BulkPayload): Receptacle {
  const b = makeStuff(() => new Receptacle());
  (b as unknown as { interiorBulk: boolean }).interiorBulk = true;
  b.setInteriorCapacity(Quantity.of(5, 'L'));
  const slot = BulkableApi.slotFor(b, undefined)!;
  slot.setMaterial(mat(path));
  slot.setAmount(Quantity.of(litres, 'L'));
  if (payload) slot.setPayload(payload);
  ContainmentApi.move(b, room);
  return b;
}

function bowl(): CraftVessel {
  const v = makeStuffAtPath(() => new CraftVessel(), BOWL);
  (v as unknown as { interiorBulk: boolean }).interiorBulk = true;
  v.setInteriorCapacity(Quantity.of(5, 'L'));
  ContainmentApi.move(v, room);
  return v;
}
const held = (v: Stuff): BulkPayload => BulkableApi.slotFor(v, undefined)!.getPayload() ?? {};
const litres = (v: Stuff): number => BulkableApi.slotFor(v, undefined)!.getAmount().rawValue();
/** What it is made of, in one order: a pot fills in the order it was filled. */
const record = (v: Stuff): BulkPayload['makeup'] =>
  held(v).makeup!.map((e) => ({ ...e, fraction: Number(e.fraction.toFixed(9)) })).sort((a, b) => a.materialPath.localeCompare(b.materialPath));
const shares = (makeup: readonly { materialPath: string; fraction: number }[] | undefined): Record<string, number> =>
  Object.fromEntries((makeup ?? []).map((e) => [e.materialPath.slice(M.length), Number(e.fraction.toFixed(6))]));

function as<T>(who: Stuff, fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(null, 'test', () => {
    ExecutionContextApi.tagActingAuthor(who);
    return fn();
  }, { acting: { boundary: 'test' } }) as Promise<T>;
}
const make = (dish: string, more: Partial<CraftRequest> = {}): Promise<CraftOutcome> =>
  as(cook, () => CraftingApi.craft({ recipeRef: dish, makerMode: 'self', ...more }));
async function made(dish: string, more: Partial<CraftRequest> = {}): Promise<Stuff> {
  const out = await make(dish, more);
  if (!out.ok) throw new Error(JSON.stringify(out));
  return out.output;
}
/** What `with a, b` binds: each word, with what answers to it. */
const chosen = (...names: [string, ...Stuff[]][]): Partial<CraftRequest> => ({
  chosen: names.map(([word, ...stuff]) => ({ word, stuff })),
});
const refusal = async (dish: string, more: Partial<CraftRequest>): Promise<unknown[]> => {
  const out = await make(dish, more);
  return out.ok ? ['made it'] : [out.reason, out.facts ?? out.detail];
};

/** An ingredient tipped into the pot by hand, as `pour` banks it. */
function put(thing: Stuff, from?: number): BuildContribution {
  const slot = from === undefined ? null : BulkableApi.slotFor(thing, undefined)!;
  const m = slot ? slot.getMaterial()! : (thing as Provision).getMaterial()!;
  const i = new Ingredient(thing, m, slot);
  const kg = slot ? 0 : (thing as Provision).getMass().rawValue();
  const c: BuildContribution = {
    measureL: from ?? 0,
    gradeBand: 'fair',
    kind: i.kind,
    tags: [...i.tags],
    madeBy: i.madeBy,
    word: i.word(),
    materialPath: m.getTemplatePath() ?? undefined,
    makeup: slot?.getPayload()?.makeup,
    ...(slot ? { from: slot } : { count: 1, massKg: kg }),
  };
  if (slot) BulkableApi.transfer(slot, null, { kind: 'measure', litres: from!, mode: 'strict' });
  return c;
}
async function byHand(contributions: BuildContribution[], heats: BuildHeat[]): Promise<{ dish: CraftVessel; recipeId: string }> {
  const dish = bowl();
  const out = await as(cook, () =>
    CraftingApi.mintFromBuild({
      vessel: dish,
      contributions,
      heats,
      heatedToK: Math.max(0, ...heats.map((h) => h.heatK)),
    }));
  if (!out.ok) throw new Error(JSON.stringify(out));
  return { dish, recipeId: out.recipeId };
}

const item = (slot: string, over: Record<string, unknown>): Record<string, unknown> => ({
  slot, minGrade: 'poor', kind: 'item', ...over,
});
const pour = (slot: string, measureL: number, over: Record<string, unknown>): Record<string, unknown> => ({
  slot, minGrade: 'poor', measureL, ...over,
});
const plated = { outputTemplate: BOWL, outputApplication: 'edible', outputPortionL: 0.4 };
const RECIPES: Record<string, unknown>[] = [
  {
    recipeId: 'pizza', name: 'Pizza', keywords: ['pizza'],
    inputSlots: [
      item('dough', { category: 'dough' }),
      item('topping', { category: 'topping', upTo: 3 }),
    ],
    outputTemplate: PIE, outputMaterial: `${M}bread`, outputApplication: 'tangible', requiresHeatK: 480,
  },
  {
    recipeId: 'baked-custard', name: 'Baked Custard', keywords: ['custard'],
    inputSlots: [item('egg', { category: 'egg' })], ...plated, requiresHeatK: 353,
  },
  {
    recipeId: 'stew', name: 'Stew', keywords: ['stew'],
    inputSlots: [
      item('meat', { category: 'meat' }),
      pour('water', 0.4, { category: 'water' }),
      pour('wine', 0.1, { category: 'wine', optional: true }),
      item('topping', { category: 'topping', upTo: 2 }),
    ],
    ...plated, outputAppearance: 'a brown stew', requiresHeatK: 370, medium: 'water',
  },
  {
    recipeId: 'pudding', name: 'Pudding', keywords: ['pudding'],
    inputSlots: [item('egg', { category: 'egg' }), item('fat', { oneOf: ['fat', 'suet'] })],
    ...plated, outputAppearance: 'a pudding', requiresHeatK: 373,
  },
  {
    recipeId: 'sauce', name: 'Sauce', keywords: ['sauce'],
    inputSlots: [item('fruit', { category: 'tomato' })], ...plated, requiresHeatK: 360,
  },
  {
    recipeId: 'compote', name: 'Compote', keywords: ['compote'],
    inputSlots: [item('fruit', { category: 'tomato', massKg: 0.3 })], ...plated,
  },
  {
    recipeId: 'sauced-egg', name: 'Sauced Egg', keywords: ['sauced-egg'],
    inputSlots: [item('egg', { category: 'egg' }), pour('sauce', 0.2, { category: 'recipe:sauce' })],
    ...plated, requiresHeatK: 360,
  },
  {
    recipeId: 'flatbread', name: 'Flatbread', keywords: ['flatbread'],
    inputSlots: [item('dough', { category: 'proofed' })],
    outputTemplate: PIE, outputMaterial: `${M}bread`, outputApplication: 'tangible', requiresHeatK: 480,
  },
  {
    recipeId: 'flat-platter', name: 'Platter', keywords: ['flat-platter'],
    inputSlots: [item('bread', { category: 'recipe:flatbread' }), item('egg', { category: 'egg' })], ...plated,
  },
  {
    recipeId: 'gravy', name: 'Gravy', keywords: ['gravy'],
    inputSlots: [item('meat', { category: 'meat' }), pour('oil', 0.1, { category: 'oil' })],
    outputTemplate: BOWL, outputMaterial: `${M}gravy`, outputApplication: 'bulk', outputPortionL: 0.2,
    requiresHeatK: 440, imparts: [{ type: '/test/aromas/smoke', amount: 30 }],
  },
  {
    recipeId: 'fry-up', name: 'Fry-up', keywords: ['fry-up'],
    inputSlots: [item('egg', { category: 'egg' }), pour('oil', 1, { category: 'oil', returns: 0.9 })],
    ...plated, requiresHeatK: 440, medium: 'oil',
  },
  {
    recipeId: 'poached', name: 'Poached Egg', keywords: ['poached'],
    inputSlots: [item('egg', { category: 'egg' }), pour('water', 1, { category: 'water', returns: 0.9 })],
    ...plated, requiresHeatK: 360, medium: 'water',
  },
  {
    recipeId: 'braise', name: 'Braise', keywords: ['braise'],
    inputSlots: [item('meat', { category: 'meat' }), pour('water', 0.4, { category: 'water' })],
    ...plated,
    stages: [{ requiresHeatK: 450, holdS: 60 }, { requiresHeatK: 370, holdS: 3600, medium: 'water' }],
  },
  {
    recipeId: 'toasted-cheese', name: 'Toasted Cheese', keywords: ['toasted-cheese'],
    inputSlots: [item('cheese', { category: 'cheese' })], ...plated, requiresHeatK: 450,
  },
  {
    recipeId: 'cheese-board', name: 'Cheese Board', keywords: ['cheese-board'],
    inputSlots: [item('cheese', { category: 'cheese', count: 3 })], ...plated,
  },
  {
    recipeId: 'salted-wheel', name: 'Salted Wheel', keywords: ['salted-wheel'],
    inputSlots: [item('wheel', { category: 'cheese' })],
    outputTemplate: WHOLE, outputApplication: 'tangible', cure: { solute: 0.4 },
  },
  {
    recipeId: 'party-pizza', name: 'Party Pizza', keywords: ['party-pizza'],
    inputSlots: [item('dough', { category: 'dough' })],
    outputTemplate: WHOLE, outputMaterial: `${M}bread`, outputApplication: 'tangible',
    portions: 6, portionNoun: 'square',
  },
  {
    recipeId: 'topped-dough', name: 'Topped Dough', keywords: ['topped-dough'],
    inputSlots: [pour('dough', 0.4, { category: 'wine' }), item('cheese', { category: 'cheese', massKg: 0.2 })],
    outputTemplate: PIE, outputMaterial: `${M}bread`, outputApplication: 'tangible', requiresHeatK: 480, servedHot: true,
  },
  {
    recipeId: 'dry-biscuit', name: 'Dry Biscuit', keywords: ['dry-biscuit'],
    inputSlots: [pour('flour', 0.4, { category: 'oil' }), pour('water', 0.1, { category: 'water' })],
    outputTemplate: PIE, outputMaterial: `${M}bread`, outputApplication: 'tangible', cure: { moisture: 0.2 },
  },
  {
    recipeId: 'fried-egg', name: 'Fried Egg', keywords: ['fried-egg'], toolCapabilities: ['frying', 'turning'],
    inputSlots: [item('egg', { category: 'egg' })],
    outputTemplate: PIE, outputMaterial: `${M}egg`, outputApplication: 'tangible', requiresHeatK: 420, maxHeatK: 520,
  },
  {
    recipeId: 'badly-written', name: 'Badly Written', keywords: ['badly-written'],
    inputSlots: [item('dough', { category: 'dough' })],
    outputTemplate: PIE, outputMaterial: `${M}bread`, outputApplication: 'tangible',
    portions: 6, portionNoun: 'square',
  },
];

beforeEach(async () => {
  StuffApi.clearAll();
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(async (col: string, query: Record<string, unknown>) =>
    (col === 'documents' && query.kind === 'recipe'
      ? RECIPES.map(({ recipeId, ...data }) => ({ path: `/test/recipes/${String(recipeId)}`, owner: '/test', kind: 'recipe', data }))
      : []) as never);
  WorldClockApi._setNowProviderForTesting(() => 1000);
  vi.spyOn(StuffApi, 'clone').mockImplementation(async (path: string) => {
    if (path !== PIE && path !== WHOLE) throw new Error(`unexpected clone ${path}`);
    const p = makeStuff(() => (path === WHOLE ? new PortionedFood() : new Provision()));
    p.setShortDescription('red pizza');
    p.setMass(Quantity.of(0.5, 'kg'));
    return p as never;
  });
  material(`${M}dough`, 'dough', ['dough']);
  material(`${M}bread`, 'bread', ['bread']);
  material(`${M}olive`, 'olive', ['topping']);
  material(`${M}mushroom`, 'mushroom', ['topping']);
  material(`${M}ham`, 'ham', ['topping', 'meat']);
  material(`${M}stone`, 'stone', ['stone']);
  material(`${M}egg`, 'egg', ['egg']);
  material(`${M}meat`, 'beef', ['meat']);
  material(`${M}lard`, 'lard', ['fat']);
  material(`${M}cheese`, 'cheese', ['cheese']);
  material(`${M}suet`, 'suet', ['suet']);
  material(`${M}tomato`, 'tomato', ['tomato']);
  material(`${M}water`, 'water', ['water'], 373);
  material(`${M}wine`, 'red wine', ['wine'], 373);
  makeStuffAtPath(() => {
    const m = new Fat();
    m.setName('olive oil');
    m.setTags(['food', 'oil']);
    m.setDensity(Quantity.of(1000, 'kg/m³'));
    m.setSmokePoint(Quantity.of(463, 'K'));
    return m;
  }, `${M}oil`);
  material(`${M}gravy`, 'gravy', ['gravy']);
  material(BLEND, 'blend', ['blend']);
  material(COOKED, 'cooked fare', ['cooked']);
  const catalogue = makeStuffAtPath(() => new RecipeCatalogue(), '/platform/idea/catalogue/RecipeCatalogue');
  await catalogue.warm();
  room = makeStuff(() => new TestRoom());
  cook = makeStuffAtPath(() => new TestCook(), '/test/ch-cook');
  guest = makeStuffAtPath(() => new TestCook(), '/test/ch-guest');
  cook.fireK = 500;
  ContainmentApi.move(cook, room);
  ContainmentApi.move(guest, room);
});

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
});

describe('⭐⭐ cooking with choices', () => {
  it('bare is the plain dish, and no topping is spent', async () => {
    food('dough ball', `${M}dough`);
    const olive = food('olive', `${M}olive`);
    const pizza = await made('pizza');
    expect(pizza.getPresentation()).toBe('a red pizza');
    expect(olive.isDestroyed()).toBe(false);
  });

  it('what is named goes in, comes off the counter, and is in its name', async () => {
    food('dough ball', `${M}dough`);
    const olive = food('olive', `${M}olive`);
    const mushroom = food('mushroom', `${M}mushroom`);
    const pizza = await made('pizza', chosen(['olives', olive], ['mushrooms', mushroom]));
    expect(pizza.getPresentation()).toBe('a red pizza with olives and mushrooms');
    expect(pizza.presentationPhrase().definite()).toBe('the red pizza with olives and mushrooms');
    expect([olive.isDestroyed(), mushroom.isDestroyed()]).toEqual([true, true]);
    expect(Object.keys(shares((pizza as Provision).getMakeup())).sort()).toEqual(['dough', 'mushroom', 'olive']);
  });

  it('a bowl says it where a bowl says what is in it', async () => {
    food('cut of beef', `${M}meat`);
    bottle(`${M}water`, 2);
    const wine = bottle(`${M}wine`, 1);
    bowl();
    const stew = await made('stew', chosen(['wine', wine]));
    expect(held(stew)).toMatchObject({ choices: ['red wine'], appearance: 'a brown stew with red wine' });
    expect(CraftingApi.blendName(held(stew), mat(COOKED))).toBe('Stew with red wine');
    expect(litres(wine)).toBeCloseTo(0.9, 9);
  });

  it('⭐ each refusal, and nothing is spent on one', async () => {
    const dough = food('dough ball', `${M}dough`);
    const egg = food('egg', `${M}egg`);
    const stone = food('cobblestone', `${M}stone`);
    const olives = [1, 2, 3, 4].map(() => food('olive', `${M}olive`));
    expect(await refusal('pizza', chosen(['olives']))).toEqual(['none-in-reach', { what: 'olives', are: 'are' }]);
    expect(await refusal('pizza', chosen(['basil']))).toEqual(['none-in-reach', { what: 'basil', are: 'is' }]);
    expect(await refusal('pizza', chosen(['cobblestones', stone])))
      .toEqual(['not-taken', { dish: 'a pizza', does: "doesn't", what: 'cobblestones' }]);
    expect(await refusal('pizza', chosen(['cobbles', food('worn yard cobbles', `${M}stone`)])))
      .toEqual(['not-taken', { dish: 'a pizza', does: "doesn't", what: 'worn yard cobbles' }]);
    expect(await refusal('pizza', chosen(...olives.map((o): [string, Stuff] => ['olive', o]))))
      .toEqual(['takes-fewer', { dish: 'a pizza', takes: 'takes', most: 'three', what: 'toppings' }]);
    expect(await refusal('custard', chosen(['olives', olives[0]!])))
      .toEqual(['nothing-to-choose', { dish: 'a baked custard' }]);
    expect([dough, egg, stone, ...olives].some((s) => s.isDestroyed())).toBe(false);
  });

  it('something seen but not this cook’s to take is none in reach, never *doesn’t take*', async () => {
    food('dough ball', `${M}dough`);
    const theirs = food('olive', `${M}olive`, null);
    expect(await refusal('pizza', chosen(['olive', theirs]))).toEqual(['none-in-reach', { what: 'olives', are: 'are' }]);
  });

  it('a name only a required slot takes steers that slot', async () => {
    const mine = food('dough ball', `${M}dough`);
    const other = food('dough ball', `${M}dough`);
    await made('pizza', chosen(['dough', other]));
    expect([mine.isDestroyed(), other.isDestroyed()]).toEqual([false, true]);
  });

  it('one of several: the first listed is the plain dish, the other has to be asked for', async () => {
    food('egg', `${M}egg`);
    const suet = food('lump of suet', `${M}suet`);
    bowl();
    expect(await refusal('pudding', {})).toEqual(['insufficient-input', 'fat']);
    expect(held(await made('pudding', chosen(['suet', suet])))).toMatchObject({ appearance: 'a pudding with suet' });
    food('egg', `${M}egg`);
    food('lump of lard', `${M}lard`);
    bowl();
    expect(held(await made('pudding')).appearance).toBe('a pudding');
  });
});

describe('⭐⭐ the hand and the one-shot make one dish', () => {
  it('the same things in the pot, the same record and the same name', async () => {
    const lay = (): Stuff[] => [
      food('cut of beef', `${M}meat`), bottle(`${M}water`, 2), bottle(`${M}wine`, 1), food('olive', `${M}olive`),
    ];
    const [, , wine, olive] = lay();
    bowl();
    const shot = await made('stew', chosen(['wine', wine!], ['olives', olive!]));
    const oneShot = { choices: held(shot).choices, makeup: record(shot) };
    for (const c of [...room.getContents()]) if (c !== cook && c !== guest) await StuffApi.destruct(c);
    const [beef, water, wine2, olive2] = lay();
    const hand = await byHand(
      [put(beef!), put(water!, 0.4), put(wine2!, 0.1), put(olive2!)],
      [{ heatK: 500, after: 4 }],
    );
    expect(hand.recipeId).toBe('stew');
    expect({ choices: held(hand.dish).choices, makeup: record(hand.dish) }).toEqual(oneShot);
    expect(oneShot.choices).toEqual(['red wine', 'olives']);
  });

  it('none, or up to the count, is still the dish; one more is something else', async () => {
    const beef = (): BuildContribution => put(food('cut of beef', `${M}meat`));
    const water = (): BuildContribution => put(bottle(`${M}water`, 2), 0.4);
    const olive = (): BuildContribution => put(food('olive', `${M}olive`));
    const heat = (n: number): BuildHeat[] => [{ heatK: 500, after: n }];
    expect((await byHand([beef(), water()], heat(2))).recipeId).toBe('stew');
    expect((await byHand([beef(), water(), olive(), olive()], heat(4))).recipeId).toBe('stew');
    expect((await byHand([beef(), water(), olive(), olive(), olive()], heat(5))).recipeId).toBe('');
    // A chosen pour is about its measure, not a bottle of it.
    expect((await byHand([beef(), water(), put(bottle(`${M}wine`, 2), 1.5)], heat(3))).recipeId).toBe('');
  });
});

describe('a slot that is a weight', () => {
  it('⭐ takes what it wants off a lump much bigger than that, and leaves the rest', async () => {
    const sack = food('sack of tomatoes', `${M}tomato`, room, 25);
    bowl();
    const dish = await made('compote');
    expect(sack.getMass().rawValue()).toBeCloseTo(24.7, 6);
    expect(held(dish).makeup).toHaveLength(1);
    // One no more than twice as big goes in whole.
    sack.setMass(Quantity.of(0.5, 'kg'));
    bowl();
    await made('compote');
    expect(sack.isDestroyed()).toBe(true);
  });

  it('⭐ by hand a whole sack is not a cup of it, and a measured cup is', async () => {
    const whole = put(food('sack of tomatoes', `${M}tomato`, room, 25));
    expect((await byHand([whole], [])).recipeId).toBe('');
    expect((await byHand([{ ...whole, massKg: 0.3 }], [])).recipeId).toBe('compote');
  });

  it('⭐ a food weighs what was poured into it as well as what was laid on it, and comes hot when it is served hot', async () => {
    bottle(`${M}wine`, 1);
    food('cheese', `${M}cheese`, room, 0.2);
    const pie = (await made('topped-dough')) as Provision;
    expect(pie.getMass().rawValue()).toBeCloseTo(0.6, 6);
    expect(shares(pie.getMakeup())).toEqual({ wine: 0.666667, cheese: 0.333333 });
    expect(pie.getTemperature().rawValue()).toBeCloseTo(373, 0);
  });

  it('⭐ a biscuit baked bone dry is still flour and water; only a salting is brushed off', async () => {
    vi.spyOn(BiomeApi, 'localHumidityFor').mockReturnValue(Quantity.of(20, '%') as never);
    bottle(`${M}oil`, 1);
    bottle(`${M}water`, 1);
    const biscuit = (await made('dry-biscuit')) as Provision;
    expect((biscuit as unknown as { _moisture: number })._moisture).toBeCloseTo(0.2, 6);
    expect(shares(biscuit.getMakeup())).toEqual({ oil: 0.8, water: 0.2 });
  });

  it('⭐ a fat that has gone hard in its crock is cut to the measure, and the rest stays', async () => {
    makeStuffAtPath(() => {
      const m = new Fat();
      m.setName('butter');
      m.setTags(['oil', 'butter']);
      m.setDensity(Quantity.of(900, 'kg/m³'));
      m.setMeltingPoint(Quantity.of(305, 'K'));
      return m;
    }, `${M}butter`);
    const crock = makeStuffAtPath(() => new CraftVessel(), '/test/ch-crock');
    (crock as unknown as { interiorBulk: boolean }).interiorBulk = true;
    ContainmentApi.move(crock, room);
    const lump = makeStuff(() => new Casting());
    lump.setMaterial(mat(`${M}butter`));
    lump.setMass(Quantity.of(0.9, 'kg'));
    ContainmentApi.move(lump, crock);
    bottle(`${M}water`, 1);
    const biscuit = (await made('dry-biscuit')) as Provision;
    expect(lump.getMass().rawValue()).toBeCloseTo(0.54, 6);
    expect(biscuit.getMass().rawValue()).toBeCloseTo(0.46, 6);
    // By hand it goes in the pot as it is, and is a pour of butter all the same.
    lump.setMass(Quantity.of(0.36, 'kg'));
    const banked = new Ingredient(lump, mat(`${M}butter`)).banked();
    const water = put(bottle(`${M}water`, 1), 0.1);
    const out = await as(cook, () => CraftingApi.mintFromBuild({ vessel: bowl(), contributions: [banked, water], heats: [], heatedToK: 0 }));
    expect(out.ok && out.recipeId).toBe('dry-biscuit');
  });

  it('⭐ a salted cut takes its salt into the pot with it', async () => {
    const cut = food('cut of beef', `${M}meat`);
    cut.setWaterState({ moisture: 1, solute: 0.5 });
    bottle(`${M}water`, 2);
    bowl();
    const stew = await made('stew');
    const salt = held(stew).makeup!.find((e) => e.materialPath === '/stuff/idea/material/mineral/salt');
    // Thirty grams in the kilo, a fifth of a kilo of it, in six hundred grams of stew.
    expect(salt?.fraction).toBeCloseTo((0.2 * 0.03) / 0.6, 6);
  });

  it('takes as many pieces as come to it, by either route', async () => {
    const fruit = [1, 2, 3].map(() => food('tomato', `${M}tomato`));
    bowl();
    await made('compote');
    expect(fruit.filter((f) => f.isDestroyed())).toHaveLength(2);
    bowl();
    expect(await refusal('compote', {})).toEqual(['insufficient-input', 'tomato']);
    const tip = (n: number): BuildContribution[] => Array.from({ length: n }, () => put(food('tomato', `${M}tomato`)));
    expect((await byHand(tip(1), [])).recipeId).toBe('');
    expect((await byHand(tip(2), [])).recipeId).toBe('compote');
    expect((await byHand(tip(3), [])).recipeId).toBe('');
  });

  it('⭐⭐ and it is found whichever thing goes in first: an extra, the second of a choice, a thing known by its recipe', async () => {
    const [olive, beef, water] = [put(food('olive', `${M}olive`)), put(food('cut of beef', `${M}meat`)), put(bottle(`${M}water`, 2), 0.4)];
    expect((await byHand([olive, beef, water], [{ heatK: 500, after: 3 }])).recipeId).toBe('stew');
    const [suet, egg] = [put(food('lump of suet', `${M}suet`)), put(food('egg', `${M}egg`))];
    expect((await byHand([suet, egg], [{ heatK: 500, after: 2 }])).recipeId).toBe('pudding');
    food('tomato', `${M}tomato`);
    bowl();
    const sauce = put(await made('sauce'), 0.2);
    expect((await byHand([sauce, put(food('egg', `${M}egg`))], [{ heatK: 500, after: 2 }])).recipeId).toBe('sauced-egg');
  });
});

describe('⭐⭐ a dish as an ingredient', () => {
  async function sauce(): Promise<Stuff> {
    food('tomato', `${M}tomato`);
    bowl();
    return made('sauce');
  }

  it('the sauce on the counter goes in, and is what it was made of', async () => {
    const pot = await sauce();
    food('egg', `${M}egg`);
    bowl();
    const dish = await made('sauced-egg');
    expect(shares(held(dish).makeup)).toEqual({ egg: 0.5, tomato: 0.5 });
    expect(litres(pot)).toBeCloseTo(0.2, 9);
  });

  it('⛔ a thing its own maker names is that and no other: two breads are not one another', async () => {
    const loaf = food('loaf', `${M}bread`);
    const { Grade } = await import('../../../../lib/craft/Grade');
    const making = ['flatbread', 'lean-loaf'];
    const madeBy = (): readonly string[] => new Ingredient(loaf, mat(`${M}bread`), null, making).madeBy;
    // Nobody's record: whatever makes that substance.
    expect(madeBy()).toEqual(making);
    loaf.stamp({ maker: '/test/ch-cook', grade: Grade.of('fair'), recipe: 'lean-loaf', craftedAt: 1 });
    expect(madeBy()).toEqual(['lean-loaf']);
    // By hand the same: a lean loaf laid on the platter makes no `flat-platter`, and a flatbread does.
    const egg = (): BuildContribution => put(food('egg', `${M}egg`));
    expect((await byHand([put(loaf), egg()], [])).recipeId).toBe('');
    loaf.stamp({ maker: '/test/ch-cook', grade: Grade.of('fair'), recipe: 'flatbread', craftedAt: 1 });
    expect((await byHand([put(loaf), egg()], [])).recipeId).toBe('flat-platter');
  });

  it('⛔ a supper somebody has begun stays out, though this cook made it', async () => {
    const supper = await sauce();
    held(supper);
    BulkableApi.slotFor(supper, undefined)!.setPayload({ ...held(supper), startedOn: true });
    food('egg', `${M}egg`);
    bowl();
    expect(await refusal('sauced-egg', {})).toEqual(['insufficient-input', 'sauce']);
  });

  it('⛔ nor somebody else’s, until it is in the cook’s own hands', async () => {
    const theirs = await sauce();
    const slot = BulkableApi.slotFor(theirs, undefined)!;
    slot.setPayload({ ...held(theirs), contentsOwner: { kind: 'player', templatePath: '/test/ch-guest' } });
    food('egg', `${M}egg`);
    bowl();
    expect(await refusal('sauced-egg', {})).toEqual(['insufficient-input', 'sauce']);
    slot.setPayload({ ...held(theirs), contentsOwner: undefined, maker: '/test/ch-guest' });
    expect(await refusal('sauced-egg', {})).toEqual(['insufficient-input', 'sauce']);
    ContainmentApi.move(theirs as never, cook as never);
    expect((await make('sauced-egg')).ok).toBe(true);
  });

  it('⭐ a jar of it you bought is yours to cook with, whoever made it, and no longer theirs', async () => {
    const jar = await sauce();
    if (!MixinApi.isChattel(jar)) throw new Error('not chattel');
    const slot = BulkableApi.slotFor(jar, undefined)!;
    slot.setPayload({ ...held(jar), maker: '/test/ch-guest' });
    const title = vi.spyOn(jar, 'stampedOwner');
    food('egg', `${M}egg`);
    bowl();
    title.mockReturnValue({ kind: 'player', templatePath: '/test/ch-cook' });
    expect((await make('sauced-egg')).ok).toBe(true);
    title.mockReturnValue({ kind: 'player', templatePath: '/test/ch-guest' });
    slot.setPayload({ ...held(jar), maker: '/test/ch-cook' });
    food('egg', `${M}egg`);
    bowl();
    expect(await refusal('sauced-egg', {})).toEqual(['insufficient-input', 'sauce']);
    // The house's own bowl: the cook's supper in it is the cook's.
    title.mockReturnValue({ kind: 'organization', templatePath: '/test/house' });
    expect((await make('sauced-egg')).ok).toBe(true);
  });

  it('⭐ topping up a bottle cooks what is new and never what stood in it', async () => {
    const jar = bowl();
    bottle(`${M}oil`, 1);
    const more = async (): Promise<{ browned: number; smoke: number; litres: number }> => {
      food('cut of beef', `${M}meat`);
      expect(await made('gravy')).toBe(jar);
      const { makeup, dissolvedAromatics } = held(jar);
      return {
        browned: makeup!.find((e) => e.materialPath === `${M}meat`)!.changes!.browning!,
        smoke: dissolvedAromatics![0]!.amount,
        litres: litres(jar),
      };
    };
    const once = await more();
    expect(once.browned).toBeGreaterThan(0);
    const thrice = [await more(), await more()][1]!;
    expect(thrice.litres).toBeCloseTo(once.litres * 3, 6);
    expect(thrice.browned).toBeCloseTo(once.browned, 6);
    expect(thrice.smoke).toBeCloseTo(once.smoke, 6);
  });

  it('⛔ a stew is not water, and a finished drink is no base for the next one', async () => {
    food('cut of beef', `${M}meat`);
    bottle(`${M}water`, 0.4);
    bowl();
    const stew = await made('stew');
    const answers = new Ingredient(stew, mat(COOKED), BulkableApi.slotFor(stew, undefined)!);
    expect(answers.tags).toEqual([]);
    food('cut of beef', `${M}meat`);
    bowl();
    expect(await refusal('stew', {})).toEqual(['insufficient-input', 'water']);
  });

  it('a loaf somebody else has bitten is theirs; an untouched one is stock', async () => {
    const dough = food('dough ball', `${M}dough`);
    dough.stamp({ maker: '/test/ch-guest', grade: (await import('../../../../lib/craft/Grade')).Grade.of('fair'), recipe: '', craftedAt: 1 });
    await dough.takeBite(0.05);
    expect(await refusal('pizza', {})).toEqual(['insufficient-input', 'dough']);
    dough.stamp({ maker: '/test/ch-cook', grade: (await import('../../../../lib/craft/Grade')).Grade.of('fair'), recipe: '', craftedAt: 1 });
    expect((await make('pizza')).ok).toBe(true);
  });
});

describe('⭐ the fat a dish is fried in goes back', () => {
  it('nine tenths of it, tasting a little of what was fried', async () => {
    food('egg', `${M}egg`);
    const oil = bottle(`${M}oil`, 2);
    bowl();
    const dish = await made('fry-up');
    expect(litres(oil)).toBeCloseTo(1.9, 9);
    // 0.2 kg of egg and the 0.1 L that stayed.
    expect(shares(held(dish).makeup)).toEqual({ egg: 0.666667, oil: 0.333333 });
    const back = shares(held(oil).makeup);
    expect(back.egg).toBeGreaterThan(0);
    expect(back.egg).toBeLessThan(0.01);
  });

  it('⭐ water is tipped out: nobody drinks what an egg was poached in', async () => {
    food('egg', `${M}egg`);
    const water = bottle(`${M}water`, 2);
    bowl();
    expect(shares(held(await made('poached')).makeup)).toEqual({ egg: 0.666667, water: 0.333333 });
    expect(litres(water)).toBeCloseTo(1, 9);
    expect(held(water).makeup).toBeUndefined();
  });

  it('by hand the same', async () => {
    const oil = bottle(`${M}oil`, 2);
    const { dish, recipeId } = await byHand(
      [put(food('egg', `${M}egg`)), put(oil, 1)],
      [{ heatK: 500, after: 2 }],
    );
    expect(recipeId).toBe('fry-up');
    expect(litres(oil)).toBeCloseTo(1.9, 9);
    expect(shares(held(dish).makeup)).toEqual({ egg: 0.666667, oil: 0.333333 });
    expect(shares(held(oil).makeup).egg).toBeGreaterThan(0);
  });
});

describe('⭐⭐ a dish worked in two stretches', () => {
  const browned = (v: Stuff): number =>
    held(v).makeup!.find((e) => e.materialPath === `${M}meat`)!.changes?.browning ?? 0;

  it('seared and then simmered, the meat is brown and the water never was that hot', async () => {
    food('cut of beef', `${M}meat`);
    bottle(`${M}water`, 2);
    bowl();
    const dish = await made('braise');
    expect(browned(dish)).toBeGreaterThan(0.5);
    expect(held(dish).makeup!.find((e) => e.materialPath === `${M}water`)!.changes).toBeUndefined();
    expect(held(dish).cookedAtK).toBe(450);
  });

  it('by hand: heat it dry, add the water, heat it again', async () => {
    const beef = put(food('cut of beef', `${M}meat`));
    const water = put(bottle(`${M}water`, 2), 0.4);
    const right = await byHand([beef, water], [{ heatK: 500, after: 1 }, { heatK: 500, after: 2 }]);
    expect(right.recipeId).toBe('braise');
    food('cut of beef', `${M}meat`);
    bowl();
    expect(record(right.dish)).toEqual(record(await made('braise')));
  });

  it('⛔ with the water in from the start there was no sear, and it is a stew', async () => {
    const pot = (): BuildContribution[] => [put(food('cut of beef', `${M}meat`)), put(bottle(`${M}water`, 2), 0.4)];
    const wet = await byHand(pot(), [{ heatK: 500, after: 2 }, { heatK: 500, after: 2 }]);
    expect(wet.recipeId).toBe('stew');
    expect(browned(wet.dish)).toBe(0);
    // And one heat is not two.
    expect((await byHand(pot(), [{ heatK: 500, after: 2 }])).recipeId).toBe('stew');
  });

  it('a fire too low for the sear declines the whole dish', async () => {
    food('cut of beef', `${M}meat`);
    bottle(`${M}water`, 2);
    bowl();
    cook.fireK = 400;
    expect(await refusal('braise', {})).toEqual(['insufficient-heat', '450']);
  });
});

describe('⭐ a cut whole is as many as its portions (D31)', () => {
  function wheel(kg = 4, cut = true): PortionedFood {
    const w = makeStuff(() => new PortionedFood());
    w.setShortDescription('wheel of cheese');
    w.setMaterial(mat(`${M}cheese`));
    w.setMass(Quantity.of(kg, 'kg'));
    w.setPortions(8);
    w.setPortionNoun('wedge');
    if (cut) w.setDivision('neat');
    ContainmentApi.move(w, room);
    return w;
  }

  it('⭐⭐ *one cheese* is a wedge off a cut wheel, and the dish weighs a wedge', async () => {
    const w = wheel();
    bowl();
    const dish = await made('toasted-cheese');
    expect(w.getPortionsLeft()).toBe(7);
    expect(w.getMass().rawValue()).toBeCloseTo(3.5, 9);
    expect(w.getImparted().startedOn).toBeUndefined();
    expect(held(dish).makeup).toEqual([expect.objectContaining({ materialPath: `${M}cheese`, fraction: 1 })]);
  });

  it('three are three wedges of one wheel, and two off the last two leave no wheel', async () => {
    const w = wheel();
    bowl();
    await made('cheese-board');
    expect(w.getPortionsLeft()).toBe(5);
    await w.takePortion(2);
    bowl();
    await made('cheese-board');
    expect(w.isDestroyed()).toBe(true);
  });

  it('a wheel nobody has cut is one cheese, all of it, as it was', async () => {
    const w = wheel(4, false);
    bowl();
    await made('toasted-cheese');
    expect(w.isDestroyed()).toBe(true);
  });

  it('⭐ a loaf somebody has eaten from is still not reached for', async () => {
    const w = wheel();
    w.setMaker('/test/ch-guest');
    await w.takeBite(w.portionKg());
    bowl();
    const out = await make('toasted-cheese');
    expect(out.ok).toBe(false);
    expect(w.getPortionsLeft()).toBe(7);
  });

  it('⭐ a cure is worked on the whole of it, and it stays cut as it was', async () => {
    const w = wheel();
    await w.takePortion(3);
    const salted = (await made('salted-wheel')) as PortionedFood;
    expect(w.isDestroyed()).toBe(true);
    expect(salted.getMass().rawValue()).toBeCloseTo(2.5, 9);
    expect([salted.getPortionsLeft(), salted.getPortionNoun(), salted.getDivision()]).toEqual([5, 'wedge', 'neat']);
  });

  it('⭐ a recipe says how many it comes to, and a food that does not divide is told so', async () => {
    food('dough ball', `${M}dough`);
    const p = (await made('party-pizza')) as PortionedFood;
    expect([p.getPortions(), p.getPortionsLeft(), p.getPortionNoun(), p.isCut()]).toEqual([6, 6, 'square', false]);
    food('dough ball', `${M}dough`);
    await expect(make('badly-written')).rejects.toThrow(/not a food that divides/);
  });
});

describe('⭐⭐ a count means that many (R26)', () => {
  const COOK_VIEW = 'trade-cooking/content/trade/cooking/cmd/crafting/cook.yaml';
  /** What the shipped view binds of the line, cooked. */
  const type = async (line: string): Promise<CraftOutcome> => {
    const got = await typed(line, COOK_VIEW, cook, room);
    if (!got.ok) throw new Error(got.why);
    return make('pizza', { chosen: namesListed((got.model as { ingredient: MqlManyResult[] }).ingredient) });
  };
  const several = (word: string, n: number): Provision[] => Array.from({ length: n }, () => {
    const x = food(word, `${M}${word}`);
    x.setKeywords([word, `${word}s`]);
    return x;
  });
  const left = (xs: Provision[]): number => xs.filter((x) => !x.isDestroyed()).length;

  it('three olives are three, one topping, and one name', async () => {
    food('dough ball', `${M}dough`);
    const olives = several('olive', 5);
    const out = await type('cook pizza with 3 olives');
    if (!out.ok) throw new Error(JSON.stringify(out));
    expect(out.output.getPresentation()).toBe('a red pizza with olives');
    expect(left(olives)).toBe(2);
    // …and what is on it weighs what three of them did, beside one ball of dough.
    expect(shares((out.output as Provision).getMakeup()).olive).toBeCloseTo(0.75, 6);
  });

  it('more than are in reach is refused, and nothing is spent', async () => {
    const dough = food('dough ball', `${M}dough`);
    const olives = several('olive', 2);
    expect(await type('cook pizza with 3 olives')).toMatchObject({ ok: false, reason: 'insufficient-input' });
    expect([dough.isDestroyed(), left(olives)]).toEqual([false, 2]);
  });

  it('with 2 mushrooms and 3 olives; and a number of what is poured is refused', async () => {
    food('dough ball', `${M}dough`);
    const [olives, mushrooms] = [several('olive', 4), several('mushroom', 4)];
    const out = await type('cook pizza with 2 mushrooms and 3 olives');
    if (!out.ok) throw new Error(JSON.stringify(out));
    expect([left(olives), left(mushrooms)]).toEqual([1, 2]);
    const wine = bottle(`${M}wine`, 1);
    expect(await make('stew', { chosen: [{ word: 'wine', stuff: [wine], asked: { kind: 'count', n: 3 } }] }))
      .toMatchObject({ ok: false, reason: 'not-taken', facts: { what: '3 wine' } });
  });
});

describe('⭐⭐ which fire, and which pan: the cook says (R24)', () => {
  function fire(name: string, atK: number, lit = true): Firebox {
    const f = makeStuff(() => new Firebox());
    f.setShortDescription(name);
    vi.spyOn(f, 'isLit').mockReturnValue(lit);
    vi.spyOn(f, 'fuelRemaining').mockReturnValue(1);
    vi.spyOn(f, 'getHeldTemperatureK').mockReturnValue(atK);
    ContainmentApi.move(f as never, room as never);
    return f;
  }
  function pan(name: string, ...caps: string[]): Tool {
    const t = makeStuff(() => new Tool());
    t.setShortDescription(name);
    t.setCapabilities(caps);
    ContainmentApi.move(t as never, room as never);
    return t;
  }
  const egg = (): Provision => food('egg', `${M}egg`);
  const marks = (t: Tool): unknown => vi.mocked(t.afterUse).mock.calls.length;
  let first: Tool;
  let second: Tool;
  let turner: Tool;
  beforeEach(() => {
    cook.fireK = 480;
    first = pan('iron skillet', 'frying');
    second = pan('copper skillet', 'frying');
    turner = pan('turner', 'turning');
    for (const t of [first, second, turner]) vi.spyOn(t, 'afterUse');
  });

  it('⭐ the pan they name, and the rest found as ever', async () => {
    egg();
    await made('fried-egg', { kit: [{ word: 'copper', stuff: [second] }] });
    expect([first, second, turner].map(marks)).toEqual([0, 1, 1]);
  });

  it('⛔ a pan that will do for none of it, or is not there, is refused, and the egg is still an egg', async () => {
    const e = egg();
    const ladle = pan('ladle', 'ladling');
    expect(await make('fried-egg', { kit: [{ word: 'ladle', stuff: [ladle] }] })).toEqual({
      ok: false, reason: 'not-taken', facts: { dish: 'a fried egg', does: "doesn't", what: 'a ladle' },
    });
    expect(await make('fried-egg', { kit: [{ word: 'griddle', stuff: [] }] })).toMatchObject({
      reason: 'none-in-reach', facts: { what: 'griddle', are: 'is' },
    });
    expect(e.isDestroyed()).toBe(false);
    expect([first, second, turner].map(marks)).toEqual([0, 0, 0]);
  });

  it('⭐ the fire they name is the fire: too cold or out is refused, though a better one burns beside it', async () => {
    const e = egg();
    fire('range', 480);
    expect(await make('fried-egg', { fire: fire('embers', 340) })).toMatchObject({ ok: false, reason: 'insufficient-heat' });
    expect(await make('fried-egg', { fire: fire('cold hearth', 480, false) })).toMatchObject({ ok: false, reason: 'insufficient-heat' });
    expect(e.isDestroyed()).toBe(false);
    expect((await make('fried-egg')).ok).toBe(true);
  });

  it('…and too hot scorches it, where the default would have found the gentler one', async () => {
    fire('range', 480);
    const forge = fire('forge', 1200);
    const scorch = (s: Stuff): number => (s as Provision).getScorchSeconds();
    egg();
    const kind = scorch(await made('fried-egg'));
    egg();
    const scorched = scorch(await made('fried-egg', { fire: forge }));
    expect(kind).toBe(0);
    expect(scorched).toBeGreaterThan(0);
  });

  it('a dish that wants no fire takes none', async () => {
    food('cheese', `${M}cheese`); food('cheese', `${M}cheese`); food('cheese', `${M}cheese`);
    expect(await make('cheese-board', { fire: fire('range', 480) })).toMatchObject({ ok: false, reason: 'not-taken' });
  });
});
