/**
 * ⭐ The evaporator boils sap (thing-rows W5). The sugaring arch is a
 * `Hearth` now — a pan stands ON it and nothing goes in it — where it was
 * an `Oven`. The boil itself is the kernel's plateau (and `sugaring.test.ts`
 * pins the row's numbers against the profile); what this file holds is that
 * a pan set on the arch, lit at the row's own temperature, is held past
 * boiling by it.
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
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { Containable } from '@saxonberg/server/mud/lib/spatial/Containable';

const ARCH = fileURLToPath(
  new URL('../../content/trade/forestry/thing/evaporator.yaml', import.meta.url),
);

interface Row {
  class: string;
  data: { burnTemperatureK: number };
}

beforeEach(() => installV1QuantityMarshallers());
afterEach(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  StuffApi.clearAll();
});

describe('the evaporator boils sap', () => {
  it('is a hearth: the pan stands on it, nothing goes in it', () => {
    const row = YAML.parse(readFileSync(ARCH, 'utf8')) as Row;
    expect(row.class).toBe('/platform/thing/Hearth');
    const arch = makeStuff(() => new Hearth());
    expect(MixinApi.isPlacing(arch)).toBe(true);
    expect(MixinApi.isContainer(arch)).toBe(false);
  });

  it('a pan set on the lit arch is held past boiling', () => {
    const row = YAML.parse(readFileSync(ARCH, 'utf8')) as Row;
    const room = makeStuff(() => new Location());
    room.setCoordinates([0, 0, 0]);
    const arch = makeStuff(() => new Hearth());
    ContainmentApi.move(arch as unknown as Stuff & Containable, room);
    arch.setPlacements([Placements.ON]);
    arch.setBurnTemperatureK(row.data.burnTemperatureK);
    chargeWood(arch, 40);
    arch.ignite();
    const pan = makeStuff(() => new Receptacle());
    ContainmentApi.move(pan as unknown as Stuff & Containable, arch, Placements.ON);
    expect(pan.heatSource()).toBe(arch);
    expect(arch.heldTemperatureKFor(pan)).toBeGreaterThan(373);
  });
});
