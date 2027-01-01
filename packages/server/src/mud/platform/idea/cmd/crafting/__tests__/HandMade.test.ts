/**
 * A first time by hand: dough turned onto a sheet is a
 * loaf and not bread in a dish, the recipe that asked more exactly wins it, and
 * barley laid in a malting floor's water is steeped and learned.
 */

import '../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import SteepController from '../SteepController';
import { CraftingApi } from '../../../../../api/crafting';
import { MaterialApi } from '../../../../../api/material';
import { CommandApi } from '../../../../../api/command';
import { ContainmentApi } from '../../../../../api/containment';
import { ExecutionContextApi } from '../../../../../api/execution-context';
import { MixinApi } from '../../../../../api/mixin';
import { SchedulerApi } from '../../../../../api/scheduler';
import { StuffApi } from '../../../../../api/stuff';
import { TestHarnessApi } from '../../../../../api/test-harness';
import { WorldClockApi } from '../../../../../api/worldclock';
import { BulkableMixin } from '../../../../../lib/bulk/Bulkable';
import { ManualBuildMixin } from '../../../../../lib/craft/ManualBuild';
import type Material from '../../../../../lib/material/Material';
import Location from '../../../../../lib/place/Location';
import { ContainerMixin } from '../../../../../lib/spatial/Container';
import { PerceptionApi } from '../../../../../api/perception';
import { Quantity } from '../../../../../lib/quantity';
import Good from '../../../../../lib/stuff/Good';
import { StackableMixin } from '../../../../../lib/stuff/Stackable';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import { makeStuff, makeStuffAtPath } from '../../../../../lib/security/__tests__/test-setup';
import Crop from '../../../../thing/Crop';
import Vat from '../../../../thing/Vat';
import {
  LOAF_T,
  TestActor,
  completeStep,
  makeContext,
  makeLitOven,
  ref,
  registerMaterial,
  standUpBranchHarness,
  type BranchHarness,
} from './branch-fixtures';

class Holder extends BulkableMixin(Good) {
  static _mixinName = 'HandMadeHolder';
  public override interiorBulk = true;
}
class Sheet extends ManualBuildMixin(BulkableMixin(Good)) {
  static _mixinName = 'HandMadeSheet';
  public override interiorBulk = true;
}
/** A river one floats on: a place that holds what it is made of. */
class Water extends BulkableMixin(Location) {
  static _mixinName = 'HandMadeWater';
  public override interiorBulk = true;
}
class Boat extends ContainerMixin(Good) {
  static _mixinName = 'HandMadeBoat';
}
class Olives extends StackableMixin(Good) {
  static _mixinName = 'HandMadeOlives';
}

const F = '/nature/idea/material/_hand';
let harness: BranchHarness;
let room: TestActor;
let actor: TestActor;
let seq = 0;

function holding<T extends Holder | Sheet | Vat>(vessel: T, material: string, liters: number, capacity = 40): T {
  vessel.setInteriorCapacity(Quantity.of(capacity, 'L'));
  if (liters > 0) {
    vessel.setBulkMaterial('interior', StuffApi.findByTemplatePath<Material>(`${F}/${material}`)!);
    vessel.setBulkAmount('interior', Quantity.of(liters, 'L'));
  }
  ContainmentApi.move(vessel, room);
  return vessel;
}

async function pour(source: Stuff, into: Sheet, amount?: string): Promise<void> {
  const answer = await into.receivePour({ by: actor, source, ...(amount ? { amount } : {}) });
  expect(answer.ok).toBe(true);
  if (answer.ok) expect((await answer.onComplete()).ok).toBe(true);
}

function asActor<T>(fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(null, 'hand-made.test', () => {
    ExecutionContextApi.tagActingAuthor(actor);
    return fn();
  }, { acting: { boundary: 'test' } }) as Promise<T>;
}

const BREAD = {
  toolCapabilities: [], outputTemplate: LOAF_T, outputApplication: 'tangible',
  outputMaterial: `${F}/bread`, requiresHeatK: 480, maxHeatK: 560, discipline: 'cooking',
};

beforeEach(async () => {
  harness = await standUpBranchHarness();
  room = makeStuff(() => new TestActor());
  actor = makeStuffAtPath(() => new TestActor(), `/platform/agent/Avatar/hand-${seq++}`);
  ContainmentApi.move(actor, room);
  registerMaterial(`${F}/water`, 'water', ['liquid', 'water', 'solvent']);
  registerMaterial(`${F}/dough`, 'dough', ['food', 'dough'], { edible: true });
  registerMaterial(`${F}/proofed`, 'proofed dough', ['food', 'dough', 'proofed-dough'], { edible: true });
  for (const d of ['dough', 'proofed']) {
    StuffApi.findByTemplatePath<Material>(`${F}/${d}`)!.setDensity(Quantity.of(620, 'kg/m³'));
  }
  registerMaterial(`${F}/bread`, 'bread', ['food', 'bread'], { edible: true });
  registerMaterial(`${F}/barley`, 'barley grain', ['food', 'grain', 'barley'], { edible: true });
  registerMaterial(`${F}/steeped`, 'steeped barley', ['food', 'steeped-barley'], { edible: true });
  harness.store.recipes!.push(
    // The broader recipe first: catalogue order would give it the loaf.
    { recipeId: 'flatbread', name: 'Flatbread', keywords: ['flatbread'], ...BREAD, holdS: 300,
      inputSlots: [{ slot: 'dough', category: 'dough', minGrade: 'poor', measureL: 0.5 }] },
    { recipeId: 'lean-loaf', name: 'Lean Loaf', keywords: ['loaf'], ...BREAD, holdS: 1800,
      inputSlots: [{ slot: 'dough', category: 'proofed-dough', minGrade: 'poor', measureL: 1 }] },
    { recipeId: 'steep-barley', name: 'Steep barley', keywords: ['steep'], discipline: 'cooking',
      inputSlots: [
        { slot: 'barley', kind: 'item', category: 'barley', minGrade: 'poor', count: 1 },
        { slot: 'water', category: 'water', minGrade: 'poor', measureL: 20 },
      ],
      outputApplication: 'bulk', outputTemplate: '/x/floor', outputMaterial: `${F}/steeped` },
  );
  CraftingApi.recipes().invalidateCache();
  await CraftingApi.recipes().warm();
});

afterEach(() => {
  SchedulerApi._clearAllForTesting();
  WorldClockApi._resetForTesting();
  vi.restoreAllMocks();
});

describe('a pour that takes its time', () => {
  it('⭐ the water a boat is on is to hand at its end, as it was at its beginning', async () => {
    const river = makeStuff(() => new Water());
    river.setInteriorCapacity(Quantity.of(40, 'L'));
    river.setBulkMaterial('interior', StuffApi.findByTemplatePath<Material>(`${F}/water`)!);
    river.setBulkAmount('interior', Quantity.of(30, 'L'));
    const boat = makeStuff(() => new Boat());
    ContainmentApi.move(boat, river);
    ContainmentApi.move(actor, boat);
    const pot = makeStuff(() => new Sheet());
    pot.setInteriorCapacity(Quantity.of(2, 'L'));
    pot.addContribution({ kind: 'item', category: 'barley', gradeBand: 'fair', materialPath: `${F}/barley`, measureL: 0, massKg: 0.1 });
    ContainmentApi.move(pot, boat);
    // Not a thing in reach: it is the place.
    expect(PerceptionApi.canReach(actor, river)).toBe(false);
    await pour(river, pot, '1L');
    // …and gone ashore before it was done, it comes to nothing.
    const answer = await pot.receivePour({ by: actor, source: river, amount: '1L' });
    ContainmentApi.move(actor, room);
    expect(answer.ok && (await answer.onComplete()).ok).toBe(false);
  });
});

describe('⭐ so much off a heap', () => {
  it('as many as come to it, and the rest stay a heap', async () => {
    registerMaterial(`${F}/olive`, 'olive', ['food', 'olive'], { edible: true });
    const olive = StuffApi.findByTemplatePath<Material>(`${F}/olive`)!;
    olive.setDensity(Quantity.of(1000, 'kg/m³'));
    const heap = makeStuff(() => new Olives());
    heap.setMaterial(olive);
    heap.setMass(Quantity.of(0.005, 'kg'));
    heap.setQuantity(40);
    ContainmentApi.move(heap, room);
    const some = makeStuff(() => new Olives());
    some.setMaterial(olive);
    some.setMass(Quantity.of(0.005, 'kg'));
    const split = vi.spyOn(heap, 'split').mockImplementation(async (n) => {
      heap.setQuantity(heap.getQuantity() - n);
      some.setQuantity(n);
      return some as never;
    });
    const pot = holding(makeStuff(() => new Sheet()), 'dough', 0);
    await pour(heap, pot, '52g');
    expect(split).toHaveBeenCalledWith(11);
    expect(heap.getQuantity()).toBe(29);
    expect(pot.getContributions()).toMatchObject([{ kind: 'item', count: 11 }]);
    expect(pot.getContributions()[0]!.massKg).toBeCloseTo(0.055, 9);
    // …and more than there are is the heap.
    await pour(heap, pot, '2kg');
    expect(pot.getContributions()).toMatchObject([{ count: 11 }, { count: 29 }]);
    expect(heap.isDestroyed()).toBe(true);
    const trough = holding(makeStuff(() => new Holder()), 'dough', 5);
    expect(await pot.receivePour({ by: actor, source: trough, amount: 'lots' })).toMatchObject({ reason: 'not-a-measure' });
  });
});

describe('⛔ a pour that took its time', () => {
  it('takes nothing from a jug that has been carried off, and does from one that is still there', async () => {
    const elsewhere = makeStuff(() => new TestActor());
    const pot = holding(makeStuff(() => new Sheet()), 'dough', 0);
    const jug = holding(makeStuff(() => new Holder()), 'water', 2);
    pot.addContribution({ measureL: 0.1, gradeBand: 'fair', kind: 'bulk', tags: ['dough'], madeBy: [], word: 'dough' } as never);
    const answer = await pot.receivePour({ by: actor, source: jug });
    if (!answer.ok) throw new Error(answer.reason);
    ContainmentApi.move(jug, elsewhere);
    expect(await answer.onComplete()).toMatchObject({ ok: false, reason: 'ingredient-gone' });
    expect(jug.getBulkAmount('interior').rawValue()).toBe(2);
    expect(pot.getContributions()).toHaveLength(1);
    ContainmentApi.move(jug, room);
    expect(await answer.onComplete()).toMatchObject({ ok: true });
  });
});

describe('⭐⭐ the first loaf', () => {
  async function bakeByHand(dough: string, amount: string) {
    ContainmentApi.move(makeLitOven(), room);
    const trough = holding(makeStuff(() => new Holder()), dough, 5);
    const sheet = holding(makeStuff(() => new Sheet()), dough, 0);
    await pour(trough, sheet, amount);
    expect(await sheet.readyToFinish()).toBe(true);
    sheet.takeHeat(actor.reachableHeatK());
    // No dish: a loaf is a thing.
    return asActor(() =>
      CraftingApi.mintFromBuild({ contributions: [...sheet.getContributions()], heats: sheet.getHeats(), heatedToK: sheet.getHeatedToK() }),
    );
  }

  it('proofed dough is a lean loaf before it is a flatbread, and it comes to the hand', async () => {
    const out = await bakeByHand('proofed', '1L');
    expect(out).toMatchObject({ ok: true, recipeId: 'lean-loaf', learned: true });
    if (!out.ok) return;
    const loaf = out.output;
    expect(MixinApi.isBulkable(loaf)).toBe(false);
    expect(MixinApi.isContainable(loaf) && loaf.getContainer()).toBe(actor);
    expect(MixinApi.isCrafted(loaf) && loaf.getRecipe()).toBe('lean-loaf');
    expect(MixinApi.isTangible(loaf) && loaf.getMaterial()?.getTemplatePath()).toBe(`${F}/bread`);
    expect(MixinApi.isTangible(loaf) && loaf.getMass().rawValue()).toBeCloseTo(0.62, 6);
  });

  it('⛔ and it still is when a pack brings a dozen more proofed doughs: the roster is never counted', async () => {
    for (let i = 0; i < 12; i++) registerMaterial(`${F}/other-${i}`, `other ${i}`, ['food', 'proofed-dough'], { edible: true });
    const counted = vi.spyOn(MaterialApi, 'findByTag');
    expect(await bakeByHand('proofed', '1L')).toMatchObject({ ok: true, recipeId: 'lean-loaf' });
    expect(counted).not.toHaveBeenCalled();
  });

  it('raw dough is a flatbread, and a scrap of proofed dough is one too', async () => {
    expect(await bakeByHand('dough', '0.5L')).toMatchObject({ ok: true, recipeId: 'flatbread' });
    expect(await bakeByHand('proofed', '0.3L')).toMatchObject({ ok: true, recipeId: 'flatbread' });
  });
});

describe('⭐⭐ barley, steeped', () => {
  async function steep(floor: Vat, meanwhile?: (crop: Crop) => Promise<void> | void): Promise<{ crop: Crop }> {
    const crop = makeStuff(() => new Crop());
    crop.setShortDescription('sack of barley');
    crop.setMass(Quantity.of(25, 'kg'));
    crop.setMaterial(StuffApi.findByTemplatePath<Material>(`${F}/barley`)!);
    ContainmentApi.move(crop, room);
    const ctx = makeContext(actor, room, 'steep barley in floor');
    const steeping = makeStuff(() => new SteepController());
    await asActor(() =>
      TestHarnessApi.actAs(actor, () =>
        steeping.execute({ solute: ref(crop, 'barley'), vessel: ref(floor, 'floor') } as never, ctx),
      ) as Promise<void>,
    );
    // ⚠ The game does this: the dispatch ends long before the steeping does.
    await StuffApi.destruct(steeping);
    await meanwhile?.(crop);
    await completeStep(60_000);
    await new Promise((r) => setTimeout(r, 50));
    return { crop };
  }

  it('the water and the sack become the bed, and the hands have learned it', async () => {
    const floor = holding(makeStuff(() => new Vat()), 'water', 20);
    const { crop } = await steep(floor);
    expect(crop.isDestroyed()).toBe(true);
    expect(floor.getBulkMaterial('interior')?.getTemplatePath()).toBe(`${F}/steeped`);
    expect(floor.getBulkAmount('interior').rawValue()).toBeCloseTo(20, 6);
    expect(await asActor(() => CraftingApi.canMake('steep-barley'))).toBe(true);
  });

  it('⛔ what is gone, carried off or drunk before the minute is up comes to nothing', async () => {
    const elsewhere = makeStuff(() => new TestActor());
    const refused = vi.spyOn(CommandApi, 'reportFailure').mockResolvedValue(undefined);
    const meanwhiles: ((floor: Vat) => (crop: Crop) => Promise<void> | void)[] = [
      () => (crop) => StuffApi.destruct(crop),
      () => (crop) => ContainmentApi.move(crop, elsewhere),
      (floor) => () => ContainmentApi.move(floor, elsewhere),
    ];
    for (const meanwhile of meanwhiles) {
      const floor = holding(makeStuff(() => new Vat()), 'water', 20);
      const { crop } = await steep(floor, meanwhile(floor));
      expect(floor.getBulkMaterial('interior')?.getTemplatePath()).toBe(`${F}/water`);
      expect(refused).toHaveBeenLastCalledWith(expect.objectContaining({ reason: 'none-in-reach' }));
      if (!crop.isDestroyed()) await StuffApi.destruct(crop);
    }
    refused.mockClear();
    const floor = holding(makeStuff(() => new Vat()), 'water', 20);
    const { crop } = await steep(floor, () => floor.setBulkAmount('interior', Quantity.of(0, 'L')));
    expect(crop.isDestroyed()).toBe(false);
    expect(floor.getBulkAmount('interior').rawValue()).toBe(0);
  });

  it('too little water spends nothing', async () => {
    const floor = holding(makeStuff(() => new Vat()), 'water', 2);
    const { crop } = await steep(floor);
    expect(crop.isDestroyed()).toBe(false);
    expect(floor.getBulkMaterial('interior')?.getTemplatePath()).toBe(`${F}/water`);
  });
});
