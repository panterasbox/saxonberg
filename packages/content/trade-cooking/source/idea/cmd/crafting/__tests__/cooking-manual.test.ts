/**
 * The by-hand cooking path — add / stir / heat / plate over the cook pot
 * (the shaker's role at the hearth). Covers: the discrete-ingredient
 * `add` branch (consumes the item at completion, banks an
 * item-contribution — conservation at add-time); heat latches the
 * hearth's K on the pot; plate reverse-matches and fills the dish with
 * the recipe's authored food material at the portion; an off-spec build
 * mints the generic pot-luck.
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import PourController from '@saxonberg/server/mud/platform/idea/cmd/bulk/PourController';
import StirController from '@saxonberg/server/mud/platform/idea/cmd/crafting/StirController';
import HeatController from '@saxonberg/server/mud/platform/idea/cmd/crafting/HeatController';
import PlateController from '../PlateController';
import { SchedulerApi } from '@saxonberg/server/mud/api/scheduler';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { CraftingApi } from '@saxonberg/server/mud/api/crafting';
import { BulkableApi } from '@saxonberg/server/mud/api/bulk';
import { ExecutionContextApi } from '@saxonberg/server/mud/api/execution-context';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import CookPot from '../../../../thing/CookPot';
import CraftVessel from '@saxonberg/server/mud/platform/thing/CraftVessel';
import Provision from '@saxonberg/server/mud/platform/thing/Provision';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import type Material from '@saxonberg/server/mud/lib/material/Material';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import { BlendLabel } from '@saxonberg/server/mud/lib/metabolism/BlendLabel';
import { BlendIdentity } from '@saxonberg/server/mud/lib/craft/BlendIdentity';
import {
  TestActor,
  VEG,
  MEAT,
  COOKED,
  standUpBranchHarness,
  makeContext,
  ref,
  completeStep,
  makeLitOven,
  makeStock,
  registerMaterial,
  type BranchHarness,
} from '@saxonberg/server/mud/platform/idea/cmd/crafting/__tests__/branch-fixtures';
import {
  makeStuff,
  makeStuffAtPath,
} from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { TestHarnessApi } from '@saxonberg/server/mud/api/test-harness';

/** Run a controller execute with `actor` tagged as the acting author. */
async function executeAs(
  who: Stuff,
  fn: () => void | Promise<void>,
): Promise<void> {
  await ExecutionContextApi.runRoot(null, 'test', async () => {
    ExecutionContextApi.tagActingAuthor(who);
    await fn();
  }, { acting: { boundary: 'test' } });
}

let seq = 0;
let harness: BranchHarness;
let room: TestActor;
let actor: TestActor;
let pot: CookPot;

function makeDish(): CraftVessel {
  const d = makeStuff(() => new CraftVessel());
  (d as unknown as { interiorBulk: boolean }).interiorBulk = true;
  d.setInteriorCapacity(Quantity.of(0.6, 'L'));
  return d;
}

async function addIngredient(item: Stuff, amount?: string): Promise<void> {
  // To hand, as whatever a line can name is.
  if (MixinApi.isContainable(item) && item.getContainer() === null) ContainmentApi.move(item, room);
  await executeAs(actor, () =>
    ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new PourController()).execute({ source: ref(item, 'x'), target: ref(pot, 'pot'), ...(amount ? { amount } : {}) } as never, ctx$)))(makeContext(actor, room, `add ${item.getPresentation()}`)),
  );
  await completeStep(3000);
}

beforeEach(async () => {
  harness = await standUpBranchHarness();
  room = makeStuff(() => new TestActor());
  actor = makeStuffAtPath(() => new TestActor(), `/platform/agent/Avatar/cook-${seq++}`);
  ContainmentApi.move(actor, room);
  pot = makeStuff(() => new CookPot());
  ContainmentApi.move(pot, room);
});

afterEach(() => {
  SchedulerApi._clearAllForTesting();
  WorldClockApi._resetForTesting();
  vi.restoreAllMocks();
});

describe('the by-hand cooking path', () => {
  it('add consumes the ingredient at completion and banks an item-contribution', async () => {
    const veg = makeStock(VEG, 0.6);
    ContainmentApi.move(veg, room);

    await executeAs(actor, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new PourController()).execute({ source: ref(veg, 'veg'), target: ref(pot, 'pot') } as never, ctx$)))(makeContext(actor, room, 'add vegetables')),
    );
    // Not at dispatch —
    expect(veg.isDestroyed()).toBe(false);
    expect(pot.isBuildEmpty()).toBe(true);
    await completeStep(3000);
    // — at completion: item consumed, contribution banked.
    expect(veg.isDestroyed()).toBe(true);
    const c = pot.getContributions();
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ kind: 'item', count: 1, gradeBand: 'fair' });
    expect(c[0]!.tags).toContain('vegetable');
  });

  it('⭐ a PROVISION is an ingredient — food carries a maker and is still food (dairy, found by the drive)', async () => {
    // `Provision` composes Crafted, and the guard against adding a
    // finished good refused every food item until it asked whether the
    // thing was edible. The cookhouse's roots ARE provisions.
    const veg = makeStuff(() => new Provision());
    veg.setMass(Quantity.of(0.6, 'kg'));
    veg.setMaterial(StuffApi.findByTemplatePath<Material>(VEG) as unknown as Material);
    ContainmentApi.move(veg, room);
    await addIngredient(veg);
    expect(veg.isDestroyed()).toBe(true);
    expect(pot.getContributions()).toHaveLength(1);
  });

  it('⭐ `--amount` measures a cup out of a sack, and the sack stays', async () => {
    const sack = makeStock(VEG, 25);
    ContainmentApi.move(sack, room);
    const density = (StuffApi.findByTemplatePath<Material>(VEG) as unknown as Material).getDensity().rawValue() || 1000;
    await addIngredient(sack, '0.5L');
    const kg = (0.5 * density) / 1000;
    expect(pot.getContributions()[0]!.massKg).toBeCloseTo(kg, 6);
    expect(sack.isDestroyed()).toBe(false);
    expect(sack.getMass().rawValue()).toBeCloseTo(25 - kg, 6);
  });

  it('add/stir/heat/plate mints the stew at the authored portion', async () => {
    ContainmentApi.move(makeLitOven(), room); // 500 K ≥ the 373 K gate
    const dish = makeDish();
    ContainmentApi.move(dish, room);
    await addIngredient(makeStock(VEG, 0.6));
    await addIngredient(makeStock(VEG, 0.6));
    await addIngredient(makeStock(MEAT, 0.4));

    await executeAs(actor, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new StirController()).execute({ vessel: ref(pot, 'pot') } as never, ctx$)))(makeContext(actor, room, 'stir pot')),
    );
    await completeStep(4000);

    await executeAs(actor, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new HeatController()).execute({ target: ref(pot, 'pot') } as never, ctx$)))(makeContext(actor, room, 'heat pot')),
    );
    await completeStep(4000);
    expect(pot.getHeatedToK()).toBeCloseTo(500, 6);

    await executeAs(actor, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new PlateController()).execute({ vessel: ref(pot, 'pot'), dish: ref(dish, 'dish') } as never, ctx$)))(makeContext(actor, room, 'plate pot into dish')),
    );
    await completeStep(2500);

    const slot = BulkableApi.slotFor(dish, undefined)!;
    // The DERIVED blend: the one generic cooked base + a per-instance
    // payload — identity from the recipe, macros summed from the inputs
    // (macros in = macros out). No per-dish material row exists.
    // ⭐ The record is by mass (ceramics re-plan R1-D1), and a banked item
    // weighs what it weighed going in (R1-D7): 1.2 kg of roots and 0.4 kg
    // of meat. A row's amounts are per kilogram, so the label over the 1.6 kg
    // that went in is three parts roots (17000 carb) and one of meat (26000).
    const IN_KG = 1.6;
    expect(slot.getMaterialPath()).toBe(COOKED);
    const payload = slot.getPayload()!;
    expect(BlendIdentity.nameOf(payload, null)).toBe('Hearty Stew');
    expect(BlendIdentity.appearanceOf(payload, null)).toMatch(/thick brown stew/);
    const amounts = new BlendLabel(payload, null).amounts(IN_KG);
    expect(amounts.carb).toBeCloseTo(17000 * 0.75 * IN_KG, 6);
    expect(amounts.protein).toBeCloseTo(26000 * 0.25 * IN_KG, 6);
    expect(payload.makeup?.map((e) => e.materialPath)).toEqual([VEG, MEAT]);
    expect(payload.makeup?.[0]?.fraction).toBeCloseTo(0.75, 9);
    expect(payload.makeup?.[1]?.fraction).toBeCloseTo(0.25, 9);
    expect(new BlendLabel(payload, null).isEdible()).toBe(true);
    expect(slot.getAmount().rawValue()).toBeCloseTo(0.4, 9); // the portion
    // The stew's mark is its payload's (matter-model-overlaps D2).
    expect(payload.recipeId).toBe('hearty-stew');
    expect(payload.grade).toBeDefined();
    expect(pot.isBuildEmpty()).toBe(true); // cleared by the mint
  });

  it('an off-spec build mints the generic pot-luck', async () => {
    ContainmentApi.move(makeLitOven(), room);
    const dish = makeDish();
    ContainmentApi.move(dish, room);
    await addIngredient(makeStock(VEG, 0.6)); // one veg — no recipe matches

    await executeAs(actor, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new HeatController()).execute({ target: ref(pot, 'pot') } as never, ctx$)))(makeContext(actor, room, 'heat pot')),
    );
    await completeStep(4000);
    await executeAs(actor, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new PlateController()).execute({ vessel: ref(pot, 'pot'), dish: ref(dish, 'dish') } as never, ctx$)))(makeContext(actor, room, 'plate pot into dish')),
    );
    await completeStep(2500);

    const slot = BulkableApi.slotFor(dish, undefined)!;
    // Off-spec still conserves: the generic base named by its own row,
    // the macros honestly summed from what actually went in.
    expect(slot.getMaterialPath()).toBe(COOKED);
    // ⭐ No recipe on the off-spec path — so the identity falls back to
    // the generic base Material, which is the whole point of the branch.
    expect(
      BlendIdentity.nameOf(slot.getPayload()!, slot.getMaterial()),
    ).toBe('cooked fare');
    // All veg: a quarter kilogram of it holds a quarter of its row's figure.
    expect(
      new BlendLabel(slot.getPayload()!, slot.getMaterial()).amounts(0.25),
    ).toEqual({ carb: 17000 * 0.25 });
    expect(slot.getAmount().rawValue()).toBeGreaterThan(0);
    expect(slot.getPayload()?.recipeId).toBeUndefined();
  });

  /** Take the pot to the fire, and plate it. */
  async function heat(): Promise<void> {
    await executeAs(actor, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new HeatController()).execute({ target: ref(pot, 'pot') } as never, ctx$)))(makeContext(actor, room, 'heat pot')),
    );
    await completeStep(4000);
  }
  async function plate(): Promise<ReturnType<typeof BulkableApi.slotFor>> {
    const dish = makeDish();
    ContainmentApi.move(dish, room);
    await executeAs(actor, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new PlateController()).execute({ vessel: ref(pot, 'pot'), dish: ref(dish, 'dish') } as never, ctx$)))(makeContext(actor, room, 'plate pot into dish')),
    );
    await completeStep(2500);
    return BulkableApi.slotFor(dish, undefined);
  }
  /** Teach the cookhouse one more recipe. */
  async function recipe(row: Record<string, unknown>): Promise<void> {
    harness.store.recipes!.push(row);
    CraftingApi.recipes().invalidateCache();
    await CraftingApi.recipes().warm();
  }
  const PLATED = { outputTemplate: '/goods/tableware/thing/plated-dish', outputApplication: 'edible', outputPortionL: 0.4 };

  it('⭐⭐ toppings tipped in by hand are the dish with its toppings, not leftovers', async () => {
    registerMaterial('/nature/idea/material/food/olive', 'olive', ['food', 'topping'], { edible: true });
    await recipe({
      recipeId: 'dressed-cut', name: 'Dressed Cut', keywords: ['dressed-cut'],
      inputSlots: [
        { slot: 'meat', category: 'meat', minGrade: 'fair', kind: 'item' },
        { slot: 'topping', category: 'topping', minGrade: 'fair', kind: 'item', upTo: 2 },
      ],
      ...PLATED, outputAppearance: 'a dressed cut', requiresHeatK: 373,
    });
    ContainmentApi.move(makeLitOven(), room);
    await addIngredient(makeStock(MEAT, 0.4));
    const olive = makeStock('/nature/idea/material/food/olive', 0.05);
    olive.setShortDescription('black olive');
    await addIngredient(olive);
    await heat();
    const dressed = await plate();
    expect(dressed!.getPayload()).toMatchObject({
      recipeId: 'dressed-cut',
      choices: ['black olives'],
      appearance: 'a dressed cut with black olives',
    });
    // And none is the plain dish.
    await addIngredient(makeStock(MEAT, 0.4));
    await heat();
    expect((await plate())!.getPayload()).toMatchObject({ recipeId: 'dressed-cut', appearance: 'a dressed cut' });
  });

  it('⭐⭐ two stretches at the fire, with something added between them, is a staged dish', async () => {
    await recipe({
      recipeId: 'two-fires', name: 'Two Fires', keywords: ['two-fires'],
      inputSlots: [
        { slot: 'meat', category: 'meat', minGrade: 'fair', kind: 'item' },
        { slot: 'root', category: 'vegetable', minGrade: 'fair', kind: 'item' },
      ],
      ...PLATED,
      stages: [{ requiresHeatK: 450, holdS: 60 }, { requiresHeatK: 373, holdS: 3600 }],
    });
    ContainmentApi.move(makeLitOven(), room);
    await addIngredient(makeStock(MEAT, 0.4));
    await heat();
    await addIngredient(makeStock(VEG, 0.4));
    await heat();
    expect(pot.getHeats().map((h) => h.after)).toEqual([1, 2]);
    expect((await plate())!.getPayload()?.recipeId).toBe('two-fires');
    // Once at the fire is not twice.
    await addIngredient(makeStock(MEAT, 0.4));
    await addIngredient(makeStock(VEG, 0.4));
    await heat();
    expect((await plate())!.getPayload()?.recipeId).toBeUndefined();
  });
});
