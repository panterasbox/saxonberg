/**
 * The retort (the fire build, W3) — ⭐⭐ **the chamber that keeps what the
 * clamp throws away.**
 *
 * A clamp and a retort make the same charcoal. The difference is
 * entirely in the by-product: a clamp vents the tar out of its dome —
 * that blue smoke IS the tar — and a retort hands it to whatever is
 * standing on the head. ⭐ From coal it gives three things, which is the
 * firing a gasworks lived on: coke, coal tar and a gas that burns.
 *
 * ⚠ The assertions here are about the ROUTING, because that is what has
 * three ways to fail silently: a receiver that swallows a gas, a
 * condenser that drops an overflow, and a chamber with nothing on it
 * that loses the lot instead of filling the room.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'fs';
import YAML from 'yaml';
import { rowFile } from '@saxonberg/server/pack-roots';
import Retort from '../thing/Retort';
import Condenser from '../thing/Condenser';
import Gasometer from '../thing/Gasometer';
import Hydrocarbon from '@saxonberg/server/mud/platform/idea/material/Hydrocarbon';
import FuelGas from '@saxonberg/server/mud/platform/idea/material/FuelGas';
import Finish from '@saxonberg/server/mud/platform/idea/material/Finish';
import CartesianZone from '@saxonberg/server/mud/platform/idea/zone/CartesianZone';
import Location from '@saxonberg/server/mud/lib/place/Location';
import Good from '@saxonberg/server/mud/lib/stuff/Good';
import { KineticChange, type KineticSpec } from '@saxonberg/server/mud/lib/material/Kinetics';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { BiomeApi } from '@saxonberg/server/mud/api/biome';
import { BulkableApi } from '@saxonberg/server/mud/api/bulk';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import {
  makeStuff,
  makeStuffAtPath,
} from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { Container } from '@saxonberg/server/mud/lib/spatial/Container';
import { Placements } from '@saxonberg/server/mud/lib/spatial/Placement';

const TAR = '/nature/idea/material/bulk/wood-tar';
const COAL_TAR = '/nature/idea/material/bulk/coal-tar';
const COAL_GAS = '/nature/idea/material/gas/coal-gas';

/** A content row, read off disk. */
function row(address: string): Record<string, unknown> {
  return YAML.parse(readFileSync(rowFile(address), 'utf8')) as Record<string, unknown>;
}

/** The shipped material row, installed at its real path. */
type Kind = Hydrocarbon | FuelGas | Finish;
const KINDS: Record<string, new () => Kind> = {
  '/platform/idea/material/Hydrocarbon': Hydrocarbon,
  '/platform/idea/material/FuelGas': FuelGas,
  '/platform/idea/material/Finish': Finish,
};

function installMaterial(rel: string, path: string): Kind {
  const r = row(rel);
  const data = (r.data ?? {}) as Record<string, unknown>;
  const Row = KINDS[String(r.class)];
  if (!Row) throw new Error(`no kind for ${String(r.class)}`);
  return makeStuffAtPath(() => {
    const m = new Row();
    m.setName(String(data.name ?? 'x'));
    if (typeof data.density === 'number') {
      m.setDensity(Quantity.of(data.density, 'kg/m³'));
    }
    if (typeof data.boilingPoint === 'number') {
      m.setBoilingPoint(Quantity.of(data.boilingPoint, 'K'));
    }
    return m;
  }, path) as unknown as Kind;
}

describe('the retort', () => {
  let zone: CartesianZone;
  let yardRoom: Location;

  beforeEach(() => {
    installV1QuantityMarshallers();
    zone = makeStuff(() => new CartesianZone());
    yardRoom = makeStuff(() => new Location());
    zone.addLocation(yardRoom, 0, 0, 0);
    installMaterial('/nature/idea/material/bulk/wood-tar', TAR);
    installMaterial('/nature/idea/material/bulk/coal-tar', COAL_TAR);
    installMaterial('/nature/idea/material/gas/coal-gas', COAL_GAS);
  });
  afterEach(async () => {
    // ⭐ A move re-stamps a thermal receiver off the room's air on its own
    // tick, reading what the receiver holds; let it land before the
    // materials it reads are cleared, or it reads them cold.
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    StuffApi.clearAll();
  });

  function retort(): Retort {
    const r = makeStuff(() => new Retort()) as Retort;
    r.setPlacements([Placements.ON]);
    ContainmentApi.move(r as never, yardRoom as never);
    return r;
  }
  function condenser(capacityL = 40): Condenser {
    const c = makeStuff(() => {
      const x = new Condenser();
      (x as unknown as { interiorBulk: boolean }).interiorBulk = true;
      x.setInteriorCapacity(Quantity.of(capacityL, 'L'));
      x.setClosure('liquidTight');
      return x;
    }) as Condenser;
    c.setPlacements([Placements.ON]);
    return c;
  }
  function gasometer(capacityL = 20_000): Gasometer {
    return makeStuff(() => {
      const x = new Gasometer();
      (x as unknown as { interiorBulk: boolean }).interiorBulk = true;
      x.setInteriorCapacity(Quantity.of(capacityL, 'L'));
      x.setClosure('sealed');
      return x;
    }) as Gasometer;
  }

  function airOf(path: string): number {
    const hit = BiomeApi.resolveAtmosphereContentsFor(
      yardRoom as unknown as Stuff & Container,
    ).find((c) => c.type === path);
    return hit?.amount ?? 0;
  }

  describe('the rows say what the mechanism needs', () => {
    /** A material row's heat transition, by key. */
    function transition(rel: string, key: string): KineticSpec {
      const specs = (row(rel).data as { kinetics: KineticSpec[] }).kinetics;
      const t = specs.find((x) => x.key === key);
      if (!t) throw new Error(`${rel} has no '${key}' transition`);
      return t;
    }

    it('⭐ the two charges declare their volatiles on their MATERIALS, and the keys validate', () => {
      // ⭐ Ceramics ruling A: no retort recipe — wood chars and coal cokes
      // by their own heat transitions, and the tar and gas are the
      // transitions' third product, wherever the charge is held.
      const wood = new KineticChange(transition('/nature/idea/material/wood/hazel', 'char'));
      expect(wood.getVolatiles()).toEqual([{ material: TAR, litersPerKg: 0.08 }]);
      const coal = new KineticChange(transition('/nature/idea/material/organic/coal', 'coke'));
      expect(coal.getVolatiles().map((v) => v.material)).toEqual([COAL_TAR, COAL_GAS]);
    });

    it('⚠ a misspelled volatiles key fails at READ, not silently', () => {
      // A retort that quietly made no tar would still produce its char
      // and still look right, which is the shape of defect this refuses.
      const base = transition('/nature/idea/material/wood/hazel', 'char');
      const withVolatiles = (v: unknown): KineticSpec =>
        ({ ...base, volatiles: v }) as KineticSpec;
      expect(() => new KineticChange(withVolatiles([{ material: TAR, litersPerKG: 0.08 }]))).toThrow(/litersPerKg/);
      expect(() => new KineticChange(withVolatiles([{ material: TAR, litersPerKg: 0 }]))).toThrow(/litersPerKg/);
    });

    it('⭐⭐ the charges are told apart by MATERIAL — wood chars, coal cokes', () => {
      // ⚠ Coal shares `fuel` and `carbon` with charcoal and coke; nothing
      // has to tell them apart by tag any more, because each charge's own
      // material says what heat makes of it.
      expect(transition('/nature/idea/material/wood/hazel', 'char').ladder!.at(-1)!.becomes)
        .toBe('/nature/idea/material/organic/charcoal');
      expect(transition('/nature/idea/material/organic/coal', 'coke').ladder!.at(-1)!.becomes)
        .toBe('/nature/idea/material/organic/coke');
      // Both only where a flame cannot burn — a SHUT retort.
      expect(transition('/nature/idea/material/organic/coal', 'coke').requiresStarvedAir).toBe(true);
    });

    it('⭐ coke is tagged for the smelt and NOT sulfurous', () => {
      const tags = (row('/nature/idea/material/organic/coke').data as {
        tags: string[];
      }).tags;
      // The smelt reads `fuel` + `carbon` for the reducing charge and
      // `sulfurous` for the hot-short arm. That absence IS the mechanism.
      expect(tags).toContain('fuel');
      expect(tags).toContain('carbon');
      expect(tags).not.toContain('sulfurous');
    });

    it('⭐ tar boils to pitch through the shipped arrow — zero code', () => {
      const tar = row('/nature/idea/material/bulk/wood-tar').data as {
        purifiedByBoiling: string;
      };
      expect(tar.purifiedByBoiling).toBe('/nature/idea/material/bulk/pitch');
      expect(() => rowFile('/nature/idea/material/bulk/pitch')).not.toThrow();
    });
  });

  describe('⭐⭐ the chamber routes what leaves the charge', () => {
    it('with NO condenser the retort takes nothing — and the kernel puts the tar in the AIR, which is the lesson', () => {
      // ⭐ B105: the retort answers the kernel's `Burner.receiveVolatiles`
      // with what its receivers took (it keeps no air of its own — it is all
      // pipe); what nothing took, the one vapor route (`BiomeApi.vent`,
      // matter-model-overlaps D16) puts into the room.
      const r = retort();
      expect(r.receiveVolatiles(TAR, 10)).toBe(0);
      expect(airOf(TAR)).toBe(0);
      const charge = makeStuff(() => new Good());
      ContainmentApi.move(charge as never, r as never);
      expect(BiomeApi.vent({ from: charge, material: TAR, liters: 10 })).toEqual({ chamber: 0, room: 10, sky: 0 });
      expect(airOf(TAR)).toBeGreaterThan(0);
    });

    it('⭐ the vent hands what leaves a charge to the condenser on the head — none of it reaches the room', () => {
      const r = retort();
      const c = condenser();
      ContainmentApi.move(c as never, r as never, Placements.ON);
      const charge = makeStuff(() => new Good());
      ContainmentApi.move(charge as never, r as never);
      expect(BiomeApi.vent({ from: charge, material: TAR, liters: 10 }).chamber).toBeCloseTo(10);
      expect(c.getBulkAmount('interior').rawValue()).toBeCloseTo(10);
      expect(airOf(TAR)).toBe(0);
    });

    it('with a condenser on it, the tar is a LIQUID in the receiver', () => {
      const r = retort();
      const c = condenser();
      ContainmentApi.move(c as never, r as never, Placements.ON);
      r.receiveVolatiles(TAR, 10);
      expect(c.getBulkAmount('interior').rawValue()).toBeCloseTo(10);
      expect(c.getBulkMaterialPath('interior')).toBe(TAR);
      expect(airOf(TAR)).toBe(0);
    });

    it('⭐⭐ a GAS passes STRAIGHT THROUGH the condenser', () => {
      // Derived, not authored: coal gas boils at 110 K, so a coil at
      // yard temperature cannot condense it, and a condenser that
      // swallowed it would make a gasworks impossible.
      expect(BulkableApi.requiredClosureFor(
        StuffApi.findByTemplatePath<FuelGas>(COAL_GAS)!,
      )).toBe('sealed');
      const r = retort();
      const c = condenser();
      ContainmentApi.move(c as never, r as never, Placements.ON);
      r.receiveVolatiles(COAL_GAS, 500);
      expect(c.getBulkAmount('interior').rawValue()).toBe(0);
      expect(airOf(COAL_GAS)).toBeGreaterThan(0);
    });

    it('⭐ …and into a gasometer standing on the condenser', () => {
      const r = retort();
      const c = condenser();
      // A bell small enough for the test's yard cell: every size is known
      // now (size and carrying W10j — shapes are resident), and a 20 m³
      // bell does not fit a 3 m cell.
      const g = gasometer(1000);
      ContainmentApi.move(c as never, r as never, Placements.ON);
      ContainmentApi.move(g as never, c as never, Placements.ON);
      r.receiveVolatiles(COAL_GAS, 500);
      expect(g.getBulkAmount('interior').rawValue()).toBeCloseTo(500);
      expect(airOf(COAL_GAS)).toBe(0);
    });

    it('a condenser overflow goes to the air, not nowhere', () => {
      const r = retort();
      const c = condenser(5);
      ContainmentApi.move(c as never, r as never, Placements.ON);
      r.receiveVolatiles(TAR, 20);
      expect(c.getBulkAmount('interior').rawValue()).toBeCloseTo(5);
      // ⭐ The other 15 L is vapor in the yard. A run you did not watch
      // loses what it loses, visibly.
      expect(airOf(TAR)).toBeGreaterThan(0);
    });
  });

  describe('the gasometer reads in words', () => {
    it('⭐⭐ a level, never a figure, and two viewers agree', () => {
      const g = gasometer(1000);
      expect(g.getGasPressureAtm('interior')).toBeNull(); // empty
      g.receive(COAL_GAS, 900);
      expect(g.getGasPressureAtm('interior')).toBeCloseTo(0.9);
      g.receive(COAL_GAS, 400); // past full — it takes what it can
      expect(g.getBulkAmount('interior').rawValue()).toBeCloseTo(1000);
      expect(g.getGasPressureAtm('interior')).toBeCloseTo(1);
    });

    it('it refuses a substance it is not holding', () => {
      const g = gasometer(1000);
      g.receive(COAL_GAS, 100);
      expect(g.receive(TAR, 100)).toBe(0);
    });
  });
});
