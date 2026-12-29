/**
 * ⭐⭐ Wet cocoa left warm becomes cocoa (food-and-drink W10): the shipped rows
 * on a real good, by the clock and the air alone, with nobody doing anything.
 * Left cold, it does not. And tea (W11): a day on the floor of a warm room, then
 * the fire, and never the fire alone; and a coffee cherry dried down to its bean.
 */
import '@saxonberg/server/test-bootstrap';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import Provision from '@saxonberg/server/mud/platform/thing/Provision';
import SolidFood from '@saxonberg/server/mud/platform/idea/material/SolidFood';
import Place from '@saxonberg/server/mud/lib/stuff/Place';
import type { KineticSpec } from '@saxonberg/server/mud/lib/material/Kinetics';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import WorldClockRegistry from '@saxonberg/server/mud/platform/idea/registry/WorldClockRegistry';
import { TemplatePaths } from '@saxonberg/server/mud/lib/paths';
import { makeStuff, makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';

const CONTENT = fileURLToPath(new URL('../../../../cuisine/content', import.meta.url));
const DAY = 24 * 3600;
let clockS = 0;

function shipped(path: string): void {
  const data = (YAML.parse(readFileSync(`${CONTENT}${path}.yaml`, 'utf8')) as { data: Record<string, unknown> }).data;
  makeStuffAtPath(() => {
    const m = new SolidFood();
    m.setName(data.name as string);
    m.setAppearance(data.appearance as string);
    m.setDensity(Quantity.of(700, 'kg/m³'));
    m.setSpecificHeat(Quantity.of(2500, 'J/(kg·K)'));
    m.setThermalConductivity(Quantity.of(0.3, 'W/(m·K)'));
    m.setKinetics(data.kinetics as KineticSpec[]);
    return m;
  }, path);
}

function roomAt(kelvin: number): Place {
  return makeStuff(() => {
    const r = new Place();
    r.setTemperature(Quantity.of(kelvin, 'K'));
    return r;
  });
}

async function beansIn(kelvin: number): Promise<Provision> {
  return goodIn(kelvin, 'clutch of wet cocoa beans', '/goods/cuisine/idea/material/fruit/wet-cocoa', 0.12);
}

async function goodIn(kelvin: number, called: string, path: string, kg: number): Promise<Provision> {
  const room = roomAt(kelvin);
  const beans = makeStuff(() => {
    const p = new Provision();
    p.setShortDescription(called);
    p._materialPath = path;
    p.setMass(Quantity.of(kg, 'kg'));
    return p;
  });
  await ContainmentApi.move(beans, room);
  await beans.restamp();
  beans.kineticPhrases(); // the first look starts its clock
  return beans;
}

describe('wet cocoa', () => {
  beforeEach(() => {
    StuffApi.clearAll();
    WorldClockApi._resetForTesting();
    if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) {
      makeStuffAtPath(() => new WorldClockRegistry(), TemplatePaths.worldClockRegistry);
    }
    clockS = 1_000;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
    shipped('/goods/cuisine/idea/material/fruit/wet-cocoa');
    shipped('/goods/cuisine/idea/material/oilseed/cocoa');
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
    StuffApi.clearAll();
  });

  it('a week in a warm shed is cocoa, dry and two fifths of the weight', async () => {
    const beans = await beansIn(299);
    clockS += 3 * DAY;
    expect(beans.kineticPhrases().map((p) => p.phrase).join(' ')).toMatch(/cloudy|run off/);
    expect(beans.getMaterial()?.getName()).toBe('wet cocoa beans');
    clockS += 4 * DAY;
    beans.reconcileKinetics();
    expect(beans.getMaterial()?.getName()).toBe('cocoa beans');
    expect(beans.getShortDescription()).toBe('clutch of cocoa beans');
    expect(beans.getMass().rawValue()).toBeCloseTo(0.048, 3);
  });

  it('a month in a cold one is only wet cocoa', async () => {
    const beans = await beansIn(284);
    clockS += 30 * DAY;
    beans.reconcileKinetics();
    expect(beans.getMaterial()?.getName()).toBe('wet cocoa beans');
  });
});

describe('tea and coffee', () => {
  const FARM = '/trade/farming/idea/material';
  beforeEach(() => {
    StuffApi.clearAll();
    WorldClockApi._resetForTesting();
    if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) {
      makeStuffAtPath(() => new WorldClockRegistry(), TemplatePaths.worldClockRegistry);
    }
    clockS = 1_000;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
    for (const row of ['vegetable/fresh-tea', 'vegetable/withered-tea', 'spice/tea-leaf', 'fruit/coffee-cherry', 'coffee-bean']) shipped(`/goods/cuisine/idea/material/${row}`);
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
    StuffApi.clearAll();
  });

  it('⭐ a leaf withered for a day and then fired is black tea', async () => {
    const tea = await goodIn(298, 'heap of fresh tea leaves', `/goods/cuisine/idea/material/vegetable/fresh-tea`, 0.2);
    clockS += DAY;
    tea.reconcileKinetics();
    expect(tea.getShortDescription()).toBe('heap of withered tea leaves');
    await ContainmentApi.move(tea, roomAt(370));
    await tea.restamp();
    clockS += 3 * 3600;
    tea.reconcileKinetics();
    expect(tea.getMaterial()?.getName()).toBe('black tea');
    expect(tea.getMass().rawValue()).toBeCloseTo(0.2 * 0.45 * 0.5, 3);
  });

  it('⭐ burnt as it fires, it is burnt tea and not burnt leaf', async () => {
    const tea = await goodIn(298, 'heap of fresh tea leaves', `/goods/cuisine/idea/material/vegetable/fresh-tea`, 0.2);
    clockS += DAY;
    tea.reconcileKinetics();
    await ContainmentApi.move(tea, roomAt(560));
    await tea.restamp();
    clockS += 3600;
    tea.reconcileKinetics();
    expect(tea.getMaterial()?.getName()).toBe('black tea');
    expect(tea.getMakeup().map((e) => e.materialPath)).not.toContain(`/goods/cuisine/idea/material/vegetable/withered-tea`);
  });

  it('⭐ fired the hour it was picked, it never is', async () => {
    const tea = await goodIn(370, 'heap of fresh tea leaves', `/goods/cuisine/idea/material/vegetable/fresh-tea`, 0.2);
    clockS += DAY;
    tea.reconcileKinetics();
    expect(tea.getMaterial()?.getName()).toBe('fresh tea leaves');
  });

  it('coffee cherries in the sun are beans in a week or so, a fifth of the weight', async () => {
    const cherries = await goodIn(310, 'handful of coffee cherries', `/goods/cuisine/idea/material/fruit/coffee-cherry`, 0.3);
    clockS += 3 * DAY;
    cherries.reconcileKinetics();
    expect(cherries.getMaterial()?.getName()).toBe('coffee cherries');
    clockS += 5 * DAY;
    cherries.reconcileKinetics();
    expect(cherries.getShortDescription()).toBe('handful of coffee beans');
    expect(cherries.getMass().rawValue()).toBeCloseTo(0.06, 3);
  });
});
