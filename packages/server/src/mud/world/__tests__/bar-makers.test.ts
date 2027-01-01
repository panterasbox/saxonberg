/**
 * What the bar pours, made from the ground — the shipped
 * rows, read as arithmetic: a made spirit is as strong as the bottle says and a
 * made liqueur as sweet, a drink corked on its yeast gets its gas and one left
 * open does not, and two musts and two worts are told apart by what goes in.
 */

import '../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import Vat from '../../platform/thing/Vat';
import Food from '../../platform/idea/material/Food';
import MaturationProfile from '../../lib/maturation/MaturationProfile';
import { Recipe } from '../../lib/craft/Recipe';
import { StuffApi } from '../../api/stuff';
import { WorldClockApi } from '../../api/worldclock';
import { Quantity } from '../../lib/quantity';
import { makeStuff, makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import '../../platform/idea/registry/WorldClockRegistry';
import { forgetProfiles, rememberProfile } from '../../lib/maturation/__tests__/profiles';

const PACKS = fileURLToPath(new URL('../../../../../content/', import.meta.url));
const DAY = 86_400;
const BASE = 50_000_000;
/** Neutral spirit is 95 parts in 100, and ethanol weighs 789 grams a liter. */
const NEUTRAL = 0.95;
const ETHANOL_G_PER_L = 789;
const WINE = 0.11;

type Data = Record<string, unknown>;
type Raw = { class?: string; extends?: string; data?: Data };

/** A row's own lines over every row it extends. */
function rowAt(path: string): Data {
  for (const pack of readdirSync(PACKS)) {
    const file = join(PACKS, pack, 'content', `${path}.yaml`);
    if (!existsSync(file)) continue;
    const raw = parse(readFileSync(file, 'utf8')) as Raw;
    return { ...(raw.extends ? rowAt(raw.extends) : {}), ...(raw.data ?? {}) };
  }
  throw new Error(`no row ships ${path}`);
}
const doc = (rel: string): Data => parse(readFileSync(join(PACKS, rel), 'utf8')) as Data;
const recipe = (pack: string, word: string): Recipe =>
  Recipe.fromData(doc(`${pack}/content/recipes/${word}.yaml`), `/test/recipes/${word}`);

/** Parts in 100 of alcohol the bottle's row says. */
function strengthOf(material: Data): number {
  const grams = (material.toxicity as { type: string; amount: number }[]).find((t) => t.type === 'alcohol')!.amount;
  const liters = (material.servingKg as number) / (material.density as number) * 1000;
  return (grams / liters / ETHANOL_G_PER_L) * 100;
}
const litersOf = (r: Recipe, category: string): number =>
  r.getInputSlots().filter((s) => s.category === category).reduce((sum, s) => sum + (s.measureL ?? 0), 0);
const batchL = (r: Recipe): number => r.getInputSlots().reduce((sum, s) => sum + (s.measureL ?? 0), 0);

const INFUSIONS = ['bitters', 'orange-liqueur', 'bitter-liqueur', 'aperitivo'];
const SODAS = ['soda-water', 'tonic', 'cola', 'ginger-beer', 'grapefruit-soda'];

describe('a made bottle is what its label says', () => {
  const spirits: [string, Recipe, string][] = [
    ['gin', recipe('trade-distilling', 'compound-gin'), '/trade/distilling/idea/material/spirit/gin'],
    ['vodka', recipe('trade-distilling', 'cut-vodka'), '/trade/distilling/idea/material/spirit/vodka'],
    ...INFUSIONS.map((k): [string, Recipe, string] => [
      k,
      recipe('trade-distilling', `infusion/steep-${k}`),
      `/trade/distilling/idea/material/spirit/${k}`,
    ]),
    ['dry vermouth', recipe('trade-winemaking', 'dry-vermouth'), '/trade/winemaking/idea/material/dry-vermouth'],
    ['sweet vermouth', recipe('trade-winemaking', 'sweet-vermouth'), '/trade/winemaking/idea/material/sweet-vermouth'],
  ];

  it.each(spirits)('%s is as strong as it says', (_name, r, path) => {
    const ethanol = litersOf(r, 'neutral-spirit') * NEUTRAL + (litersOf(r, 'white') + litersOf(r, 'red')) * WINE;
    expect(Math.abs((ethanol / batchL(r)) * 100 - strengthOf(rowAt(path)))).toBeLessThan(1.5);
  });

  it.each([...INFUSIONS.filter((k) => k !== 'bitters'), ...SODAS])('%s is as sweet as it says', (key) => {
    const soda = SODAS.includes(key);
    const r = soda ? recipe('trade-bottling', `carbonated/bottle-${key}`) : recipe('trade-distilling', `infusion/steep-${key}`);
    const material = rowAt(soda ? `/trade/bottling/idea/material/${key}` : `/trade/distilling/idea/material/spirit/${key}`);
    const sugarG = litersOf(r, 'sugar') * (rowAt('/trade/sugar/idea/material/sugar').density as number);
    // The barm eats fourteen grams a liter for the gas; a jar on the root eats none.
    const left = sugarG / batchL(r) - (soda ? 14 : 0);
    const says = (((material.nutrientAmounts as Record<string, number>).sugar ?? 0) * (material.density as number)) / 1e6;
    expect(Math.abs(left - says)).toBeLessThan(8);
  });
});

describe('what stands in the jar', () => {
  let now = BASE;
  beforeEach(() => {
    now = BASE;
    WorldClockApi._resetForTesting();
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(now) * 1000);
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
    forgetProfiles();
  });

  /** A vat of a recipe's output, on its shipped profile, and what it came to. */
  function stood(from: string, profilePath: string, days: number, open: boolean): { phase: string; path: string | null } {
    const data = rowAt(from);
    const product = doc(profilePath).productMaterial as string;
    const material = (path: string, d: Data): Food =>
      StuffApi.findByTemplatePath<Food>(path) ??
      makeStuffAtPath(() => {
        const m = new Food();
        m.setName(d.name as string);
        m.setTags(d.tags as string[]);
        return m;
      }, path);
    const liquid = material(from, data);
    material(product, rowAt(product));
    rememberProfile(() => {
      const p = new MaturationProfile('/test/profile');
      p.applyData(doc(profilePath));
      return p;
    }, '/test/profile');
    const vat = makeStuff(() => new Vat());
    vat.lastAmbientK = 293;
    vat.stampedTemperatureK = 293;
    vat.setBulkMaterial('interior', liquid);
    vat.setBulkAmount('interior', Quantity.of(2, 'L'));
    vat.setOpen(open);
    vat.getMaturationPhase();
    now += days * DAY;
    return { phase: vat.getMaturationPhase(), path: vat.getBulkMaterialPath('interior') };
  }

  it.each(INFUSIONS)('%s comes off the root after a couple of weeks, stoppered', (key) => {
    const jar = `/trade/distilling/idea/material/spirit/infusing-${key}`;
    const profile = `trade-distilling/content/maturation-profiles/infusion/${key}.yaml`;
    expect(recipe('trade-distilling', `infusion/steep-${key}`).getOutputMaterial()).toBe(jar);
    expect(stood(jar, profile, 16, false)).toEqual({ phase: 'finished', path: `/trade/distilling/idea/material/spirit/${key}` });
  });

  it.each(SODAS)('%s gets its gas corked, and none with the stopper out', (key) => {
    const flat = `/trade/bottling/idea/material/flat-${key}`;
    const profile = `trade-bottling/content/maturation-profiles/carbonated/${key}.yaml`;
    expect(recipe('trade-bottling', `carbonated/bottle-${key}`).getOutputMaterial()).toBe(flat);
    expect(stood(flat, profile, 4, false)).toEqual({ phase: 'finished', path: `/trade/bottling/idea/material/${key}` });
  });

  it('a bottle left open stays flat', () => {
    expect(
      stood('/trade/bottling/idea/material/flat-tonic', 'trade-bottling/documents/maturation-profiles/carbonated/tonic.maturation-profile.yaml', 10, true),
    ).toMatchObject({ phase: 'active', path: '/trade/bottling/idea/material/flat-tonic' });
  });

  it('agave juice becomes a wash, and the wash has a run of its own', () => {
    expect(
      stood('/trade/distilling/idea/material/agave-wort', 'trade-distilling/documents/maturation-profiles/agave-wash.maturation-profile.yaml', 8, false),
    ).toEqual({ phase: 'finished', path: '/trade/distilling/idea/material/agave-wash' });
    const run = doc('trade-distilling/documents/fraction-schedules/agave-wash.fraction-schedule.yaml');
    expect(rowAt('/trade/distilling/idea/material/agave-wash').tags).toContain(run.inputCategory);
    expect(run.productMaterial).toBe('/trade/distilling/idea/material/spirit/tequila');
  });
});

describe('what a hand can tell apart', () => {
  it('red must asks for red grapes and white must for white, and no grape is both', () => {
    const [red, white] = ['crush', 'white-crush'].map((w) => recipe('trade-winemaking', w).getInputSlots()[0]!.category);
    const tagsOf = (leaf: string): string[] => rowAt(`/goods/cuisine/idea/material/fruit/${leaf}`).tags as string[];
    expect(tagsOf('grape')).toContain(red);
    expect(tagsOf('grape')).not.toContain(white);
    expect(tagsOf('white-grape')).toContain(white);
    expect(tagsOf('white-grape')).not.toContain(red);
  });

  it('a lager wants the pale malt, which wants a cooler kiln than the brown', () => {
    const grist = recipe('trade-brewing', 'lager-mash').getInputSlots()[0]!.category;
    expect(rowAt('/stuff/idea/material/food/cereal/pale-grist').tags).toContain(grist);
    expect(rowAt('/stuff/idea/material/food/cereal/grist').tags).not.toContain(grist);
    const pale = recipe('trade-malting', 'kiln-pale-malt');
    expect(pale.getMaxHeatK()).toBeLessThan(recipe('trade-malting', 'kiln-malt').getRequiresHeatK());
    // The malt kiln at half damper: three quarters of its heat, and a quarter for the air it still gets.
    const kilnK = rowAt('/trade/malting/thing/malt-kiln').burnTemperatureK as number;
    const half = kilnK * (0.75 + 0.25 * (0.5 / 0.85));
    expect(half).toBeGreaterThan(pale.getRequiresHeatK());
    expect(half).toBeLessThan(pale.getMaxHeatK());
  });
});
