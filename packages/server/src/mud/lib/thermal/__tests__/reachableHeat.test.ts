/**
 * Thermal.reachableHeatK — the inert crafting seam (on the mixin since the OO sweep) ("hottest lit
 * Burner in the caller's container"). The depositHeat suite moved to
 * lib/thermal/__tests__/depositHeat.test.ts with the method (the Api
 * OO sweep's B2 exemplar).
 */

import "../../../../test-bootstrap";
import type { Stuff } from '../../stuff/Stuff';
import { ThermalMixin } from '../Thermal';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Good from '../../stuff/Good';
import Place from '../../stuff/Place';
import Firebox from '../../../platform/thing/Firebox';
import { FireApi } from '../../../api/fire';
import { StuffApi } from '../../../api/stuff';
import { ContainmentApi } from '../../../api/containment';
import { Reserve } from '../../reserve/Reserved';
import { chargeHot } from '../../fire/__tests__/burner-fuel';
import type { Burner } from '../../fire/Burner';
import { Quantity } from '../../quantity';
import { makeStuff } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';

class ReachRoom extends Place {}
class ThermalThing extends ThermalMixin(Good) {
  static _mixinName = 'ReachThermalThing';
}

describe('reachableHeatK — the inert crafting seam', () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => StuffApi.clearAll());

  function forge(heldK: number): Firebox {
    return makeStuff(() => {
      const f = new Firebox();
      f.setBurnTemperatureK(heldK);
      chargeHot(f as unknown as Stuff & Burner, 40);
      return f;
    });
  }

  it('returns the hottest lit furnace reachable from a position', () => {
    const room = makeStuff(() => new ReachRoom());
    const cool = forge(900);
    const hot = forge(1500);
    const maker = makeStuff(() => new ThermalThing());
    ContainmentApi.move(cool, room);
    ContainmentApi.move(hot, room);
    ContainmentApi.move(maker, room);
    expect(maker.reachableHeatK()).toBe(1500);
  });

  it('returns 0 when no lit furnace is in reach', () => {
    const room = makeStuff(() => new ReachRoom());
    const maker = makeStuff(() => new ThermalThing());
    ContainmentApi.move(maker, room);
    expect(maker.reachableHeatK()).toBe(0);

    // An unlit forge does not count.
    const f = forge(1500);
    f.douse();
    ContainmentApi.move(f, room);
    expect(maker.reachableHeatK()).toBe(0);
  });

  it('⭐ asked for a window, it is the fire that suits, else the hottest', () => {
    // The malt kiln at 340 with a still roaring beside it: the maltster kilns
    // at the kiln, and the malt takes the kiln's peat and not the still's oak.
    const room = makeStuff(() => new ReachRoom());
    const kiln = forge(340);
    const still = forge(900);
    const maker = makeStuff(() => new ThermalThing());
    ContainmentApi.move(kiln, room);
    ContainmentApi.move(still, room);
    ContainmentApi.move(maker, room);
    expect(maker.reachableHeatSource()).toBe(still);
    expect(maker.reachableHeatSource({ fromK: 330, toK: 360 })).toBe(kiln);
    expect(maker.reachableHeatSource({ fromK: 400, toK: 500 })).toBe(still);
  });
});
