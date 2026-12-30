/**
 * Composition flows THROUGH a blend (docs/subsystems/crafting.md § composition/D11/D26).
 *
 * ⚠⚠ **Five links carry an extraction from a millstone to a plate, and
 * every one of them fails closed and silent.** A composition dropped at
 * any link produces a white loaf from wholemeal flour with no error
 * anywhere. Two of those links are here:
 *
 *   3. `derivePayload` expands a consumed input's PARTS rather than
 *      collapsing it to its own blend identity;
 *   5. a tangible mint writes the merged parts onto the output.
 *
 * ⭐ And the pin that matters as much as either: **a blend built from
 * parts-less inputs still yields one part per material.** Every cocktail
 * shipped before this build must read exactly as it did.
 *
 * ⭐ Since ceramics re-plan R1-D1 the record is `makeup`, by mass
 * FRACTION: each part's share is its kilograms over the product's.
 */

import "../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { CraftingApi } from '../../../../api/crafting';
import type { CraftRequest } from '../../../../api/crafting';
import { StuffApi } from '../../../../api/stuff';
import { ContainmentApi } from '../../../../api/containment';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { WorldClockApi } from '../../../../api/worldclock';
import { PersistenceManager } from '../../../../../backend/PersistenceManager';
import { Quantity } from '../../../../lib/quantity';
import Material from '../../../../lib/material/Material';
import Food from '../../material/Food';
import SolidFood from '../../material/SolidFood';
import type { KineticSpec } from '../../../../lib/material/Kinetics';
import { Freshness } from '../../../../lib/material/Freshness';
import { MaterialApi } from '../../../../api/material';
import Provision from '../../../thing/Provision';
import CraftVessel from '../../../thing/CraftVessel';
import Receptacle from '../../../thing/Receptacle';
import RecipeCatalogue from '../../catalogue/RecipeCatalogue';
import { BulkableApi } from '../../../../api/bulk';
import { MixinApi } from '../../../../api/mixin';
import { Idea } from '../../../../lib/stuff/Idea';
import { ContainerMixin } from '../../../../lib/spatial/Container';
import { ContainableMixin } from '../../../../lib/spatial/Containable';
import { NamedMixin } from '../../../../lib/description/Named';
import { EmployedMixin } from '../../../../lib/employment/Employed';
import { ThermalMixin } from '../../../../lib/thermal/Thermal';
import { Stuff } from '../../../../lib/stuff/Stuff';
import {
  makeStuff,
  makeStuffAtPath,
} from '../../../../lib/security/__tests__/test-setup';

class TestRoom extends ContainerMixin(Idea) {
  static _mixinName = 'TestRoomComposition';
}
class TestCook extends EmployedMixin(
  NamedMixin(ThermalMixin(ContainableMixin(Idea))),
) {
  static _mixinName = 'TestCookComposition';
  private _heatK = 0;
  setReachableHeat(k: number): void {
    this._heatK = k;
  }
  reachableHeatK(): number {
    return this._heatK;
  }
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

const FLOUR = '/stuff/idea/material/food/comp-flour';
const BRAN = '/stuff/idea/material/food/comp-bran';
const WATER = '/stuff/idea/material/comp-water';
const DOUGH = '/stuff/idea/material/food/comp-dough';
const BREAD = '/stuff/idea/material/food/comp-bread';
const TROUGH = '/test/comp-trough';
const LOAF = '/test/comp-loaf';

let store: Record<string, Record<string, unknown>[]>;
let room: TestRoom;
let cook: TestCook;

function material(
  path: string,
  name: string,
  tags: string[],
  amounts: Record<string, number> = {},
): void {
  makeStuffAtPath(() => {
    const m = new Food();
    m.setName(name);
    m.setTags(tags);
    m.setNutrientAmounts(amounts);
    m.setDensity(Quantity.of(600, 'kg/m³'));
    return m;
  }, path);
}

async function craftAs(principal: Stuff, req: CraftRequest): Promise<Stuff> {
  const outcome = await (ExecutionContextApi.runRoot(null, 'test', () => {
    ExecutionContextApi.tagActingAuthor(principal);
    return CraftingApi.craft(req);
  }, { acting: { boundary: 'test' } }) as ReturnType<typeof CraftingApi.craft>);
  if (!outcome.ok) throw new Error(`craft declined: ${JSON.stringify(outcome)}`);
  const output = (outcome as unknown as { output: Stuff | null }).output;
  if (output === null) throw new Error('craft produced no output');
  return output;
}

/** A holder of `material`, optionally already knowing what it is made of. */
function holder(
  materialPath: string,
  litres: number,
  makeup?: { materialPath: string; fraction: number }[],
): Receptacle {
  const r = makeStuff(() => new Receptacle());
  (r as unknown as { interiorBulk: boolean }).interiorBulk = true;
  r.setInteriorCapacity(Quantity.of(litres + 1, 'L'));
  const slot = BulkableApi.slotFor(r, undefined)!;
  slot.setMaterial(
    StuffApi.findByTemplatePath<Material>(materialPath)! as unknown as Material,
  );
  slot.setAmount(Quantity.of(litres, 'L'));
  if (makeup) slot.setPayload({ ...(slot.getPayload() ?? {}), makeup });
  ContainmentApi.move(r, room);
  return r;
}

beforeEach(async () => {
  store = { recipes: [] };
  StuffApi.clearAll();
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(
    async (col: string, query: Record<string, unknown>) => {
      if (col === 'documents' && query.kind === 'recipe') {
        return (store['recipes'] ?? []).map((d) => ({
          path: `/generic-objects/recipes/${String(d.recipeId)}`,
          owner: '/generic-objects',
          kind: 'recipe',
          data: d,
        })) as never;
      }
      return (store[col] ?? []) as never;
    },
  );
  WorldClockApi._setNowProviderForTesting(() => 1000);

  vi.spyOn(StuffApi, 'clone').mockImplementation(async (path: string) => {
    if (path === TROUGH) {
      const t = makeStuff(() => new CraftVessel());
      (t as unknown as { interiorBulk: boolean }).interiorBulk = true;
      t.setInteriorCapacity(Quantity.of(20, 'L'));
      return t as never;
    }
    if (path === LOAF) {
      const l = makeStuff(() => new Provision());
      l.setMass(Quantity.of(0.1, 'kg'));
      return l as never;
    }
    throw new Error(`unexpected clone ${path}`);
  });

  material(FLOUR, 'flour', ['flour', 'food'], { carb: 1000, protein: 80 });
  material(BRAN, 'bran', ['bran', 'food'], { carb: 200, protein: 150, fibre: 430 });
  material(WATER, 'water', ['water'], {});
  material(DOUGH, 'dough', ['dough', 'food'], { carb: 500 });
  material(BREAD, 'bread', ['bread', 'food'], { carb: 100 });
  makeStuffAtPath(() => {
    const m = new Food();
    m.setName('blend');
    m.setTags(['blend']);
    return m;
  }, '/platform/idea/material/blend');

  store.recipes!.push(
    {
      recipeId: 'make-dough',
      name: 'Dough',
      keywords: ['make-dough'],
      inputSlots: [
        { slot: 'flour', category: 'flour', minGrade: 'fair', measureL: 2 },
        { slot: 'water', category: 'water', minGrade: 'fair', measureL: 1 },
      ],
      toolCapabilities: [],
      outputTemplate: TROUGH,
      outputMaterial: '',
      outputApplication: 'bulk',
      baseGradeBand: '',
    },
    {
      // ⭐ The bulk-only tangible (D11): no item input at all.
      recipeId: 'bake-loaf',
      name: 'Loaf',
      keywords: ['bake-loaf'],
      inputSlots: [
        { slot: 'dough', category: 'dough', minGrade: 'fair', measureL: 1 },
      ],
      toolCapabilities: [],
      outputTemplate: LOAF,
      outputMaterial: BREAD,
      outputApplication: 'tangible',
      requiresHeatK: 480,
      maxHeatK: 560,
      holdS: 1800,
      baseGradeBand: '',
    },
  );
  const catalogue = makeStuffAtPath(
    () => new RecipeCatalogue(),
    '/platform/idea/catalogue/RecipeCatalogue',
  );
  await catalogue.warm();

  room = makeStuff(() => new TestRoom());
  cook = makeStuffAtPath(() => new TestCook(), '/test/cook-composition');
  ContainmentApi.move(cook, room);
  const pool = makeStuffAtPath(() => new CraftVessel(), TROUGH);
  (pool as unknown as { interiorBulk: boolean }).interiorBulk = true;
  pool.setInteriorCapacity(Quantity.of(20, 'L'));
  ContainmentApi.move(pool, room);
});

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
});

function compositionOf(out: Stuff): Record<string, number> {
  const slot = BulkableApi.slotFor(out, undefined);
  const parts = slot?.getPayload()?.makeup ?? [];
  const m: Record<string, number> = {};
  for (const p of parts) m[p.materialPath] = (m[p.materialPath] ?? 0) + p.fraction;
  return m;
}

describe('⭐⭐ a consumed input contributes its PARTS, not its identity', () => {
  it('flour that knows it is 28% bran makes dough that knows it too', () => {
    // This is link 3. Without it the dough reads `[flour, water]` and the
    // bran vanishes at the trough, silently.
    return (async () => {
      holder(FLOUR, 3, [
        { materialPath: FLOUR, fraction: 0.72 },
        { materialPath: BRAN, fraction: 0.28 },
      ]);
      holder(WATER, 3);
      const dough = await craftAs(cook, {
        recipeRef: 'make-dough',
        makerMode: 'self',
      });
      const comp = compositionOf(dough);
      expect(comp[BRAN]).toBeGreaterThan(0);
      expect(comp[FLOUR]).toBeGreaterThan(0);
      expect(comp[WATER]).toBeGreaterThan(0);
      // The flour's serving is split in its own proportions.
      expect(comp[BRAN]! / (comp[FLOUR]! + comp[BRAN]!)).toBeCloseTo(0.28, 6);
    })();
  });

  it('a DARKER flour makes a darker dough — the proportion travels', async () => {
    holder(FLOUR, 3, [
      { materialPath: FLOUR, fraction: 0.5 },
      { materialPath: BRAN, fraction: 0.5 },
    ]);
    holder(WATER, 3);
    const dough = await craftAs(cook, {
      recipeRef: 'make-dough',
      makerMode: 'self',
    });
    const comp = compositionOf(dough);
    expect(comp[BRAN]! / (comp[FLOUR]! + comp[BRAN]!)).toBeCloseTo(0.5, 6);
  });

  it('⭐⭐⭐ THE PIN: a parts-less blend still yields one part per material', async () => {
    // Every cocktail, juice and stew shipped before this build. If this
    // ever fails, the flow-through has changed behaviour it had no
    // business touching.
    holder(FLOUR, 3);
    holder(WATER, 3);
    const dough = await craftAs(cook, {
      recipeRef: 'make-dough',
      makerMode: 'self',
    });
    const comp = compositionOf(dough);
    expect(Object.keys(comp).sort()).toEqual([FLOUR, WATER].sort());
    // ⭐ By MASS (R1-D1): 2 L of flour and 1 L of water at one density are
    // two thirds and one third. (A serving per slot — 1 and 1 — was the
    // servings record this replaced.)
    expect(comp[FLOUR]).toBeCloseTo(2 / 3, 9);
    expect(comp[WATER]).toBeCloseTo(1 / 3, 9);
  });
});

describe('⭐ a tangible can be made entirely of bulk (D11) and carries its parts (D26)', () => {
  it('a loaf baked from dough mints at all — this used to THROW', async () => {
    holder(DOUGH, 3);
    cook.setReachableHeat(500);
    const loaf = await craftAs(cook, { recipeRef: 'bake-loaf', makerMode: 'self' });
    if (!MixinApi.isTangible(loaf)) throw new Error('loaf is not Tangible');
    expect(loaf.getMaterial()!.getTemplatePath()).toBe(BREAD);
    // Mass conserved off the bulk: 1 L at 600 kg/m3 = 0.6 kg.
    expect(loaf.getMass().rawValue()).toBeCloseTo(0.6, 6);
  });

  it('⭐⭐ and the loaf knows what it was made of — the fifth link', async () => {
    holder(DOUGH, 3, [
      { materialPath: FLOUR, fraction: 0.72 },
      { materialPath: BRAN, fraction: 0.28 },
    ]);
    cook.setReachableHeat(500);
    const loaf = await craftAs(cook, { recipeRef: 'bake-loaf', makerMode: 'self' });
    if (!MixinApi.isComposition(loaf)) throw new Error('loaf is not Composition');
    const parts = loaf.getMakeup();
    const byPath: Record<string, number> = {};
    for (const p of parts) byPath[p.materialPath] = p.fraction;
    expect(byPath[BRAN]).toBeGreaterThan(0);
    expect(byPath[FLOUR]).toBeGreaterThan(0);
    expect(byPath[BRAN]! / (byPath[FLOUR]! + byPath[BRAN]!)).toBeCloseTo(0.28, 6);
  });

  it('⭐ one thing wholly turned into another is the new thing: bread, not "dough, 100 %"', async () => {
    // Nobody recorded what the dough was, so the bread's own row speaks for
    // the loaf (food-and-drink D5) and its label is bread's.
    holder(DOUGH, 3);
    cook.setReachableHeat(500);
    const loaf = await craftAs(cook, { recipeRef: 'bake-loaf', makerMode: 'self' });
    if (!MixinApi.isComposition(loaf)) throw new Error('loaf is not Composition');
    expect(loaf.getMakeup()).toEqual([]);
    if (!MixinApi.isFresh(loaf)) throw new Error('loaf is not Fresh');
    expect(loaf.ingestPayload()!.makeup).toEqual([{ materialPath: BREAD, fraction: 1 }]);
  });
});

// ── one record on every route (food-and-drink W2) ───────────────────────

const MEAT = '/stuff/idea/material/food/comp-meat';
const HONEY = '/stuff/idea/material/food/comp-honey';
const BRASS = '/stuff/idea/material/comp-brass';
const COOK_PATH = '/test/cook-composition';

function meat(kg: number): Provision {
  const m = makeStuff(() => new Provision());
  m.setMaterial(StuffApi.findByTemplatePath<Material>(MEAT)! as unknown as Material);
  m.setMass(Quantity.of(kg, 'kg'));
  ContainmentApi.move(m, room);
  return m;
}

/** Everything a plate remembers, but when it was made. */
function recordOf(out: Stuff): Record<string, unknown> {
  const { craftedAt: _c, ...rest } = BulkableApi.slotFor(out, undefined)!.getPayload()!;
  return rest as Record<string, unknown>;
}

/** Take a vessel out of the kitchen, so the next working claims another. */
function putAway(v: Stuff): void {
  if (MixinApi.isContainable(v)) ContainmentApi.move(v, makeStuff(() => new TestRoom()));
}

async function withRecipes(...rows: Record<string, unknown>[]): Promise<void> {
  store.recipes!.push(
    ...rows.map((r) => ({ toolCapabilities: [], outputTemplate: TROUGH, baseGradeBand: '', outputMaterial: '', ...r })),
  );
  await StuffApi.findByTemplatePath<RecipeCatalogue>(
    '/platform/idea/catalogue/RecipeCatalogue',
  )!.warm();
}

const STEW = {
  recipeId: 'comp-stew',
  name: 'Stew',
  keywords: ['comp-stew'],
  inputSlots: [
    { slot: 'water', category: 'water', minGrade: 'poor', measureL: 1 },
    { slot: 'meat', category: 'meat', minGrade: 'poor', kind: 'item', count: 1 },
  ],
  outputApplication: 'edible',
  outputAppearance: 'a brown stew',
  outputPortionL: 0.4,
  requiresHeatK: 373,
  holdS: 3600,
  medium: 'water',
};

describe('⭐⭐ one record on every route', () => {
  beforeEach(() => {
    material(MEAT, 'meat', ['meat', 'food'], { protein: 200 });
    material(HONEY, 'honey', ['honey', 'food'], { sugar: 800 });
    material('/platform/idea/material/cooked', 'cooked fare', ['cooked', 'food']);
  });

  it('a one-shot dish keeps the liquid it was cooked in', async () => {
    await withRecipes(STEW);
    holder(WATER, 3);
    meat(0.6);
    cook.setReachableHeat(400);
    const plate = await craftAs(cook, { recipeRef: 'comp-stew', makerMode: 'self' });
    // 1 L at 600 kg/m³ beside 0.6 kg of meat: half and half.
    expect(compositionOf(plate)[WATER]).toBeCloseTo(0.5, 9);
    expect(compositionOf(plate)[MEAT]).toBeCloseTo(0.5, 9);
  });

  it('⭐ dough worked with honey is still partly honey', async () => {
    await withRecipes({
      recipeId: 'honey-dough',
      name: 'Honey dough',
      keywords: ['honey-dough'],
      inputSlots: [
        { slot: 'flour', category: 'flour', minGrade: 'fair', measureL: 2 },
        { slot: 'honey', category: 'honey', minGrade: 'fair', measureL: 1 },
      ],
      outputMaterial: DOUGH,
      outputApplication: 'bulk',
    });
    holder(FLOUR, 3);
    holder(HONEY, 2);
    const trough = await craftAs(cook, { recipeRef: 'honey-dough', makerMode: 'self' });
    expect(BulkableApi.slotFor(trough, undefined)!.getMaterialPath()).toBe(DOUGH);
    expect(compositionOf(trough)[HONEY]).toBeCloseTo(1 / 3, 9);
    // …and the bread baked of it too.
    holder(DOUGH, 3, BulkableApi.slotFor(trough, undefined)!.getPayload()!.makeup);
    cook.setReachableHeat(500);
    putAway(trough);
    const loaf = await craftAs(cook, { recipeRef: 'bake-loaf', makerMode: 'self' });
    if (!MixinApi.isComposition(loaf)) throw new Error('loaf is not Composition');
    expect(loaf.fractionOf(HONEY)).toBeCloseTo(1 / 3, 9);
  });

  it('⭐⭐ the same stew by both routes has an equal record', async () => {
    await withRecipes(STEW);
    holder(WATER, 3);
    meat(0.6);
    cook.setReachableHeat(373);
    const oneShot = await craftAs(cook, { recipeRef: 'comp-stew', makerMode: 'self' });
    const bowl = makeStuff(() => new CraftVessel());
    (bowl as unknown as { interiorBulk: boolean }).interiorBulk = true;
    bowl.setInteriorCapacity(Quantity.of(2, 'L'));
    const minted = await CraftingApi.mintFromBuild({
      contributions: [
        { measureL: 1, gradeBand: 'fair', tags: ['water'], materialPath: WATER },
        {
          measureL: 0,
          gradeBand: 'fair',
          kind: 'item',
          count: 1,
          massKg: 0.6,
          tags: ['meat', 'food'],
          materialPath: MEAT,
        },
      ],
      method: null,
      vessel: bowl,
      makerPath: COOK_PATH,
      heatedToK: 373,
    });
    expect(minted).toMatchObject({ ok: true, recipeId: 'comp-stew' });
    expect(recordOf(bowl)).toEqual(recordOf(oneShot));
  });

  it('⭐ a pool worked over too fierce a fire is ruined, and its grade says so', async () => {
    await withRecipes({
      recipeId: 'comp-syrup',
      name: 'Syrup',
      keywords: ['comp-syrup'],
      inputSlots: [
        { slot: 'honey', category: 'honey', minGrade: 'poor', measureL: 1 },
        { slot: 'water', category: 'water', minGrade: 'poor', measureL: 1 },
      ],
      outputMaterial: DOUGH,
      outputApplication: 'bulk',
      requiresHeatK: 340,
      maxHeatK: 400,
      baseGradeBand: 'fine',
    });
    holder(HONEY, 3);
    holder(WATER, 3);
    cook.setReachableHeat(390);
    const good = await craftAs(cook, { recipeRef: 'comp-syrup', makerMode: 'self' });
    expect(BulkableApi.slotFor(good, undefined)!.getPayload()!.grade).toBe('fine');
    putAway(good);
    const second = makeStuffAtPath(() => new CraftVessel(), TROUGH);
    (second as unknown as { interiorBulk: boolean }).interiorBulk = true;
    second.setInteriorCapacity(Quantity.of(20, 'L'));
    ContainmentApi.move(second, room);
    cook.setReachableHeat(700);
    const burnt = await craftAs(cook, { recipeRef: 'comp-syrup', makerMode: 'self' });
    const payload = BulkableApi.slotFor(burnt, undefined)!.getPayload()!;
    expect(payload.dose!.scorchS).toBeGreaterThan(0);
    expect(payload.grade).toBe('poor');
  });

  it('⛔ what is not food is recorded as it always was: every part, and no more', async () => {
    // Alloy, brick, ash, clay, glass: the record of a thing nobody eats is
    // the inputs by mass, whatever its row is called.
    makeStuffAtPath(() => {
      const m = new Material();
      m.setName('brass');
      m.setTags(['brass']);
      m.setDensity(Quantity.of(600, 'kg/m³'));
      return m;
    }, BRASS);
    await withRecipes(
      {
        recipeId: 'comp-cast',
        name: 'Casting',
        keywords: ['comp-cast'],
        inputSlots: [{ slot: 'flour', category: 'flour', minGrade: 'fair', measureL: 1 }],
        outputTemplate: LOAF,
        outputMaterial: BRASS,
        outputApplication: 'tangible',
      },
      {
        recipeId: 'comp-lye',
        name: 'Lye',
        keywords: ['comp-lye'],
        inputSlots: [
          { slot: 'flour', category: 'flour', minGrade: 'fair', measureL: 1 },
          { slot: 'water', category: 'water', minGrade: 'fair', measureL: 1 },
        ],
        outputMaterial: BRASS,
        outputApplication: 'bulk',
      },
    );
    holder(FLOUR, 3);
    holder(WATER, 3);
    const cast = await craftAs(cook, { recipeRef: 'comp-cast', makerMode: 'self' });
    if (!MixinApi.isComposition(cast)) throw new Error('casting is not Composition');
    expect(cast.getMakeup()).toEqual([{ materialPath: FLOUR, fraction: 1 }]);
    const lye = await craftAs(cook, { recipeRef: 'comp-lye', makerMode: 'self' });
    expect(BulkableApi.slotFor(lye, undefined)!.getPayload()).toEqual({
      grade: 'fair',
      maker: COOK_PATH,
      craftedAt: expect.any(Number),
    });
  });
});

// ── what heat does to the parts, and what a piece keeps (food-and-drink W4) ──

const BURNS = { taste: 'burnt', amount: 45 };
const MEAT_CHANGES: KineticSpec[] = [
  {
    key: 'browning',
    order: 1,
    rate: [[415, 0], [450, 4.5], [500, 250]],
    flavor: { gains: [{ taste: 'umami', amount: 1 }] },
  },
  {
    key: 'charring',
    order: 1,
    rate: [[500, 0], [600, 20], [900, 1000]],
    flavor: { gains: [BURNS] },
  },
];

describe('⭐⭐ heat is recorded on the part it was done to', () => {
  const ROAST = {
    recipeId: 'comp-roast',
    name: 'Roast',
    keywords: ['comp-roast'],
    inputSlots: [
      { slot: 'honey', category: 'honey', minGrade: 'poor', measureL: 0.1 },
      { slot: 'meat', category: 'meat', minGrade: 'poor', kind: 'item', count: 1 },
    ],
    outputApplication: 'edible',
    outputPortionL: 0.4,
    requiresHeatK: 450,
    maxHeatK: 520,
    holdS: 1200,
  };

  beforeEach(() => {
    makeStuffAtPath(() => {
      const m = new SolidFood();
      m.setName('meat');
      m.setTags(['meat', 'food']);
      m.setDensity(Quantity.of(600, 'kg/m³'));
      m.setTastes([{ type: 'umami', amount: 2 }]);
      m.setKinetics(MEAT_CHANGES);
      return m;
    }, MEAT);
    material(HONEY, 'honey', ['honey', 'food'], { sugar: 800 });
    material('/platform/idea/material/cooked', 'cooked fare', ['cooked', 'food']);
  });

  const makeupOf = (v: Stuff) => BulkableApi.slotFor(v, undefined)!.getPayload()!.makeup;
  const meatOf = (v: Stuff) =>
    BulkableApi.slotFor(v, undefined)!.getPayload()!.makeup!.find((e) => e.materialPath === MEAT)!;

  /** The same roast, by hand: banked, heated to `heatK`, and plated. */
  async function byHand(heatK: number): Promise<Stuff> {
    const bowl = makeStuff(() => new CraftVessel());
    (bowl as unknown as { interiorBulk: boolean }).interiorBulk = true;
    bowl.setInteriorCapacity(Quantity.of(2, 'L'));
    const minted = await CraftingApi.mintFromBuild({
      contributions: [
        { measureL: 0.1, gradeBand: 'fair', tags: ['honey', 'food'], materialPath: HONEY },
        { measureL: 0, gradeBand: 'fair', kind: 'item', count: 1, massKg: 0.6, tags: ['meat', 'food'], materialPath: MEAT },
      ],
      method: null,
      vessel: bowl,
      makerPath: COOK_PATH,
      heatedToK: heatK,
    });
    expect(minted).toMatchObject({ ok: true, recipeId: 'comp-roast' });
    return bowl;
  }

  it('⭐⭐ the same roast over the same fire is as brown by either route', async () => {
    await withRecipes(ROAST);
    holder(HONEY, 1);
    meat(0.6);
    cook.setReachableHeat(470);
    const oneShot = await craftAs(cook, { recipeRef: 'comp-roast', makerMode: 'self' });
    expect(meatOf(oneShot).changes!.browning).toBeGreaterThan(0.5);
    expect(makeupOf(await byHand(470))).toEqual(makeupOf(oneShot));
    // Honey has nothing to brown by, and its entry says nothing.
    const honey = BulkableApi.slotFor(oneShot, undefined)!
      .getPayload()!
      .makeup!.find((e) => e.materialPath === HONEY)!;
    expect(Object.keys(honey).sort()).toEqual(['fraction', 'materialPath']);
  });

  it('⭐ too fierce a fire chars it, by either route', async () => {
    await withRecipes(ROAST);
    holder(HONEY, 1);
    meat(0.6);
    cook.setReachableHeat(560);
    const oneShot = await craftAs(cook, { recipeRef: 'comp-roast', makerMode: 'self' });
    expect(meatOf(oneShot).changes!.charring).toBeGreaterThan(0.9);
    expect(makeupOf(await byHand(560))).toEqual(makeupOf(oneShot));
  });

  it('⭐ a brown roast put in a wet pot stays brown, and thins with raw meat beside it', async () => {
    await withRecipes(STEW);
    holder(WATER, 3);
    const roast = meat(0.6);
    roast.setMakeup([{ materialPath: MEAT, fraction: 1, changes: { browning: 0.8 } }]);
    cook.setReachableHeat(373);
    const stew = await craftAs(cook, { recipeRef: 'comp-stew', makerMode: 'self' });
    expect(meatOf(stew).changes).toEqual({ browning: 0.8 });
    const cut = MaterialApi.materials().need(MEAT);
    const half = MaterialApi.foldMakeup([
      { material: cut, kg: 1, makeup: [{ ...meatOf(stew), fraction: 1 }] },
      { material: cut, kg: 1 },
    ]);
    expect(half[0]!.changes!.browning).toBeCloseTo(0.4, 9);
  });

  it('⭐ roasted beans through a quern are roasted still: ground is the same matter', async () => {
    await withRecipes({
      recipeId: 'comp-grind',
      name: 'Grind',
      keywords: ['comp-grind'],
      inputSlots: [{ slot: 'whole', category: 'meat', minGrade: 'poor', kind: 'item', count: 1 }],
      outputTemplate: LOAF,
      outputMaterial: MEAT,
      outputApplication: 'tangible',
    });
    const roast = meat(0.6);
    roast.setMakeup([{ materialPath: MEAT, fraction: 1, changes: { browning: 0.8 } }]);
    const ground = await craftAs(cook, { recipeRef: 'comp-grind', makerMode: 'self' });
    if (!MixinApi.isComposition(ground)) throw new Error('not Composition');
    expect(ground.getMakeup()).toEqual([{ materialPath: MEAT, fraction: 1, changes: { browning: 0.8 } }]);
  });
});

describe('⭐⭐ a piece keeps the poison and the smoke it was made with (D14)', () => {
  /** A dough gone properly off. */
  function badDough(): void {
    const m = StuffApi.findByTemplatePath<Food>(DOUGH)!;
    m.setSpoilActivationEnergy(Quantity.of(55000, 'J/mol'));
    m.setWaterActivity(0.96);
    const trough = holder(DOUGH, 3);
    new Freshness(BulkableApi.slotFor(trough, undefined)!).stampLoad(0.9);
  }
  const poisonIn = (food: Provision, kg: number): number =>
    MaterialApi.blendToxicity(food.ingestPayload(), food.getMaterial(), food.getMass().rawValue(), kg)
      .filter((t) => t.type === 'ptomaine')
      .reduce((sum, t) => sum + t.amount, 0);

  it('⭐ a loaf baked of spoiled dough is sterile and still carries the dose, and names its baker', async () => {
    badDough();
    cook.setReachableHeat(500);
    const loaf = (await craftAs(cook, { recipeRef: 'bake-loaf', makerMode: 'self' })) as Provision;
    expect(loaf.getMicrobialLoad()).toBeCloseTo(0, 3);
    const dose = MaterialApi.spoilageDoseFor(0.9)!;
    expect(loaf.getImparted().formedToxins).toEqual([expect.objectContaining({ type: 'ptomaine' })]);
    expect(loaf.getImparted().formedToxins![0]!.amount).toBeCloseTo(dose.amount, 3);
    expect(loaf.ingestPayload()!.maker).toBe(COOK_PATH);
  });

  it('⭐⭐ and the bites of it add up to the loaf', async () => {
    badDough();
    cook.setReachableHeat(500);
    const loaf = (await craftAs(cook, { recipeRef: 'bake-loaf', makerMode: 'self' })) as Provision;
    const kg = loaf.getMass().rawValue();
    const whole = poisonIn(loaf, kg);
    expect(whole).toBeGreaterThan(0);
    let eaten = 0;
    for (let i = 0; i < 4; i += 1) {
      eaten += poisonIn(loaf, kg / 4);
      await loaf.takeBite(kg / 4);
    }
    expect(eaten).toBeCloseTo(whole, 6);
  });

  it('⭐ smoke goes on a cut as it went into a pot, and a fresh loaf keeps nothing at all', async () => {
    const SMOKE = '/base-library/aromas/works/smoke';
    await withRecipes({
      recipeId: 'comp-smoke',
      name: 'Smoked dough',
      keywords: ['comp-smoke'],
      inputSlots: [{ slot: 'dough', category: 'dough', minGrade: 'fair', measureL: 1 }],
      outputTemplate: LOAF,
      outputMaterial: BREAD,
      outputApplication: 'tangible',
      imparts: [{ type: SMOKE, amount: 8 }],
    });
    holder(DOUGH, 3);
    const smoked = (await craftAs(cook, { recipeRef: 'comp-smoke', makerMode: 'self' })) as Provision;
    expect(smoked.ingestPayload()!.dissolvedAromatics).toEqual([{ type: SMOKE, amount: 8 }]);
    cook.setReachableHeat(500);
    const plain = (await craftAs(cook, { recipeRef: 'bake-loaf', makerMode: 'self' })) as Provision;
    expect(plain.imparted).toEqual({ cookedAtK: 480 });
  });
});
