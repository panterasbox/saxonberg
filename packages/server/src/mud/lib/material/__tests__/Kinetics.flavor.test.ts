/**
 * What heat does to a food's flavor, over the
 * SHIPPED kinds: the numbers a cook feels are on those rows, so they are what
 * is proved. ⭐ The headline is the one nobody wrote a rule for: a cut in
 * boiling water never browns, however long it is left.
 */
import '../../../../test-bootstrap';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Kinetics, type KineticSpec } from '../Kinetics';
import { MakeupFold } from '../MakeupFold';
import { Piecewise } from '../../Trajectory';
import type { CompositionEntry } from '../Mixture';
import Material from '../Material';
import Water from '../../../platform/idea/material/Water';
import SolidFood from '../../../platform/idea/material/SolidFood';
import Provision from '../../../platform/thing/Provision';
import Receptacle from '../../../platform/thing/Receptacle';
import { MaterialApi } from '../../../api/material';
import { WorldClockApi } from '../../../api/worldclock';
import '../../../platform/idea/registry/WorldClockRegistry';
import { Quantity } from '../../quantity';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';

const KINDS = '../../../../../../content/';
const MEAT = 'base-library/content/stuff/idea/material/kind/soft-tissue';
const ALLIUM = 'cuisine/content/goods/cuisine/idea/material/kind/allium';
const shipped = (row: string): KineticSpec[] =>
  (YAML.parse(readFileSync(fileURLToPath(new URL(`${KINDS}${row}.yaml`, import.meta.url)), 'utf8')) as {
    data: { kinetics: KineticSpec[] };
  }).data.kinetics;

const held = (kelvin: number, seconds: number): Piecewise =>
  new Piecewise([{ fromS: 0, toS: seconds, startValue: kelvin, target: kelvin, tau: 0 }]);

const MINUTE = 60;
const HOUR = 3600;

describe('⭐⭐ meat: the kind says it once', () => {
  const meat = new Kinetics(shipped(MEAT));

  it('a boiled cut never browns, at any hold', () => {
    for (const hold of [20 * MINUTE, 2 * HOUR, 24 * HOUR, 365 * 24 * HOUR]) {
      const changes = meat.parts().advancePart(undefined, held(373, hold))!;
      expect(changes.browning).toBeUndefined();
      expect(changes.charring).toBeUndefined();
      expect(changes.cooking).toBeGreaterThan(0.9);
    }
  });

  it('⭐ ten seconds on hot iron browns the outside and leaves the middle raw', () => {
    const seared = meat.parts().advancePart(undefined, held(500, 10))!;
    expect(seared.browning).toBeGreaterThan(0.4);
    expect(seared.cooking).toBeLessThan(0.1);
    const roast = meat.parts().advancePart(undefined, held(450, 20 * MINUTE))!;
    expect(roast.browning).toBeGreaterThan(0.6);
    expect(roast.cooking).toBeGreaterThan(0.9);
  });

  it('⭐ an oven at its ordinary heat does not char what it bakes; an afternoon in it does', () => {
    const tasted = (hold: number): number =>
      meat
        .parts().flavorOf({ tastes: [{ type: 'umami', amount: 2 }], smells: [], sensations: [] }, meat.parts().advancePart(undefined, held(500, hold)))
        .tastes.find((t) => t.type === 'burnt')?.amount ?? 0;
    expect(tasted(30 * MINUTE)).toBe(0);
    expect(tasted(4 * HOUR)).toBeGreaterThan(20);
  });

  it('cold does nothing, and hands back the record it was given', () => {
    const extents = { browning: 0.3 };
    expect(meat.parts().advancePart(extents, held(293, 365 * 24 * HOUR))).toBe(extents);
    expect(meat.parts().advancePart(undefined, held(293, HOUR))).toBeUndefined();
  });

  it('⭐ the raw smell goes and the cooked one comes, by the extent', () => {
    const RAW = '/base-library/aromas/food/flesh/raw-meat';
    const COOKED = '/base-library/aromas/food/flesh/cooked-meat';
    const raw = { tastes: [{ type: 'umami', amount: 2 }], smells: [{ aroma: RAW, strength: 60 }], sensations: [] };
    const half = meat.parts().flavorOf(raw, { cooking: 0.5 });
    expect(half.smells).toEqual([
      { aroma: RAW, strength: 30 },
      { aroma: COOKED, strength: 175 },
    ]);
    expect(half.tastes).toEqual([{ type: 'umami', amount: 3.5 }]);
    expect(meat.parts().flavorOf(raw, undefined)).toBe(raw);
  });

  it('a change may take a sensation away and bring one', () => {
    const HEAT = '/base-library/sensations/heat';
    const DRY = '/base-library/sensations/dry';
    const spec = (flavor: KineticSpec['flavor']): KineticSpec => ({ key: 'k', rate: [[300, 0], [400, 1]], order: 1, flavor });
    const mellowing = new Kinetics([spec({ fades: [HEAT], gains: [{ sensation: DRY, amount: 2 }] })]);
    const raw = { tastes: [], smells: [], sensations: [{ type: HEAT, amount: 4 }] };
    expect(mellowing.parts().flavorOf(raw, { k: 0.25 }).sensations).toEqual([
      { type: HEAT, amount: 3 },
      { type: DRY, amount: 0.5 },
    ]);
    expect(() => new Kinetics([spec({ gains: [{ sensation: 'heat', amount: 1 }] })])).toThrow(/no sensation path/);
    expect(() => new Kinetics([spec({ gains: [{ taste: 'sweet', sensation: HEAT, amount: 1 }] })])).toThrow(/one sensation/);
  });

  it('⚠ a flavor change never runs on the good itself: a cut keeps no kinetic record', () => {
    expect(meat.changes()).toEqual([]);
    expect(meat.setsByHeat()).toBe(false);
    expect(meat.toSpec().map((s) => s.key)).toEqual(['cooking', 'browning', 'charring']);
  });
});

describe('⭐⭐ onions: ten minutes and an hour are two foods', () => {
  const allium = new Kinetics(shipped(ALLIUM));
  const RAW = {
    tastes: [{ type: 'sweet', amount: 40 }, { type: 'bitter', amount: 0.05 }],
    smells: [{ aroma: '/base-library/aromas/food/spice', strength: 800 }],
    sensations: [],
  };
  const after = (minutes: number) => allium.parts().flavorOf(RAW, allium.parts().advancePart(undefined, held(385, minutes * MINUTE)));
  const sweet = (minutes: number): number => after(minutes).tastes.find((t) => t.type === 'sweet')!.amount;
  const sharp = (minutes: number): number => after(minutes).smells.find((s) => s.aroma === RAW.smells[0]!.aroma)?.strength ?? 0;

  it('at ten game minutes the bite is still there; at sixty it is sweet', () => {
    expect(sharp(10)).toBeGreaterThan(400);
    expect(sharp(60)).toBeLessThan(120);
    expect(sweet(60)).toBeGreaterThan(sweet(10) + 25);
  });

  it('⭐ a hot pan browns it before it can sweeten', () => {
    const fast = allium.parts().advancePart(undefined, held(470, 5 * MINUTE))!;
    expect(fast.sweetening ?? 0).toBeLessThan(0.05);
    expect(fast.browning).toBeGreaterThan(0.5);
  });
});

describe('MakeupFold — several makeups becoming one', () => {
  it('⭐ averages what heat did over the matter it was done to', () => {
    const fold = new MakeupFold();
    fold.add({ materialPath: '/m/onion', fraction: 0.5, changes: { cooking: 1, browning: 0.4 } }, 3);
    fold.add({ materialPath: '/m/onion', fraction: 0.5 }, 1);
    expect(fold.entries(fold.total())).toEqual([
      { materialPath: '/m/onion', fraction: 1, changes: { cooking: 0.75, browning: 0.30000000000000004 } },
    ]);
  });

  it('⛔ what no heat touched is written exactly as it always was', () => {
    const fold = new MakeupFold();
    fold.add({ materialPath: '/m/clay', fraction: 0.7 }, 2);
    fold.add({ materialPath: '/m/sand', fraction: 0.3 }, 2);
    expect(JSON.stringify(fold.entries(fold.total()))).toBe(
      '[{"materialPath":"/m/clay","fraction":0.7},{"materialPath":"/m/sand","fraction":0.3}]',
    );
  });
});

describe('a row that cannot be evaluated is refused at the row', () => {
  const browning = (flavor: KineticSpec['flavor'], more: Partial<KineticSpec> = {}): (() => Kinetics) =>
    () => new Kinetics([{ key: 'browning', order: 1, rate: [[415, 0], [450, 3]], flavor, ...more }]);
  it('a taste nobody has, a word that is no aroma, a flavor on a change of the good', () => {
    expect(browning({ gains: [{ taste: 'nice', amount: 1 }] })).toThrow(/no taste/);
    expect(browning({ gains: [{ aroma: 'smoke', amount: 1 }] })).toThrow(/no aroma path/);
    expect(browning({ fades: ['smoke'] })).toThrow(/no aroma path/);
    expect(browning({ gains: [{ taste: 'sweet', amount: 0 }] })).toThrow(/positive/);
    expect(browning({ after: 1 })).toThrow(/after/);
    expect(browning({}, { massRetained: 0.5 })).toThrow(/runs on each part/);
    expect(browning({ gains: [{ taste: 'burnt', amount: 1 }] })).not.toThrow();
  });
});

describe('⭐ what is hot goes on cooking', () => {
  const FOOD = '/stuff/idea/material/_test/flavor-meat';
  const WATER = '/stuff/idea/material/_test/flavor-water';
  let clockS = 0;

  beforeAll(() => {
    installV1QuantityMarshallers();
    makeStuffAtPath(() => {
      const m = new SolidFood();
      m.setName('meat');
      m.setDensity(Quantity.of(1000, 'kg/m³'));
      m.setSpecificHeat(Quantity.of(3500, 'J/(kg·K)'));
      m.setThermalConductivity(Quantity.of(0.4, 'W/(m·K)'));
      m.setKinetics(shipped(MEAT));
      return m;
    }, FOOD);
  });
  beforeEach(() => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    clockS = 12_000;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  });
  afterEach(() => WorldClockApi._resetForTesting());

  const hot = (thing: Provision | Receptacle, kelvin: number, seconds: number): void => {
    thing.setStampedTemperatureK(kelvin);
    thing.setLastAmbientK(kelvin);
    thing.getTemperature();
    clockS += seconds;
    thing.getTemperature();
  };

  it('a cut left at an oven\'s heat browns, and is billed once however often it is read', () => {
    const cut = makeStuff(() => new Provision());
    cut.setMaterial(MaterialApi.materials().need(FOOD) as Material);
    cut.setMass(Quantity.of(0.4, 'kg'));
    hot(cut, 460, 600);
    const read = cut.getMakeup();
    expect(read).toHaveLength(1);
    expect(read[0]!.changes!.browning).toBeGreaterThan(0.3);
    for (let i = 0; i < 5; i += 1) cut.ingestPayload();
    expect(cut.getMakeup()).toEqual(read);
    expect(cut.getKineticRecord()).toBeNull();
  });

  it('⭐ what nobody looked at for hours in the oven is burnt to the eye and to the tongue alike', () => {
    const cut = makeStuff(() => new Provision());
    cut.setMaterial(MaterialApi.materials().need(FOOD) as Material);
    cut.setMass(Quantity.of(0.4, 'kg'));
    hot(cut, 500, 6 * HOUR);
    expect(cut.isScorched()).toBe(true);
    expect(cut.ingestPayload()!.makeup![0]!.changes!.charring).toBeGreaterThan(0.9);
    expect(cut.getGradeBand()).toBe('poor');
  });

  const cutOf = (): Provision => {
    const cut = makeStuff(() => new Provision());
    cut.setMaterial(MaterialApi.materials().need(FOOD) as Material);
    cut.setMass(Quantity.of(0.4, 'kg'));
    return cut;
  };

  it('⭐ what stood hot and is cold by the time anybody looks was cooked on the way down', () => {
    const cut = cutOf();
    cut.setStampedTemperatureK(500);
    cut.setLastAmbientK(500);
    cut.getTemperature();
    // Out of the oven, into a cold room, for a day.
    vi.spyOn(cut as unknown as { ambientTrajectory(a: number, b: number): Piecewise }, 'ambientTrajectory').mockImplementation(
      (fromS, toS) => new Piecewise([{ fromS, toS, startValue: 280, target: 280, tau: 0 }]),
    );
    clockS += 24 * HOUR;
    expect(cut.getTemperature().rawValue()).toBeLessThan(290);
    expect(cut.getMakeup()[0]!.changes!.browning).toBeGreaterThan(0);
    vi.restoreAllMocks();
  });

  it('⭐ a stretch that never got hot is asked nothing of what is held, and a hot one is', () => {
    const makeups = vi.spyOn(MaterialApi, 'makeupOf');
    const cold = cutOf();
    hot(cold, 293, HOUR);
    expect(makeups).not.toHaveBeenCalled();
    expect(cold.getMakeup()).toEqual([]);
    hot(cutOf(), 460, 600);
    expect(makeups).toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('⭐⭐ a pool with water in it stops at the boil, whatever is under the pot', () => {
    makeStuffAtPath(() => {
      const m = new SolidFood();
      m.setName('broth base');
      m.setDensity(Quantity.of(1000, 'kg/m³'));
      return m;
    }, '/stuff/idea/material/_test/flavor-base');
    const water = makeStuffAtPath(() => new Water(), WATER);
    water.setDensity(Quantity.of(1000, 'kg/m³'));
    water.setBoilingPoint(Quantity.of(373, 'K'));
    const pot = (makeup: CompositionEntry[]): Receptacle => {
      const r = makeStuff(() => new Receptacle());
      r.interiorBulk = true;
      r.setInteriorCapacity(Quantity.of(5, 'L'));
      const slot = r.getBulk('interior');
      slot.setMaterial(MaterialApi.materials().need('/stuff/idea/material/_test/flavor-base') as Material);
      slot.setAmount(Quantity.of(1, 'L'));
      slot.setPayload({ makeup });
      hot(r, 500, HOUR);
      return r;
    };
    const meatIn = (r: Receptacle) =>
      r.getBulkPayload('interior')!.makeup!.find((e) => e.materialPath === FOOD)!;
    const soup = meatIn(pot([{ materialPath: WATER, fraction: 0.6 }, { materialPath: FOOD, fraction: 0.4 }]));
    expect(soup.changes!.cooking).toBeGreaterThan(0.9);
    expect(soup.changes!.browning).toBeUndefined();
    const fry = meatIn(pot([{ materialPath: FOOD, fraction: 1 }]));
    expect(fry.changes!.browning).toBeGreaterThan(0.9);
  });
});
