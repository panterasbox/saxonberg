/**
 * ⭐ The brine hearth burns bore gas (thing-rows W5). It was an `Oven`
 * because the gas-vessel fuel rule lived there: *a sealed vessel of
 * something that burns, set on the fire, is its fuel.* That rule is the
 * hob's now (`lib/fire/Hob`), and a hearth is a hob — so the brine hearth
 * moved to `Hearth` and still runs on the bore's gas, with the cordwood in
 * its bed untouched.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import Hearth from '@saxonberg/server/mud/platform/thing/Hearth';
import Flask from '@saxonberg/server/mud/platform/thing/Flask';
import FuelGas from '@saxonberg/server/mud/platform/idea/material/FuelGas';
import Location from '@saxonberg/server/mud/lib/place/Location';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import { Placements } from '@saxonberg/server/mud/lib/spatial/Placement';
import { makeStuff, makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { chargeWood } from '@saxonberg/server/mud/lib/fire/__tests__/burner-fuel';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import type { PlacementEntry } from '@saxonberg/server/mud/lib/spatial/Placing';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { Containable } from '@saxonberg/server/mud/lib/spatial/Containable';

const HEARTH = fileURLToPath(
  new URL('../../content/trade/quarrying/thing/brine-hearth.yaml', import.meta.url),
);

interface Row {
  class: string;
  data: { placements: PlacementEntry[] };
}

beforeEach(() => {
  installV1QuantityMarshallers();
  StuffApi.clearAll();
});
afterEach(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  StuffApi.clearAll();
});

/** A sealed bladder of a gas that burns — bore gas, by its numbers. */
function bladder(litres: number): Flask {
  const gas = makeStuffAtPath(() => {
    const m = new FuelGas();
    m.setName('bore-gas-test');
    m.setDensity(Quantity.of(0.72, 'kg/m³'));
    m.setSpecificHeat(Quantity.of(2200, 'J/(kg·K)'));
    m.setBoilingPoint(Quantity.of(112, 'K'));
    m.setHeatOfCombustion(Quantity.of(55, 'MJ/kg'));
    return m;
  }, '/stuff/idea/material/_test/bore-gas') as unknown as FuelGas;
  const f = makeStuff(() => new Flask());
  (f as unknown as { interiorBulk: boolean }).interiorBulk = true;
  (f as unknown as { interiorCapacity: Quantity<'L'> | null }).interiorCapacity =
    Quantity.of(400, 'L');
  f.setClosure('sealed');
  f.setOpen(false);
  const slot = f.getBulk('interior');
  slot.setMaterial(gas);
  slot.setAmount(Quantity.of(litres, 'L'));
  return f;
}

describe('the brine hearth burns bore gas', () => {
  it('a bladder of gas set on it is its fuel, and the bed is untouched', async () => {
    const row = YAML.parse(readFileSync(HEARTH, 'utf8')) as Row;
    expect(row.class).toBe('/platform/thing/Hearth');
    const room = makeStuff(() => new Location());
    room.setCoordinates([0, 0, 0]);
    const bench = makeStuff(() => new Location());
    bench.setCoordinates([1, 0, 0]);
    const hearth = makeStuff(() => new Hearth());
    await hearth.setPlacements(row.data.placements);
    ContainmentApi.move(hearth as unknown as Stuff & Containable, room);
    chargeWood(hearth, 20);
    const bedKg = hearth.fuelRemaining();

    const tank = bladder(300);
    ContainmentApi.move(tank as unknown as Stuff & Containable, hearth, Placements.ON);
    expect(hearth.fuelRemaining()).toBeGreaterThan(0);
    expect(hearth.fuelRemaining()).not.toBeCloseTo(bedKg, 6);
    expect(hearth.fuelEnergyJ()).toBeGreaterThan(0);

    // Take the bladder off: the cordwood is still there.
    ContainmentApi.move(tank as unknown as Stuff & Containable, bench);
    expect(hearth.fuelRemaining()).toBeCloseTo(bedKg, 6);
  });
});
