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

type Note = { taste: (t: string) => number; smell: (a: string) => number; feel: (s: string) => number };
/** What a shipped material tastes, smells and feels of after `minutes` held at `kelvin`. */
function held(path: string, kelvin: number, minutes: number): Note {
  const row = data(path) as {
    tastes: { type: string; amount: number }[];
    smells: { aroma: string; strength: number }[];
    sensations?: { type: string; amount: number }[];
    kinetics: KineticSpec[];
  };
  const kinetics = new Kinetics(row.kinetics);
  const heat = new Piecewise([{ fromS: 0, toS: minutes * 60, startValue: kelvin, target: kelvin, tau: 0 }]);
  const f = kinetics.flavorOf(
    { tastes: row.tastes, smells: row.smells, sensations: row.sensations ?? [] },
    kinetics.advancePart(undefined, heat),
  );
  return {
    taste: (t) => f.tastes.find((x) => x.type === t)?.amount ?? 0,
    smell: (a) => f.smells.find((x) => x.aroma === a)?.strength ?? 0,
    feel: (n) => f.sensations.find((x) => x.type === n)?.amount ?? 0,
  };
}

const PACKS = fileURLToPath(new URL('../../../../', import.meta.url));
type Row = { extends?: string; class?: string; abstract?: boolean; data?: Record<string, unknown> };

/** The shipped row at a template path, from whichever of these packs holds it. */
function raw(path: string): Row {
  for (const pack of ['cuisine', 'trade-farming', 'base-library', 'trade-forestry']) {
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
  return readdirSync(join(PACKS, 'cuisine', 'content', path))
    .filter((f) => f.endsWith('.yaml'))
    .map((f) => `${path}/${f.slice(0, -5)}`);
}

const PLANTS = [
  ...under('/goods/cuisine/thing/plant/garden-crop'),
  ...under('/goods/cuisine/thing/plant/field-crop'),
  ...under('/goods/cuisine/thing/plant/orchard-tree'),
  '/trade/forestry/thing/plant/hazel-bush',
];

describe('a crop closes its own circle', () => {
  it('covers the larder', () => expect(PLANTS.length).toBe(40));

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
      (data(`/goods/cuisine/thing/plant/field-crop/${crop}`).nutrientDraw as number | undefined) ?? 0;
    for (const crop of ['soybean', 'chickpea', 'lentil']) expect(draw(crop), crop).toBe(0);
    expect(draw('common-bean')).toBeGreaterThan(0);
    expect(draw('common-bean')).toBeLessThan(draw('oats'));
    expect(draw('maize')).toBeGreaterThan(draw('rice'));
  });

  it('⭐ rice stands in water; a mushroom needs no light', () => {
    const profile = (path: string) => data(`/goods/cuisine/thing/plant/${path}`).profile as Record<string, unknown>;
    expect(profile('field-crop/rice').floodTolerant).toBe(true);
    expect(profile('garden-crop/mushroom')).toMatchObject({ luxHappyAt: 0, luxDarkAt: 0 });
  });
});

describe('⭐⭐ the onion itself: ten minutes and an hour are two foods', () => {
  const ONION = '/base-library/aromas/food/vegetables/onion';
  const COOKED = '/base-library/aromas/food/cooked-onions';
  const after = (kelvin: number, minutes: number): Note => held('/goods/cuisine/idea/material/vegetable/onion', kelvin, minutes);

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

describe('⭐ herbs and spices: when it goes in the pot', () => {
  const FARM = '/trade/farming/idea/material';
  const smells = (path: string): string => (data(path).smells as { aroma: string }[])[0]!.aroma;
  const kept = (path: string, minutes: number): number =>
    held(path, 373, minutes).smell(smells(path)) / held(path, 293, minutes).smell(smells(path));

  it('basil goes in at the end, thyme at the beginning', () => {
    const [basil, thyme] = [`/goods/cuisine/idea/material/kitchen-herb/basil`, `/goods/cuisine/idea/material/kitchen-herb/thyme`];
    expect(kept(basil, 10)).toBeGreaterThan(0.6);
    expect(kept(basil, 60)).toBeLessThan(0.1);
    expect(kept(thyme, 60)).toBeGreaterThan(0.7);
    expect(kept(thyme, 600)).toBeLessThan(0.1);
  });

  it('mint loses its cool with its smell; a chili loses nothing but its smell', () => {
    const COOL = '/base-library/sensations/cool';
    const HOT = '/base-library/sensations/heat';
    expect(held(`/goods/cuisine/idea/material/kitchen-herb/mint`, 373, 60).feel(COOL)).toBeLessThan(0.02);
    expect(held(`/goods/cuisine/idea/material/spice/chili`, 373, 600).feel(HOT)).toBe(4);
    expect(held(`/goods/cuisine/idea/material/spice/mustard`, 373, 60).feel(HOT)).toBeLessThan(0.001);
  });

  it('a room does nothing to a drying herb', () => {
    expect(held(`/goods/cuisine/idea/material/kitchen-herb/oregano`, 298, 14 * 24 * 60).smell(smells(`/goods/cuisine/idea/material/kitchen-herb/oregano`))).toBe(800);
  });
});

describe('⭐⭐ cocoa and vanilla are made, not picked', () => {
  const FARM = '/trade/farming/idea/material';
  const extent = (path: string, kelvin: number, days: number): number => {
    const kinetics = new Kinetics(data(path).kinetics as KineticSpec[]);
    const change = kinetics.changes()[0]!;
    return Math.min(1, change.rateAt(kelvin) * days * 24);
  };

  it('a week of warmth makes the wet beans cocoa; the cold does not', () => {
    expect(extent(`/goods/cuisine/idea/material/fruit/wet-cocoa`, 298, 4)).toBeLessThan(1);
    expect(extent(`/goods/cuisine/idea/material/fruit/wet-cocoa`, 298, 6)).toBe(1);
    expect(extent(`/goods/cuisine/idea/material/fruit/wet-cocoa`, 285, 60)).toBe(0);
  });

  it('a green pod is a month curing in a room and under a week in a sweat box', () => {
    expect(extent(`/goods/cuisine/idea/material/vegetable/green-vanilla`, 295, 14)).toBeLessThan(0.6);
    expect(extent(`/goods/cuisine/idea/material/vegetable/green-vanilla`, 295, 31)).toBe(1);
    expect(extent(`/goods/cuisine/idea/material/vegetable/green-vanilla`, 318, 6)).toBe(1);
  });

  it('nothing smells of chocolate until it is roasted, and it can be burnt', () => {
    const CHOCOLATE = '/base-library/aromas/food/chocolate';
    expect(held(`/goods/cuisine/idea/material/oilseed/cocoa`, 293, 60).smell(CHOCOLATE)).toBeLessThan(5);
    expect(held(`/goods/cuisine/idea/material/oilseed/cocoa`, 410, 30).smell(CHOCOLATE)).toBeGreaterThan(400);
    expect(held(`/goods/cuisine/idea/material/oilseed/cocoa`, 560, 30).taste('burnt')).toBeGreaterThan(20);
  });
});

describe('⭐⭐ what is drunk: the fire makes it, or the clock does', () => {
  const FARM = '/trade/farming/idea/material';
  const BEAN = `/goods/cuisine/idea/material/coffee-bean`;
  const COFFEE = '/base-library/aromas/food/coffee';

  it('a coffee bean is hay, then coffee, then charcoal', () => {
    const green = held(BEAN, 293, 60);
    expect(green.smell(COFFEE)).toBe(0);
    expect(green.taste('bitter')).toBeLessThan(0.2);
    const roasted = held(BEAN, 495, 12);
    expect(roasted.smell(COFFEE)).toBeGreaterThan(700);
    expect(roasted.taste('burnt')).toBe(0);
    expect(roasted.taste('bitter')).toBeGreaterThan(green.taste('bitter') * 2);
    const burnt = held(BEAN, 560, 15);
    expect(burnt.taste('burnt')).toBeGreaterThan(20);
    expect(burnt.smell(COFFEE)).toBeLessThan(200);
  });

  it('⭐ a light roast is sharper than a dark one, and no boiling roasts it', () => {
    expect(held(BEAN, 495, 3).taste('sour')).toBeGreaterThan(held(BEAN, 495, 20).taste('sour') * 1.2);
    expect(held(BEAN, 373, 600).smell(COFFEE)).toBe(0);
  });

  it('⭐ hops: boiled an hour they are bitter and smell of nothing much; put in last, the other way', () => {
    const HOPS = `/goods/cuisine/idea/material/kitchen-herb/hops`;
    const NOSE = '/base-library/aromas/living/cut-leaves/hops';
    const [first, last] = [held(HOPS, 373, 60), held(HOPS, 373, 5)];
    expect(first.taste('bitter')).toBeGreaterThan(last.taste('bitter') * 5);
    expect(last.smell(NOSE)).toBeGreaterThan(first.smell(NOSE) * 5);
  });

  it('⭐ an agave heart is sweet after a day at the boil, and not after an hour', () => {
    const AGAVE = `/goods/cuisine/idea/material/vegetable/agave`;
    expect(held(AGAVE, 373, 60).taste('sweet')).toBeLessThan(30);
    expect(held(AGAVE, 373, 24 * 60).taste('sweet')).toBeGreaterThan(150);
  });

  it('nothing in the kitchen is as bitter as gentian', () => {
    const bitter = (path: string): number => held(path, 293, 0).taste('bitter');
    for (const other of ['oilseed/cocoa', 'spice/black-pepper', 'spice/tea-leaf', 'spice/cumin']) {
      expect(bitter(`/goods/cuisine/idea/material/spice/gentian`), other).toBeGreaterThan(bitter(`/goods/cuisine/idea/material/${other}`) * 5);
    }
  });
});
