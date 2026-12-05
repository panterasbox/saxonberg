/**
 * The Hearthworks demonstrators, end-to-end. The three fire scenes stood up
 * the way their seeds place them declaratively, but built directly here (the
 * faked-Mongo test has no clone pipeline — the substation precedent), so the
 * real content classes (`Fuel` / `Ingot` / `Firebox`) and a sealed room
 * (the Hearthworks pack's `SealedCellar` shape — `ReservedMixin` over a
 * location, composed here locally because the class ships in the pack) drive
 * the shipped `FireApi` behaviours in a room-shaped scene:
 *
 *  - the woodshed — a lit log spreads to a dry neighbour, a wet one resists;
 *  - the smithy — a bellows-fed forge melts an iron ingot to a molten pool;
 *  - the sealed cellar — an enclosed fire fills the room with smoke and
 *    self-smothers (kills by CO, not flame).
 */

import "../../../../test-bootstrap";
import { chargeHot } from '../../../lib/fire/__tests__/burner-fuel';
import type { Burner } from '../../../lib/fire/Burner';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import CartesianZone from '../../../platform/idea/place/CartesianZone';
import Location from '../../../lib/place/Location';
import Good from '../../../lib/stuff/Good';
import Material from '../../../lib/material/Material';
import Wood from '../../../platform/idea/material/Wood';
import Metal from '../../../platform/idea/material/Metal';
import Fuel from '../../../platform/thing/Fuel';
import Ingot from '../../../platform/thing/Ingot';
import Firebox from '../../../platform/thing/Firebox';
import Floor from '../../../platform/thing/Floor';
import Locale from '../../../lib/place/Locale';
import { Reserve } from '../../../lib/reserve/Reserved';
import { HasInteractiveMixin } from '../../../lib/connection/HasInteractive';
import type { HasInteractive } from '../../../lib/connection/HasInteractive';
import { FireApi } from '../../../api/fire';
import { BiomeApi } from '../../../api/biome';
import { ContainmentApi } from '../../../api/containment';
import { ConnectionManager } from '../../../../backend/ConnectionManager';
import { StuffApi } from '../../../api/stuff';
import { Quantity } from '../../../lib/quantity';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { Container } from '../../../lib/spatial/Container';
import type { Atmospheric } from '../../../lib/biome/Atmospheric';
import type { User } from '../../../lib/identity/User';
import { makeStuff, makeStuffAtPath } from '../../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';

class TestOccupant extends HasInteractiveMixin(Good) {
  static _mixinName = 'TestOccupantHearth';
}

/** How much soot is in a scope's medium — the fire's incomplete output. */
function sootIn(scope: Location): number {
  const hit = BiomeApi.resolveAtmosphereContentsFor(
    scope as unknown as Stuff & Container,
  ).find((c) => c.type === '/stuff/idea/material/gas/smoke');
  return hit?.amount ?? 0;
}

let seq = 0;
function oak(): Material {
  seq += 1;
  return makeStuffAtPath(() => {
    const m = new Wood();
    m.setName('oak');
    m.setDensity(Quantity.of(750, 'kg/m³'));
    m.setSpecificHeat(Quantity.of(2000, 'J/(kg·K)'));
    m.setThermalConductivity(Quantity.of(0.17, 'W/(m·K)'));
    m.setAutoignitionTemperature(Quantity.of(570, 'K'));
    m.setHeatOfCombustion(Quantity.of(16, 'MJ/kg'));
    m.setWaterAbsorptionCapacity(Quantity.of(28, '%'));
    return m;
  }, `/stuff/idea/material/_test/hearth-oak-${seq}`) as unknown as Material;
}
function iron(): Material {
  seq += 1;
  return makeStuffAtPath(() => {
    const m = new Metal();
    m.setName('iron');
    m.setDensity(Quantity.of(7874, 'kg/m³'));
    m.setSpecificHeat(Quantity.of(449, 'J/(kg·K)'));
    m.setMeltingPoint(Quantity.of(1811, 'K'));
    m.setLatentHeatOfFusion(Quantity.of(247000, 'J/kg'));
    return m;
  }, `/stuff/idea/material/_test/hearth-iron-${seq}`) as unknown as Material;
}

function firewood(where: Location, massKg: number, wet = false): Fuel {
  const w = makeStuff(() => {
    const f = new Fuel();
    f.setMass(Quantity.of(massKg, 'kg'));
    f.setMaterial(oak());
    // ⚠ A `Fuel` is a COMBUSTIBLE, not a Burner: the object IS the
    // fuel, so its own `%` reserve stays (fire plan D16).
    f.setReserve(
      new Reserve('fuel', Quantity.of(100, '%'), Quantity.of(100, '%'), 'combustion', null),
    );
    // ⭐ Seasoned: a `Fuel` holds its own water and defaults to as cut
    // (thing-rows W5). Firewood arrives dry — the firewood kind's seed.
    f.seedDryness(1);
    return f;
  });
  // move first, then stamp temperature so the container restamp doesn't win.
  return placeThermal(w, where, wet);
}
function placeThermal(w: Fuel, where: Location, wet: boolean): Fuel {
  ContainmentApi.move(w, where);
  w.setStampedTemperatureK(295);
  w.setLastAmbientK(295);
  if (wet) w.wet(1);
  return w;
}

async function occupy(room: Location): Promise<void> {
  const n = seq++;
  const occ = makeStuff(() => new TestOccupant());
  await ContainmentApi.move(occ, room);
  const user = { _id: `hearth-occ-${n}` } as unknown as User;
  const interactive = await ConnectionManager.get().createInteractive(
    `hearth-sock-${n}`,
    `hearth-sess-${n}`,
    user,
  );
  interactive.setHolder(occ as unknown as HasInteractive & Stuff);
}

describe('The Hearthworks — the fire demonstrators', () => {
  beforeEach(() => installV1QuantityMarshallers());
  // ⚠ The occupants' interactives outlive `StuffApi.clearAll()` (the
  // connection manager is not a Stuff), and the fire tick fans out over
  // every occupied room — so a scene left standing would be ticked by the
  // next test, reading materials the registry clear took away.
  afterEach(() => {
    ConnectionManager.get().clearAll();
    StuffApi.clearAll();
  });

  it('the woodshed: a lit log spreads to a dry neighbour, a wet one resists', async () => {
    const zone = makeStuff(() => new CartesianZone());
    const shed = makeStuff(() => new Location());
    zone.addLocation(shed, 0, 0, 0);
    const lit = firewood(shed, 1);
    const dry = firewood(shed, 1);
    const wet = firewood(shed, 1, true);
    await occupy(shed);

    lit.ignite();
    FireApi.onFireTick();
    expect(dry.isBurning()).toBe(true); // caught
    expect(wet.isBurning()).toBe(false); // resisted — too wet
  });

  it('the smithy: a bellows-fed forge melts an iron ingot to a molten pool', async () => {
    const zone = makeStuff(() => new CartesianZone());
    const smithy = makeStuff(() => new Location());
    zone.addLocation(smithy, 1, 0, 0);
    const floor = makeStuff(() => new Floor());
    floor.surfaceBulk = true;
    floor.setSurfaceCapacity(Quantity.of(200, 'L'));
    ContainmentApi.move(floor, smithy);
    const forge = makeStuff(() => {
      const f = new Firebox();
      f.setBurnTemperatureK(1300);
      f.setBellowsMultiplier(1.6);
      // ⭐ A charge in the bed, not a percentage of nothing.
      chargeHot(f as unknown as Stuff & Burner, 40);
      f._setLit(false);
      return f;
    });
    ContainmentApi.move(forge, smithy);
    const ingot = makeStuff(() => new Ingot());
    ingot.setMass(Quantity.of(0.2, 'kg'));
    ingot.setMaterial(iron());
    ContainmentApi.move(ingot, smithy);
    ingot.setStampedTemperatureK(295);
    ingot.setLastAmbientK(295);
    await occupy(smithy);

    // Light the forge and work the bellows → smelting heat.
    forge.ignite();
    forge.setBellowsActive(true);
    let melted = false;
    for (let i = 0; i < 60; i++) {
      FireApi.onFireTick();
      if (ingot.isDestroyed()) {
        melted = true;
        break;
      }
    }
    expect(melted).toBe(true);
    expect(floor.getBulkAmount('surface').rawValue()).toBeGreaterThan(0);
    expect(floor.getBulkMaterial('surface')?.getName()).toBe('iron');
  });

  it('the sealed cellar: an enclosed fire fills it, goes sooty, and smothers', async () => {
    const zone = makeStuff(() => new CartesianZone());
    // ⭐⭐ No `ReservedMixin`, no authored air budget. `SealedCellar` is a
    // plain `Locale` now: the room starves a fire
    // because it is a 27 m³ stone box with no openings, which is what the
    // `%` Reserve was standing in for. Four Terminus cellars authored the
    // same budget and silently dropped it (no `ReservedMixin` in their
    // chain) — they behave identically to this one now.
    class SealedCellar extends Locale {}
    const cellar = makeStuff(() => new SealedCellar());
    zone.addLocation(cellar, 2, 0, 0);
    expect(cellar.airChangesPerHour()).toBeCloseTo(0.1); // the leak, and nothing else

    // ⚠ A proper fire, not an ember. A single split log in a 27 m³ cellar
    // takes most of a day to spend the air, which is honest — and is why
    // the venue's lesson is a LIT HEARTH rather than a log on the floor.
    const fire = firewood(cellar, 25);
    await occupy(cellar);
    fire.ignite();

    let sawSoot = false;
    let ticks = 0;
    for (; ticks < 400; ticks++) {
      FireApi.onFireTick();
      if (sootIn(cellar) > 0) sawSoot = true;
      if (!fire.isBurning()) break;
    }
    expect(sawSoot).toBe(true); // ⭐ it went sooty BEFORE it went out
    expect(fire.isBurning()).toBe(false); // and then smothered itself
    // ⭐ and it never wrote the atmosphere tag doing any of it.
    expect((cellar as unknown as Atmospheric)._atmosphere).toBeNull();
  });
});
