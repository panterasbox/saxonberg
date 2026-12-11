/**
 * ⚠ soak #257: a stack picked up while its twin sits in a POCKET merges
 * into the pocketed stack. Since W9 a pocketed thing's container is the
 * garment, so the merge move went to the coat with no region and the coat
 * threw its "say which" refusal — a 500 on an ordinary pick-up.
 */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StuffApi } from '../../../api/stuff';
import { ContainmentApi } from '../../../api/containment';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { installShapes } from '../../spatial/__tests__/size-fixture';
import { makeBody, wornGarment, tool } from './carrying-fixture';
import { makeStuff, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import { StackableMixin } from '../../stuff/Stackable';
import { Quantity } from '../../quantity';
import Good from '../../../platform/thing/Good';
import Location from '../../place/Location';

const POCKET = { member: '/platform/placements/in', mouth: { width: 0.12, height: 0.035 }, volumeM3: 0.0006 };

class Pebble extends StackableMixin(Good) {}

function pebble(): Pebble {
  const p = makeStuff(() => new Pebble());
  stampTemplatePathForTest(p, '/test/pebble');
  p.setShortDescription('pebble');
  p.setKeywords(['pebble']);
  p.setMass(Quantity.of(0.2, 'kg'));
  p.setDimensions({ width: 0.04, depth: 0.04, height: 0.03 });
  return p;
}

describe('Carrying — a stack merges into its pocketed twin (soak #257)', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    installShapes();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('hands full, a pebble in the left pocket: picking up a second merges into the pocket, never "say which"', async () => {
    const room = makeStuff(() => new Location());
    const { me, plan } = makeBody();
    ContainmentApi.move(me, room);
    const coat = await wornGarment(me, plan, 'greatcoat', 'torso', [
      { ...POCKET, name: 'left pocket' },
      { ...POCKET, name: 'right pocket' },
      // The shipped greatcoat's covered inner pocket: the chambers DIFFER, so a
      // regionless move into the coat refuses "say which".
      { ...POCKET, name: 'inner pocket', covered: true },
    ]);
    for (const n of ['knife', 'pole']) {
      const t = tool(n, 0.5);
      ContainmentApi.move(t, room);
      ContainmentApi.move(t, me);
    }
    const first = pebble();
    ContainmentApi.move(first, room);
    ContainmentApi.move(first, coat, 'left pocket');
    expect(first.getPlacement()?.name).toBe('left pocket');

    const second = pebble();
    ContainmentApi.move(second, room);
    expect(() => ContainmentApi.move(second, me)).not.toThrow();
    expect(first.getQuantity()).toBe(2);
    expect(second.isDestroyed()).toBe(true);
    expect(first.getPlacement()?.name).toBe('left pocket');
  });
});
