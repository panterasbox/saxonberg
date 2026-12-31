/**
 * ⭐⭐ The honest freeze (cold-storage W3, D5).
 *
 * Freezing mirrors melting: a pool below its melting point PLATEAUS at `mp`
 * while the latent heat is banked, and only solidifies once the bank equals
 * `mass × latentHeatOfFusion`. A material that is ruined by freezing (blood)
 * mints no cast — it stays liquid at `mp` and its freshness load is stamped
 * ruined. (The cast-minting itself needs the clone pipeline and is proven by
 * the W5 drive; here we pin the plateau and the ruin, which are the new
 * arithmetic.)
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import Water from '../../../platform/idea/material/Water';
import { ThermalMixin } from '../Thermal';
import { BulkableMixin } from '../../bulk/Bulkable';
import { ContainableMixin } from '../../spatial/Containable';
import { NamedMixin } from '../../description/Named';
import { Idea } from '../../stuff/Idea';
import { Quantity } from '../../quantity';
import { StuffApi } from '../../../api/stuff';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { ContainerMixin } from '../../spatial/Container';
import Good from '../../stuff/Good';
import { ContainmentApi } from '../../../api/containment';
import Casting from '../../../platform/thing/Casting';

class Pan extends BulkableMixin(
  ThermalMixin(ContainableMixin(NamedMixin(Idea))),
) {
  static _mixinName = 'FreezePan';
}
/** A vessel that holds things as well as a pool — a temper pit. */
class Pit extends ContainerMixin(
  BulkableMixin(ThermalMixin(ContainableMixin(NamedMixin(Idea)))),
) {
  static _mixinName = 'FreezePit';
}
/** Where a pan stands — a pool that sets needs a place for what it sets (B105). */
class Shed extends ContainerMixin(Good) {
  static _mixinName = 'FreezeShed';
}

let seq = 0;
function liquid(opts: {
  mp: number;
  latent: number;
  density?: number;
  specificHeat?: number;
  ruined?: boolean;
}): Water {
  seq += 1;
  return makeStuffAtPath(() => {
    const m = new Water();
    m.setName(`freeze-mat-${seq}`);
    m.setKeywords([`freezemat${seq}`]);
    (m as unknown as { meltingPoint: Quantity<'K'> }).meltingPoint = Quantity.of(opts.mp, 'K');
    (m as unknown as { latentHeatOfFusion: Quantity<'J/kg'> }).latentHeatOfFusion =
      Quantity.of(opts.latent, 'J/kg');
    m.setDensity(Quantity.of(opts.density ?? 1000, 'kg/m³'));
    m.setSpecificHeat(Quantity.of(opts.specificHeat ?? 4186, 'J/(kg·K)'));
    if (opts.ruined) m.ruinedByFreezing = true;
    return m;
  }, `/stuff/idea/material/_freeze/mat-${seq}`) as unknown as Water;
}

function pan(mat: Water, litres: number, tempK: number): Pan {
  // Placed first, THEN chilled: a pan minted below its pool's melting point
  // would freeze on the move, before it stood anywhere.
  const p = makeStuff(() => {
    const p = new Pan();
    p.setName('pan');
    p.interiorBulk = true;
    p.setInteriorCapacity(Quantity.of(10, 'L'));
    p.setBulkMaterial('interior', mat);
    p.setBulkAmount('interior', Quantity.of(litres, 'L'));
    return p;
  });
  ContainmentApi.move(p, makeStuff(() => new Shed()));
  p.setStampedTemperatureK(tempK);
  p.setLastAmbientK(tempK);
  return p;
}

describe('the honest freeze', () => {
  beforeEach(() => {
    StuffApi.clearAll();
  });

  it('plateaus at the melting point while the latent heat is banked', () => {
    const water = liquid({ mp: 273, latent: 334_000 });
    const p = pan(water, 4, 272); // 1 K below mp — a small undershoot
    // …a moment into its drift toward air at 260 K (a pool AT the air has
    // been sitting there for ever — see the time test below).
    p.setLastAmbientK(260);
    p.reconcilePhase();
    // Still liquid (not nearly enough latent removed), clamped to mp, and the
    // accumulator banked the undershoot.
    expect(p.getBulkAmount('interior').rawValue()).toBe(4);
    expect(p.getBulkMaterialPath('interior')).not.toBeNull();
    expect(p.getTemperature().rawValue()).toBeCloseTo(273, 1);
    const banked = p.getBulkPayload('interior')?.latentRemovedJ ?? 0;
    expect(banked).toBeGreaterThan(0);
    expect(banked).toBeLessThan(4 * 334_000); // below the need → still a pool
  });

  it('solidifies once the latent bank reaches mass × latentHeatOfFusion', () => {
    const water = liquid({ mp: 273, latent: 334_000 });
    // Deep undershoot: (273 − 180)·4186·4 ≈ 1.56 MJ ≥ 4·334 kJ = 1.336 MJ.
    const p = pan(water, 4, 180);
    p.reconcilePhase();
    // The pool solidified — the slot is emptied synchronously (the cast is
    // cloned async; its placement is the drive's to prove).
    expect(p.getBulkAmount('interior').rawValue()).toBe(0);
  });

  it('…and a pool only a moment into its drift banks about (mp − T)·C, as before', () => {
    const water = liquid({ mp: 273, latent: 334_000 });
    const p = pan(water, 4, 272.9);
    p.setLastAmbientK(250);
    p.reconcilePhase();
    const banked = p.getBulkPayload('interior')?.latentRemovedJ ?? 0;
    expect(banked).toBeCloseTo(0.1 * 4 * 4186, -1);
  });

  it('⭐ a vessel that holds things keeps its ice IN it — a pit freezes in the pit, not out onto the yard', async () => {
    const water = liquid({ mp: 273, latent: 334_000 });
    water.castTemplate = '/stuff/thing/_freeze/ice';
    vi.spyOn(StuffApi, 'clone').mockImplementation((async () => {
      await new Promise<void>((r) => setTimeout(r, 5));
      return makeStuff(() => new Casting());
    }) as never);
    try {
      const pit = makeStuff(() => {
        const p = new Pit();
        p.setName('pit');
        p.interiorBulk = true;
        p.setInteriorCapacity(Quantity.of(10, 'L'));
        p.setBulkMaterial('interior', water);
        p.setBulkAmount('interior', Quantity.of(4, 'L'));
        return p;
      });
      const shed = makeStuff(() => new Shed());
      ContainmentApi.move(pit, shed);
      pit.setStampedTemperatureK(180);
      pit.setLastAmbientK(180);
      pit.reconcilePhase();
      // ⭐ Empty at once, and the lump a moment behind: `settled` is how a cook waits for it.
      expect(pit.getBulkAmount('interior').rawValue()).toBe(0);
      await pit.awaitSetting();
      expect(pit.getContents()).toHaveLength(1);
      expect(shed.getContents()).toEqual([pit]);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('a material ruined by freezing mints no cast and stamps it ruined', () => {
    const blood = liquid({ mp: 273, latent: 334_000, ruined: true });
    const p = pan(blood, 1, 180); // deep undershoot, 1 L → clears the need
    p.reconcilePhase();
    // Still liquid (no cast), but stamped ruined and the accumulator cleared.
    expect(p.getBulkAmount('interior').rawValue()).toBe(1);
    expect(p.getBulkMaterialPath('interior')).not.toBeNull();
    const payload = p.getBulkPayload('interior');
    expect(payload?.freshness?.load).toBe(1);
    expect(payload?.latentRemovedJ ?? 0).toBe(0);
  });
});

/**
 * A world clock that thermal reads — ⚠ `beforeEach` clears the registry,
 * and with none thermal is IDLE (a test then passes vacuously).
 */
async function runningClock() {
  const { WorldClockApi } = await import('../../../api/worldclock');
  const { default: WorldClockRegistry } = await import('../../../platform/idea/registry/WorldClockRegistry');
  if (!StuffApi.findByTemplatePath('/platform/idea/registry/WorldClockRegistry')) {
    makeStuffAtPath(() => new WorldClockRegistry(), '/platform/idea/registry/WorldClockRegistry');
  }
  WorldClockApi._resetForTesting();
  return WorldClockApi;
}

describe('⭐⭐ the ambient freeze — a pool freezes because it is COLD (the climate build, D7)', () => {
  beforeEach(() => {
    StuffApi.clearAll();
  });

  it('a jug of water left in freezing air plateaus, banks its latent heat, then empties into ice', async () => {
    const { WorldClockApi } = await import('../../../api/worldclock');
    await import('../../../platform/idea/registry/WorldClockRegistry');
    let now = 0;
    WorldClockApi._resetForTesting();
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(now) * 1000);
    now = 100; // ⚠ a thermal stamp of 0 means "never touched"
    try {
      const water = liquid({ mp: 273.15, latent: 334_000 });
      const jug = pan(water, 1, 280);
      jug.setLastAmbientK(250); // a winter street at dawn
      jug.getTemperature(); // opens the thermal clock

      // An hour in: below the melting point is impossible — it holds at
      // mp while the latent bank fills. Nothing pointed a cooler at it;
      // the weather's ambient is the whole driver.
      now = 100 + 3600;
      expect(jug.getTemperature().rawValue()).toBeCloseTo(273.15, 1);
      const banked = jug.getBulkPayload('interior')?.latentRemovedJ ?? 0;
      expect(banked).toBeGreaterThan(0);
      expect(jug.getBulkAmount('interior').rawValue()).toBe(1);

      // A second read at the same instant banks nothing more.
      jug.getTemperature();
      expect(jug.getBulkPayload('interior')?.latentRemovedJ ?? 0).toBeCloseTo(banked, 6);

      // Read through the day, and the bank reaches m·L: the pool is gone. The cast
      // (/stuff/thing/casting/ice-block) mints into the jug's container, which the
      // drive proves; here the slot emptying is the claim.
      for (let h = 2; h <= 24 && jug.getBulkAmount('interior').rawValue() > 0; h++) {
        now = 100 + h * 3600;
        jug.getTemperature();
      }
      expect(jug.getBulkAmount('interior').rawValue()).toBe(0);
    } finally {
      WorldClockApi._resetForTesting();
    }
  });

  it('⭐ the plateau banks by TIME: ONE read after a long cold sit freezes the pool (ceramics run 24)', async () => {
    // 1.2 kg of pewter in 290 K air: C ≈ 240 J/K, the need 72 kJ. Read once,
    // three hours on. The old per-read figure banked (500 − 290)·240 ≈ 50 kJ
    // and a damp-blown flask of pewter stayed liquid.
    const WorldClockApi = await runningClock();
    let now = 100;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(now) * 1000);
    try {
      const pewter = liquid({ mp: 500, latent: 60_000, density: 7300, specificHeat: 200 });
      const p = pan(pewter, 1.2 / 7.3, 600);
      p.setLastAmbientK(290);
      p.getTemperature();
      now = 100 + 3 * 3600;
      p.getTemperature();
      expect(p.getBulkAmount('interior').rawValue()).toBe(0);
    } finally {
      WorldClockApi._resetForTesting();
    }
  });

  it('⚠ …but a pool read the INSTANT it lands in a cold mould is not frozen by it (run 26)', async () => {
    // The pour lands at the mould's own (ambient) temperature and only then
    // is its heat set; a read in between sees a pool AT the air, which the
    // drift alone cannot tell from one that has sat there for ever.
    const WorldClockApi = await runningClock();
    let now = 100;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(now) * 1000);
    try {
      const pewter = liquid({ mp: 500, latent: 60_000, density: 7300, specificHeat: 200 });
      const p = pan(pewter, 1.2 / 7.3, 290);
      p.setLastAmbientK(290);
      p.getTemperature();
      now = 100.5;
      p.getTemperature();
      expect(p.getBulkAmount('interior').rawValue()).toBeGreaterThan(0);
    } finally {
      WorldClockApi._resetForTesting();
    }
  });

  it('⚠ a clock that moves BETWEEN reads does not recurse (the drive\'s stack overflow)', async () => {
    // On a loaded box the scaled real-time clock advances a little between
    // the outer read and the phase pass's own temperature read. That inner
    // read used to integrate again and call the phase pass again — sync
    // recursion until the stack blew (a blood unit in the Circle's cold
    // camp, under load). Here the clock ticks on EVERY read.
    const { WorldClockApi } = await import('../../../api/worldclock');
    const { default: WorldClockRegistry } = await import(
      '../../../platform/idea/registry/WorldClockRegistry'
    );
    // ⚠ `beforeEach` cleared the registry, and with no registry thermal is
    // IDLE — the first draft of this test passed without the fix.
    if (!StuffApi.findByTemplatePath('/platform/idea/registry/WorldClockRegistry')) {
      makeStuffAtPath(() => new WorldClockRegistry(), '/platform/idea/registry/WorldClockRegistry');
    }
    let now = 100;
    WorldClockApi._resetForTesting();
    WorldClockApi._setNowProviderForTesting(() => (now += 1));
    try {
      const blood = liquid({ mp: 272.6, latent: 334_000, ruined: true });
      const bag = pan(blood, 0.45, 276);
      bag.setLastAmbientK(266);
      expect(() => {
        for (let i = 0; i < 50; i++) bag.getTemperature();
      }).not.toThrow();
      expect(bag.getTemperature().rawValue()).toBeGreaterThan(0);
    } finally {
      WorldClockApi._resetForTesting();
    }
  });
});
