/**
 * ⭐⭐ **A way waits for its far side** (lazy places): making a place makes
 * that place and not the one next door, and reads nothing about it. What must
 * be true of the two together is judged with both standing: by the second to
 * install its ways, and by the first act through a way, which stands the far
 * side and so cannot miss it.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { RuntimeDiagnostic } from '@saxonberg/types';
import { StuffApi } from '../../../api/stuff';
import { DiagnosticApi } from '../../../api/diagnostics';
import { ContainmentApi } from '../../../api/containment';
import { LocomotionApi } from '../../../api/locomotion';
import { Idea } from '../../stuff/Idea';
import { CommandGiverMixin } from '../../command/CommandGiver';
import { SensorMixin } from '../../message/Sensor';
import { ContainableMixin } from '../../spatial/Containable';
import { NamedMixin } from '../../description/Named';
import { MobileMixin } from '../../spatial/Mobile';
import type Location from '../../place/Location';
import type Pool from '../../../platform/place/Pool';
import type Shore from '../../../platform/place/Shore';
import { buildMode } from '../../locomotion/__tests__/test-helpers';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { makeStuff, seedKernelContentStore } from '../../security/__tests__/test-setup';

class Walker extends CommandGiverMixin(NamedMixin(MobileMixin(SensorMixin(ContainableMixin(Idea))))) {
  static override _mixinName = 'FarRowWalker';
}

const ZONE = '/world/_far/house';
const YARD = '/world/_far/yard';
const DOOR = `${ZONE}/thing/door`;

type Exits = Record<string, Record<string, unknown>>;
const place = (path: string, at: [number, number, number], exits: Exits = {}, more: Record<string, unknown> = {}) => ({
  path,
  class: '/platform/place/Location',
  data: { shortDescription: path.split('/').pop(), coords: { x: at[0], y: at[1], z: at[2] }, exits, ...more },
});

let recorded: RuntimeDiagnostic[];

function rows(...extra: Array<Record<string, unknown>>): void {
  seedKernelContentStore([
    { path: ZONE, class: '/platform/idea/zone/CartesianZone', data: {} },
    { path: YARD, class: '/platform/idea/zone/CartesianZone', data: {} },
    { path: DOOR, class: '/platform/thing/Door', data: { shortDescription: 'oak door' } },
    ...extra,
  ]);
}
const stand = (path: string): Promise<Location> => StuffApi.singleton<Location>(path);
const stands = (path: string): boolean => StuffApi.findAllByTemplatePath(path).length > 0;

beforeEach(() => {
  StuffApi.clearAll();
  installV1QuantityMarshallers();
  recorded = [];
  vi.spyOn(DiagnosticApi, 'record').mockImplementation((async (d: RuntimeDiagnostic) => {
    recorded.push(d);
  }) as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('making one place', () => {
  it('⭐⭐ makes no other — through a plain way, a shared door or a threshold', async () => {
    rows(
      place(`${ZONE}/a`, [0, 0, 0], {
        north: { destination: `${ZONE}/b` },
        east: { destination: `${ZONE}/c`, door: DOOR },
        gate: { destination: `${YARD}/y` },
      }),
      place(`${ZONE}/b`, [0, 1, 0], { south: { destination: `${ZONE}/a` } }),
      place(`${ZONE}/c`, [1, 0, 0], { west: { destination: `${ZONE}/a`, door: DOOR } }),
      place(`${YARD}/y`, [0, 0, 0], { house: { destination: `${ZONE}/a` } }),
    );
    const a = await stand(`${ZONE}/a`);
    expect([...a.getExits().keys()]).toEqual(['north', 'east', 'gate']);
    expect([`${ZONE}/b`, `${ZONE}/c`, `${YARD}/y`, YARD].filter(stands)).toEqual([]);
    expect(stands(DOOR)).toBe(true);
    expect(recorded).toEqual([]);

    const c = await stand(`${ZONE}/c`);
    expect(a.getExit('east')!.getBoundary()!.otherSide(a.getExit('east')!)).toBe(c.getExit('west'));
    expect(c.getExit('west')!.isBlocked()).toBe(false);
  });

  it('a second installing of the same rows changes nothing, the far side still waiting', async () => {
    rows(place(`${ZONE}/a`, [0, 0, 0], {}), place(`${ZONE}/b`, [0, 1, 0]));
    const a = await stand(`${ZONE}/a`);
    await a.applyExits({ north: { destination: `${ZONE}/b` } });
    const north = a.getExit('north');
    await a.applyExits({ north: { destination: `${ZONE}/b` } });
    expect(a.getExit('north')).toBe(north);
    expect(stands(`${ZONE}/b`)).toBe(false);
  });
});

describe('what must be true of the two places together', () => {
  const doored = place(`${ZONE}/a`, [0, 0, 0], { north: { destination: `${ZONE}/b`, door: DOOR } });
  const doorless = place(`${ZONE}/b`, [0, 1, 0], { south: { destination: `${ZONE}/a` } });
  const TOLD =
    `exit south on ${ZONE}/b has no door, but the way back (north on ${ZONE}/a) has ${DOOR}. ` +
    'A way is one boundary with two sides: author the same door: on both. ' +
    'The doorless side is walled until then.';

  function walkerIn(room: Location): Walker {
    const w = makeStuff(() => new Walker());
    w.setName('Alice');
    ContainmentApi.move(w, room);
    return w;
  }
  const go = async (from: Location, dir: string) => LocomotionApi.go(walkerIn(from), from.getExit(dir)!, 'walk');

  beforeEach(() => buildMode('walk'));

  it('⭐⭐ a place alone knows nothing of the other, and reads no row to find out', async () => {
    rows(doored, doorless);
    const b = await stand(`${ZONE}/b`);
    expect(b.getExit('south')!.isBlocked()).toBe(false);
    expect(recorded).toEqual([]);
    expect(stands(`${ZONE}/a`)).toBe(false);
  });

  it.each([
    ['the doorless side first', [`${ZONE}/b`, `${ZONE}/a`]],
    ['the doorless side second', [`${ZONE}/a`, `${ZONE}/b`]],
  ])('⭐ the second to install walls the doorless side, told once: %s', async (_how, order) => {
    rows(doored, doorless);
    for (const p of order) await stand(p);
    const b = await stand(`${ZONE}/b`);
    expect(b.getExit('south')!.isBlocked()).toBe(true);
    expect((await stand(`${ZONE}/a`)).getExit('north')!.isBlocked()).toBe(false);
    expect((await go(b, 'south')).ok).toBe(false);
    expect(recorded.map((d) => d.message)).toEqual([TOLD]);
  });

  it('⭐⭐ the walker is stopped by a mismatch the far place had to stand to show', async () => {
    rows(doored, doorless);
    const b = await stand(`${ZONE}/b`);
    expect(await go(b, 'south')).toMatchObject({ ok: false });
    expect(b.getExit('south')!.isBlocked()).toBe(true);
    expect(recorded.map((d) => d.message)).toEqual([TOLD]);
  });

  it('⭐⭐ two places made together each miss the other, and the first act finds it', async () => {
    rows(
      place(`${ZONE}/a`, [0, 0, 0], { north: { destination: `${ZONE}/b` } }),
      place(`${ZONE}/b`, [0, 3, 0], { south: { destination: `${ZONE}/a` } }),
    );
    const [a, b] = await Promise.all([stand(`${ZONE}/a`), stand(`${ZONE}/b`)]);
    expect(await go(a, 'north')).toMatchObject({ ok: false, gate: 'unbuilt' });
    expect(await go(b, 'south')).toMatchObject({ ok: false, gate: 'unbuilt' });
    expect(a.getExit('north')!.isUnbuilt()).toBe(true);
    expect(recorded.map((d) => d.message.includes('is not the cell')).every(Boolean)).toBe(true);
    expect(recorded).toHaveLength(2);
  });

  it('⭐ sides that are not opposite stop the walker, and a true way is judged once and walked', async () => {
    rows(
      place(`${ZONE}/a`, [0, 0, 0], { north: { destination: `${ZONE}/b` }, east: { destination: `${ZONE}/c` } }),
      place(`${ZONE}/b`, [0, 1, 0], { east: { destination: `${ZONE}/a` } }),
      place(`${ZONE}/c`, [1, 0, 0], { west: { destination: `${ZONE}/a` } }),
    );
    const a = await stand(`${ZONE}/a`);
    expect(a.getExit('north')!.isUnbuilt()).toBe(false);
    expect(await go(a, 'north')).toMatchObject({ ok: false, gate: 'unbuilt' });
    expect(recorded.map((d) => d.message).join()).toContain("the far side's way back is 'east', and it must be 'south'");
    expect((await go(a, 'east')).ok).toBe(true);
  });

  it('a named way inside one zone is refused; into another zone it is a threshold, judged by nothing', async () => {
    rows(
      place(`${ZONE}/a`, [0, 0, 0], { north: { destination: `${YARD}/y` } }),
      place(`${ZONE}/b`, [0, 1, 0]),
      place(`${YARD}/y`, [9, 9, 9]),
    );
    const a = await stand(`${ZONE}/a`);
    expect(a.getExit('north')!.isUnbuilt()).toBe(false);
    expect(a.getExit('north')!.wayRecord().crossesZone).toBe(true);
    await expect(a.applyExits({ portal: { destination: `${ZONE}/b` } })).rejects.toThrow(
      `resolve to zone '${ZONE}'`,
    );
  });
});

describe('a way into the water, the water not made', () => {
  let bank: Location;
  let walker: Walker;

  beforeEach(async () => {
    rows(
      {
        path: `${ZONE}/bank`,
        class: '/platform/place/Shore',
        data: {
          coords: { x: 0, y: 0, z: 0 },
          exits: {
            west: { destination: `${ZONE}/towpath`, media: ['ground', 'water'] },
            north: { destination: `${ZONE}/pool`, media: ['water'] },
            south: { destination: `${ZONE}/lawn` },
          },
        },
      },
      place(`${ZONE}/lawn`, [0, -1, 0]),
      place(`${ZONE}/towpath`, [-1, 0, 0]),
      {
        path: `${ZONE}/pool`,
        class: '/platform/place/Pool',
        data: {
          shortDescription: 'pool',
          register: 'definite',
          coords: { x: 0, y: 1, z: 0 },
          water: { of: 'nowhere:pool', depthM: 3 },
        },
      },
    );
    buildMode('walk');
    buildMode('swim');
    bank = await stand(`${ZONE}/bank`);
    walker = makeStuff(() => new Walker());
    walker.setName('Alice');
    ContainmentApi.move(walker, bank);
  });

  it('⭐ this side says so when only a swimmer can take it; a way that admits both does not say', () => {
    expect(bank.getExit('north')!.leadsIntoWater()).toBe(true);
    expect(bank.getExit('west')!.leadsIntoWater()).toBe(false);
    expect(bank.getExit('south')!.leadsIntoWater()).toBe(false);
    expect(stands(`${ZONE}/pool`)).toBe(false);
  });

  it('⭐ a bare swim finds the water, past a towpath a swimmer might have tried', async () => {
    const shore = bank as Location & Shore;
    expect(await shore.wayIntoWater(walker)).toMatchObject({ ok: true, facts: { exit: bank.getExit('north') } });
    expect([`${ZONE}/pool`, `${ZONE}/lawn`].filter(stands)).toEqual([`${ZONE}/pool`]);
  });

  it('⭐ refuses a walk and offers the swim, as it does when the pool stands', async () => {
    const north = bank.getExit('north')!;
    const absent = await north.wayFor(walker);
    expect(absent.take).toMatchObject({ ok: false, gate: 'exitMode', works: { mode: 'swim', command: 'swim north' } });
    const swim = await LocomotionApi.loadMode('swim');
    expect(await LocomotionApi.canTraverseExit(walker, north, swim, 'north', { probe: true })).toMatchObject({ ok: true });
    expect(stands(`${ZONE}/pool`)).toBe(false);

    await StuffApi.singleton<Pool>(`${ZONE}/pool`);
    expect(await north.wayFor(walker)).toEqual(absent);
  });
});
