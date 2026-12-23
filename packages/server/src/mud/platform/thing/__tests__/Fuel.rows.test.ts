/**
 * ⭐ Every fuel row lights, or refuses, exactly as it did before the
 * thing-rows build (D12) — except the one B change the requirements name.
 * The table was captured in W0 against the shipped rows on their old
 * classes (`Firewood`, quarrying's `Turf`, sugar's `Bagasse`, and charcoal,
 * cordwood and brash on `Provision`, `Crop` and `Good`); W5 put every one of
 * them on `Fuel`, which carries a water state and a grade.
 *
 * ⭐ The B: **charcoal, cordwood and brash burn.** They were not
 * `Combustible`, and `light` refused them as not flammable.
 *
 * ⚠ What keeps the rest unchanged is a `dryness` seed (`Fuel`'s water
 * state defaults to *as cut*): the firewood kind and the two minerals seed
 * bone dry, which is the no-water state they lit from before; cordwood and
 * charcoal keep the seeds they had; turf and bagasse seed nothing. Coal and
 * sulfur still do not light (no fuel reserve on the row) — pre-existing,
 * issue #199.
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
import Fuel from '../Fuel';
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

const THINGS: Record<string, () => Stuff> = {
  '/platform/thing/Fuel': () => new Fuel() as unknown as Stuff,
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
  // The whole chain, nearest last (a brash extends its wood, which extends
  // the `wood` kind — idea-rows W4).
  const chain = [row(path)];
  while (chain[0]!.extends) chain.unshift(row(chain[0]!.extends));
  let data: Record<string, unknown> = {};
  let cls: string | undefined;
  for (const r of chain) {
    data = { ...data, ...(r.data ?? {}) };
    cls = r.class ?? cls;
  }
  const make = cls === undefined ? undefined : MATERIALS[cls];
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

/** A thing row with its `extends:` chain resolved (parent first). */
function resolved(path: string): { class: string; data: Record<string, unknown> } {
  const r = row(path);
  if (!r.extends) return { class: r.class, data: r.data ?? {} };
  const parent = resolved(r.extends);
  return { class: r.class ?? parent.class, data: { ...parent.data, ...(r.data ?? {}) } };
}

async function mint(path: string, soaked: boolean): Promise<Stuff> {
  const r = resolved(path);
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
  // dry oak `Fuel` rows, the same in every number ignition reads as
  // the log above. They are not named here: a kernel test may not name a
  // world's content (`lint:test-content`), and world-seed ships no suite;
  // the plan's W0 baselines record them.
  // ⚠ No `reserves.fuel` on the row: `light` refuses as not flammable
  // (fuel remaining 0) although the row's own comment says coal lights.
  '/trade/quarrying/thing/coal': { light: ['not-flammable', 'not-flammable'], sodden: [false, false] },
  '/trade/quarrying/thing/sulfur': { light: ['not-flammable', 'not-flammable'], sodden: [false, false] },
  // An unseeded turf is as-cut: all water, refuses the flame.
  '/trade/quarrying/thing/turf': { light: ['too-wet', 'too-wet'], sodden: [true, true] },
  // Cane fibre holds 0.5 % water: even as-crushed and soaked it catches.
  '/trade/sugar/thing/bagasse': { light: ['lit', 'lit'], sodden: [false, false] },
  // ⭐ The B change (thing-rows W5): charcoal, cordwood and brash were not
  // Combustible (Provision / Crop / Good) and `light` refused them. As
  // `Fuel` they burn: lit as authored, too wet when soaked.
  '/trade/fuel/thing/charcoal': { light: ['lit', 'too-wet'], sodden: [false, true] },
  '/trade/forestry/thing/cordwood': { light: ['lit', 'too-wet'], sodden: [false, true] },
  '/trade/forestry/thing/brash': { light: ['lit', 'too-wet'], sodden: [false, true] },
};

beforeEach(() => {
  StuffApi.clearAll();
  installV1QuantityMarshallers();
  // No store: every row this file needs is read from its YAML below.
  vi.spyOn(PersistApi, 'find').mockResolvedValue([]);
  vi.spyOn(StuffApi, 'ensureConstituent').mockImplementation(async (p: string) => {
    await standMaterial(p);
    return true;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('every fuel row lights or refuses as authored (D12)', () => {
  for (const [path, want] of Object.entries(EXPECT)) {
    it(path, async () => {
      expect(resolved(path).class).toBe('/platform/thing/Fuel');
      const dry = await mint(path, false);
      const wet = await mint(path, true);
      expect([light(dry), light(wet)]).toEqual(want.light);
      expect([sodden(dry), sodden(wet)]).toEqual(want.sodden);
    });
  }
});
