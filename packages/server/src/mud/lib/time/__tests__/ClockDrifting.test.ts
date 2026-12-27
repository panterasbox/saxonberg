/**
 * ⭐ What a timepiece's own works do to the time: each term of its rate alone, and a
 * month of it for each escapement off the shipped rows, by arithmetic.
 */

import '../../../../test-bootstrap';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { parse } from 'yaml';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Wristwatch from '../../../platform/thing/Wristwatch';
import { Quantity } from '../../quantity';
import { MixinApi } from '../../../api/mixin';
import { WorldClockApi } from '../../../api/worldclock';
import '../../../platform/idea/registry/WorldClockRegistry';
import { makeStuff } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';

const DAY = 86_400;
let clockS = 0;

interface Escapement {
  beatError: number;
  tempCoeff: number;
  wearError: number;
  motionError: number;
}
const shipped = (kind: string): Escapement =>
  (parse(readFileSync(fileURLToPath(new URL(`../../../../../../content/generic-objects/content/stuff/thing/timepiece/kind/${kind}.yaml`, import.meta.url)), 'utf8')) as { data: Escapement }).data;

/** A watch of these figures, whose own temperature is and stays `atK`. */
function watch(figures: Partial<Escapement>, atK = 293): Wristwatch {
  const w = makeStuff(() => new Wristwatch());
  Object.assign(w, figures);
  w.setStampedTemperatureK(atK);
  w.setLastAmbientK(atK);
  w.setThermalClockStamp(clockS);
  return w;
}
/** Seconds a day it gains now. */
const gains = (w: Wristwatch): number => (w.rateNow() - 1) * DAY;

/** Set, then carried and wound daily: what it has gained at the end, seconds. */
function after(days: number, w: Wristwatch): number {
  w.setTime(0);
  for (let i = 0; i < days; i++) {
    w.wind();
    clockS += DAY;
    w.currentReading();
  }
  return w.gainedSeconds;
}

describe('a timepiece that keeps its own time', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    clockS = 1_200;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  });
  afterEach(() => WorldClockApi._resetForTesting());

  it('with nothing wrong with it keeps true time', () => {
    expect(gains(watch({}))).toBeCloseTo(0, 6);
  });

  it('⭐ is out of beat one way for good, and two of a make differ', () => {
    const many = Array.from({ length: 60 }, () => watch({ beatError: 30 }));
    for (const w of many) {
      expect(Math.abs(gains(w))).toBeCloseTo(30, 6);
      expect(gains(w)).toBe(gains(w));
    }
    const fast = many.filter((w) => gains(w) > 0).length;
    expect(fast).toBeGreaterThan(10);
    expect(fast).toBeLessThan(50);
  });

  it('a finer making halves the beat error, a poorer one doubles it', () => {
    const at = (band: string): number => {
      const w = watch({ beatError: 32 });
      if (!MixinApi.isGraded(w)) throw new Error('a watch is graded');
      w.setGradeBand(band);
      return Math.abs(gains(w));
    };
    expect(['poor', 'fair', 'fine', 'exceptional', 'masterful'].map((b) => Math.round(at(b) * 10) / 10)).toEqual([64, 32, 16, 8, 4]);
  });

  it('loses in the warm and gains in the cold', () => {
    expect(gains(watch({ tempCoeff: -11 }, 303))).toBeCloseTo(-110, 4);
    expect(gains(watch({ tempCoeff: -11 }, 283))).toBeCloseTo(110, 4);
  });

  it('loses as it wears', () => {
    const w = watch({ wearError: 600 });
    w.setCondition(0.75);
    expect(gains(w)).toBeCloseTo(-150, 4);
  });

  it('⭐ a warm spell in the middle of a gap is counted, though it is over when the watch is read', () => {
    const w = watch({ tempCoeff: -11 });
    w.setMass(Quantity.of(20, 'kg')); // slow enough to cool that there is a spell
    w.setTime(0);
    clockS += DAY / 4;
    w.currentReading();
    w.setContentsTemperature(313);
    w.setLastAmbientK(293);
    clockS += (3 * DAY) / 4;
    w.currentReading();
    expect(gains(w), 'nearly cool again when read').toBeGreaterThan(-20);
    expect(w.gainedSeconds, 'and it lost far more than that, warm').toBeLessThan(3 * gains(w));
  });

  it('⭐ stopped, it shows the time it stopped, and gains nothing more', () => {
    const w = watch({ tempCoeff: -11 }, 283);
    w.setTime(600);
    clockS += 5 * DAY; // two days of spring
    const stopped = w.currentReading()!.format();
    const had = w.gainedSeconds;
    expect(had).toBeCloseTo(220, 1);
    clockS += 3 * DAY;
    expect(w.currentReading()!.format()).toBe(stopped);
    expect(w.gainedSeconds).toBe(had);
  });

  it('⭐⭐ a month, minutes gained: verge and lever, at rest, warm, cold and worn halfway out', () => {
    const month = (kind: string, atK: number, condition = 1): number[] => {
      const out = [1, -1].map((sign) => {
        const w = watch({ ...shipped(kind) }, atK);
        w.beatSign = sign;
        w.setCondition(condition);
        return Math.round((after(30, w) / 60) * 10) / 10;
      });
      return out;
    };
    //                         runs fast, runs slow
    expect({
      'verge, 20°': month('verge', 293),
      'verge, 30°': month('verge', 303),
      'verge, 0°': month('verge', 273),
      'verge, 20°, half worn': month('verge', 293, 0.5),
      'lever, 20°': month('lever', 293),
      'lever, 30°': month('lever', 303),
      'lever, 0°': month('lever', 273),
      'lever, 20°, half worn': month('lever', 293, 0.5),
    }).toEqual({
      'verge, 20°': [150, -150],
      'verge, 30°': [95, -205],
      'verge, 0°': [260, -40],
      'verge, 20°, half worn': [-300, -600],
      'lever, 20°': [10, -10],
      'lever, 30°': [-45, -65],
      'lever, 0°': [120, 100],
      'lever, 20°, half worn': [-140, -160],
    });
  });
});
