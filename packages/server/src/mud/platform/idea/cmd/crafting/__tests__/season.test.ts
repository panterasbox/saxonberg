/**
 * ⭐ `season` (food-and-drink D32): the approved lines word for word, and what
 * a pinch does to a pool, a pot being filled, a whole and a slice. By weight,
 * both ways; the dish stays its cook's; a poison in the salt is the salt's
 * maker's.
 */
import '../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import SeasonController from '../SeasonController';
import RecipeCatalogue from '../../../catalogue/RecipeCatalogue';
import PortionedFood from '../../../../thing/PortionedFood';
import Provision from '../../../../thing/Provision';
import Receptacle from '../../../../thing/Receptacle';
import UnboundedReceptacle from '../../../../thing/UnboundedReceptacle';
import { ManualBuildMixin } from '../../../../../lib/craft/ManualBuild';
import Thing from '../../../../thing/Thing';
import SolidFood from '../../../material/SolidFood';
import LiquidFood from '../../../material/LiquidFood';
import EdibleSalt from '../../../material/EdibleSalt';
import type Material from '../../../../../lib/material/Material';
import type { CompositionEntry } from '../../../../../lib/material/Material';
import type { BulkPayload } from '../../../../../lib/bulk/Bulkable';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import Location from '../../../../../lib/place/Location';
import { BlendLabel } from '../../../../../lib/metabolism/BlendLabel';
import { PinchMeasure } from '../../../../../lib/material/PinchMeasure';
import { Recipe } from '../../../../../lib/craft/Recipe';
import { Quantity } from '../../../../../lib/quantity';
import { BulkableApi } from '../../../../../api/bulk';
import { ContainmentApi } from '../../../../../api/containment';
import { CommandApi, type CommandContext } from '../../../../../api/command';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';
import { StuffApi } from '../../../../../api/stuff';
import { TestHarnessApi } from '../../../../../api/test-harness';
import { WorldClockApi } from '../../../../../api/worldclock';
import '../../../registry/WorldClockRegistry';
import { PersistenceManager } from '../../../../../../backend/PersistenceManager';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import { makeStuff, makeStuffAtPath } from '../../../../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { installShapes } from '../../../../../lib/spatial/__tests__/size-fixture';
import { makeBody, type Body } from '../../../../../lib/slot/__tests__/carrying-fixture';
import { ref } from './branch-fixtures';
import { typed } from '../../../../../lib/command/__tests__/typed-line';

class CookPot extends ManualBuildMixin(Receptacle) {}

const M = '/stuff/idea/material/food/se-';
const COOKED = '/platform/idea/material/cooked';
const COOK = '/platform/agent/Avatar/the-cook';
const SALTER = '/platform/agent/Avatar/the-salter';

let room: Location;
let me: Body;
let self: string[];
let peers: string[];

function material<T extends Material>(path: string, make: () => T, name: string, density = 1000): T {
  return makeStuffAtPath(() => {
    const m = make();
    m.setName(name);
    m.setDensity(Quantity.of(density, 'kg/m³'));
    return m;
  }, path) as unknown as T;
}
const mat = (path: string): Material => StuffApi.findByTemplatePath<Material>(path)!;
const slotOf = (v: Stuff) => BulkableApi.slotFor(v, undefined)!;

function fill<T extends Receptacle | UnboundedReceptacle | CookPot>(v: T, name: string, path: string, litres: number, payload?: BulkPayload): T {
  v.setShortDescription(name);
  (v as unknown as { interiorBulk: boolean }).interiorBulk = true;
  v.setInteriorCapacity(Quantity.of(5, 'L'));
  if (path) {
    slotOf(v).setMaterial(mat(path));
    slotOf(v).setAmount(Quantity.of(litres, 'L'));
    if (payload) slotOf(v).setPayload(payload);
  }
  ContainmentApi.move(v as never, room);
  return v;
}
const holder = (name: string, path: string, litres: number, payload?: BulkPayload): Receptacle =>
  fill(makeStuff(() => new Receptacle()), name, path, litres, payload);
const stew = (over: BulkPayload = {}): Receptacle =>
  holder('bowl', COOKED, 0.4, {
    makeup: [{ materialPath: `${M}beef`, fraction: 0.5 }, { materialPath: `${M}water`, fraction: 0.5 }],
    keywords: ['stew', 'hearty-stew'], recipeId: 'stew', maker: COOK, grade: 'fine', ...over,
  });
function piece<T extends Provision>(v: T, name: string, path: string, kg: number): T {
  v.setShortDescription(name);
  v.setKeywords([name.split(' ').at(-1)!]);
  v.setMaterial(mat(path));
  v.setMass(Quantity.of(kg, 'kg'));
  ContainmentApi.move(v as never, room);
  return v;
}

function context(): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: me as never, location: room as never, commandText: 'season', executionId: 't', commandId: 't', verb: 'season',
    command: CommandDefinition.fromYaml('verbs: [season]\ncontroller: x\ndescription: d\n', '<test>'),
  });
}
/** `season <food> with <word>`, where `these` are what answers to the word. */
async function season(food: Stuff, word = '', ...these: Stuff[]): Promise<CommandContext> {
  const c = context();
  const seasoning = word ? { stuff: these, raw: word, names: [{ word, stuff: these }] } : undefined;
  await TestHarnessApi.actAs(me, () =>
    makeStuff(() => new SeasonController()).execute({ food: ref(food, 'it'), seasoning } as never, c));
  return c;
}
const refusal = (c: CommandContext): unknown => {
  const n = c.getNotes().find((x) => x.kind === 'refused') as { reason: string; facts?: unknown } | undefined;
  return n && [n.reason, n.facts];
};
const kgOf = (v: Stuff): number => slotOf(v).getAmount().rawValue() * (slotOf(v).getMaterial()!.getDensity().rawValue() / 1000);
const share = (makeup: readonly CompositionEntry[] | undefined, leaf: string): number =>
  makeup?.find((e) => e.materialPath === M + leaf)?.fraction ?? 0;
const salty = (payload: BulkPayload | null, m: Material | null): number =>
  new BlendLabel(payload, m).notes().reduce(
    (sum, n) => sum + n.fraction * (n.tastes.find((t) => t.type === 'salty')?.amount ?? 0), 0);

beforeEach(async () => {
  installV1QuantityMarshallers();
  installShapes();
  WorldClockApi._resetForTesting();
  WorldClockApi._setNowProviderForTesting(() => 1000);
  vi.spyOn(PersistenceManager.get(), 'isConnected').mockReturnValue(true);
  vi.spyOn(PersistenceManager.get(), 'find').mockImplementation(async (col: string, query: Record<string, unknown>) =>
    (col === 'documents' && query.kind === 'recipe'
      ? [
          ['stew', 'Stew', {}],
          ['tomato-sauce', 'Tomato Sauce', { pinch: { word: 'spoonful', grams: 20 } }],
        ].map(([id, name, more]) => ({
          path: `/test/recipes/${String(id)}`, owner: '/test', kind: 'recipe',
          data: { name, keywords: [id], inputSlots: [{ slot: 'x', category: 'x', kind: 'item', minGrade: 'poor' }], outputTemplate: '/test/bowl', outputApplication: 'edible', outputPortionL: 0.4, ...(more as object) },
        }))
      : []) as never);
  material(`${M}beef`, () => new SolidFood(), 'beef');
  material(`${M}bread`, () => new SolidFood(), 'bread', 600);
  material(`${M}water`, () => new LiquidFood(), 'water');
  material(COOKED, () => new SolidFood(), 'cooked fare');
  const salt = material(`${M}salt`, () => new EdibleSalt(), 'salt', 2160);
  salt.setPinch({ word: 'pinch', grams: 2 });
  salt.setTastes([{ type: 'salty', amount: 1000 }]);
  material(`${M}vinegar`, () => new LiquidFood(), 'wine vinegar', 1010).setPinch({ word: 'splash', grams: 5 });
  await makeStuffAtPath(() => new RecipeCatalogue(), '/platform/idea/catalogue/RecipeCatalogue').warm();
  room = makeStuff(() => new Location());
  ({ me } = makeBody());
  ContainmentApi.move(me, room);
  self = [];
  peers = [];
  const chain = {
    topic: () => chain,
    toSelf: (m: Mml) => (self.push(Mml.flatten(String(m))), chain),
    toPeers: (m: Mml) => (peers.push(Mml.flatten(String(m))), chain),
    send: () => undefined,
  };
  vi.spyOn(MessageApi, 'scene').mockReturnValue(chain as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
  StuffApi.clearAll();
});

describe('⭐⭐ a pinch into a dish', () => {
  it('the approved lines, and the sack loses exactly what the stew gains', async () => {
    const bowl = stew();
    const sack = holder('sack of salt', `${M}salt`, 1);
    const [bowlKg, sackKg] = [kgOf(bowl), kgOf(sack)];
    await season(bowl, 'salt', sack);
    expect(self).toEqual(['You add a pinch of salt to the stew.']);
    expect(peers[0]).toMatch(/ adds salt to the stew\.$/);
    expect(sackKg - kgOf(sack)).toBeCloseTo(0.002, 9);
    expect(kgOf(bowl) - bowlKg).toBeCloseTo(0.002, 9);
    const makeup = slotOf(bowl).getPayload()!.makeup!;
    expect(share(makeup, 'salt') * kgOf(bowl)).toBeCloseTo(0.002, 9);
    expect(share(makeup, 'beef') * kgOf(bowl)).toBeCloseTo(0.2, 9);
  });

  it('⭐ again and again is saltier each time; the cook, the grade and the name stand', async () => {
    const bowl = stew();
    const sack = holder('sack of salt', `${M}salt`, 1);
    const at: number[] = [];
    for (let i = 0; i < 4; i++) {
      await season(bowl, 'salt', sack);
      at.push(salty(slotOf(bowl).getPayload(), mat(COOKED)));
    }
    expect(at[0]).toBeCloseTo(4.98, 1);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(at[3]! / at[0]!).toBeCloseTo(3.95, 1);
    expect(slotOf(bowl).getPayload()).toMatchObject({ maker: COOK, grade: 'fine', recipeId: 'stew' });
  });

  it('⭐ what nobody has a recipe for goes by its bowl, and matter by its own name', async () => {
    const sack = holder('sack of salt', `${M}salt`, 1);
    await season(holder('bowl', COOKED, 0.4, { makeup: [{ materialPath: `${M}beef`, fraction: 1 }] }), 'salt', sack);
    await season(holder('jug', `${M}water`, 1), 'salt', sack);
    expect(self).toEqual(['You add a pinch of salt to the bowl.', 'You add a pinch of salt to the water.']);
  });

  it('a drink with ice in it keeps the water nobody recorded out of its record', async () => {
    const glass = stew({ makeup: [{ materialPath: `${M}water`, fraction: 0.8 }] });
    await season(glass, 'salt', holder('sack of salt', `${M}salt`, 1));
    const { makeup } = slotOf(glass).getPayload()!;
    expect(makeup!.map((e) => e.materialPath).sort()).toEqual([`${M}salt`, `${M}water`]);
    expect(share(makeup, 'water') * kgOf(glass)).toBeCloseTo(0.32, 9);
  });

  it('⭐ a plain food whose row says how much a hand takes of it seasons like any other', async () => {
    material(`${M}berry`, () => new SolidFood(), 'berry').setPinch({ word: 'spoonful', grams: 15 });
    const bowl = stew();
    await season(bowl, 'berry', piece(makeStuff(() => new Provision()), 'dried berry', `${M}berry`, 0.1));
    expect(self).toEqual(['You add a spoonful of berry to the stew.']);
    expect(share(slotOf(bowl).getPayload()!.makeup, 'berry') * kgOf(bowl)).toBeCloseTo(0.015, 9);
  });

  it('the last of the sack goes in, and then there is none', async () => {
    const bowl = stew();
    const sack = holder('sack of salt', `${M}salt`, 0.0005);
    const left = kgOf(sack);
    await season(bowl, 'salt', sack);
    expect(share(slotOf(bowl).getPayload()!.makeup, 'salt') * kgOf(bowl)).toBeCloseTo(left, 9);
    expect(refusal(await season(bowl, 'salt', sack))).toEqual(['seasoning-not-in-reach', { what: 'salt' }]);
  });

  it('⭐ a sauce has no substance of its own, so its recipe says the spoonful', async () => {
    const sauce = holder('jar', COOKED, 0.3, { recipeId: 'tomato-sauce', keywords: ['sauce'], makeup: [{ materialPath: `${M}water`, fraction: 1 }] });
    await season(stew(), 'sauce', sauce);
    expect(self).toEqual(['You add a spoonful of tomato sauce to the stew.']);
    // A stew is nobody's seasoning.
    expect(refusal(await season(sauce, 'stew', stew()))).toEqual(['not-a-seasoning', { what: 'a bowl' }]);
  });

  it('⭐ two sacks both answering to the word are both simply salt, and a lantern is not', async () => {
    const lantern = makeStuff(() => new Thing());
    ContainmentApi.move(lantern as never, room);
    await season(stew(), 'salt', lantern, holder('sack of salt', `${M}salt`, 1), holder('box of salt', `${M}salt`, 1));
    expect(self).toHaveLength(1);
  });
});

describe('⭐ a piece, whole and cut', () => {
  it('a loaf: every slice gets its share, and it weighs the pinch more', async () => {
    const loaf = piece(makeStuff(() => new PortionedFood()), 'white loaf', `${M}bread`, 0.8);
    loaf.setPortions(8);
    loaf.setPortionNoun('slice');
    loaf.setDivision('neat');
    await season(loaf, 'vinegar', holder('bottle', `${M}vinegar`, 0.5));
    expect(self).toEqual(['You add a splash of wine vinegar to the loaf.']);
    expect(loaf.getMass().rawValue()).toBeCloseTo(0.805, 9);
    expect(loaf.portionKg()).toBeCloseTo(0.805 / 8, 9);
    expect(share(loaf.getMakeup(), 'vinegar') * 0.805).toBeCloseTo(0.005, 9);
  });

  it('a crust of salt is a seasoning too, and wears away', async () => {
    const egg = piece(makeStuff(() => new Provision()), 'egg', `${M}beef`, 0.05);
    const crust = piece(makeStuff(() => new Provision()), 'crust of salt', `${M}salt`, 0.003);
    await season(egg, 'salt', crust);
    expect(self).toEqual(['You add a pinch of salt to the egg.']);
    expect(crust.getMass().rawValue()).toBeCloseTo(0.001, 9);
    await season(egg, 'salt', crust);
    expect(crust.isDestroyed()).toBe(true);
    expect(egg.getMass().rawValue()).toBeCloseTo(0.053, 9);
    expect(salty(egg.ingestPayload(), egg.getMaterial())).toBeCloseTo(3 / 0.053, 3);
  });
});

describe('⭐⭐ a pot still being filled', () => {
  it('goes into what is there: no ingredient of its own, so the pot still matches its recipe', async () => {
    const pot = fill(makeStuff(() => new CookPot()), 'cook pot', '', 0);
    pot.addContribution({ measureL: 0.5, gradeBand: 'fair', tags: ['water'], materialPath: `${M}water` });
    pot.addContribution({ measureL: 0, gradeBand: 'fair', kind: 'item', count: 1, massKg: 0.3, tags: ['meat'], materialPath: `${M}beef` });
    await season(pot, 'salt', holder('sack of salt', `${M}salt`, 1));
    expect(self).toEqual(['You add a pinch of salt to the cook pot.']);
    const [water, beef] = pot.getContributions();
    expect(pot.getContributions()).toHaveLength(2);
    expect(water!.measureL).toBeCloseTo(0.502, 9);
    expect(share(water!.makeup, 'salt') * 0.502).toBeCloseTo(0.002, 9);
    expect(beef!.massKg).toBe(0.3);
  });
});

describe('⭐⭐ a poison in the salt is not the cook\'s', () => {
  it('a pool and a piece both sign each dose by whoever made what it came in', async () => {
    const bad: BulkPayload = { maker: SALTER, dissolvedToxins: [{ type: 'arsenic', amount: 5000 }] };
    const bowl = stew({ dissolvedToxins: [{ type: 'methanol', amount: 10 }] });
    const sack = holder('sack of salt', `${M}salt`, 1, bad);
    await season(bowl, 'salt', sack);
    const doses = slotOf(bowl).getPayload()!.dissolvedToxins!;
    expect(Object.fromEntries(doses.map((t) => [t.type, t.maker]))).toEqual({ arsenic: SALTER, methanol: COOK });
    // What the pinch held is what the bowl holds.
    const inBowl = doses.find((t) => t.type === 'arsenic')!.amount * slotOf(bowl).getAmount().rawValue();
    expect(inBowl).toBeCloseTo(5000 * (0.002 / 2.16), 9);

    const loaf = piece(makeStuff(() => new Provision()), 'loaf', `${M}bread`, 0.5);
    await season(loaf, 'salt', sack);
    expect(loaf.ingestPayload()!.dissolvedToxins).toEqual([expect.objectContaining({ type: 'arsenic', maker: SALTER })]);
  });

  it('⭐ clean salt signs nothing, and thins what was there', async () => {
    const bowl = stew({ dissolvedToxins: [{ type: 'methanol', amount: 10 }] });
    await season(bowl, 'salt', holder('sack of salt', `${M}salt`, 1));
    const [dose] = slotOf(bowl).getPayload()!.dissolvedToxins!;
    expect(dose!.maker).toBeUndefined();
    expect(dose!.amount).toBeLessThan(10);
  });
});

describe('⭐ every refusal, and nothing is spent on one', () => {
  it('no `with`; none in reach; no seasoning; no food', async () => {
    const bowl = stew();
    const thing = (name: string): Stuff => {
      const t = makeStuff(() => new Thing());
      t.setShortDescription(name);
      ContainmentApi.move(t as never, room);
      return t;
    };
    const sack = holder('sack of salt', `${M}salt`, 1);
    expect(refusal(await season(bowl))).toEqual(['no-seasoning-named', {}]);
    expect(refusal(await season(bowl, 'salt'))).toEqual(['seasoning-not-in-reach', { what: 'salt' }]);
    expect(refusal(await season(bowl, 'lantern', thing('lantern')))).toEqual(['not-a-seasoning', { what: 'a lantern' }]);
    expect(refusal(await season(thing('stool'), 'salt', sack))).toEqual(['cannot-be-seasoned', { what: 'a stool' }]);
    expect(refusal(await season(holder('bowl', '', 0), 'salt', sack))).toEqual(['cannot-be-seasoned', { what: 'a bowl' }]);
    // The food is not its own seasoning, a well is no dish, and nor is a person.
    expect(refusal(await season(sack, 'salt', sack))).toEqual(['seasoning-not-in-reach', { what: 'salt' }]);
    const well = fill(makeStuff(() => new UnboundedReceptacle()), 'well', `${M}water`, 1);
    expect(refusal(await season(well, 'salt', sack))).toEqual(['cannot-be-seasoned', { what: 'a well' }]);
    expect(refusal(await season(me, 'salt', sack))?.toString()).toMatch(/^cannot-be-seasoned/);
    expect(slotOf(sack).getAmount().rawValue()).toBe(1);
    expect(self).toEqual([]);
  });

  it('a row that says a fourth measure, or nothing of one, does not load', () => {
    expect(() => new PinchMeasure({ word: 'dollop', grams: 3 })).toThrow(/pinch \| spoonful \| splash/);
    expect(() => new PinchMeasure({ word: 'pinch', grams: 0 })).toThrow(/grams/);
    expect(() => Recipe.fromData({ inputSlots: [{ slot: 'x', category: 'x' }], outputTemplate: '/x', pinch: { word: 'dollop', grams: 1 } }, '/t/sauce'))
      .toThrow(/pinch/);
  });
});

describe('⭐⭐ how much, and of what: the player says (R24)', () => {
  const VIEW = 'platform/content/platform/cmd/crafting/season.yaml';
  let bowl: Receptacle;
  let salt: Receptacle;
  let vinegar: Receptacle;
  beforeEach(() => {
    bowl = stew();
    bowl.setKeywords(['bowl', 'stew']);
    salt = holder('sack of salt', `${M}salt`, 1);
    salt.setKeywords(['salt', 'sack']);
    vinegar = holder('bottle of vinegar', `${M}vinegar`, 1);
    vinegar.setKeywords(['vinegar', 'bottle']);
  });
  /** The line typed, bound by the shipped view and done. */
  async function say(line: string): Promise<unknown> {
    self = [];
    const got = await typed(line, VIEW, me as unknown as Stuff, room);
    if (!got.ok) throw new Error(`"${line}": ${got.why}`);
    await TestHarnessApi.actAs(me, () => makeStuff(() => new SeasonController()).execute(got.model as never, got.ctx));
    return refusal(got.ctx) ?? self[0];
  }
  const grams = async (from: Receptacle, line: string): Promise<[unknown, number]> => {
    const had = kgOf(from);
    const said = await say(line);
    return [said, Math.round((had - kgOf(from)) * 1e6) / 1e3];
  };

  it.each([
    ['season stew with salt', 'You add a pinch of salt to the stew.', 2],
    ['season stew with 3 pinches of salt', 'You add three pinches of salt to the stew.', 6],
    ['season stew with a pinch of salt', 'You add a pinch of salt to the stew.', 2],
    // Another hand's measure is still three of its own.
    ['season stew with 3 splashes of salt', 'You add three pinches of salt to the stew.', 6],
    ['season stew with 2 salt', 'You add two pinches of salt to the stew.', 4],
    ['season stew with salt --amount 5g', 'You add 5 g of salt to the stew.', 5],
    ['season stew with 5 g of salt', 'You add 5 g of salt to the stew.', 5],
    ['season stew with salt --amount 10ml', 'You add 10 mL of salt to the stew.', 21.6],
  ])('%s', async (line, words, g) => {
    expect(await grams(salt, line)).toEqual([words, g]);
  });

  it('several at once, each by its own count; --amount is for those with none', async () => {
    expect(await say('season stew with salt and vinegar')).toBe('You add a pinch of salt and a splash of wine vinegar to the stew.');
    expect(await say('season stew with 2 pinches of salt, a splash of vinegar')).toBe(
      'You add two pinches of salt and a splash of wine vinegar to the stew.',
    );
    expect(await say('season stew with 2 pinches of salt and vinegar --amount 10g')).toBe(
      'You add two pinches of salt and 10 g of wine vinegar to the stew.',
    );
    expect(peers.at(-1)).toMatch(/ adds salt and wine vinegar to the stew\.$/);
  });

  it('⭐ all or nothing: one that is not to be had, and none goes in', async () => {
    const had = [kgOf(salt), kgOf(vinegar), kgOf(bowl)];
    expect(await say('season stew with salt and florb')).toEqual(['seasoning-not-in-reach', { what: 'florb' }]);
    expect(await say('season stew with vinegar, 3 pinches of florb')).toEqual(['seasoning-not-in-reach', { what: 'florb' }]);
    expect(await say('season stew with salt --amount florb')).toEqual(['not-a-measure', { what: 'florb' }]);
    expect([kgOf(salt), kgOf(vinegar), kgOf(bowl)]).toEqual(had);
  });

  it('the last of a sack is as much as there was, and says so', async () => {
    slotOf(salt).setAmount(Quantity.of(0.003 / 2.16, 'L'));
    expect(await say('season stew with 5 pinches of salt')).toBe('You add two pinches of salt to the stew.');
    slotOf(salt).setMaterial(mat(`${M}salt`));
    slotOf(salt).setAmount(Quantity.of(0.003 / 2.16, 'L'));
    expect(await say('season stew with salt --amount 50g')).toBe('You add 3 g of salt to the stew.');
  });

  it('names are found as anywhere: an ordinal, an id, a chain', async () => {
    const second = holder('sack of salt', `${M}salt`, 1);
    second.setKeywords(['salt', 'sack']);
    expect((await grams(second, 'season stew with second salt'))[1]).toBe(2);
    expect((await grams(second, `season #${bowl.stuffId} with #${second.stuffId}`))[1]).toBe(2);
    ContainmentApi.move(second as never, me);
    expect((await grams(second, 'season stew with me:i:salt'))[1]).toBe(2);
  });
});
