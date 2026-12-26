/**
 * ⭐⭐ Wet cocoa left warm becomes cocoa (food-and-drink W10): the shipped rows
 * on a real good, by the clock and the air alone, with nobody doing anything.
 * Left cold, it does not.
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
import '@saxonberg/server/mud/platform/idea/registry/WorldClockRegistry';
import { makeStuff, makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';

const CONTENT = fileURLToPath(new URL('../../content', import.meta.url));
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

async function beansIn(kelvin: number): Promise<Provision> {
  const room = makeStuff(() => {
    const r = new Place();
    r.setTemperature(Quantity.of(kelvin, 'K'));
    return r;
  });
  const beans = makeStuff(() => {
    const p = new Provision();
    p.setShortDescription('clutch of wet cocoa beans');
    p._materialPath = '/trade/farming/idea/material/wet-cocoa';
    p.setMass(Quantity.of(0.12, 'kg'));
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
    clockS = 1_000;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
    shipped('/trade/farming/idea/material/wet-cocoa');
    shipped('/trade/farming/idea/material/cocoa');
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
