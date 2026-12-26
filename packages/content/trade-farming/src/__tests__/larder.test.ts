/**
 * The larder's plants (food-and-drink W10): every kitchen-garden and field crop
 * closes its own circle, a packet to a plant to a good made of its own matter;
 * and ⭐ the shipped onion does what the allium kind promises, off its own row.
 */
import '@saxonberg/server/test-bootstrap';
import { readdirSync, readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { join } from 'path';
import YAML from 'yaml';
import { describe, expect, it } from 'vitest';
import { Kinetics, type KineticSpec } from '@saxonberg/server/mud/lib/material/Kinetics';
import { Piecewise } from '@saxonberg/server/mud/lib/Trajectory';

const PACKS = fileURLToPath(new URL('../../../', import.meta.url));
type Row = { extends?: string; class?: string; abstract?: boolean; data?: Record<string, unknown> };

/** The shipped row at a template path, from whichever of these packs holds it. */
function raw(path: string): Row {
  for (const pack of ['trade-farming', 'base-library']) {
    try {
      return YAML.parse(readFileSync(join(PACKS, pack, 'content', `${path}.yaml`), 'utf8')) as Row;
    } catch (err) {
      if ((err as { code?: string }).code !== 'ENOENT') throw err;
    }
  }
  throw new Error(`no row at ${path}`);
}

/** A row as the game reads it: its kinds' lines under its own. */
function data(path: string): Record<string, unknown> {
  const row = raw(path);
  return { ...(row.extends ? data(row.extends) : {}), ...(row.data ?? {}) };
}

function under(path: string): string[] {
  return readdirSync(join(PACKS, 'trade-farming', 'content', path))
    .filter((f) => f.endsWith('.yaml'))
    .map((f) => `${path}/${f.slice(0, -5)}`);
}

const PLANTS = [
  ...under('/trade/farming/thing/plant/garden-crop'),
  ...under('/trade/farming/thing/plant/field-crop'),
];

describe('a crop closes its own circle', () => {
  it('covers the larder', () => expect(PLANTS.length).toBe(17));

  it.each(PLANTS)('%s: its seed grows it, and its harvest is made of its own species', (path) => {
    const plant = data(path);
    const seed = data(plant.seedTemplatePath as string);
    expect(seed.growsIntoPath).toBe(path);
    expect(seed._speciesPath).toBe(plant._speciesPath);
    const good = data(plant.harvestTemplatePath as string);
    // Threshed grain is seed: what the field gives, the field can be sown with.
    if (good.growsIntoPath !== undefined) expect(good.growsIntoPath).toBe(path);
    const matter = data(good._materialPath as string);
    expect((matter.biologicalSource as { speciesPath: string }).speciesPath).toBe(plant._speciesPath);
    const amounts = Object.values(matter.nutrientAmounts as Record<string, number>);
    const total = amounts.reduce((a, b) => a + b, 0);
    expect(total, 'mg in a kilogram').toBeLessThanOrEqual(1_000_000);
    expect(total, 'mg in a kilogram').toBeGreaterThan(850_000);
  });

  it('⭐ a pulse feeds itself out of the air; a cereal takes it out of the ground', () => {
    const draw = (crop: string): number =>
      (data(`/trade/farming/thing/plant/field-crop/${crop}`).nutrientDraw as number | undefined) ?? 0;
    for (const crop of ['soybean', 'chickpea', 'lentil']) expect(draw(crop), crop).toBe(0);
    expect(draw('common-bean')).toBeGreaterThan(0);
    expect(draw('common-bean')).toBeLessThan(draw('oats'));
    expect(draw('maize')).toBeGreaterThan(draw('rice'));
  });

  it('⭐ rice stands in water; a mushroom needs no light', () => {
    const profile = (path: string) => data(`/trade/farming/thing/plant/${path}`).profile as Record<string, unknown>;
    expect(profile('field-crop/rice').floodTolerant).toBe(true);
    expect(profile('garden-crop/mushroom')).toMatchObject({ luxHappyAt: 0, luxDarkAt: 0 });
  });
});

describe('⭐⭐ the onion itself: ten minutes and an hour are two foods', () => {
  const ONION = '/base-library/aromas/food/vegetables/onion';
  const COOKED = '/base-library/aromas/food/cooked-onions';
  const row = data('/trade/farming/idea/material/vegetable/onion') as {
    tastes: { type: string; amount: number }[];
    smells: { aroma: string; strength: number }[];
    kinetics: KineticSpec[];
  };
  const kinetics = new Kinetics(row.kinetics);
  const after = (kelvin: number, minutes: number) => {
    const held = new Piecewise([{ fromS: 0, toS: minutes * 60, startValue: kelvin, target: kelvin, tau: 0 }]);
    const f = kinetics.flavorOf({ tastes: row.tastes, smells: row.smells, sensations: [] }, kinetics.advancePart(undefined, held));
    return {
      taste: (t: string): number => f.tastes.find((x) => x.type === t)?.amount ?? 0,
      smell: (a: string): number => f.smells.find((x) => x.aroma === a)?.strength ?? 0,
    };
  };

  it('ten minutes at the boil is a sharp onion gone soft', () => {
    const o = after(373, 10);
    expect(o.smell(ONION)).toBeGreaterThan(o.smell(COOKED));
    expect(o.taste('bitter')).toBeGreaterThan(0.03);
  });

  it('an hour is sweet: the bite gone, and the smell another smell', () => {
    const [ten, hour] = [after(373, 10), after(373, 60)];
    expect(hour.taste('sweet')).toBeGreaterThan(ten.taste('sweet') * 2);
    expect(hour.taste('bitter')).toBeLessThan(0.01);
    expect(hour.smell(COOKED)).toBeGreaterThan(hour.smell(ONION) * 3);
  });
});
