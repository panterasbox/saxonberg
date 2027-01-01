/**
 * ⭐ Green bricks stack only in the same green state (the ceramics drive A,
 * run 21: a fresh wet brick set down beside a bone-dry one merged into one
 * stack of the dry one's water, and the frost had nothing to burst).
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Clay from '@saxonberg/server/mud/platform/idea/material/Clay';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { makeStuff, makeStuffAtPath, stampTemplatePathForTest } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import '@saxonberg/server/mud/platform/idea/registry/WorldClockRegistry';
import Brick from '@saxonberg/server/mud/platform/thing/Brick';

const ROW = '/trade/ceramics/thing/_stack-test/brick';
let clay: Clay;

function brick(moisture: number): Brick {
  const b = makeStuff(() => {
    const x = new Brick();
    x.setMass(Quantity.of(3, 'kg'));
    x.setMaterial(clay);
    x.setStampedTemperatureK(290);
    x.setLastAmbientK(290);
    x.setWaterState({ moisture, solute: 0 });
    return x;
  });
  stampTemplatePathForTest(b as unknown as Stuff, ROW);
  return b;
}

beforeEach(() => {
  StuffApi.clearAll();
  installV1QuantityMarshallers();
  WorldClockApi._resetForTesting();
  WorldClockApi._setNowProviderForTesting(() => 1_000_000);
  clay = makeStuffAtPath(() => {
    const m = new Clay();
    m.setName('clay');
    m.setTags(['earth', 'plastic', 'clay']);
    m.setDensity(Quantity.of(1800, 'kg/m³'));
    m.setSpecificHeat(Quantity.of(900, 'J/(kg·K)'));
    return m;
  }, '/nature/idea/material/_stack-test/clay') as unknown as Clay;
});
afterEach(() => WorldClockApi._resetForTesting());

describe('green bricks on a stack', () => {
  it('two in the same state stack', () => {
    expect(brick(0.52).canMergeWith(brick(0.52) as unknown as Stuff)).toBe(true);
  });

  it('⭐ a wet brick does not join a bone-dry one', () => {
    const dry = brick(0.52);
    const wet = brick(1);
    expect(dry.greenState()).not.toBe(wet.greenState());
    expect(dry.canMergeWith(wet as unknown as Stuff)).toBe(false);
  });

  it('⭐ two makers\' bricks do not stack — a stack bears no title, the maker says whose (run 32)', () => {
    const mine = brick(0.52);
    const theirs = brick(0.52);
    mine.setMaker('/platform/agent/Avatar/p-1');
    theirs.setMaker('/world/x/agent/molder');
    expect(mine.canMergeWith(theirs as unknown as Stuff)).toBe(false);
    theirs.setMaker('/platform/agent/Avatar/p-1');
    expect(mine.canMergeWith(theirs as unknown as Stuff)).toBe(true);
  });

  it('⭐ fired bricks of two bodies do not stack — the clamp\'s grades stay apart (run 37)', () => {
    const fired = (name: string): Clay =>
      makeStuffAtPath(() => {
        const m = new Clay();
        m.setName(name);
        m.setTags(['ceramic', 'fired']);
        m.setDensity(Quantity.of(1900, 'kg/m³'));
        m.setSpecificHeat(Quantity.of(900, 'J/(kg·K)'));
        return m;
      }, `/nature/idea/material/_stack-test/${name}`) as unknown as Clay;
    const sound = brick(0.1);
    const clinker = brick(0.1);
    sound.setMaterial(fired('earthenware'));
    clinker.setMaterial(fired('clinker'));
    // The shed's row says "green brick" (the stem a firing renames).
    sound.setShortDescription('green brick');
    clinker.setShortDescription('green brick');
    expect(sound.canMergeWith(clinker as unknown as Stuff)).toBe(false);
    // ⭐ …and each is named for its body, not "green" (run 37).
    expect(sound.getShortDescription()).toBe('earthenware brick');
    expect(clinker.getShortDescription()).toBe('clinker brick');
    expect(brick(0.52).getShortDescription()).not.toMatch(/earthenware|clinker/);
    // A row that already names the fired thing keeps its name (the firebrick).
    const fire = brick(0.1);
    fire.setMaterial(fired('refractory fireclay'));
    fire.setShortDescription('firebrick');
    expect(fire.getShortDescription()).toBe('firebrick');
  });
});
