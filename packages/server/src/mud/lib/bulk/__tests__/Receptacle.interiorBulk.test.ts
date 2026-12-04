/**
 * ⭐ A receptacle holds bulk because it is a receptacle (thing-rows D9):
 * `interiorBulk = true` is the class's initializer, so a row that states
 * no `interiorBulk` line — every `Receptacle`, `GradedReceptacle` and
 * `ServingVessel` row since `lint:row-repeats --fix` cut the dead line —
 * still mints with an interior that takes a pour.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import TemplateApplier from '../../../platform/idea/TemplateApplier';
import Receptacle from '../../../platform/thing/Receptacle';
import GradedReceptacle from '../../../platform/thing/GradedReceptacle';
import ServingVessel from '../../../platform/thing/ServingVessel';
import { StuffApi } from '../../../api/stuff';
import { makeStuff } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import type { Stuff } from '../../stuff/Stuff';
import type { Bulkable } from '../Bulkable';

/** A row with no `interiorBulk` line: what a receptacle row says now. */
const ROW = { shortDescription: 'a clay bowl', keywords: ['bowl'], interiorCapacity: 1 };

async function mint(make: () => Stuff & Bulkable): Promise<Stuff & Bulkable> {
  const thing = makeStuff(make);
  await makeStuff(() => new TemplateApplier()).apply(thing, { ...ROW }, { mode: 'mint' });
  return thing;
}

describe('a receptacle row with no interiorBulk line', () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => StuffApi.clearAll());

  it('holds bulk — Receptacle, GradedReceptacle and ServingVessel alike', async () => {
    for (const make of [
      () => new Receptacle(),
      () => new GradedReceptacle(),
      () => new ServingVessel(),
    ] as Array<() => Stuff & Bulkable>) {
      const bowl = await mint(make);
      expect(bowl.hasInteriorBulk(), bowl.constructor.name).toBe(true);
      expect(bowl.getBulkCapacity('interior')?.rawValue(), bowl.constructor.name).toBe(1);
    }
  });
});
