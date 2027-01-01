/**
 * ⭐⭐ Firing is ONE rule (ceramics M1): a body that has been hot carries a
 * heat history, and its material says what that makes of it.
 *
 * These tests put a lump of a test material in a lit `Oven` and let the
 * clock run — nothing calls `fire`, because the claim is that the HEAT does
 * it: an unwatched gap integrates, a part-firing reads part-converted, wood
 * in a starved chamber chars and in an open one does not, a reducing firing
 * takes its twin, the volatiles go to the chamber that knows what to do with
 * them, and the credit waits for whoever held the firing.
 */

import '../../../../test-bootstrap';
import type { Burner } from '../../fire/Burner';
import { chargeHot } from '../../fire/__tests__/burner-fuel';
import type { Stuff } from '../../stuff/Stuff';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Good from '../../stuff/Good';
import Place from '../../stuff/Place';
import Material from '../../material/Material';
import Stone from '../../../platform/idea/material/Stone';
import Gas from '../../../platform/idea/material/Gas';
import EdibleSalt from '../../../platform/idea/material/EdibleSalt';
import type { KineticSpec } from '../../material/Kinetics';
import { ThermalMixin } from '../Thermal';
import Oven from '../../../platform/thing/Oven';
import { Quantity } from '../../quantity';
import { WorldClockApi } from '../../../api/worldclock';
import WorldClockRegistry from '../../../platform/idea/registry/WorldClockRegistry';
import { TemplatePaths } from '../../paths';
import { ContainmentApi } from '../../../api/containment';
import { StuffApi } from '../../../api/stuff';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import CartesianZone from '../../../platform/idea/zone/CartesianZone';
import Location from '../../place/Location';
import { BiomeApi } from '../../../api/biome';
import type { Container } from '../../spatial/Container';
import { standRootBiome } from '../../biome/__tests__/root-biome';

// load-on-use W8: the universe's default walls are the root biome's.
beforeEach(() => void standRootBiome());

class Lump extends ThermalMixin(Good) {
  static _mixinName = 'HeatworkTestLump';
}
class TestRoom extends Place {}

/** A retort's shape: a chamber that takes what leaves its charge. */
class TestRetort extends Oven {
  public caught: Record<string, number> = {};
  public override receiveVolatiles(materialPath: string, liters: number): number {
    this.caught[materialPath] = (this.caught[materialPath] ?? 0) + liters;
    return liters;
  }
}

let clockS = 0;
function advance(gameSec: number): void {
  clockS += gameSec;
}

let seq = 0;
function material(name: string, opts: { transitions?: KineticSpec[]; appearance?: string } = {}): Material {
  seq += 1;
  const path = `/nature/idea/material/_heatwork/${name}-${seq}`;
  return makeStuffAtPath(() => {
    const m = new Stone();
    m.setName(name);
    m.setSpecificHeat(Quantity.of(900, 'J/(kg·K)'));
    m.setThermalConductivity(Quantity.of(1, 'W/(m·K)'));
    m.setDensity(Quantity.of(2000, 'kg/m³'));
    if (opts.appearance) m.setAppearance(opts.appearance);
    if (opts.transitions) m.setKinetics(opts.transitions);
    return m;
  }, path) as unknown as Material;
}

function lumpOf(mat: Material, kg = 2): Lump {
  return makeStuff(() => {
    const l = new Lump();
    l.setMass(Quantity.of(kg, 'kg'));
    l.setMaterial(mat);
    l.setStampedTemperatureK(293);
    l.setLastAmbientK(293);
    (l as unknown as { setShortDescription(s: string): void }).setShortDescription(`lump of ${mat.getName()}`);
    return l;
  });
}

async function litChamber<T extends Oven>(make: () => T, heldK: number, damper = 1): Promise<T> {
  const room = makeStuff(() => {
    const r = new TestRoom();
    r.setTemperature(Quantity.of(293, 'K'));
    return r;
  });
  const o = makeStuff(make);
  chargeHot(o as unknown as Stuff & Burner, 400);
  o.setBurnTemperatureK(heldK);
  o.setDamper(damper);
  await ContainmentApi.move(o, room);
  if (!o.isLit()) o.ignite();
  return o;
}

async function load(chamber: Oven, piece: Lump): Promise<void> {
  await ContainmentApi.move(piece, chamber);
  await piece.restamp();
  piece.reconcileThermal();
}

describe('heat-work — the one rule', () => {
  let quick: Material;
  let lime: Material;

  beforeEach(() => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    clockS = 12_000;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
    quick = material('quicklime', { appearance: 'chalk-white and light' });
    lime = material('limestone', {
      transitions: [
        {
          key: 'calcine',
          rate: { referenceK: 1170, zK: 60, fullDoseS: 3600 },
          massRetained: 0.56,
          discipline: 'quarrying',
          ladder: [{ atDegree: 1, becomes: quick.getTemplatePath()! }],
        },
      ],
    });
  });
  afterEach(() => WorldClockApi._resetForTesting());

  it('⭐ taken out before anybody has read it, it had the kiln’s heat all the same', async () => {
    const kiln = await litChamber(() => new Oven(), 1400);
    const piece = lumpOf(lime, 10);
    await load(kiln, piece);
    advance(6 * 3600);
    // Out on the floor, and an hour cooling there, with nobody looking at it.
    // ⚠ A room with walls of its own keeps its own curve, which is what the piece would be read against.
    const room = (kiln as unknown as { getContainer(): TestRoom }).getContainer();
    vi.spyOn(room, 'envelopeApplies').mockReturnValue(true);
    ContainmentApi.move(piece, room);
    advance(3600);
    piece.reconcileThermal();
    expect(piece.getMaterial()!.getTemplatePath()).toBe(quick.getTemplatePath());
  });

  it('⭐ limestone left in a lit kiln — unread — comes out quicklime at 56 % of its mass', async () => {
    const kiln = await litChamber(() => new Oven(), 1400);
    const piece = lumpOf(lime, 10);
    await load(kiln, piece);
    advance(6 * 3600);
    piece.getTemperature();
    expect(piece.getMaterial()?.getTemplatePath()).toBe(quick.getTemplatePath());
    expect(piece.getMass().rawValue()).toBeCloseTo(5.6, 1);
    // ⭐ Identity is kept: it is the same piece, and it says what it is now.
    expect(StuffApi.findById(piece.stuffId)).toBe(piece);
    expect((piece as unknown as { getShortDescription(): string }).getShortDescription()).toBe('lump of quicklime');
  });

  it('fired short, it is burnt to the skin and raw at the heart', async () => {
    const kiln = await litChamber(() => new Oven(), 1250);
    const piece = lumpOf(lime, 10);
    await load(kiln, piece);
    advance(2 * 3600);
    piece.getTemperature();
    const rec = piece.getKineticRecord();
    const degree = rec?.changes['calcine']?.extent ?? 0;
    expect(degree).toBeGreaterThan(0);
    expect(degree).toBeLessThan(1);
    expect(piece.getMaterial()?.getTemplatePath()).toBe(lime.getTemplatePath());
    expect(piece.getMass().rawValue()).toBeLessThan(10);
    expect(piece.getMass().rawValue()).toBeGreaterThan(5.6);
  });

  it('a cold lump on a shelf keeps no heat history at all', async () => {
    const room = makeStuff(() => new TestRoom());
    const piece = lumpOf(lime, 10);
    await ContainmentApi.move(piece, room);
    piece.reconcileThermal();
    advance(24 * 3600);
    piece.getTemperature();
    expect(piece.getKineticRecord()).toBeNull();
  });

  it('the credit waits for whoever held the firing, and is handed over once', async () => {
    const kiln = await litChamber(() => new Oven(), 1400);
    const piece = lumpOf(lime, 10);
    await load(kiln, piece);
    piece.stampFiredBy('/platform/agent/Avatar/firer');
    advance(6 * 3600);
    piece.getTemperature();
    expect(piece.getKineticRecord()?.firedBy).toBe('/platform/agent/Avatar/firer');
    expect(piece.drainKineticCredits()).toEqual(['quarrying']);
    expect(piece.drainKineticCredits()).toEqual([]);
  });
});

describe('pyrolysis — a flame needs air', () => {
  let charcoal: Material;
  let wood: Material;
  beforeEach(() => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    clockS = 12_000;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
    charcoal = material('charcoal');
    wood = material('hazel', {
      transitions: [
        {
          key: 'char',
          rate: { referenceK: 650, zK: 40, fullDoseS: 90_000 },
          massRetained: 0.25,
          requiresStarvedAir: true,
          volatiles: [{ material: '/nature/idea/material/bulk/wood-tar', litersPerKg: 0.08 }],
          ladder: [{ atDegree: 0.8, becomes: charcoal.getTemplatePath()!, describes: 'charred' }],
        },
      ],
    });
  });
  afterEach(() => WorldClockApi._resetForTesting());

  it('⭐ in a starved chamber wood chars — and the tar goes to the chamber that takes it', async () => {
    const retort = await litChamber(() => new TestRetort(), 720, 0.45);
    expect(retort.completeness()).toBeLessThan(0.6);
    const length = lumpOf(wood, 4);
    (length as unknown as { setShortDescription(s: string): void }).setShortDescription('length of cordwood');
    await load(retort, length);
    advance(3 * 24 * 3600);
    length.getTemperature();
    expect(length.getMaterial()?.getTemplatePath()).toBe(charcoal.getTemplatePath());
    expect(length.getMass().rawValue()).toBeCloseTo(1, 1);
    expect((length as unknown as { getShortDescription(): string }).getShortDescription()).toBe('charred length of cordwood');
    expect(retort.caught['/nature/idea/material/bulk/wood-tar'] ?? 0).toBeGreaterThan(0.25);
  });

  it('⭐ an ordinary lit chamber keeps the tar as its air, and its leak share reaches the place (D16)', async () => {
    // `Burner.receiveVolatiles`' default: a lit oven keeps what left the
    // charge as its own air, less `fire.chamber.leakShare` (0.1), which goes
    // into the air of its place at once (it was a duck-probe for a retort's
    // method, then the whole of it went to the room).
    const zone = makeStuff(() => new CartesianZone());
    const yard = makeStuff(() => new Location());
    zone.addLocation(yard, 0, 0, 0);
    const oven = makeStuff(() => new Oven());
    chargeHot(oven as unknown as Stuff & Burner, 400);
    oven.setBurnTemperatureK(720);
    oven.setDamper(0.45);
    await ContainmentApi.move(oven, yard as never);
    if (!oven.isLit()) oven.ignite();
    const length = lumpOf(wood, 4);
    await load(oven, length);
    advance(3 * 24 * 3600);
    length.getTemperature();
    expect(length.getMaterial()?.getTemplatePath()).toBe(charcoal.getTemplatePath());
    const tar = BiomeApi.resolveAtmosphereContentsFor(yard as unknown as Stuff & Container)
      .find((c) => c.type === '/nature/idea/material/bulk/wood-tar');
    expect(tar?.amount ?? 0).toBeGreaterThan(0);
    const kept = oven.getChamberVapors()['/nature/idea/material/bulk/wood-tar'] ?? 0;
    const roomL = (tar?.amount ?? 0) * (yard.getVolume()!.rawValue() * 1000);
    // Nine parts kept to one let out.
    expect(kept / roomL).toBeCloseTo(9, 0);
  });

  it('in an open chamber the same wood banks nothing — it is a fire’s, not a kiln’s', async () => {
    const kiln = await litChamber(() => new Oven(), 720, 1);
    expect(kiln.completeness()).toBeGreaterThanOrEqual(0.6);
    const length = lumpOf(wood, 4);
    await load(kiln, length);
    advance(3 * 24 * 3600);
    length.getTemperature();
    expect(length.getMaterial()?.getTemplatePath()).toBe(wood.getTemplatePath());
  });
});

describe('the atmosphere of a firing', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    clockS = 12_000;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  });
  afterEach(() => WorldClockApi._resetForTesting());

  it('a starved, reducing firing takes the rung’s twin', async () => {
    const red = material('terracotta');
    const blue = material('blue terracotta');
    const clay = material('clay', {
      transitions: [
        {
          key: 'fire',
          rate: { referenceK: 1150, zK: 100, fullDoseS: 3600 },
          ladder: [{ atDegree: 0.5, becomes: red.getTemplatePath()!, reducing: blue.getTemplatePath()! }],
        },
      ],
    });
    const open = await litChamber(() => new Oven(), 1300, 1);
    const starved = await litChamber(() => new Oven(), 1300, 0.3);
    const a = lumpOf(clay);
    const b = lumpOf(clay);
    await load(open, a);
    await load(starved, b);
    advance(6 * 3600);
    a.getTemperature();
    b.getTemperature();
    expect(a.getMaterial()?.getTemplatePath()).toBe(red.getTemplatePath());
    expect(b.getMaterial()?.getTemplatePath()).toBe(blue.getTemplatePath());
  });
});

describe('vapor in the chamber’s air', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    clockS = 12_000;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  });
  afterEach(() => WorldClockApi._resetForTesting());

  it('⭐ salt vapor at the rung lays a fused salt-glaze coat on the outside (ruling B)', async () => {
    const glaze = material('salt glaze', {
      transitions: [{ key: 'fuse', rate: { referenceK: 1300, zK: 30, fullDoseS: 3600 }, ladder: [{ atDegree: 1, becomes: '/x' }] }],
    });
    const saltVapor = '/nature/idea/material/gas/_heatwork-salt-vapor';
    const stone = material('stoneware');
    const clay = material('clay', {
      transitions: [
        {
          key: 'stoneware',
          rate: { referenceK: 1350, zK: 30, fullDoseS: 3600 },
          ladder: [{ atDegree: 1, becomes: stone.getTemplatePath()! }],
          vapor: { [saltVapor]: glaze.getTemplatePath()! },
        },
      ],
    });
    const kiln = await litChamber(() => new Oven(), 1450);
    // The chamber's air is keyed by the VAPOR row (D16).
    expect(kiln.receiveVolatiles(saltVapor, 100)).toBeCloseTo(90);
    const pot = lumpOf(clay);
    await load(kiln, pot);
    advance(6 * 3600);
    pot.getTemperature();
    expect(pot.getMaterial()?.getTemplatePath()).toBe(stone.getTemplatePath());
    const coat = pot.getCoats('outside')[0];
    expect(coat?.material).toBe(glaze.getTemplatePath());
    expect(coat?.state).toBe('set');
  });

  it('⭐ doused before anybody looked in, the stoneware still takes its glaze — the chamber settles before its air goes (found by the drive)', async () => {
    const glaze = material('salt glaze', {
      transitions: [{ key: 'fuse', rate: { referenceK: 1300, zK: 30, fullDoseS: 3600 }, ladder: [{ atDegree: 1, becomes: '/x' }] }],
    });
    const saltVapor = '/nature/idea/material/gas/_heatwork-salt-vapor-douse';
    const stone = material('stoneware');
    const clay = material('clay', {
      transitions: [
        {
          key: 'stoneware',
          rate: { referenceK: 1350, zK: 30, fullDoseS: 3600 },
          ladder: [{ atDegree: 1, becomes: stone.getTemplatePath()! }],
          vapor: { [saltVapor]: glaze.getTemplatePath()! },
        },
      ],
    });
    const kiln = await litChamber(() => new Oven(), 1450);
    kiln.receiveVolatiles(saltVapor, 100);
    const pot = lumpOf(clay);
    await load(kiln, pot);
    advance(6 * 3600);
    // Nobody reads the pot: the fire is put out, and THEN it is looked at.
    expect(kiln.douse()).toBe(true);
    expect(kiln.getChamberVapors()).toEqual({});
    pot.getTemperature();
    expect(pot.getMaterial()?.getTemplatePath()).toBe(stone.getTemplatePath());
    expect(pot.getCoats('outside')[0]?.material).toBe(glaze.getTemplatePath());
  });

  it('⭐ a lump of salt at the peak becomes salt vapor in the kiln\'s air — liters by the vapor row (D16)', async () => {
    const vaporPath = '/nature/idea/material/gas/_heatwork-salt-vapor-2';
    makeStuffAtPath(() => {
      const g = new Gas();
      g.setName('salt vapor');
      g.setDensity(Quantity.of(2.6, 'kg/m³'));
      return g;
    }, vaporPath);
    const saltRow = makeStuffAtPath(() => {
      const m = new EdibleSalt();
      m.setName('salt');
      m.setSpecificHeat(Quantity.of(880, 'J/(kg·K)'));
      m.setThermalConductivity(Quantity.of(0.6, 'W/(m·K)'));
      m.setDensity(Quantity.of(2160, 'kg/m³'));
      m.setVaporizesAboveK(1350);
      m.setVaporMaterial(vaporPath);
      return m;
    }, `/nature/idea/material/_heatwork/salt-${++seq}`) as unknown as Material;
    const kiln = await litChamber(() => new Oven(), 1500);
    const lump = lumpOf(saltRow, 1.3);
    await load(kiln, lump);
    advance(3 * 3600);
    lump.getTemperature();
    expect(lump.isDestroyed()).toBe(true);
    // 1.3 kg at 2.6 kg/m³ is 500 L of vapor; the kiln keeps nine tenths.
    expect(kiln.getChamberVapors()[vaporPath] ?? 0).toBeCloseTo(450, 0);
  });

  it('⭐ …and it goes on TIME, with nobody reading it: one wake at the moment it reaches its point (found by the drive)', async () => {
    const vaporPath = '/nature/idea/material/gas/_heatwork-salt-vapor-3';
    makeStuffAtPath(() => {
      const g = new Gas();
      g.setName('salt vapor');
      g.setDensity(Quantity.of(2.6, 'kg/m³'));
      return g;
    }, vaporPath);
    const saltRow = makeStuffAtPath(() => {
      const m = new EdibleSalt();
      m.setName('salt');
      m.setSpecificHeat(Quantity.of(880, 'J/(kg·K)'));
      m.setThermalConductivity(Quantity.of(0.6, 'W/(m·K)'));
      m.setDensity(Quantity.of(2160, 'kg/m³'));
      m.setVaporizesAboveK(1350);
      m.setVaporMaterial(vaporPath);
      return m;
    }, `/nature/idea/material/_heatwork/salt-${++seq}`) as unknown as Material;
    // The world's clock stands (a wake is set on it).
    if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) {
      makeStuffAtPath(() => new WorldClockRegistry(), TemplatePaths.worldClockRegistry);
    }
    const kiln = await litChamber(() => new Oven(), 1500);
    const lump = lumpOf(saltRow, 1.3);
    await load(kiln, lump);
    // A minute on, the firing begins and reads its charge (`fire`'s first
    // act): not there yet, and the wake is armed for when it is.
    advance(60);
    lump.getTemperature();
    expect(lump.isDestroyed()).toBe(false);
    const due = lump.getVaporWakeAtS();
    expect(due).toBeGreaterThan(WorldClockApi.getNow().rawValue());
    // Nothing reads it: the clock passes the moment and the wake does it.
    WorldClockApi._advanceForTesting(WorldClockApi.toRealSeconds(due - WorldClockApi.getNow().rawValue() + 60) * 1000);
    expect(lump.isDestroyed()).toBe(true);
    expect(kiln.getChamberVapors()[vaporPath] ?? 0).toBeCloseTo(450, 0);
  });
});
