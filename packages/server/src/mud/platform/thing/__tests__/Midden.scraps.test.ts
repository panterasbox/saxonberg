/**
 * A kitchen's bin (food-and-drink W18) is a midden that takes a kitchen's
 * scraps: food in any state and the paper it came in. A yard's midden takes
 * only what is refuse already.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Midden from '../Midden';
import Provision from '../Provision';
import Good from '../Good';
import Material from '../../../lib/material/Material';
import { StuffApi } from '../../../api/stuff';
import { Quantity } from '../../../lib/quantity';
import { makeStuff, makeStuffAtPath } from '../../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';

function of(tag: string): Material {
  return makeStuffAtPath(() => {
    const m = new Material();
    m.setName(tag);
    m.setTags([tag]);
    return m;
  }, `/test/scraps/${tag}`);
}
function pie(food: Material): Provision {
  const p = makeStuff(() => new Provision());
  p.setMaterial(food);
  p.setMass(Quantity.of(0.8, 'kg'));
  return p;
}

describe('a bin for scraps', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    makeStuffAtPath(() => new Material(), '/stuff/idea/material/bulk/compost');
  });
  afterEach(() => StuffApi.clearAll());

  it('⭐ takes a pie nobody ate, and a yard midden does not', async () => {
    const food = of('food');
    const yard = makeStuff(() => new Midden());
    expect(await yard.takeRefuse(pie(food))).toEqual({ ok: false, reason: 'not-refuse' });
    const bin = makeStuff(() => new Midden());
    bin.setInteriorCapacity(Quantity.of(400, 'L'));
    bin.setTakesScraps(true);
    const thrown = pie(food);
    expect((await bin.takeRefuse(thrown)).ok).toBe(true);
    expect(thrown.isDestroyed()).toBe(true);
    expect(bin.getBulkAmount('interior').rawValue()).toBeCloseTo(1.2, 6);
  });

  it('is not where the crockery goes', async () => {
    const bin = makeStuff(() => new Midden());
    bin.setTakesScraps(true);
    const jug = makeStuff(() => new Good());
    jug.setMaterial(of('glass'));
    expect(await bin.takeRefuse(jug)).toEqual({ ok: false, reason: 'not-refuse' });
  });
});
