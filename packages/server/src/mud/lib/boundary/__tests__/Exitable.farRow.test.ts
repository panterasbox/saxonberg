/**
 * ⭐⭐ **A way waits for its far side** (lazy-places W-A1): making a place
 * makes that place and not the one next door, and what must be true of the
 * two together is judged from their two ROWS — so it does not matter which
 * is made first, or whether the other ever is.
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

  it.each([
    ['the doorless side alone', [`${ZONE}/b`]],
    ['the doorless side first', [`${ZONE}/b`, `${ZONE}/a`]],
    ['the doorless side second', [`${ZONE}/a`, `${ZONE}/b`]],
  ])('⭐ a door on one side only walls the doorless side, told once: %s', async (_how, order) => {
    rows(doored, doorless);
    for (const p of order) await stand(p);
    expect((await stand(`${ZONE}/b`)).getExit('south')!.isBlocked()).toBe(true);
    if (order.length > 1) expect((await stand(`${ZONE}/a`)).getExit('north')!.isBlocked()).toBe(false);
    expect(recorded.map((d) => d.message)).toEqual([
      `exit south on ${ZONE}/b has no door, but the way back (north on ${ZONE}/a) has ${DOOR}. ` +
        'A way is one boundary with two sides: author the same door: on both. ' +
        'The doorless side is walled until then.',
    ]);
  });

  it('the side with the door walls nobody and reports nothing', async () => {
    rows(doored, doorless);
    expect((await stand(`${ZONE}/a`)).getExit('north')!.isBlocked()).toBe(false);
    expect(recorded).toEqual([]);
  });

  it('⭐ a way that does not join adjacent cells is unbuilt, the far place never made', async () => {
    rows(place(`${ZONE}/a`, [0, 0, 0], { north: { destination: `${ZONE}/b` } }), place(`${ZONE}/b`, [0, 3, 0]));
    const a = await stand(`${ZONE}/a`);
    expect(a.getExit('north')!.isUnbuilt()).toBe(true);
    expect(stands(`${ZONE}/b`)).toBe(false);
    expect(recorded[0]!.message).toContain('the far place (0,3,0) is not the cell north of (0,0,0)');
  });

  it('⭐ the two sides are opposite, read off the far row', async () => {
    rows(
      place(`${ZONE}/a`, [0, 0, 0], { north: { destination: `${ZONE}/b` } }),
      place(`${ZONE}/b`, [0, 1, 0], { east: { destination: `${ZONE}/a` } }),
    );
    expect((await stand(`${ZONE}/a`)).getExit('north')!.isUnbuilt()).toBe(true);
    expect(recorded[0]!.message).toContain("the far side's way back is 'east', and it must be 'south'");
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
        class: '/platform/place/Location',
        data: {
          coords: { x: 0, y: 0, z: 0 },
          exits: { north: { destination: `${ZONE}/pool`, media: ['water'] }, south: { destination: `${ZONE}/lawn` } },
        },
      },
      place(`${ZONE}/lawn`, [0, -1, 0]),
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

  it('⭐ says it is a way into the water, so a bare swim finds it', () => {
    expect(bank.getExit('north')!.leadsIntoWater()).toBe(true);
    expect(bank.getExit('south')!.leadsIntoWater()).toBe(false);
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
