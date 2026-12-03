/**
 * The Jamaica train (sugar D17) — an assembled fire whose share of the
 * heat reaching its kettles is read off its bill.
 *
 * ⚠ It shipped as `AssembledMixin(Oven)`, which the composition check
 * refuses (an assembly's wear needs a Durable to land on) — and nothing
 * here registered one, so the first a world heard of it was a login that
 * failed. Registering is the test.
 *
 * ⭐ Since thing-rows W5 the train and both arches are HEARTHS: a copper
 * stands ON the fire, nothing goes in it, and the fire warms the boiling
 * house. *The train boils on its arches* is pinned below.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import Hearth from '@saxonberg/server/mud/platform/thing/Hearth';
import Receptacle from '@saxonberg/server/mud/platform/thing/Receptacle';
import Location from '@saxonberg/server/mud/lib/place/Location';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { Placements } from '@saxonberg/server/mud/lib/spatial/Placement';
import { makeStuff } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { chargeWood } from '@saxonberg/server/mud/lib/fire/__tests__/burner-fuel';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import type { Burner } from '@saxonberg/server/mud/lib/fire/Burner';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { Containable } from '@saxonberg/server/mud/lib/spatial/Containable';
import type { Placing } from '@saxonberg/server/mud/lib/spatial/Placing';
import Train from '../thing/Train';

const THING = fileURLToPath(new URL('../../content/trade/sugar/thing/', import.meta.url));

interface Row {
  class: string;
  data: { burnTemperatureK: number };
}
const row = (leaf: string): Row =>
  YAML.parse(readFileSync(`${THING}${leaf}.yaml`, 'utf8')) as Row;

beforeEach(() => installV1QuantityMarshallers());
afterEach(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  StuffApi.clearAll();
});

/** Light `fire` at its row's temperature, set a copper on it, and read what it holds the copper at. */
function copperOn(fire: Stuff & Burner & Placing, burnK: number): number {
  const room = makeStuff(() => new Location());
  room.setCoordinates([0, 0, 0]);
  ContainmentApi.move(fire as unknown as Stuff & Containable, room);
  fire.setPlacements([Placements.ON]);
  fire.setBurnTemperatureK(burnK);
  chargeWood(fire, 40);
  fire.ignite();
  const copper = makeStuff(() => new Receptacle());
  ContainmentApi.move(copper as unknown as Stuff & Containable, fire, Placements.ON);
  expect(copper.heatSource()).toBe(fire);
  return fire.heldTemperatureKFor(copper);
}

describe('the train', () => {
  it('registers: an assembly that can wear', () => {
    const t = makeStuff(() => new Train());
    expect(MixinApi.isDurable(t)).toBe(true);
  });

  it('with no kettles fitted, takes the floor of the fire', () => {
    const t = makeStuff(() => new Train());
    // Four kettles missing: 0.8 − 4 × 0.15.
    expect(t.getHeatTransferFraction()).toBeCloseTo(0.2, 6);
  });

  it('⭐ is a hearth: coppers stand on it, nothing goes in it, and it warms the house', () => {
    const t = makeStuff(() => new Train());
    expect(t).toBeInstanceOf(Hearth);
    expect(MixinApi.isPlacing(t)).toBe(true);
    expect(MixinApi.isContainer(t)).toBe(false);
    expect(MixinApi.isSpaceHeating(t)).toBe(true);
  });
});

describe('⭐⭐ the train boils on its arches', () => {
  it('the arch and the open arch are hearths', () => {
    expect(row('arch').class).toBe('/platform/thing/Hearth');
    expect(row('kettle-arch').class).toBe('/platform/thing/Hearth');
  });

  for (const leaf of ['arch', 'kettle-arch']) {
    it(`a copper set on the lit ${leaf} is held past boiling`, () => {
      const fire = makeStuff(() => new Hearth());
      expect(copperOn(fire, row(leaf).data.burnTemperatureK)).toBeGreaterThan(373);
    });
  }

  it('a copper set on the lit train is held past boiling', () => {
    const t = makeStuff(() => new Train());
    expect(copperOn(t, row('jamaica-train').data.burnTemperatureK)).toBeGreaterThan(373);
  });
});
