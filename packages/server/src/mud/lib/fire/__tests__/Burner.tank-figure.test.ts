/**
 * ⭐ idea-rows D6 — a liquid burns by its FIGURE. A lantern's tank is its
 * fuel slot, and the slot counted any liquid's mass as fuel, so a lantern of
 * glaze slip caught (found by the idea-rows drive, step 8). A liquid with no
 * heat of combustion is no fuel: `light` refuses it as `no-fuel`.
 */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach } from 'vitest';
import Lamp from '../../../platform/thing/Lamp';
import { Quantity } from '../../quantity';
import { makeStuff } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { fuelMaterial } from './burner-fuel';

function lampOf(mjPerKg: number): Lamp {
  const liquid = fuelMaterial(mjPerKg, mjPerKg > 0 ? 'oil' : 'slip');
  return makeStuff(() => {
    const l = new Lamp();
    l.setName('tin lantern');
    l.interiorBulk = true;
    l.setInteriorCapacity(Quantity.of(1, 'L'));
    l.interiorMaterial = liquid.getTemplatePath();
    l.setInteriorAmount(Quantity.of(0.2, 'L'));
    return l;
  });
}

describe('a lamp’s tank burns by its liquid’s figure (idea-rows D6)', () => {
  beforeEach(() => installV1QuantityMarshallers());

  it('⭐ a tank of an oil is fuel and the lamp lights', () => {
    const lamp = lampOf(39);
    expect(lamp.fuelRemaining()).toBeGreaterThan(0);
    expect(lamp.ignite()).toEqual({ lit: true });
  });

  it('⭐ a tank of a liquid with no heat of combustion is no fuel: refused as no-fuel', () => {
    const lamp = lampOf(0);
    expect(lamp.fuelRemaining()).toBe(0);
    expect(lamp.ignite()).toEqual({ lit: false, reason: 'no-fuel' });
    expect(lamp.isLit()).toBe(false);
  });
});
