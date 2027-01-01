/**
 * `FloorMixin` — the keyword union, the canonical slot, the material
 * ladder and the `onGrade` derivation.
 *
 * ⚠⚠ The keyword block is the most load-bearing thing in this file.
 * `sit` / `lie` / `kneel` declined in the room a new player wakes up in,
 * and the reason was NOT that rooms had no floor row — it was that the
 * word `ground` lived only in a floor's `details:` map, and the MQL scope
 * walk pools a thing's own `getKeywords()` while `DetailedMixin.getKeywords` folds in a
 * detail by its id `[<its id>]` and never its authored keywords. So
 * attaching `default-floor` to all 180 Locations would have fixed
 * `look floor` and left bare `sit` broken. The union is on the class.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, vi } from 'vitest';
import Floor from '../../../platform/thing/Floor';
import Material from '../../material/Material';
import Location from '../../place/Location';
import { MixinApi } from '../../../api/mixin';
import { MaterialApi } from '../../../api/material';
import { Mixins } from '../../mixin';
import { UNBOUNDED_CAPACITY } from '../../slot/Slotted';
import { CANONICAL_GROUND_SLOT } from '../Floor';
import { GroundSourceMixin } from '../GroundSource';
import CartesianZone from '../../../platform/idea/zone/CartesianZone';
import { Idea } from '../../stuff/Idea';
import { SkyExposedBiome } from '../../../platform/idea/SkyExposedBiome';
import Biome from '../../../platform/idea/Biome';
import {
  makeStuff,
  makeStuffAtPath,
  withRootContext,
} from '../../security/__tests__/test-setup';

/** ⭐ Run `fn` as `who` — a write naming its doer is made by the doer (finalize audit). */
const as = <T,>(who: unknown, fn: () => T): T => withRootContext(who, 'test', fn);

let seq = 0;

function mat(name: string, tags: string[] = ['rock']): Material {
  seq += 1;
  return makeStuffAtPath(() => {
    const m = new Material();
    m.setName(name);
    m.setTags(tags);
    return m;
  }, `/test/material/${name}-${seq}`) as unknown as Material;
}

function bareFloor(): Floor {
  return makeStuff(() => new Floor());
}

describe('FloorMixin is registered and composed', () => {
  it('Floor composes it and MixinApi narrows on it', () => {
    const f = bareFloor();
    expect(MixinApi.isFloor(f)).toBe(true);
    expect(MixinApi.hasMixin(Floor, Mixins.Floor)).toBe(true);
  });
});

describe('the keyword union', () => {
  it('adds floor and ground to whatever the row authored', () => {
    const f = bareFloor();
    // The `weeping-floor` row, verbatim — it authors NEITHER word, which
    // is what made it unsittable and un-lookable-at.
    f.setKeywords(['flagstones', 'wet']);
    const kw = f.getKeywords();
    expect(kw).toContain('flagstones');
    expect(kw).toContain('wet');
    expect(kw).toContain('floor');
    expect(kw).toContain('ground');
  });

  it('does not duplicate a word the row already authored', () => {
    const f = bareFloor();
    // The `heath-floor` row — the one that already did it right.
    f.setKeywords(['ground', 'sodden', 'peat']);
    const kw = f.getKeywords();
    expect(kw.filter((k) => k === 'ground')).toHaveLength(1);
    expect(kw).toContain('floor');
  });

  it('answers to both words with no keywords authored at all', () => {
    expect(bareFloor().getKeywords()).toEqual(
      expect.arrayContaining(['floor', 'ground'])
    );
  });
});

describe('the canonical posture slot', () => {
  it('appears when a row authors no staticSlots', () => {
    const f = bareFloor();
    expect(f.getSlotNames()).toEqual(['ground:1']);
    const spec = f.getSlotSpec('ground:1');
    expect(spec).not.toBeNull();
    expect(spec!.capacity).toBe(UNBOUNDED_CAPACITY);
    expect(spec!.postures).toEqual(['sit', 'lie', 'kneel', 'stand']);
    expect(spec!.userFacingDetail).toBe('floor');
    // ⭐ `forge-floor` authored no slot at all and was therefore pourable
    // but not sittable. This is the line that fixes it.
    expect(f.getAcceptedPostures('ground:1')).toContain('sit');
  });

  it('defers entirely to an authored slot set — including stand-only', () => {
    const f = bareFloor();
    f.setStaticSlots([
      { name: 'catwalk:1', accepts: 'SlottableMixin', postures: ['stand'] },
    ]);
    expect(f.getSlotNames()).toEqual(['catwalk:1']);
    // No silent addition of the canonical slot beside the authored one.
    expect(f.getSlotSpec('ground:1')).toBeNull();
    expect(f.getAcceptedPostures('catwalk:1')).toEqual(['stand']);
  });

  it('the canonical spec matches the shape the five rows repeat by hand', () => {
    expect(CANONICAL_GROUND_SLOT).toEqual({
      name: 'ground:1',
      accepts: 'SlottableMixin',
      capacity: UNBOUNDED_CAPACITY,
      postures: ['sit', 'lie', 'kneel', 'stand'],
      userFacingDetail: 'floor',
    });
  });
});

describe('getMaterial — authored, then stamped, then nothing', () => {
  it('a floor with neither answers null', () => {
    const f = bareFloor();
    expect(f.getMaterial()).toBeNull();
    expect(f.getUnderfootRung()).toBeNull();
  });

  it('the authored material wins and marks rung 1', async () => {
    const f = bareFloor();
    const granite = mat('granite');
    f.setMaterial(granite);
    await f.resolveUnderfoot();
    expect(f.getMaterial()!.getName()).toBe('granite');
    expect(f.getUnderfootRung()).toBe(1);
    // ⭐ Rung 1 stamps NOTHING: stamping would shadow a later edit to the
    // row, and `getMaterial` already prefers the author's field.
    expect(f.getUnderfootMaterialPath()).toBeNull();
  });

  it('with nothing authored it falls to the plain default (rung 5)', async () => {
    const f = bareFloor();
    await f.resolveUnderfoot();
    expect(f.getUnderfootRung()).toBe(5);
    expect(f.getUnderfootMaterialPath()).toBe(
      '/nature/idea/material/wood/oak'
    );
  });

  it('a stamped path answers getMaterial when the row authored none', async () => {
    const oak = mat('oak', ['wood']);
    const f = bareFloor();
    (f as unknown as { underfootMaterialPath: string }).underfootMaterialPath =
      oak.getTemplatePath()!;
    expect(f.getMaterial()!.getName()).toBe('oak');
    // …and the kind falls out of it with no further wiring.
    expect(f.getGroundKind()).toBe('boards');
  });

  it("the Location's floor: spec is rung 2", async () => {
    const clay = mat('clay', ['earth']);
    const room = makeStuff(() => new Location());
    (room as unknown as { getFloorSpec(): unknown }).getFloorSpec = () => ({
      material: clay.getTemplatePath()!,
      worked: true,
    });
    const f = bareFloor();
    room.addFixture(f, 'floor');
    await f.resolveUnderfoot();
    expect(f.getUnderfootRung()).toBe(2);
    expect(f.getMaterial()!.getName()).toBe('clay');
  });

  it('⭐ a stamped path is LOADED with the floor — every reader is sync', async () => {
    // The zone-instancing drive: a room's `floor: { material }` (the
    // estuary mouth's tidal mud) was stamped cold and the first `go` read
    // it and threw DocumentNotResidentError.
    const cited = vi.spyOn(MaterialApi.materials(), 'ensureCited');
    const room = makeStuff(() => new Location());
    (room as unknown as { getFloorSpec(): unknown }).getFloorSpec = () => ({
      material: '/nature/idea/material/earth/cold-mud',
    });
    const f = bareFloor();
    room.addFixture(f, 'floor');
    cited.mockReturnValue(undefined);
    await f.resolveUnderfoot();
    expect(cited).toHaveBeenCalledWith(['/nature/idea/material/earth/cold-mud']);
    cited.mockRestore();
  });
});

describe('onGrade — the derivation, and what it is NOT', () => {
  it('an authored answer is obeyed either way', () => {
    const f = bareFloor();
    f.setOnGrade(true);
    expect(f.isOnGrade()).toBe(true);
    f.setOnGrade(false);
    expect(f.isOnGrade()).toBe(false);
  });

  it('defaults to derive, and an indoor room at datum is not on grade', () => {
    const room = makeStuff(() => new Location());
    room.setCoordinates([3, 4, 0]);
    const f = bareFloor();
    room.addFixture(f, 'floor');
    expect(f.getOnGrade()).toBeNull();
    expect(f.isOnGrade()).toBe(false);
  });

  it('below datum is on grade — a cellar and a gallery both', () => {
    const room = makeStuff(() => new Location());
    room.setCoordinates([0, 0, -3]);
    const f = bareFloor();
    room.addFixture(f, 'floor');
    expect(f.isOnGrade()).toBe(true);
  });

  it('an upper level is not on grade', () => {
    const room = makeStuff(() => new Location());
    room.setCoordinates([0, 0, 2]);
    const f = bareFloor();
    room.addFixture(f, 'floor');
    expect(f.isOnGrade()).toBe(false);
  });

  it('an unattached floor is not on grade — it is not anywhere', () => {
    expect(bareFloor().isOnGrade()).toBe(false);
  });
});

describe('rung 3 — the ground beneath, through GroundSourceMixin', () => {
  /**
   * ⭐⭐ The seam this whole build turns on, tested with a SYNTHETIC source.
   *
   * The real sources are `/system/ground`'s `Deposit` and
   * `GroundCharacter`, and the kernel cannot import either — that is why
   * the capability is a kernel mixin the pack implements. So the kernel's
   * own test must not reach for them: a class composing
   * `GroundSourceMixin(Idea)` here proves the dispatch, and the pack's
   * `GroundSource.test.ts` proves the two implementations.
   *
   * ⚠ And the degradation is as important as the resolution: with the
   * ground pack absent every citation is unreadable, rung 3 yields
   * nothing, and the floor falls to its room default. A realm that ships
   * no ground model has floors whose material was chosen rather than
   * derived — which is honest, and is not an error.
   */
  class TestSource extends GroundSourceMixin(Idea) {
    public asked: Array<[readonly [number, number], number, string]> = [];
    public answer: string | null = '/test/material/bedrock';
    public override groundMaterialAt(
      spot: readonly [number, number],
      zM: number,
      address: string
    ): string | null {
      this.asked.push([spot, zM, address]);
      return this.answer;
    }
  }

  function onGradeRoom(
    cited: Record<string, string>,
    cellSize = 1,
    coords: [number, number, number] = [2, 3, -4]
  ): Location {
    const room = makeStuff(() => new Location());
    room.setCoordinates(coords);
    // A CartesianZone-shaped zone: the cell size is the cartesian zone's,
    // asked by `instanceof` (controllers-are-io D7a), never probed.
    const zone = Object.assign(Object.create(CartesianZone.prototype), {
      getCellSize: () => cellSize,
      lookupField: async <T,>(f: string): Promise<T | null> =>
        (cited[f] as unknown as T) ?? null,
    });
    (room as unknown as { getZone(): unknown }).getZone = () => zone;
    return room;
  }

  it('an on-grade floor asks the zone’s groundCharacter citation first', async () => {
    const source = makeStuffAtPath(
      () => new TestSource(),
      '/test/ground/character'
    ) as unknown as TestSource;
    const room = onGradeRoom({ groundCharacter: '/test/ground/character' });
    const f = bareFloor();
    room.addFixture(f, 'floor');

    await f.resolveUnderfoot();
    expect(f.getUnderfootRung()).toBe(3);
    expect(f.getUnderfootMaterialPath()).toBe('/test/material/bedrock');
    expect(source.asked).toHaveLength(1);
  });

  it('⭐ the spot crosses in METERS, not cells', async () => {
    const source = makeStuffAtPath(
      () => new TestSource(),
      '/test/ground/meters'
    ) as unknown as TestSource;
    const room = onGradeRoom({ deposit: '/test/ground/meters' }, 5, [2, 3, -4]);
    const f = bareFloor();
    room.addFixture(f, 'floor');

    await f.resolveUnderfoot();
    // Cells × the zone's own cellSize. Getting this wrong would read the
    // wrong stratum — silently, and consistently.
    expect(source.asked[0]![0]).toEqual([10, 15]);
    expect(source.asked[0]![1]).toBe(-20);
  });

  it('a source that knows nothing here falls through to the room default', async () => {
    const source = makeStuffAtPath(
      () => new TestSource(),
      '/test/ground/silent'
    ) as unknown as TestSource;
    source.answer = null;
    const room = onGradeRoom({ groundCharacter: '/test/ground/silent' });
    (room as unknown as { floorDefaults(g: boolean): unknown }).floorDefaults =
      () => ({ worked: false, materialPath: '/test/material/fallback' });
    const f = bareFloor();
    room.addFixture(f, 'floor');

    await f.resolveUnderfoot();
    expect(f.getUnderfootRung()).toBe(4);
    expect(f.getUnderfootMaterialPath()).toBe('/test/material/fallback');
  });

  it('⚠ a citation naming nothing resolvable degrades to the ROOM’s default', async () => {
    // ⭐ The ground pack absent is exactly this case, for every room in the
    // game at once — and rung **4**, not 5, is where it lands, because a
    // real Location always answers `floorDefaults()`. That is the honest
    // degradation the plan's non-goal promises: a realm with no ground
    // model has floors whose material was chosen rather than derived.
    // Rung 5 is reached only by a floor attached to nothing.
    const room = onGradeRoom({ groundCharacter: '/test/ground/absent' });
    const f = bareFloor();
    room.addFixture(f, 'floor');
    await f.resolveUnderfoot();
    expect(f.getUnderfootRung()).toBe(4);
    // On grade with no source: the OUTDOOR dial, not the indoor one.
    expect(f.getUnderfootMaterialPath()).toBe(
      '/nature/idea/material/earth/loam'
    );
  });

  it('a floor NOT on grade never asks — the ground does not continue beneath it', async () => {
    const source = makeStuffAtPath(
      () => new TestSource(),
      '/test/ground/unasked'
    ) as unknown as TestSource;
    const room = onGradeRoom({ groundCharacter: '/test/ground/unasked' }, 1, [0, 0, 2]);
    const f = bareFloor();
    room.addFixture(f, 'floor');

    await f.resolveUnderfoot();
    expect(f.isOnGrade()).toBe(false);
    expect(source.asked).toHaveLength(0);
  });
});

describe('onGrade — the sky-exposure half, which the drive caught', () => {
  /**
   * ⚠⚠ **The market square read `slab` instead of `set-paving`**, and it was
   * the only road in the drive that exercised this derivation at all: the
   * crossing and the goods yards author `onGrade: true` on their floor rows,
   * and Hinkley's lane is earth-and-worked, which folds to `beaten-floor`
   * whatever the answer. So one room, and it was wrong.
   *
   * These assertions pin the rule where nothing can mask it.
   */
  it('⭐ a sky-exposed room is on grade, even at datum', () => {
    const biome = makeStuffAtPath(
      () => new SkyExposedBiome(),
      '/test/biome/outdoor'
    );
    const room = makeStuff(() => new Location());
    room.setCoordinates([0, 0, 0]);
    room.setBiome(biome);

    const f = bareFloor();
    room.addFixture(f, 'floor');
    expect(f.isOnGrade()).toBe(true);
  });

  it('…so cobbles in a sky-exposed room are SET PAVING, not a slab', () => {
    const biome = makeStuffAtPath(
      () => new SkyExposedBiome(),
      '/test/biome/outdoor-2'
    );
    const room = makeStuff(() => new Location());
    room.setBiome(biome);
    const f = bareFloor();
    room.addFixture(f, 'floor');
    f.setMaterial(mat('granite'));
    f.setWorked(true);
    expect(f.getGroundKind()).toBe('set-paving');
  });

  it('an indoor biome at datum is NOT on grade', () => {
    const biome = makeStuffAtPath(() => new Biome(), '/test/biome/indoor');
    const room = makeStuff(() => new Location());
    room.setBiome(biome);
    const f = bareFloor();
    room.addFixture(f, 'floor');
    expect(f.isOnGrade()).toBe(false);
  });
});

describe('soil on a floor keeps whose it was, and whether it was an accident (sanitation W10)', () => {
  it('⭐ the accident mark rides through the floor’s own soil (the limit soils the floor by accident)', async () => {
    const { installDirtKinds } = await import('../../cleanliness/__tests__/soil-fixtures');
    installDirtKinds([{ key: 'urine', adjective: 'urine-stained', form: 'film', answersTo: ['surfactant'], waterLifts: 0.8 }]);
    const f = bareFloor();
    const who = makeStuffAtPath(() => new Location(), '/test/floor/who');
    as(who, () => f.soil('/platform/dirt/urine', 0.5, who, '', null, true));
    expect(f.leftByAt('')).toEqual([expect.objectContaining({ by: '/test/floor/who', accident: true })]);
  });
});
