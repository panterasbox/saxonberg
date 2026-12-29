/**
 * A first time by hand (food-and-drink R14): dough turned onto a sheet is a
 * loaf and not bread in a dish, the recipe that asked more exactly wins it, and
 * barley laid in a malting floor's water is steeped and learned.
 */

import '../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import SteepController from '../SteepController';
import { CraftingApi } from '../../../../../api/crafting';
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
import { Quantity } from '../../../../../lib/quantity';
import Good from '../../../../../lib/stuff/Good';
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

const F = '/stuff/idea/material/_hand';
let harness: BranchHarness;
let room: TestActor;
let actor: TestActor;
let seq = 0;

function holding<T extends Holder | Sheet | Vat>(vessel: T, material: string, litres: number, capacity = 40): T {
  vessel.setInteriorCapacity(Quantity.of(capacity, 'L'));
  if (litres > 0) {
    vessel.setBulkMaterial('interior', StuffApi.findByTemplatePath<Material>(`${F}/${material}`)!);
    vessel.setBulkAmount('interior', Quantity.of(litres, 'L'));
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

  it('raw dough is a flatbread, and a scrap of proofed dough is one too', async () => {
    expect(await bakeByHand('dough', '0.5L')).toMatchObject({ ok: true, recipeId: 'flatbread' });
    expect(await bakeByHand('proofed', '0.3L')).toMatchObject({ ok: true, recipeId: 'flatbread' });
  });
});

describe('⭐⭐ barley, steeped', () => {
  async function steep(floor: Vat): Promise<{ crop: Crop }> {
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

  it('too little water spends nothing', async () => {
    const floor = holding(makeStuff(() => new Vat()), 'water', 2);
    const { crop } = await steep(floor);
    expect(crop.isDestroyed()).toBe(false);
    expect(floor.getBulkMaterial('interior')?.getTemplatePath()).toBe(`${F}/water`);
  });
});
