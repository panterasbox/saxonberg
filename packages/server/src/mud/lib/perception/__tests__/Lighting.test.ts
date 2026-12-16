/**
 * ⭐⭐ **A place's own lights are a property of the place** (alpha-places
 * W10).
 *
 * A room states its fixed lights once (`lighting:`); whether they burn is
 * DERIVED — its premises' supply reaches them and they are not shed — and
 * the kernel asks that of the power meter keeper (`MeterKeeper.lightsLiveAt`)
 * because it cannot read the grid. Nothing is minted: the lamps are a detail
 * that says whether they burn.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Location from '../../place/Location';
import CartesianZone from '../../../platform/idea/zone/CartesianZone';
import { VisionModality } from '../../../platform/idea/modalities/VisionModality';
import { PerceptionApi } from '../../../api/perception';
import { StuffApi } from '../../../api/stuff';
import { MixinApi } from '../../../api/mixin';
import {
  makeStuff,
  makeStuffAtPath,
} from '../../security/__tests__/test-setup';
import { installV1QuantityTagTables } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { buildAllModalities } from '../modalities/__tests__/test-helpers';
import type { LightingSpec } from '../Lighting';

const ROOM = '/world/_lit/shop';

type Lit = Location & {
  setLighting(spec: LightingSpec | null): void;
  getLighting(): LightingSpec | null;
  isLitNow(): boolean;
  lightingFlux(): number;
  getDetail(id: string): string | null;
};

const vision = (): VisionModality =>
  PerceptionApi.modalityByName('vision') as VisionModality;

/** A stand-in keeper: is the room's supply live? And which places asked. */
function keeper(live: { now: boolean }): { asked: string[]; lightsLiveAt(path: string): boolean } {
  const asked: string[] = [];
  return {
    asked,
    lightsLiveAt: (path: string): boolean => {
      asked.push(path);
      return live.now;
    },
  };
}

/**
 * Hand the room its keeper the way `onCreate` would have resolved it
 * (`RAW_TARGET`-free: the slot is transient runtime state, and the test has
 * no reading roster to resolve it from).
 */
function attach(room: Lit, k: object | null): void {
  (room as unknown as { _lightingKeeper: object | null })._lightingKeeper = k;
}

let room: Lit;

beforeEach(() => {
  installV1QuantityTagTables();
  buildAllModalities();
  const zone = makeStuff(() => new CartesianZone());
  zone.setCellSize(3);
  room = makeStuffAtPath(() => new Location(), ROOM) as unknown as Lit;
  zone.addLocation(room as unknown as Location, 0, 0, 0);
  room.setLighting({ flux: 800, drawW: 60, detail: 'lights' });
});
afterEach(() => {
  StuffApi.clearAll();
});

describe('lit iff its premises is supplied', () => {
  it('⭐ supplied → its flux, and the light walk reads it', () => {
    const live = { now: true };
    const k = keeper(live);
    attach(room, k);
    expect(MixinApi.isLighting(room as never)).toBe(true);
    expect(room.isLitNow()).toBe(true);
    expect(room.lightingFlux()).toBe(800);
    expect(k.asked).toContain(ROOM);
    // ⭐ 800 lm in a 9 m² cell under no sky: the room is lit by its own lights.
    expect(['lit', 'bright']).toContain(vision().bandAt(room as unknown as Location));
  });

  it('⚠ cut or shed → dark the same read', () => {
    const live = { now: true };
    attach(room, keeper(live));
    expect(room.lightingFlux()).toBe(800);
    live.now = false;
    expect(room.isLitNow()).toBe(false);
    expect(room.lightingFlux()).toBe(0);
  });

  it('no keeper installed (no pack keeps power meters) → no supply → dark', () => {
    attach(room, null);
    expect(room.isLitNow()).toBe(false);
    expect(room.lightingFlux()).toBe(0);
  });

  it('a place with no lights reads dark and asks nobody', () => {
    const k = keeper({ now: true });
    room.setLighting(null);
    attach(room, k);
    expect(room.isLitNow()).toBe(false);
    expect(k.asked).toEqual([]);
  });
});

describe('the lights are PROSE: the row\'s own words, then whether they burn', () => {
  it('on', () => {
    attach(room, keeper({ now: true }));
    expect(room.getDetail('lights')).toBe('The lights are on.');
  });

  it('dark — no power reaches them (a lapsed or shed supply, not a broken lamp)', () => {
    attach(room, keeper({ now: false }));
    expect(room.getDetail('lights')).toMatch(/dark — no power reaches them/);
    expect(room.getDetail('lights')).not.toMatch(/broken/);
  });

  it('a detail the spec does not name is untouched', () => {
    attach(room, keeper({ now: true }));
    expect(room.getDetail('counter')).toBeNull();
  });
});

describe('⚠ a spec that cannot light anything is refused loudly', () => {
  it('a negative or missing flux, a negative draw, or no detail throws', () => {
    expect(() => room.setLighting({ flux: -1, detail: 'lights' })).toThrow(/flux/);
    expect(() =>
      room.setLighting({ flux: 800, drawW: -5, detail: 'lights' }),
    ).toThrow(/drawW/);
    expect(() => room.setLighting({ flux: 800, detail: '' })).toThrow(/detail/);
  });
});
