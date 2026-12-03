/**
 * ⭐ Every fuel row lights, or refuses, exactly as it did before the
 * thing-rows build (D12). This is the BASELINE, captured in W0 against
 * the shipped rows on today's classes — `Firewood`, the two
 * `MoistureMixin(Firewood)` pack classes (`Turf`, `Bagasse`), and the
 * three rows the build moves onto `Fuel` from elsewhere (charcoal from
 * `Provision`, cordwood from `Crop`, brash from `Good`). W5 re-seats the
 * mint on `Fuel` and keeps every expectation that is not a B change.
 *
 * Each row is minted from its own YAML through the real `TemplateApplier`,
 * standing its material from the material's own row, so the numbers that
 * decide ignition (absorption capacity, specific heat, autoignition, the
 * fuel reserve, the dryness seed) are the shipped ones.
 *
 * Two questions per row:
 *  - **light** — what the `light` verb's ignition answers as authored and
 *    after a soaking (`_saturation: 1`, the wet log's state).
 *  - **sodden** — `stoke`'s question (the held-water penalty over the
 *    manual-drying headroom), as authored and soaked.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { StuffApi } from '../../../api/stuff';
import { PersistApi } from '../../../api/persist';
import { MixinApi } from '../../../api/mixin';
import TemplateApplier from '../../idea/TemplateApplier';
import { MoistureMixin } from '../../../lib/material/Moisture';
import Firewood from '../Firewood';
import Good from '../Good';
import Crop from '../Crop';
import Provision from '../Provision';
import Wood from '../../idea/material/Wood';
import SolidFuel from '../../idea/material/SolidFuel';
import NonMetal from '../../idea/material/NonMetal';
import Fiber from '../../idea/material/Fiber';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type Material from '../../../lib/material/Material';
import { Quantity } from '../../../lib/quantity';
import { installV1QuantityMarshallers } from '../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { makeStuff, makeStuffAtPath } from '../../../lib/security/__tests__/test-setup';

const CONTENT = fileURLToPath(new URL('../../../../../../content/', import.meta.url));

/** The pack classes `Turf` and `Bagasse` are exactly this composition today. */
class WaterHoldingFirewood extends MoistureMixin(Firewood) {}

const THINGS: Record<string, () => Stuff> = {
  '/platform/thing/Firewood': () => new Firewood() as unknown as Stuff,
  '/trade/quarrying/thing/Turf': () => new WaterHoldingFirewood() as unknown as Stuff,
  '/trade/sugar/thing/Bagasse': () => new WaterHoldingFirewood() as unknown as Stuff,
  '/platform/thing/Good': () => new Good() as unknown as Stuff,
  '/platform/thing/Crop': () => new Crop() as unknown as Stuff,
  '/platform/thing/Provision': () => new Provision() as unknown as Stuff,
};

const MATERIALS: Record<string, () => Material> = {
  '/platform/idea/material/Wood': () => new Wood(),
  '/platform/idea/material/SolidFuel': () => new SolidFuel(),
  '/platform/idea/material/NonMetal': () => new NonMetal(),
  '/platform/idea/material/Fiber': () => new Fiber(),
};

interface Row {
  class: string;
  extends?: string;
  data: Record<string, unknown>;
}

function row(path: string): Row {
  for (const pack of readdirSync(CONTENT)) {
    const file = join(CONTENT, pack, 'content', `${path.slice(1)}.yaml`);
    if (existsSync(file)) return YAML.parse(readFileSync(file, 'utf8')) as Row;
  }
  throw new Error(`no shipped row at ${path}`);
}

const applier = (): TemplateApplier => makeStuff(() => new TemplateApplier());

/**
 * Stand a material from its row (its `extends:` parent first): the four
 * numbers ignition reads, set from the row's own values. The rest of a
 * material row (aroma, color, phase) is not what this test is about.
 */
async function standMaterial(path: string): Promise<void> {
  if (StuffApi.findByTemplatePath(path) !== undefined) return;
  const r = row(path);
  let data = r.data ?? {};
  let cls = r.class;
  if (r.extends) {
    const parent = row(r.extends);
    data = { ...(parent.data ?? {}), ...data };
    cls ??= parent.class;
  }
  const make = MATERIALS[cls];
  if (!make) throw new Error(`no material class for ${cls}`);
  makeStuffAtPath(() => {
    const m = make();
    m.setName(String(data.name ?? path));
    if (typeof data.specificHeat === 'number') {
      m.setSpecificHeat(Quantity.of(data.specificHeat, 'J/(kg·K)'));
    }
    if (typeof data.waterAbsorptionCapacity === 'number' && MixinApi.hasPorosity(m)) {
      m.setWaterAbsorptionCapacity(Quantity.of(data.waterAbsorptionCapacity, '%'));
    }
    if (MixinApi.hasCombustion(m)) {
      if (typeof data.autoignitionTemperature === 'number') {
        m.setAutoignitionTemperature(Quantity.of(data.autoignitionTemperature, 'K'));
      }
      if (typeof data.heatOfCombustion === 'number') {
        m.setHeatOfCombustion(Quantity.of(data.heatOfCombustion, 'MJ/kg'));
      }
    }
    return m;
  }, path);
}

async function mint(path: string, soaked: boolean): Promise<Stuff> {
  const r = row(path);
  const make = THINGS[r.class];
  if (!make) throw new Error(`no thing class for ${r.class}`);
  const thing = makeStuff(make);
  const data = soaked ? { ...r.data, _saturation: 1 } : r.data;
  await applier().apply(thing, data, { mode: 'mint' });
  return thing;
}

/** The `light` answer: `lit`, or the refusal's reason. */
function light(thing: Stuff): string {
  if (!MixinApi.isCombustible(thing)) return 'not-flammable';
  const out = thing.ignite();
  return out.lit ? 'lit' : String(out.reason);
}

/** `stoke`'s question: is the held water over the drying headroom (150 K)? */
function sodden(thing: Stuff): boolean {
  return MixinApi.isTangible(thing) && thing.getWetIgnitionPenaltyK() > 150;
}

/**
 * ⭐ The baseline (W0, merged master at cb50caae04). `light` as authored /
 * soaked; `sodden` (stoke's refusal) as authored / soaked.
 */
const EXPECT: Record<string, { light: [string, string]; sodden: [boolean, boolean] }> = {
  '/stuff/thing/items/dry-log': { light: ['lit', 'too-wet'], sodden: [false, true] },
  '/stuff/thing/items/wet-log': { light: ['too-wet', 'too-wet'], sodden: [true, true] },
  '/trade/forestry/thing/log': { light: ['lit', 'too-wet'], sodden: [false, true] },
  // ⚠ The practicum's dummy and tinder bundle (world-seed) are two more
  // dry oak `Firewood` rows, the same in every number ignition reads as
  // the log above. They are not named here: a kernel test may not name a
  // world's content (`lint:test-content`); the plan's W0 baselines record
  // them, and W5 asserts them beside their content.
  // ⚠ No `reserves.fuel` on the row: `light` refuses as not flammable
  // (fuel remaining 0) although the row's own comment says coal lights.
  '/trade/quarrying/thing/coal': { light: ['not-flammable', 'not-flammable'], sodden: [false, false] },
  '/trade/quarrying/thing/sulfur': { light: ['not-flammable', 'not-flammable'], sodden: [false, false] },
  // An unseeded turf is as-cut: all water, refuses the flame.
  '/trade/quarrying/thing/turf': { light: ['too-wet', 'too-wet'], sodden: [true, true] },
  // Cane fibre holds 0.5 % water: even as-crushed and soaked it catches.
  '/trade/sugar/thing/bagasse': { light: ['lit', 'lit'], sodden: [false, false] },
  // Not Combustible today (Provision / Crop / Good): `light` refuses;
  // `stoke` reads the dryness seed and the soaking.
  '/trade/fuel/thing/charcoal': { light: ['not-flammable', 'not-flammable'], sodden: [false, true] },
  '/trade/forestry/thing/cordwood': { light: ['not-flammable', 'not-flammable'], sodden: [false, true] },
  '/trade/forestry/thing/brash': { light: ['not-flammable', 'not-flammable'], sodden: [false, true] },
};

beforeEach(() => {
  StuffApi.clearAll();
  installV1QuantityMarshallers();
  // No store: every row this file needs is read from its YAML below.
  vi.spyOn(PersistApi, 'find').mockResolvedValue([]);
  vi.spyOn(StuffApi, 'ensureConstituent').mockImplementation(async (p: string) => {
    await standMaterial(p);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('every fuel row lights or refuses as authored (the D12 baseline)', () => {
  for (const [path, want] of Object.entries(EXPECT)) {
    it(path, async () => {
      const dry = await mint(path, false);
      const wet = await mint(path, true);
      expect([light(dry), light(wet)]).toEqual(want.light);
      expect([sodden(dry), sodden(wet)]).toEqual(want.sodden);
    });
  }
});
