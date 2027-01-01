/**
 * WaterStore — the household's water between fills (water-supply D5/D25).
 *
 * ⭐ Its level IS its interior bulk; it fills from the rain on its roof over
 * any gap on the next read (an unresolved place never reads as a dry month);
 * a draw takes from the level; a premises may cite it as a supply.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import WaterStore from '../WaterStore';
import Location from '../../place/Location';
import Material from '../../../lib/material/Material';
import { StuffApi } from '../../../api/stuff';
import { WeatherApi } from '../../../api/weather';
import { AddressApi } from '../../../api/address';
import { WorldClockApi } from '../../../api/worldclock';
import { ContainmentApi } from '../../../api/containment';
import { Quantity } from '../../../lib/quantity';
import { ExecutionContextApi } from '../../../api/execution-context';
import {
  makeStuff,
  makeStuffAtPath,
} from '../../../lib/security/__tests__/test-setup';

const DAY = 86_400;
let now = 100 * DAY;

function butt(): WaterStore {
  const water = makeStuffAtPath(() => {
    const m = new Material();
    m.setName('water');
    return m;
  }, '/nature/idea/material/bulk/water') as unknown as Material;
  const s = makeStuff(() => {
    const b = new WaterStore();
    b.interiorBulk = true;
    b.setBulkMaterial('interior', water);
    (b as unknown as { interiorCapacity: unknown }).interiorCapacity = Quantity.of(200, 'L');
    b.setFillsFrom('rain');
    b.setCatchmentM2(10);
    b.setInitialLevelL(50);
    return b;
  });
  const room = makeStuffAtPath(() => new Location(), '/test/place/yard') as Location;
  ContainmentApi.move(s, room);
  return s;
}

beforeEach(() => {
  StuffApi.clearAll();
  now = 100 * DAY;
  vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => Quantity.of(now, 's'));
  vi.spyOn(AddressApi, 'resolveLocalityFor').mockResolvedValue(null);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

function rain(mm: number, meltMm = 0): void {
  vi.spyOn(WeatherApi, 'precipitationBetween').mockReturnValue({
    liquid: Quantity.of(mm, 'mm'),
    frozen: Quantity.of(0, 'mm'),
  } as never);
  vi.spyOn(WeatherApi, 'snowCoverAt').mockReturnValue({
    packMm: 0,
    meltMm,
    depthM: 0,
    perennial: false,
    overS: 0,
  } as never);
}

describe('⭐ a rain store fills from its roof', () => {
  it('the first read stands it at its authored level', async () => {
    rain(0);
    const b = butt();
    await b.settleBulk('interior');
    expect(b.levelL()).toBe(50);
  });

  it('mm of rain × m² of roof = liters, over the gap nobody watched', async () => {
    rain(0);
    const b = butt();
    await b.settleBulk('interior');
    rain(6);
    now += 3 * DAY;
    await b.settleBulk('interior');
    expect(b.levelL()).toBe(50 + 60);
  });

  it('⭐ snow on the roof runs in when it MELTS, not when it falls', async () => {
    rain(0);
    const b = butt();
    await b.settleBulk('interior');
    rain(0, 4); // a winter's snow, 4 mm of it melted off over the window
    now += 2 * DAY;
    await b.settleBulk('interior');
    expect(b.levelL()).toBe(50 + 40);
  });

  it('it brims and spills — never above its capacity', async () => {
    rain(0);
    const b = butt();
    await b.settleBulk('interior');
    rain(100);
    now += DAY;
    await b.settleBulk('interior');
    expect(b.levelL()).toBe(200);
  });
});

describe('a store as a supply', () => {
  it('a draw takes from the level, and an empty store reads dry', async () => {
    rain(0);
    const b = butt();
    await b.settleBulk('interior');
    expect(b.drawL(30)).toBe(30);
    expect(b.availableL()).toBe(20);
    expect(b.drawL(30)).toBe(20);
    expect(b.supplyStateNow()).toBe('dry');
    expect(await b.shareFor('residential')).toBe(1);
  });

  it('the report says what fills it', async () => {
    rain(0);
    const report = await butt().supplyReport(now);
    expect(report.lines.join(' ')).toContain('fills from the rain on 10 m² of roof');
  });
});

describe('⭐ a walk that holds the world still reads the store without writing it (#349)', () => {
  it('the first read answers the authored level and stands nothing; the fill waits for a read that may write', async () => {
    rain(0);
    const b = butt();
    const release = ExecutionContextApi.holdWorldStill('smell fold');
    try {
      // Throws WalkWriteError in a test world if either read writes.
      expect(b.levelL()).toBe(50);
      expect(b.isBulkEmpty('interior')).toBe(false);
      b.reconcileFill(now);
    } finally {
      release();
    }
    await b.settleBulk('interior');
    rain(6);
    now += 3 * DAY;
    const again = ExecutionContextApi.holdWorldStill('smell fold');
    try {
      b.reconcileFill(now);
      expect(b.levelL()).toBe(50);
    } finally {
      again();
    }
    await b.settleBulk('interior');
    expect(b.levelL()).toBe(50 + 60);
  });
});
