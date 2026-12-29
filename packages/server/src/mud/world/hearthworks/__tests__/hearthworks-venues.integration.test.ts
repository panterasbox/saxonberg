/**
 * The Hearthworks venues — smithy + cookhouse standup over the REAL
 * authored rows: the recipe roster is loaded from the three trade packs'
 * `content/recipes/*.yaml`
 * and the food/metal materials from the base-library pack files, so a
 * drifted seed fails here. Asserts the venue surfaces (menus afford the
 * right verb sets, `CommerceMenu.resolveIn` finds any venue subclass),
 * the served path (`order belt-knife` at a lit+bellowsed forge, the
 * knife's material derived from the chosen ingot; the cold forge's
 * diegetic decline), the cookhouse (`order` a stew; the pantry chest
 * feeds the craft open and refuses closed), and the meal's honest macros
 * (metabolism ingest + the NutritionLabel).
 */

import "../../../../test-bootstrap";
import { spySaveMany } from '../../../lib/persistence/__tests__/pm-fake';
import { chargeHot } from '../../../lib/fire/__tests__/burner-fuel';
import type { Burner } from '../../../lib/fire/Burner';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { rememberDisciplines } from '../../../lib/advancement/__tests__/discipline-fixtures';
import { readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { CraftingApi } from '../../../api/crafting';
import { StuffApi } from '../../../api/stuff';
import { ContainmentApi } from '../../../api/containment';
import { ExecutionContextApi } from '../../../api/execution-context';
import { WorldClockApi } from '../../../api/worldclock';
import { MixinApi } from '../../../api/mixin';
import { BulkableApi } from '../../../api/bulk';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { Quantity } from '../../../lib/quantity';
import Food from '../../../platform/idea/material/Food';
import SolidFood from '../../../platform/idea/material/SolidFood';
import LiquidFood from '../../../platform/idea/material/LiquidFood';
import Flesh from '../../../platform/idea/material/Flesh';
import Water from '../../../platform/idea/material/Water';
import ElementalMetal from '../../../platform/idea/material/ElementalMetal';
import StructuralTissue from '../../../platform/idea/material/StructuralTissue';
import type Material from '../../../lib/material/Material';
import Good from '../../../lib/stuff/Good';
import { DetailedMixin } from '../../../lib/description/Detailed';
import { DurableMixin } from '../../../lib/material/Durable';
import { ToolMixin } from '../../../lib/craft/Tool';
import { ManualBuildMixin } from '../../../lib/craft/ManualBuild';
import { CraftedMixin } from '../../../lib/craft/Crafted';
import Ingot from '../../../platform/thing/Ingot';
import Firebox from '../../../platform/thing/Firebox';
import Oven from '../../../platform/thing/Oven';
import Chest from '../../../platform/thing/Chest';
import WaterFixture from '../../../platform/thing/WaterFixture';
import Dish from '../../../platform/thing/Dish';
import Weapon from '../../../platform/thing/equipment/Weapon';
import Tool from '../../../platform/thing/Tool';
import CommerceMenu from '../../../lib/commerce/Menu';
import Menu from '../../../platform/thing/Menu';
import RecipeCatalogue from '../../../platform/idea/catalogue/RecipeCatalogue';
import { Reserve } from '../../../lib/reserve/Reserved';
import { Creature } from '../../../lib/creature/Creature';
import { Idea } from '../../../lib/stuff/Idea';
import { ContainerMixin } from '../../../lib/spatial/Container';
import { ThermalMixin } from '../../../lib/thermal/Thermal';
import { ContainableMixin } from '../../../lib/spatial/Containable';
import { NamedMixin } from '../../../lib/description/Named';
import { EmployedMixin } from '../../../lib/employment/Employed';
import { Construction } from '../../../lib/material/Construction';
import { Stuff } from '../../../lib/stuff/Stuff';
import {
  makeStuff,
  makeStuffAtPath,
} from '../../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { BlendLabel } from '../../../lib/metabolism/BlendLabel';
import { BlendIdentity } from '../../../lib/craft/BlendIdentity';
import BusinessEntity from '../../../platform/idea/Business';

/**
 * The three trade packs that ship every recipe (content packs wave 4a/4b):
 * a trade owns what it introduces; generic-objects ships none. The
 * catalogue is path-agnostic — it serves every `recipe` document whoever
 * installed it.
 */
const RECIPE_DIRS = ['trade-smithing', 'trade-cooking', 'trade-hospitality', 'cuisine'].map((pack) =>
  fileURLToPath(new URL(`../../../../../../content/${pack}/content/recipes/${pack === 'cuisine' ? 'hearth/' : ''}`, import.meta.url)),
);
/** A shipped row's `data` block, read from a pack by content-relative path. */
const readRow = (rel: string): Record<string, unknown> =>
  (YAML.parse(
    readFileSync(fileURLToPath(new URL(`../../../../../../content/${rel}`, import.meta.url)), 'utf8'),
  ) as { data: Record<string, unknown> }).data;
const PACK_MATERIALS = fileURLToPath(
  new URL(
    '../../../../../../content/base-library/content/stuff/idea/material/',
    import.meta.url,
  ),
);
// The generic cooked base is the PLATFORM pack's (the kernel names it).
const PLATFORM_MATERIALS = fileURLToPath(
  new URL(
    '../../../../../../content/platform/content/platform/idea/material/',
    import.meta.url,
  ),
);

const CUISINE_MATERIALS = fileURLToPath(
  new URL('../../../../../../content/cuisine/content/goods/cuisine/idea/material/', import.meta.url),
);

class TestRoom extends ContainerMixin(Idea) {
  static _mixinName = 'TestRoomVenues';
}
class TestMaker extends EmployedMixin(
  ThermalMixin(ContainerMixin(NamedMixin(ContainableMixin(Idea)))),
) {
  static _mixinName = 'TestMakerVenues';
  // ⭐ Stands in for an on-shift holder of a `fulfills` seat. The real
  // read is three conditions (on shift · the seat marks `fulfills` · the
  // house operates where you stand) and is proved as a truth table in
  // `lib/employment/__tests__/conferral.test.ts`; here the fulfiller is
  // scenery, so the seam is stubbed exactly as the old `MakerMixin`
  // conferral was.
  isFulfilling(): boolean {
    return true;
  }
}
/**
 * ⭐⭐ The fixture makers need a HOUSE, because under the agent-coordination
 * build *which* able maker serves is the house's decision: `resolveMaker`
 * hands the able set to `house.callFor(...)`, and a maker with no resolvable
 * organization is refused rather than served. The old resolver picked the
 * lowest identity path with no house involved at all.
 *
 * `rota`, because a fixture has no regulars. `fulfills` lists both trades
 * because one stand-in stands in for the smith and the cook.
 */
const TEST_HOUSE = '/world/terminus/city/hearthworks/idea/business-venue-test';

function employAt(maker: Stuff): void {
  (maker as unknown as { employments: unknown[] }).employments = [
    {
      organizationPath: TEST_HOUSE,
      positionKey: 'maker',
      status: 'on-shift',
      hiredAt: 0,
      onShiftSince: 0,
    },
  ];
}

function standUpHouse(): void {
  const house = makeStuffAtPath(() => new BusinessEntity(), TEST_HOUSE);
  house.positions = [
    {
      key: 'maker',
      label: 'at the bench',
      wageRate: 1,
      fulfills: ['smithing', 'cooking'],
    },
  ];
  house.setCall('rota');
}

class TestPatron extends ThermalMixin(
  ContainerMixin(NamedMixin(ContainableMixin(Idea))),
) {
  static _mixinName = 'TestPatronVenues';
}

/** Register a Material at its pack path from the REAL pack row. */
/** The kinds the rows this test stands up name as their `class:`. */
const ROW_KINDS: Record<string, new () => Food | Flesh | Water | ElementalMetal | StructuralTissue> = {
  '/platform/idea/material/Food': Food,
  '/platform/idea/material/SolidFood': SolidFood,
  '/platform/idea/material/LiquidFood': LiquidFood,
  '/platform/idea/material/Flesh': Flesh,
  '/platform/idea/material/Water': Water,
  '/platform/idea/material/ElementalMetal': ElementalMetal,
  '/platform/idea/material/StructuralTissue': StructuralTissue,
};

function loadPackMaterial(rel: string, platform = false, cuisine = false): Material {
  const own = YAML.parse(
    readFileSync(`${cuisine ? CUISINE_MATERIALS : platform ? PLATFORM_MATERIALS : PACK_MATERIALS}${rel}.yaml`, 'utf-8'),
  ) as { class?: string; extends?: string; data: Record<string, unknown> };
  // A row that extends a commons kind (idea-rows W4: `kind/cereal`,
  // `kind/water`, `kind/muscle-cut` …) reads its class and lines through it.
  const KIND = '/stuff/idea/material/';
  const kind = own.extends?.startsWith(KIND)
    ? (YAML.parse(readFileSync(`${PACK_MATERIALS}${own.extends.slice(KIND.length)}.yaml`, 'utf-8')) as {
        class: string;
        data: Record<string, unknown>;
      })
    : null;
  const parsed = {
    class: own.class ?? kind?.class ?? '',
    data: { ...(kind?.data ?? {}), ...own.data },
  };
  const d = parsed.data;
  const Kind = ROW_KINDS[parsed.class];
  if (!Kind) throw new Error(`loadPackMaterial: no kind for ${parsed.class}`);
  return makeStuffAtPath(() => {
    const m = new Kind();
    m.setName(d.name as string);
    m.setTags((d.tags as string[]) ?? []);
    // A row authors only what its own class composes.
    if (d.edibility === true || Array.isArray(d.nutrients) || d.nutrientAmounts) {
      if (!MixinApi.hasEdibility(m)) throw new Error(`${parsed.class} has no edibility`);
      if (Array.isArray(d.nutrients)) m.setNutrients(d.nutrients as string[]);
      if (d.nutrientAmounts) {
        m.setNutrientAmounts(d.nutrientAmounts as Record<string, number>);
      }
    }
    // The medium's phase ceiling — a wet recipe's effective heat is capped
    // at the water's boiling point, so this is load-bearing, not colour.
    if (typeof d.boilingPoint === 'number') {
      if (!MixinApi.hasVolatility(m)) throw new Error(`${parsed.class} has no volatility`);
      m.setBoilingPoint(Quantity.of(d.boilingPoint, 'K'));
    }
    if (typeof d.smokePoint === 'number') {
      if (!MixinApi.hasCombustion(m)) throw new Error(`${parsed.class} has no combustion`);
      m.setSmokePoint(Quantity.of(d.smokePoint, 'K'));
    }
    return m;
  }, `${cuisine ? '/goods/cuisine' : platform ? '/platform' : '/stuff'}/idea/material/${rel}`) as unknown as Material;
}

function makeForge(lit: boolean, bellows = false): Firebox {
  return makeStuff(() => {
    const f = new Firebox();
    f.setBurnTemperatureK(1300);
    f.setBellowsMultiplier(1.6);
    // ⭐ A charge in the bed, not a percentage of nothing.
    chargeHot(f as unknown as Stuff & Burner, 40);
    f._setLit(lit);
    f.setBellowsActive(bellows);
    return f;
  });
}

function makeOven(lit: boolean): Oven {
  return makeStuff(() => {
    const o = new Oven();
    o.setBurnTemperatureK(500);
    // ⭐ A charge in the bed, not a percentage of nothing.
    chargeHot(o as unknown as Stuff & Burner, 40);
    o._setLit(lit);
    return o;
  });
}

function makeTool(cap: string): Tool {
  const t = makeStuff(() => new Tool());
  t.setCapabilities([cap]);
  return t;
}

/**
 * ⭐ A water source, because a wet recipe now REQUIRES one: `medium: water`
 * matches an input carrying the water tag, so a cookhouse with nothing wet
 * in it cannot boil a stew. The shipped row is
 * `/stuff/thing/fixture/water-butt`; this is its shape.
 */
function waterButt(): WaterFixture {
  const w = makeStuff(() => new WaterFixture());
  (w as unknown as { interiorBulk: boolean }).interiorBulk = true;
  (w as unknown as { interiorMaterial: string }).interiorMaterial =
    '/stuff/idea/material/bulk/water';
  // Its own source (water-supply D2): a fixture with no premises and no
  // supply fails closed, so the test's butt says it is the water.
  (w as unknown as { natural: boolean }).natural = true;
  return w;
}

/**
 * Clean dinnerware of the given kind, at its shipped commons path — the
 * pool a served meal is CLAIMED from. `makeStuffAtPath` keys the template
 * path the claim matches on when the row declares no kind.
 */
function dish(path: string, capacityL: number): Dish {
  const d = makeStuffAtPath(() => new Dish(), path) as unknown as Dish;
  (d as unknown as { interiorBulk: boolean }).interiorBulk = true;
  d.setInteriorCapacity(Quantity.of(capacityL, 'L'));
  return d;
}

function stock(materialPath: string, massKg: number): Good {
  const t = makeStuff(() => new Good());
  t.setMass(Quantity.of(massKg, 'kg'));
  t.setMaterial(
    StuffApi.findByTemplatePath<Material>(materialPath) as unknown as Material,
  );
  return t;
}

async function craftAs(
  principal: Stuff,
  recipeRef: string,
  makerMode: 'self' | 'fulfilling-bartender',
): Promise<Awaited<ReturnType<typeof CraftingApi.craft>>> {
  return ExecutionContextApi.runRoot(null, 'test', () => {
    ExecutionContextApi.tagActingAuthor(principal);
    return CraftingApi.craft({ recipeRef, makerMode });
  }, { acting: { boundary: 'test' } }) as unknown as Awaited<ReturnType<typeof CraftingApi.craft>>;
}

let store: Record<string, Record<string, unknown>[]>;

beforeEach(async () => {
  StuffApi.clearAll();
  // A credit or a band read stands on the discipline dictionary (D11).
  await rememberDisciplines();
  installV1QuantityMarshallers();
  WorldClockApi._setNowProviderForTesting(() => 1000);
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(
    async (col: string, query: Record<string, unknown>) => {
      // Recipes are `documents` rows of kind `recipe` (content-packs wave
      // 2); the fixtures keep the legacy row shape and are wrapped here.
      if (col === 'documents' && query.kind === 'recipe') {
        return (store['recipes'] ?? []).map((d) => ({
          path: `/generic-objects/recipes/${String(d.recipeId)}`,
          owner: '/generic-objects',
          kind: 'recipe',
          data: d,
        })) as never;
      }
      return (store[col] ?? []).filter((d) =>
        Object.entries(query).every(([k, v]) => d[k] === v),
      ) as never;
    },
  );
  // The craft-resolve evidence tail (advancement + watch-=-claim) writes
  // through the PM; capture it in the same store.
  let idCounter = 0;
  vi.spyOn(pm, 'save').mockImplementation(
    async (col: string, doc: Record<string, unknown>) => {
      const rows = (store[col] ??= []);
      const id = (doc._id as string | undefined) ?? `id-${idCounter++}`;
      rows.push({ ...doc, _id: id });
      return id as never;
    },
  );
  spySaveMany(pm);

  // The REAL authored roster — a drifted pack file fails here.
  const recipes = RECIPE_DIRS.flatMap((dir) =>
    readdirSync(dir)
      .filter((f) => f.endsWith('.yaml'))
      .sort()
      // The file's name IS the recipe's word (its path's leaf); the
      // fixture carries it only to build the row's path below.
      .map((f) => ({
        ...(YAML.parse(readFileSync(dir + f, 'utf-8')) as Record<string, unknown>),
        recipeId: f.slice(0, -'.yaml'.length),
      })),
  );
  store = { recipes };

  // The REAL pack materials the roster consumes.
  loadPackMaterial('element/iron');
  loadPackMaterial('organic/leather');
  loadPackMaterial('trail-ration', false, true);
  loadPackMaterial('vegetable/root-vegetable', false, true);
  loadPackMaterial('food/meat/stew-meat');
  // The wet medium itself — `hearty-stew` declares `medium: water`.
  loadPackMaterial('bulk/water');
  loadPackMaterial('cooked', true);

  // Output templates cloned by the roster (the real classes, minted here
  // — the faked-Mongo test has no clone pipeline; the substation
  // precedent).
  vi.spyOn(StuffApi, 'clone').mockImplementation(async (path: string) => {
    if (path === '/stuff/thing/arms/belt-knife' || path === '/stuff/thing/arms/fire-poker') {
      const w = makeStuff(() => new Weapon());
      w.setConstruction(
        Construction.of(path.endsWith('poker') ? 'hafted' : 'bladed'),
      );
      w.setMass(Quantity.of(0.2, 'kg'));
      w.setLength(Quantity.of(0.2, 'm'));
      return w as never;
    }
    // ⚠ No dinnerware clones here any more: a served meal is CLAIMED from
    // the crockery in reach (`Dish extends CraftVessel`), which is why
    // `standUpCookhouse` stocks a shelf of it.

    throw new Error(`unexpected clone ${path}`);
  });

  const catalogue = makeStuffAtPath(
    () => new RecipeCatalogue(),
    '/platform/idea/catalogue/RecipeCatalogue',
  );
  await catalogue.warm();
});

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
});

/**
 * A synthetic build vessel — Crafted + Durable + ManualBuild + Tool, the
 * SHAPE the hearth cares about. Hearth-cooking's `CookPot` ships in its
 * own pack (a class lives in the pack whose content names it), and the
 * kernel knows a pot only by the `pot` capability its ROW authors — which
 * is exactly what the affordance assertion below reads off the row.
 */
class TestPot extends CraftedMixin(
  ManualBuildMixin(ToolMixin(DurableMixin(DetailedMixin(Good)))),
) {
  public override capabilities: string[] = ['pot'];
}

describe('the venue menus', () => {
  it('every menu affords commerce only; instruments carry the working verbs', () => {
    // Menus = menu/order, any venue (inherited off the commerce base).
    const commerce = ['platform/cmd/retail/menu.yaml', 'platform/cmd/retail/order.yaml'];
    expect(Menu.commandContributions.peers).toEqual(commerce);
    expect(Menu.commandContributions.environment).toEqual(commerce);

    // ⭐ The working verbs ride the instruments, and there is exactly ONE
    // record of that: `static commandContributions` on the class. A
    // trade's own instrument verbs live on that trade's pack classes
    // (`/trade/smithing/thing/Anvil`, `/trade/cooking/thing/CookPot`)
    // and are asserted in those packs' suites — which is precisely why
    // no kernel test can name them, and why the kernel can never name a
    // trade's view. What the KERNEL owns is the build vessel: `pour` and
    // `stir` are banked into and worked on a manual build, so
    // `ManualBuildMixin` declares them for every vessel that buffers one
    // — the shaker, the mixing glass, the cook pot.
    const build = ManualBuildMixin(Good).commandContributions;
    expect(build.peers).toContain('platform/cmd/bulk/pour.yaml');
    expect(build.peers).toContain('platform/cmd/crafting/stir.yaml');
    expect(build.peers).not.toContain('trade/hospitality/cmd/crafting/mix.yaml');

    // `heat` is the furnace's — the fire is the instrument.
    expect(Firebox.commandContributions.peers).toContain(
      'platform/cmd/crafting/heat.yaml',
    );

    // The one Menu IS a commerce menu (resolveIn's instanceof filter);
    // the venues differ only in the rows' data.
    expect(makeStuff(() => new Menu())).toBeInstanceOf(CommerceMenu);
  });

  it('the smithy slate offers the authored ladder', async () => {
    const menu = makeStuff(() => new Menu());
    menu.setOfferedRecipes([
      'fire-poker',
      'cook-pot',
      'smiths-hammer',
      'belt-knife',
      'leather-jerkin',
    ]);
    expect(await menu.resolveOrder('knife')).toBe('belt-knife');
    expect(await menu.resolveOrder('martini')).toBeNull(); // not this venue's
  });
});

describe('the smithy, served', () => {
  function standUpSmithy(lit: boolean, bellows: boolean): {
    room: TestRoom;
    patron: TestPatron;
    ingot: Ingot;
  } {
    const room = makeStuff(() => new TestRoom());
    ContainmentApi.move(makeForge(lit, bellows), room);
    ContainmentApi.move(makeTool('striking'), room);
    ContainmentApi.move(makeTool('anvil'), room);
    const ingot = makeStuff(() => new Ingot());
    ingot.setMass(Quantity.of(0.5, 'kg'));
    ingot.setMaterial(
      StuffApi.findByTemplatePath<Material>(
        '/stuff/idea/material/element/iron',
      ) as unknown as Material,
    );
    ContainmentApi.move(ingot, room);
    standUpHouse();
    const maker = makeStuffAtPath(
      () => new TestMaker(),
      `/obj/_test/venue-smith-${lit}-${bellows}`,
    );
    employAt(maker as unknown as Stuff);
    ContainmentApi.move(maker, room);
    const patron = makeStuff(() => new TestPatron());
    ContainmentApi.move(patron, room);
    return { room, patron, ingot };
  }

  it('order belt-knife at a lit+bellowsed forge: the knife IS the ingot iron', async () => {
    const { patron, ingot } = standUpSmithy(true, true);
    const outcome = await craftAs(patron, 'belt-knife', 'fulfilling-bartender');
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    // The material flowed from the chosen ingot; the profile reads it.
    expect(MixinApi.isTangible(outcome.output)).toBe(true);
    if (!MixinApi.isTangible(outcome.output)) return;
    expect(outcome.output.getMaterial()?.getName()).toBe('iron');
    expect(outcome.output.getMass().rawValue()).toBeCloseTo(0.5, 9);
    expect((outcome.output as Weapon).getProfile().isInert()).toBe(false);
    expect(ingot.isDestroyed()).toBe(true);
  });

  it('the same order at an unbellowsed forge declines insufficient-heat (data, not a throw)', async () => {
    const { patron } = standUpSmithy(true, false); // 1300 K < the 1400 K gate
    const outcome = await craftAs(patron, 'belt-knife', 'fulfilling-bartender');
    expect(outcome).toMatchObject({ ok: false, reason: 'insufficient-heat' });
    // The poker's 700 K rung clears without the bellows (the ladder).
    const poker = await craftAs(patron, 'fire-poker', 'fulfilling-bartender');
    expect(poker.ok).toBe(true);
  });
});

describe('the cookhouse, served', () => {
  function standUpCookhouse(chestOpen: boolean): {
    room: TestRoom;
    patron: TestPatron;
    chest: Chest;
  } {
    const room = makeStuff(() => new TestRoom());
    ContainmentApi.move(makeOven(true), room);
    const pot = makeStuff(() => new TestPot());
    ContainmentApi.move(pot, room);
    ContainmentApi.move(waterButt(), room);
    // The crockery shelf — the stew comes out in a bowl, the roast on a
    // platter, and both are claimed rather than conjured.
    ContainmentApi.move(dish('/stuff/thing/items/bowl', 0.6), room);
    ContainmentApi.move(dish('/stuff/thing/items/platter', 0.8), room);
    const chest = makeStuff(() => new Chest());
    ContainmentApi.move(chest, room);
    ContainmentApi.move(stock('/goods/cuisine/idea/material/vegetable/root-vegetable', 0.6), chest);
    ContainmentApi.move(stock('/goods/cuisine/idea/material/vegetable/root-vegetable', 0.6), chest);
    ContainmentApi.move(stock('/stuff/idea/material/food/meat/stew-meat', 0.4), chest);
    chest.setOpen(chestOpen);
    standUpHouse();
    const maker = makeStuffAtPath(
      () => new TestMaker(),
      `/obj/_test/venue-cook-${chestOpen}`,
    );
    employAt(maker as unknown as Stuff);
    ContainmentApi.move(maker, room);
    const patron = makeStuffAtPath(() => new TestPatron(), '/test/cookhouse-patron');
    ContainmentApi.move(patron, room);
    return { room, patron, chest };
  }

  it('order a stew: the pantry chest feeds the craft, the dish carries honest macros', async () => {
    const { patron } = standUpCookhouse(true);
    const outcome = await craftAs(patron, 'hearty-stew', 'fulfilling-bartender');
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;

    const dish = outcome.output;
    const slot = BulkableApi.slotFor(dish, undefined)!;
    // The DERIVED blend: no per-dish material row exists — the slot
    // points at the ONE generic cooked base and the payload carries the
    // stew's identity + macros, summed from the ACTUAL pantry inputs
    // (macros in = macros out; the fixed-vocabulary rule live).
    expect(slot.getMaterialPath()).toBe('/platform/idea/material/cooked');
    const payload = slot.getPayload()!;
    expect(BlendIdentity.nameOf(payload, null)).toBe('Hearty Stew');
    // ⭐ Made to order, it is the patron's: the cook does not take it back for stock.
    expect(payload.contentsOwner).toEqual({ kind: 'player', templatePath: '/test/cookhouse-patron' });
    expect(new BlendLabel(payload, null).amounts(slot.getMassKg())).toMatchObject({
      carb: expect.any(Number),
      protein: expect.any(Number),
    });
    expect(new BlendLabel(payload, null).isEdible()).toBe(true);
    expect(slot.getAmount().rawValue()).toBeCloseTo(0.4, 9);

    // The macros route through the shipped metabolism ingest — the
    // payload speaks for the meal.
    const eater = makeStuff(() => new Creature());
    eater.setMass(Quantity.of(70, 'kg'));
    const material = slot.getMaterial()!;
    const res = BulkableApi.transfer(slot, null, { kind: 'all' });
    expect(() =>
      BulkableApi.ingest(eater, material, res.applied, payload),
    ).not.toThrow();
  });

  it('the same order refuses when the pantry chest is closed', async () => {
    const { patron } = standUpCookhouse(false);
    const outcome = await craftAs(patron, 'hearty-stew', 'fulfilling-bartender');
    expect(outcome).toMatchObject({
      ok: false,
      reason: 'insufficient-input',
      detail: 'vegetable',
    });
  });

  it('the fine roast demands fine-grade stock (the grade spread bites)', async () => {
    const { room, patron } = standUpCookhouse(true);
    // Ordinary (ungraded → fair) meat cannot make it…
    const declined = await craftAs(patron, 'fine-roast', 'fulfilling-bartender');
    expect(declined).toMatchObject({
      ok: false,
      reason: 'insufficient-input',
      detail: 'meat',
    });
    // …a fine-graded prime cut can.
    const { default: Provision } = await import('../../../platform/thing/Provision');
    const prime = makeStuff(() => new Provision());
    prime.setMass(Quantity.of(0.5, 'kg'));
    prime.setMaterial(
      StuffApi.findByTemplatePath<Material>(
        '/stuff/idea/material/food/meat/stew-meat',
      ) as unknown as Material,
    );
    prime.setGradeBand('fine');
    ContainmentApi.move(prime, room);
    const outcome = await craftAs(patron, 'fine-roast', 'fulfilling-bartender');
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.grade.getBand()).toBe('fine');
  });
});
