/**
 * Dough in the trough by hand (food-and-drink R14): water dipped out of a butt
 * goes in with the flour, whichever is poured first, and a leaven poured on a
 * dough that is there already is the dough's.
 */

import '@saxonberg/server/test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DoughTrough from '../thing/DoughTrough';
import Good from '@saxonberg/server/mud/lib/stuff/Good';
import { BulkableMixin } from '@saxonberg/server/mud/lib/bulk/Bulkable';
import { GradedMixin } from '@saxonberg/server/mud/lib/craft/Graded';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { SchedulerApi } from '@saxonberg/server/mud/api/scheduler';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import type Material from '@saxonberg/server/mud/lib/material/Material';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import {
  TestActor,
  registerMaterial,
  standUpBranchHarness,
} from '@saxonberg/server/mud/platform/idea/cmd/crafting/__tests__/branch-fixtures';
import { makeStuff } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';

/** A butt: it holds water, and nobody graded it. */
class Butt extends BulkableMixin(Good) {
  static _mixinName = 'TroughTestButt';
  public override interiorBulk = true;
}
class Sack extends GradedMixin(BulkableMixin(Good)) {
  static _mixinName = 'TroughTestSack';
  public override interiorBulk = true;
}

const F = '/stuff/idea/material/_trough';
let room: TestActor;

function holding(vessel: Butt | Sack, material: string): Stuff {
  vessel.setInteriorCapacity(Quantity.of(20, 'L'));
  vessel.setBulkMaterial('interior', StuffApi.findByTemplatePath<Material>(`${F}/${material}`)!);
  vessel.setBulkAmount('interior', Quantity.of(10, 'L'));
  ContainmentApi.move(vessel, room);
  return vessel;
}

async function pour(source: Stuff, into: DoughTrough, amount: string): Promise<void> {
  const answer = await into.receivePour({ by: room, source, amount });
  expect(answer.ok).toBe(true);
  if (answer.ok) expect((await answer.onComplete()).ok).toBe(true);
}

beforeEach(async () => {
  await standUpBranchHarness();
  room = makeStuff(() => new TestActor());
  registerMaterial(`${F}/water`, 'water', ['liquid', 'water']);
  registerMaterial(`${F}/flour`, 'flour', ['food', 'flour'], { edible: true });
});
afterEach(() => {
  SchedulerApi._clearAllForTesting();
  WorldClockApi._resetForTesting();
  vi.restoreAllMocks();
});

describe('⭐⭐ water nobody graded goes into the dough', () => {
  for (const order of [['flour', 'water'], ['water', 'flour']] as const) {
    it(`${order[0]} first`, async () => {
      const trough = makeStuff(() => new DoughTrough());
      ContainmentApi.move(trough, room);
      const from = {
        water: holding(makeStuff(() => new Butt()), 'water'),
        flour: holding(makeStuff(() => new Sack()), 'flour'),
      };
      const much = { water: '0.6L', flour: '1L' };
      for (const what of order) await pour(from[what], trough, much[what]);
      const went = trough.getContributions();
      expect(went.map((c) => c.materialPath)).toEqual(order.map((w) => `${F}/${w}`));
      expect(went.map((c) => c.measureL)).toEqual(order.map((w) => (w === 'water' ? 0.6 : 1)));
      expect(went.find((c) => c.materialPath === `${F}/water`)!.gradeBand).toBe('fair');
      // None of it is left lying loose in the trough.
      expect(trough.isBulkEmpty('interior')).toBe(true);
    });
  }
});
