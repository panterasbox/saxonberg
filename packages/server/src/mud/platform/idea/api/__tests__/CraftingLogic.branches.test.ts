/**
 * CraftingLogic branches — the crafting-branches growth over the same
 * skeleton: the tangible (smithing) and edible (cooking) output seams, the
 * discrete/glob item consume seam with its conservation guard, the
 * `requiresHeatK` gate (the reachable-heat seam consumed at last), and the
 * gather walk's two new rungs (maker inventory + open-container descent).
 */

import "../../../../../test-bootstrap";
import type { GradeBand } from '../../../../lib/craft/Grade';
import { chargeHot } from '../../../../lib/fire/__tests__/burner-fuel';
import type { Burner } from '../../../../lib/fire/Burner';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { CraftingApi } from '../../../../api/crafting';
import type { CraftRequest } from '../../../../api/crafting';
import { StuffApi } from '../../../../api/stuff';
import { ContainmentApi } from '../../../../api/containment';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { WorldClockApi } from '../../../../api/worldclock';
import { MixinApi } from '../../../../api/mixin';
import { BulkableApi } from '../../../../api/bulk';
import { PersistenceManager } from '../../../../../backend/PersistenceManager';
import { Quantity } from '../../../../lib/quantity';
import Food from '../../material/Food';
import Metal from '../../../../lib/material/Metal';
import Good from '../../../../lib/stuff/Good';
import Ingot from '../../../thing/Ingot';
import Firebox from '../../../thing/Firebox';
import Tool from '../../../thing/Tool';
import CraftVessel from '../../../thing/CraftVessel';
import GradedReceptacle from '../../../thing/GradedReceptacle';
import RecipeCatalogue from '../../catalogue/RecipeCatalogue';
import { Reserve } from '../../../../lib/reserve/Reserved';
import { Idea } from '../../../../lib/stuff/Idea';
import { ContainerMixin } from '../../../../lib/spatial/Container';
import { ThermalMixin } from '../../../../lib/thermal/Thermal';
import { ContainableMixin } from '../../../../lib/spatial/Containable';
import { SealableMixin } from '../../../../lib/spatial/Sealable';
import { NamedMixin } from '../../../../lib/description/Named';
import { CraftedMixin } from '../../../../lib/craft/Crafted';
import { StackableMixin } from '../../../../lib/stuff/Stackable';
import { Stuff } from '../../../../lib/stuff/Stuff';
import { BlendLabel } from '../../../../lib/metabolism/BlendLabel';
import { BlendIdentity } from '../../../../lib/craft/BlendIdentity';
import {
  makeStuff,
  makeStuffAtPath,
} from '../../../../lib/security/__tests__/test-setup';

class TestRoom extends ContainerMixin(Idea) {
  static _mixinName = 'TestRoomBranches';
}
/** A maker with an inventory (Container) — the carried-kit gather rung. */
class TestSmith extends ThermalMixin(ContainerMixin(NamedMixin(ContainableMixin(Idea)))) {
  static _mixinName = 'TestSmithBranches';
}
/** The smithing output form — a Crafted Tangible (Thing composes Tangible). */
class TestKnife extends CraftedMixin(Good) {
  static _mixinName = 'TestKnifeBranches';
}
/** A sealable stock chest — the open-container gather rung. */
class TestChest extends SealableMixin(ContainerMixin(Good)) {
  static _mixinName = 'TestChestBranches';
}
/** A fungible discrete foodstuff — the stack debit path. */
class TestProduce extends StackableMixin(Good) {
  static _mixinName = 'TestProduceBranches';
}

const IRON = '/stuff/idea/material/_test/branch-iron';
const VEG = '/stuff/idea/material/_test/branch-veg';
const MEAT = '/stuff/idea/material/_test/branch-meat';
const STEW = '/stuff/idea/material/_test/branch-stew';
const GIN = '/stuff/idea/material/_test/branch-gin';
const VERMOUTH = '/stuff/idea/material/_test/branch-vermouth';
const MIXED = '/platform/idea/material/blend';
const KNIFE_T = '/obj/_test/branch-knife';
const DISH_T = '/obj/_test/branch-dish';
const GLASS_T = '/obj/_test/branch-glass';
const SMITH = '/obj/_test/branch-smith';

let store: Record<string, Record<string, unknown>[]>;
let room: TestRoom;
let smith: TestSmith;

function registerMaterial(
  path: string,
  name: string,
  tags: string[],
): Metal {
  return makeStuffAtPath(() => {
    const m = new Metal();
    m.setName(name);
    m.setTags(tags);
    return m;
  }, path) as unknown as Metal;
}

function registerFood(path: string, name: string, tags: string[]): Food {
  return makeStuffAtPath(() => {
    const m = new Food();
    m.setName(name);
    m.setTags(tags);
    return m;
  }, path) as unknown as Food;
}

function makeIngot(massKg = 0.5): Ingot {
  const i = makeStuff(() => new Ingot());
  i.setMass(Quantity.of(massKg, 'kg'));
  i.setMaterial(
    StuffApi.findByTemplatePath<Food>(IRON) as unknown as Food,
  );
  return i;
}

function makeForge(lit: boolean, burnK = 1300): Firebox {
  return makeStuff(() => {
    const f = new Firebox();
    f.setBurnTemperatureK(burnK);
    // ⭐ A charge in the bed, not a percentage of nothing.
    chargeHot(f as unknown as Stuff & Burner, 40);
    f._setLit(lit);
    return f;
  });
}

function makeBottle(materialPath: string, band: string, amountL: number) {
  const b = makeStuff(() => new GradedReceptacle());
  (b as unknown as { interiorBulk: boolean }).interiorBulk = true;
  (b as unknown as { interiorMaterial: string }).interiorMaterial = materialPath;
  b.setInteriorCapacity(Quantity.of(1, 'L'));
  b.setInteriorAmount(Quantity.of(amountL, 'L'));
  // The batch's grade is its payload's (matter-model-overlaps D2).
  BulkableApi.slotFor(b, undefined)!.setPayload({ grade: band as GradeBand });
  return b;
}

async function craftAs(
  principal: Stuff | null,
  req: CraftRequest,
): Promise<Awaited<ReturnType<typeof CraftingApi.craft>>> {
  return ExecutionContextApi.runRoot(null, 'test', () => {
    if (principal) ExecutionContextApi.tagActingAuthor(principal);
    return CraftingApi.craft(req);
  }, { acting: { boundary: 'test' } }) as unknown as Awaited<ReturnType<typeof CraftingApi.craft>>;
}

beforeEach(async () => {
  store = { recipes: [] };
  StuffApi.clearAll();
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
  WorldClockApi._setNowProviderForTesting(() => 1000);

  vi.spyOn(StuffApi, 'clone').mockImplementation(async (path: string) => {
    if (path === KNIFE_T) {
      return makeStuff(() => new TestKnife()) as never;
    }
    if (path === DISH_T || path === GLASS_T) {
      const g = makeStuff(() => new CraftVessel());
      (g as unknown as { interiorBulk: boolean }).interiorBulk = true;
      g.setInteriorCapacity(Quantity.of(1, 'L'));
      return g as never;
    }
    throw new Error(`unexpected clone ${path}`);
  });

  registerMaterial(IRON, 'iron', ['metal', 'ferrous']);
  registerFood(VEG, 'root vegetable', ['vegetable']);
  registerFood(MEAT, 'stew meat', ['meat']);
  registerFood(STEW, 'hearty stew', ['food']);
  // ⭐ Densities and servings as the shipped rows author them (ceramics
  // re-plan R1-D1): a blend records its parts by MASS, and one serving of
  // a spirit is its bar measure — so a martini built at its measures is
  // one serving of each.
  const gin = registerFood(GIN, 'house gin', ['gin']);
  gin.setToxicity([{ type: 'alcohol', amount: 19 }]);
  gin.setDensity(Quantity.of(940, 'kg/m³'));
  gin.setServingKg(0.0564);
  const vermouth = registerFood(VERMOUTH, 'dry vermouth', ['vermouth']);
  vermouth.setToxicity([{ type: 'alcohol', amount: 7 }]);
  vermouth.setDensity(Quantity.of(990, 'kg/m³'));
  vermouth.setServingKg(0.0099);
  registerFood(MIXED, 'mixed drink', ['cocktail']).setDensity(
    Quantity.of(950, 'kg/m³'),
  );

  store.recipes!.push(
    {
      recipeId: 'belt-knife',
      name: 'Belt Knife',
      keywords: ['knife'],
      inputSlots: [
        { slot: 'stock', category: 'ferrous', minGrade: 'fair', kind: 'item', count: 1 },
      ],
      toolCapabilities: ['striking'],
      outputTemplate: KNIFE_T,
      outputMaterial: '',
      baseGradeBand: '',
      requiresHeatK: 1300,
      outputApplication: 'tangible',
    },
    {
      recipeId: 'hearty-stew',
      name: 'Hearty Stew',
      keywords: ['stew'],
      inputSlots: [
        { slot: 'veg', category: 'vegetable', minGrade: 'fair', kind: 'item', count: 2 },
        { slot: 'meat', category: 'meat', minGrade: 'fair', kind: 'item', count: 1 },
      ],
      toolCapabilities: [],
      outputTemplate: DISH_T,
      outputMaterial: STEW,
      baseGradeBand: '',
      outputApplication: 'edible',
      outputPortionL: 0.4,
    },
    {
      recipeId: 'martini',
      name: 'Gin Martini',
      keywords: ['martini'],
      inputSlots: [
        { slot: 'base', category: 'gin', minGrade: 'fair', measureL: 0.06 },
        { slot: 'mod', category: 'vermouth', minGrade: 'fair', measureL: 0.01 },
      ],
      toolCapabilities: ['mixing-glass'],
      outputTemplate: GLASS_T,
      // Derived blend — the authored-substance override retired.
      outputMaterial: '',
      outputAppearance: 'a crystal-clear martini, beaded with cold',
      baseGradeBand: '',
    },
  );
  const catalogue = makeStuffAtPath(
    () => new RecipeCatalogue(),
    '/platform/idea/catalogue/RecipeCatalogue',
  );
  await catalogue.warm();

  room = makeStuff(() => new TestRoom());
  smith = makeStuffAtPath(() => new TestSmith(), SMITH);
  ContainmentApi.move(smith, room);
});

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
});

describe('the tangible (smithing) branch', () => {
  it('flows the ingot material + mass onto the knife, consumes the ingot', async () => {
    const forge = makeForge(true);
    ContainmentApi.move(forge, room);
    const ingot = makeIngot(0.5);
    ContainmentApi.move(ingot, room);
    const hammer = makeStuff(() => new Tool());
    hammer.setCapabilities(['striking']);
    // The hammer is iron too — a tool must never be consumed as matter.
    hammer.setMaterial(
      StuffApi.findByTemplatePath<Food>(IRON) as unknown as Food,
    );
    ContainmentApi.move(hammer, room);

    const outcome = await craftAs(smith, {
      recipeRef: 'belt-knife',
      makerMode: 'self',
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;

    // Material flowed from the chosen ingot; mass conserved.
    expect(MixinApi.isTangible(outcome.output)).toBe(true);
    if (!MixinApi.isTangible(outcome.output)) return;
    expect(outcome.output.getMaterial()?.getName()).toBe('iron');
    expect(outcome.output.getMass().rawValue()).toBeCloseTo(0.5, 9);
    // Ungraded stock derives at fair (the F8 fallback).
    expect(outcome.grade.getBand()).toBe('fair');
    expect(outcome.recipeId).toBe('belt-knife');
    // The ingot is gone; the (iron) hammer survives.
    expect(ingot.isDestroyed()).toBe(true);
    expect(hammer.isDestroyed()).toBe(false);
  });

  it('declines insufficient-heat at a cold forge, resolves at a hot one', async () => {
    const forge = makeForge(false);
    ContainmentApi.move(forge, room);
    ContainmentApi.move(makeIngot(), room);
    const hammer = makeStuff(() => new Tool());
    hammer.setCapabilities(['striking']);
    ContainmentApi.move(hammer, room);

    const cold = await craftAs(smith, {
      recipeRef: 'belt-knife',
      makerMode: 'self',
    });
    expect(cold).toMatchObject({
      ok: false,
      reason: 'insufficient-heat',
      detail: '1300',
    });

    // A lit forge arrives (the cold one stays cold — `_setLit` is gated).
    ContainmentApi.move(makeForge(true), room);
    const hot = await craftAs(smith, {
      recipeRef: 'belt-knife',
      makerMode: 'self',
    });
    expect(hot.ok).toBe(true);
  });
});

describe('broken tools', () => {
  it("a broken hammer fails the tool match (missing-tool)", async () => {
    ContainmentApi.move(makeForge(true), room);
    ContainmentApi.move(makeIngot(), room);
    const hammer = makeStuff(() => new Tool());
    hammer.setCapabilities(['striking']);
    hammer.setCondition(0.05); // broken — offers nothing until repaired
    ContainmentApi.move(hammer, room);

    const outcome = await craftAs(smith, {
      recipeRef: 'belt-knife',
      makerMode: 'self',
    });
    expect(outcome).toMatchObject({
      ok: false,
      reason: 'missing-tool',
      detail: 'striking',
    });
  });
});

describe('the edible (cooking) branch', () => {
  /**
   * ⭐ A clean dish IN REACH — the edible output is now CLAIMED from the
   * vessel pool exactly as a bar glass is, never cloned per meal. A test
   * that stocks no crockery is testing the pot-as-last-resort path.
   */
  function cleanDish(): CraftVessel {
    const d = makeStuffAtPath(
      () => new CraftVessel(),
      DISH_T,
    ) as unknown as CraftVessel;
    (d as unknown as { interiorBulk: boolean }).interiorBulk = true;
    d.setInteriorCapacity(Quantity.of(1, 'L'));
    ContainmentApi.move(d, room);
    return d;
  }

  function stockKitchen(): { veg: TestProduce; meat: Good } {
    const veg = makeStuff(() => new TestProduce());
    veg.setQuantity(5);
    veg.setMass(Quantity.of(0.2, 'kg'));
    veg.setMaterial(
      StuffApi.findByTemplatePath<Food>(VEG) as unknown as Food,
    );
    ContainmentApi.move(veg, room);
    const meat = makeStuff(() => new Good());
    meat.setMass(Quantity.of(0.3, 'kg'));
    meat.setMaterial(
      StuffApi.findByTemplatePath<Food>(MEAT) as unknown as Food,
    );
    ContainmentApi.move(meat, room);
    return { veg, meat };
  }

  it('fills the dish with the authored food material at the portion', async () => {
    cleanDish();
    const { veg, meat } = stockKitchen();
    const outcome = await craftAs(smith, {
      recipeRef: 'hearty-stew',
      makerMode: 'self',
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    const outSlot = BulkableApi.slotFor(outcome.output, undefined)!;
    expect(outSlot.getMaterialPath()).toBe(STEW);
    expect(outSlot.getAmount().rawValue()).toBeCloseTo(0.4, 9);
    // Conservation: the stack debited exactly 2 units; the meat consumed whole.
    expect(veg.getQuantity()).toBe(3);
    expect(meat.isDestroyed()).toBe(true);
  });

  it('throws (conservation breach) when a matched stack shrinks before consume', async () => {
    cleanDish();
    const { veg } = stockKitchen();
    // Rig: the stack shrinks between slot-match and consume — the strict
    // debit must throw, not short-draw. ⚠ The intervening await used to be
    // the output CLONE; the edible branch claims now, so the hook moved to
    // the output material's own resolve, which is the next await in the
    // same window.
    const realSingleton = StuffApi.singleton.bind(StuffApi);
    vi.spyOn(StuffApi, 'singleton').mockImplementation((async (
      path: string,
    ) => {
      if (path === STEW) veg.setQuantity(1);
      return realSingleton(path);
    }) as typeof StuffApi.singleton);
    await expect(
      craftAs(smith, { recipeRef: 'hearty-stew', makerMode: 'self' }),
    ).rejects.toThrow(/conservation breach/);
  });
});

describe('the gather walk rungs', () => {
  it('draws from an open chest, declines when the same chest is closed', async () => {
    const forge = makeForge(true);
    ContainmentApi.move(forge, room);
    const hammer = makeStuff(() => new Tool());
    hammer.setCapabilities(['striking']);
    ContainmentApi.move(hammer, room);
    const chest = makeStuff(() => new TestChest());
    ContainmentApi.move(chest, room);
    ContainmentApi.move(makeIngot(), chest);

    chest.setOpen(false);
    const closed = await craftAs(smith, {
      recipeRef: 'belt-knife',
      makerMode: 'self',
    });
    expect(closed).toMatchObject({
      ok: false,
      reason: 'insufficient-input',
      detail: 'ferrous',
    });

    chest.setOpen(true);
    const open = await craftAs(smith, {
      recipeRef: 'belt-knife',
      makerMode: 'self',
    });
    expect(open.ok).toBe(true);
  });

  it('gathers a bottle from the maker inventory (the bar walk, widened)', async () => {
    // Gin carried by the maker; vermouth + mixing glass in the room.
    ContainmentApi.move(makeBottle(GIN, 'fine', 0.7), smith);
    ContainmentApi.move(makeBottle(VERMOUTH, 'fair', 0.7), room);
    const mixer = makeStuff(() => new Tool());
    mixer.setCapabilities(['mixing-glass']);
    ContainmentApi.move(mixer, room);
    // A bulk output is claimed from the pool, never cloned: one clean glass.
    const glass = makeStuffAtPath(() => new CraftVessel(), GLASS_T);
    (glass as unknown as { interiorBulk: boolean }).interiorBulk = true;
    glass.setInteriorCapacity(Quantity.of(0.3, 'L'));
    ContainmentApi.move(glass, room);

    const outcome = await craftAs(smith, {
      recipeRef: 'martini',
      makerMode: 'self',
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.grade.getBand()).toBe('fair'); // min(fine, fair)

    // The DERIVED drink blend: the one generic mixed base + a payload
    // whose toxins sum from the drawn spirits — gin 19 + vermouth 7 =
    // the 26 mg the retired hand-authored martini row encoded.
    const slot = BulkableApi.slotFor(outcome.output, undefined)!;
    expect(slot.getMaterialPath()).toBe(MIXED);
    const payload = slot.getPayload()!;
    expect(BlendIdentity.nameOf(payload, null)).toBe('Gin Martini');
    expect(BlendIdentity.appearanceOf(payload, null)).toMatch(/crystal-clear martini/);
    // ⭐ By mass (R1-D1): one serving of each, read against the glass's
    // mass. The generic blend sits at 950 kg/m³ against the 947 its parts
    // average, so the glass reads 0.3 % over the 26 its parts brought.
    const parts = 0.06 * 0.94 + 0.01 * 0.99;
    const [alcohol] = new BlendLabel(payload, null).toxicity(slot.getMassKg());
    expect(alcohol?.type).toBe('alcohol');
    expect(alcohol?.amount).toBeCloseTo((26 * slot.getMassKg()) / parts, 6);
    expect(alcohol?.amount).toBeCloseTo(26, 0);
  });
});
