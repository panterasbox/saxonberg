/**
 * ⭐ `Hob` — a flued fire you set a pot on (thing-rows D7). The shared rung
 * under `Oven` and `Hearth`; what tells them apart is composed outside it
 * (an oven encloses, a hearth warms the room).
 *
 * The three claims the wave names:
 *  1. a pot set ON a lit hearth is heated by it;
 *  2. a sealed vessel of something that burns, standing on a hob, is its
 *     fuel — on a hearth as on an oven (the brine hearth runs on bore gas);
 *  3. nothing goes IN a hearth: it is not a Container.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Hob from '../Hob';
import Hearth from '../../../platform/thing/Hearth';
import Oven from '../../../platform/thing/Oven';
import Flask from '../../../platform/thing/Flask';
import Receptacle from '../../../platform/thing/Receptacle';
import FuelGas from '../../../platform/idea/material/FuelGas';
import Location from '../../place/Location';
import { MixinApi } from '../../../api/mixin';
import { StuffApi } from '../../../api/stuff';
import { ContainmentApi } from '../../../api/containment';
import { Quantity } from '../../quantity';
import { Placements } from '../../spatial/Placement';
import { chargeWood } from './burner-fuel';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import type { Stuff } from '../../stuff/Stuff';
import type { Burner } from '../Burner';
import type { Containable } from '../../spatial/Containable';
import type { Placing } from '../../spatial/Placing';

let room: Location;

beforeEach(() => {
  installV1QuantityMarshallers();
  StuffApi.clearAll();
  room = makeStuff(() => new Location());
  room.setCoordinates([0, 0, 0]);
});
// Let any restamp the moves scheduled run before the world is cleared.
afterEach(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  StuffApi.clearAll();
});

/** A hearth that takes things on it, with cordwood in its bed; lit unless asked. */
function hearth(lit = true): Hearth {
  const h = makeStuff(() => new Hearth());
  h.setPlacements([Placements.ON]);
  ContainmentApi.move(h as unknown as Stuff & Containable, room);
  chargeWood(h as unknown as Stuff & Burner, 20);
  if (lit) {
    h.ignite();
    expect(h.isLit()).toBe(true);
  }
  return h;
}

/** A sealed bladder of a gas that burns. */
function bladder(liters: number): Flask {
  const gas = makeStuffAtPath(() => {
    const m = new FuelGas();
    m.setName('hob-test-gas');
    m.setDensity(Quantity.of(0.72, 'kg/m³'));
    m.setSpecificHeat(Quantity.of(2200, 'J/(kg·K)'));
    m.setBoilingPoint(Quantity.of(112, 'K'));
    m.setHeatOfCombustion(Quantity.of(55, 'MJ/kg'));
    return m;
  }, '/nature/idea/material/_test/hob-gas') as unknown as FuelGas;
  const f = makeStuff(() => new Flask());
  (f as unknown as { interiorBulk: boolean }).interiorBulk = true;
  (f as unknown as { interiorCapacity: Quantity<'L'> | null }).interiorCapacity =
    Quantity.of(400, 'L');
  f.setClosure('sealed');
  f.setOpen(false);
  const slot = f.getBulk('interior');
  slot.setMaterial(gas);
  slot.setAmount(Quantity.of(liters, 'L'));
  return f;
}

describe('Hob — the rung under an oven and a hearth', () => {
  it('both are hobs: a flue, and a top to set a pot on', () => {
    const h = makeStuff(() => new Hearth());
    const o = makeStuff(() => new Oven());
    for (const fire of [h, o]) {
      expect(fire).toBeInstanceOf(Hob);
      expect(MixinApi.isFlued(fire)).toBe(true);
      expect(MixinApi.isPlacing(fire)).toBe(true);
    }
    // What tells them apart is composed outside the hob.
    expect(MixinApi.isContainer(o)).toBe(true);
    expect(MixinApi.isSpaceHeating(o)).toBe(false);
    expect(MixinApi.isSpaceHeating(h)).toBe(true);
  });

  it('a pot set on a lit hearth is heated by it', () => {
    const h = hearth();
    const pot = makeStuff(() => new Receptacle());
    ContainmentApi.move(pot as unknown as Stuff & Containable, h as unknown as Stuff & Placing, Placements.ON);
    expect(pot.heatSource()).toBe(h);
  });

  it('⭐⭐ a sealed flammable vessel set on a hearth is its fuel, as on an oven', () => {
    // Cold, as `oven-gas-fuel.test.ts` reads an oven: the coupling is the
    // claim, not the burn.
    const h = hearth(false);
    const bedKg = h.fuelRemaining();
    expect(bedKg).toBeCloseTo(20, 6);
    const tank = bladder(300);
    ContainmentApi.move(tank as unknown as Stuff & Containable, h as unknown as Stuff & Placing, Placements.ON);
    const coupled = h.fuelRemaining();
    expect(coupled).toBeGreaterThan(0);
    expect(coupled).not.toBeCloseTo(bedKg, 6);
    expect(h.fuelEnergyJ()).toBeGreaterThan(0);
  });

  it('⚠ nothing goes IN a hearth: it is not a Container', () => {
    const h = hearth();
    expect(MixinApi.isContainer(h)).toBe(false);
  });
});
