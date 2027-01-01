/**
 * ⭐ A body of its own size: two people are two heights, two copies of one
 * row are two people, a stated height reads as stated, a body nobody can
 * tell apart is its kind's mean — and every reader that asks how tall
 * somebody is asks THEM.
 */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Creature } from '../Creature';
import Fauna from '../../species/Fauna';
import Species from '../../species/Species';
import BodyPlan from '../../../platform/idea/species/BodyPlan';
import { SingletonMixin } from '../../stuff/Singleton';
import { WearableMixin } from '../../slot/Wearable';
import { SlottableMixin } from '../../slot/Slottable';
import Good from '../../stuff/Good';
import { Postures } from '../../slot/Postured';
import { Quantity } from '../../quantity';
import { Seeded } from '../../Seeded';
import { StuffApi } from '../../../api/stuff';
import { ContainmentApi } from '../../../api/containment';
import { TestHarnessApi } from '../../../api/test-harness';
import TemplateApplier from '../../../platform/idea/TemplateApplier';
import { place } from '../../spatial/__tests__/size-fixture';
import { setFlatParts } from '../../species/__tests__/flat-body';
import { makeBody, tool } from '../../slot/__tests__/carrying-fixture';
import { makeStuff, makeStuffAtPath, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';

class Named extends SingletonMixin(Creature) {
  /** As `CastMixin` answers it, the one creature there is one of (D205). */
  protected override hasOwnIdentity(): boolean {
    return true;
  }
}
class Shoe extends WearableMixin(SlottableMixin(Good)) {}

const PLAN = '/nature/idea/species/BodyPlan/born';
const ROW = '/test/agent/regular';
let people: Fauna;

beforeEach(() => {
  installV1QuantityMarshallers();
  const plan = makeStuff(() => new BodyPlan());
  plan.setName('born-plan');
  plan.setBaseMass(70);
  plan.setBaseStature(1.75);
  setFlatParts(plan, [
    { key: 'body.torso', parent: null, tissues: [] },
    { key: 'body.leg.left', parent: 'body.torso', serves: ['locomotion'], tissues: [] },
    { key: 'body.leg.left.foot', parent: 'body.leg.left', tissues: [] },
  ]);
  stampTemplatePathForTest(plan, PLAN);
  people = makeStuff(() => new Fauna());
  people.setBodyPlan(plan);
  people.setBloodGroups({ alleles: { A: 0.3, B: 0.1, O: 0.6 } });
  stampTemplatePathForTest(people, '/nature/idea/species/test/born');
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

const of = <T extends Creature>(c: T, species: Species = people): T => {
  c.setSpecies(species);
  return c;
};
const player = (id: string): Creature =>
  of(makeStuffAtPath(() => new Creature(), '/platform/agent/PrimaryAvatar', `/platform/agent/Avatar/${id}`));
const copy = (line: string): Creature => {
  const c = of(makeStuffAtPath(() => new Creature(), ROW));
  c.setBornLine(line);
  return c;
};
const sized = (statureM: number): Creature => {
  const c = of(makeStuff(() => new Creature()));
  c.setBornStature(statureM);
  return c;
};

const sizedNot = (): Creature => makeStuff(() => new Creature());

describe('who is what size', () => {
  it('two players stand at two heights, on two feet, and each keeps theirs', () => {
    const [a, b] = [player('one'), player('two')];
    expect(a.getStature()).not.toBe(b.getStature());
    expect(a.getFootLength()).not.toBe(b.getFootLength());
    const again = [a.getStature(), a.getFootLength()];
    StuffApi.unregister(a);
    const back = player('one');
    expect([back.getStature(), back.getFootLength()]).toEqual(again);
  });

  it('two staged copies of one row are two people; the same line is the same one', () => {
    const [a, b] = [copy('/place/hall/regular'), copy('/place/hall/regular~2')];
    expect(a.getStature()).not.toBe(b.getStature());
    expect(a.bornKey()).not.toBe(b.bornKey());
    expect(copy('/place/hall/regular').getStature()).toBe(a.getStature());
  });

  it('a copy nobody staged keeps its row as its key, and is its kind\'s mean', () => {
    const c = of(makeStuffAtPath(() => new Creature(), ROW));
    expect(c.bornKey()).toBe(ROW);
    expect(c.getStature()).toBe(1.75);
    expect(c.getFootLength()).toBeCloseTo(0.266, 3);
    expect(c.statureWord()).toBeNull();
  });

  it('a person there is one of is somebody by their row', () => {
    const tolla = of(makeStuffAtPath(() => new Named(), '/test/agent/pin'));
    expect(tolla.bornKey()).toBe('/test/agent/pin');
    expect(tolla.getStature()).not.toBe(1.75);
  });

  it('a stated height reads as stated, and the foot goes with it', () => {
    const tall = sized(1.95);
    expect(tall.getStature()).toBe(1.95);
    expect(tall.getFootLength()!).toBeGreaterThan(sized(1.55).getFootLength()!);
    tall.setBornFoot(0.31);
    expect(tall.getFootLength()).toBe(0.31);
    expect(() => tall.setBornStature(0)).toThrow(RangeError);
  });

  it('a kind with no physiology — a construct — is made to its plan', () => {
    const made = makeStuff(() => new Species());
    made.setBodyPlan(people.getBodyPlan());
    stampTemplatePathForTest(made, '/nature/idea/species/test/made');
    const c = of(player('one'), made);
    expect(c.getStature()).toBe(1.75);
    expect(c.statureWord()).toBeNull();
  });

  it('a species states only what differs, and an impossible number is refused', () => {
    people.setBodyLoci({ foot: { spread: 0.05 } });
    expect(people.getBodyLoci()).toEqual({
      stature: { spread: 0.04, heritability: 0.8 },
      foot: { spread: 0.05, heritability: 0.8, withStature: 0.7 },
    });
    expect(() => people.setBodyLoci({ stature: { heritability: 1.2 } })).toThrow(RangeError);
  });
});

describe('what a body was born with, unchanged for anyone with an identity', () => {
  // Blood as the identity path gave it before any body had a size of its own. Tastes were drawn once more, on
  // 2026-12-28, when they came to be inherited; they are as fixed as blood from there.
  it.each([
    ['pin-1', 'A', 1.0156928507515266, -1.079983879324807],
    ['pin-2', 'AB', 0.49150730777454393, -0.458550471971599],
  ])('player %s: blood %s, the same palate, the same nose', (id, blood, salty, rot) => {
    const c = player(id);
    expect(c.bornKey()).toBe(`/platform/agent/Avatar/${id}`);
    expect(c.bloodType() ?? 'none').toBe(blood);
    expect(c.bornOffset('taste:salty', 1)).toBeCloseTo(salty, 12);
    expect(c.bornSensitivity('/x/rot')).toBeCloseTo(rot * 0.115, 12);
  });

  it('a person there is one of: the same', () => {
    const c = of(makeStuffAtPath(() => new Named(), '/test/agent/pin'));
    expect(c.bloodType()).toBe('O');
    expect(c.bornOffset('taste:salty', 1)).toBeCloseTo(0.8191535985547517, 12);
  });
});

describe('a size once drawn is kept, and never past what it was drawn by', () => {
  const kindAt = (path: string, mean: number): Fauna => {
    const kind = makeStuff(() => new Fauna());
    kind.setBodyPlan(people.getBodyPlan());
    kind.setStature(mean);
    stampTemplatePathForTest(kind, path);
    return kind;
  };
  const sizeOf = (c: Creature): (number | null)[] => [c.getStature(), c.getFootLength()];
  let kind: Fauna;
  beforeEach(() => {
    kind = kindAt('/nature/idea/species/test/kept', 1.75);
  });

  it('⭐ it is drawn once, however often it is read', () => {
    const c = of(player('one'), kind);
    const first = sizeOf(c);
    const draws = vi.spyOn(Seeded, 'unit');
    for (let i = 0; i < 50; i++) expect(sizeOf(c)).toEqual(first);
    expect(draws).not.toHaveBeenCalled();
  });

  it('⭐ …of a kind that leaves its height to its plan too, until the plan says otherwise or is gone', () => {
    const c = player('one');
    const [was] = sizeOf(c);
    const draws = vi.spyOn(Seeded, 'unit');
    for (let i = 0; i < 50; i++) sizeOf(c);
    expect(draws).not.toHaveBeenCalled();
    const plan = people.getBodyPlan()!;
    plan.setBaseStature(3.5);
    expect(c.getStature()).toBeCloseTo(was! * 2, 9);
    expect(draws).toHaveBeenCalled();
    StuffApi.destruct(plan);
    expect(c.getStature()).toBeNull();
  });

  it('a stated height or foot, and the statement taken back', () => {
    const c = of(player('one'), kind);
    const own = sizeOf(c);
    c.setBornStature(1.95);
    expect(c.getStature()).toBe(1.95);
    expect(c.getFootLength()).not.toBe(own[1]);
    c.setBornFoot(0.3);
    expect(sizeOf(c)).toEqual([1.95, 0.3]);
    c.setBornStature(null);
    c.setBornFoot(null);
    expect(sizeOf(c)).toEqual(own);
  });

  it('the born line', () => {
    const c = of(makeStuffAtPath(() => new Creature(), ROW), kind);
    expect(c.getStature()).toBe(1.75);
    c.setBornLine('/place/hall/regular');
    expect(c.getStature()).not.toBe(1.75);
  });

  it('another species, set or restored off a record', () => {
    const small = kindAt('/nature/idea/species/test/small', 0.9);
    const c = of(player('one'), kind);
    const tall = sizeOf(c);
    c.setSpecies(small);
    expect(c.getStature()!).toBeLessThan(1.2);
    c._speciesPath = kind.getTemplatePath();
    expect(sizeOf(c)).toEqual(tall);
  });

  it('the kind told otherwise: its height, its spread, its plan', () => {
    const c = of(player('one'), kind);
    const [was] = sizeOf(c);
    kind.setStature(2);
    expect(c.getStature()).toBeCloseTo((was! * 2) / 1.75, 9);
    kind.setBodyLoci({ stature: { spread: 0 }, foot: { spread: 0, mean: 0.3 } });
    expect(sizeOf(c)).toEqual([2, 0.3]);
    // A kind that leaves its height to its plan follows the plan at once.
    const plain = of(sizedNot(), people);
    expect(plain.getStature()).toBe(1.75);
    people.getBodyPlan()!.setBaseStature(1.6);
    expect(plain.getStature()).toBe(1.6);
  });

  it('the kind unloaded, and another row stood up in its place', () => {
    const c = of(player('one'), kind);
    const [was] = sizeOf(c);
    StuffApi.destruct(kind);
    expect(c.getStature()).toBeNull();
    kindAt('/nature/idea/species/test/kept', 3.5);
    expect(c.getStature()).toBeCloseTo(was! * 2, 9);
  });

  it('hooves grown or lost: no foot while it stands on them', () => {
    const c = of(player('one'), kind);
    const foot = c.getFootLength();
    const body = c.getBody()!;
    const hoofed = vi.spyOn(body, 'moduleSlotAt').mockReturnValue({ name: 'hoof', accepts: 'WearableMixin' });
    expect(c.getFootLength()).toBeNull();
    hoofed.mockRestore();
    expect(c.getFootLength()).toBe(foot);
  });
});

describe('who may say how somebody was born', () => {
  it('⛔ nobody acting; their row and their record do', async () => {
    const [me, them] = [player('one'), player('two')];
    await TestHarnessApi.actAs(me as never, async () => {
      expect(() => them.setBornStature(1)).toThrow();
      expect(() => them.setBornFoot(0.1)).toThrow();
      expect(() => them.setBornLine('/x')).toThrow();
    });
    const applier = makeStuff(() => new TemplateApplier());
    for (const mode of ['mint', 'restore'] as const) {
      await applier.apply(them, { bornStature: 1.9, bornFoot: 0.29 }, { mode });
      expect([them.getStature(), them.getFootLength()], mode).toEqual([1.9, 0.29]);
    }
  });
});

describe('mass follows height', () => {
  it('an average body weighs what its kind does, and a short or tall one is no fatter', () => {
    expect(sized(1.75).getMass().rawValue()).toBe(70);
    expect(sized(1.925).getMass().rawValue()).toBeCloseTo(70 * 1.21, 6);
    const average = sized(1.75).bodyMassIndex()!;
    for (const h of [1.5, 1.6, 1.9, 2.0]) {
      expect(sized(h).bodyMassIndex()).toBeCloseTo(average, 6);
      expect(sized(h).bodyMassIndexBand()).toBe('healthy');
    }
  });

  it('a mass an author stated stands', () => {
    const c = of(makeStuff(() => new Creature()));
    c.setBornStature(1.5);
    c.setMass(Quantity.of(90, 'kg'));
    expect(c.getMass().rawValue()).toBe(90);
  });
});

describe('every reader asks the body', () => {
  const short = (): Creature => sized(1.55);
  const tall = (): Creature => sized(1.95);

  it('the word for it', () => {
    expect([1.6, 1.66, 1.75, 1.83, 1.9].map((h) => sized(h).statureWord())).toEqual([
      'very short', 'short', null, 'tall', 'very tall',
    ]);
  });

  it('a low ceiling: the short one stands', () => {
    const cellar = place(1.75, 'ceiling', 'walled');
    const [s, t] = [short(), tall()];
    ContainmentApi.move(s, cellar);
    ContainmentApi.move(t, cellar);
    expect(s.poseRefusal(Postures.Stand)).toBeNull();
    expect(t.poseRefusal(Postures.Stand)?.facts.statureM).toBe(1.95);
  });

  it('the gap a body needs', () => {
    expect(short().envelope('upright')!.height).toBeCloseTo(1.55);
    expect(tall().envelope('crouched')!.height).toBeCloseTo(1.95 * 0.6);
  });

  it('a stock garment: near for the average body, off for the ends', () => {
    const shoe = makeStuff(() => new Shoe());
    shoe.setSlotClaim(PLAN, ['feet']);
    expect(shoe.fitOn(sized(1.75)).distance).toBeCloseTo(0, 6);
    expect(shoe.fitOn(tall()).body?.statureM).toBe(1.95);
    expect(shoe.fitOn(tall()).tightness).toBeGreaterThan(0);
    expect(shoe.fitOn(short()).looseness).toBeGreaterThan(0);
  });

  it('a pole is awkward by the one who carries it', () => {
    const pole = tool('pole', 2, [0.05, 0.05, 2.2]);
    const [s, t] = [makeBody().me, makeBody().me];
    s.setBornStature(1.55);
    t.setBornStature(1.95);
    expect(s.awkwardnessOf(pole)).toBeGreaterThan(t.awkwardnessOf(pole));
  });
});
