/**
 * ⭐ An animal sleeps by its body's rule (organism-sleep D4–D6, D11, D12).
 *
 * - the rule by band and hour (`sleepCall`, D7);
 * - a bout begins and ends, and sleeps on while the rule is still due;
 * - the alarm arms watched and not unwatched (D5);
 * - a fresh mint lands on its rhythm, and a minute later has not flipped,
 *   for every band at every hour (D6, R3);
 * - a three-day gap nobody lived does not read exhausted (D6);
 * - in harness a standing kind dozes on its feet and a lying kind stays
 *   awake; free, the lying kind beds down in its cover (D11, D12);
 * - a bare Creature with no senses beds down (R5);
 * - ⚠⚠ a stray's metabolism is never read by a day of its sleep (R2).
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Creature } from '../../creature/Creature';
import { KeptAnimal } from '../../creature/KeptAnimal';
import Species from '../../species/Species';
import Fauna from '../../species/Fauna';
import Condition from '../../../platform/idea/Condition';
import { SLEEP_RESERVE_KEY } from '../../reserve/Reserved';
import { StuffApi } from '../../../api/stuff';
import { AppApi } from '../../../api/app';
import { WorldClockApi } from '../../../api/worldclock';
import { Quantity } from '../../quantity';
import { TemplatePaths } from '../../paths';
import { Postures } from '../../slot/Postured';
import { SHIPPED_SLEEP_DIALS } from '../SleepHabit';
import Furniture from '../../../platform/thing/Furniture';
import { Idea } from '../../stuff/Idea';
import { ContainerMixin } from '../../spatial/Container';
import { ContainmentApi } from '../../../api/containment';
import { makeStuff, stampTemplatePathForTest, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import WorldClockRegistry from '../../../platform/idea/registry/WorldClockRegistry';
import { standShippedConditions } from '../../vitals/__tests__/conditions';

const HOUR = 3600;

class TestRoom extends ContainerMixin(Idea) {}
const DAY = 86_400;

/** The test's dials: who is watching, and whether it is in harness. */
let watched = false;
let harnessed = false;

/** An animal body: its own rule, a watch the test dials, a harness the test dials. */
class Animal extends Creature {
  public override isWatched(): boolean {
    return watched;
  }
  public override mayLieDown(): boolean {
    return harnessed ? false : super.mayLieDown();
  }
}

let seq = 0;

describe('an animal sleeps by its body’s rule', () => {
  let now: number;
  let midnight: number;

  beforeEach(async () => {
    await standShippedConditions();
    installV1QuantityMarshallers();
    if (!StuffApi.findByTemplatePath(TemplatePaths.dormancyAsleep)) {
      const c = makeStuff(() => new Condition());
      c.setSignature([{ kind: 'sleep' }] as never);
      stampTemplatePathForTest(c, TemplatePaths.dormancyAsleep);
    }
    makeStuffAtPath(() => new WorldClockRegistry(), '/platform/idea/registry/WorldClockRegistry');
    midnight = Math.ceil(WorldClockApi.getNow().rawValue() / DAY) * DAY + DAY;
    now = midnight + 12 * HOUR;
    vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => Quantity.of(now, 's'));
    vi.spyOn(AppApi, 'setting').mockImplementation(() => '');
    watched = false;
    harnessed = false;
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  function species(o: { band?: string; need?: number; bout?: number; standing?: boolean; cover?: string[] } = {}): Fauna {
    const s = makeStuff(() => new Fauna());
    s.setCircadianBand(o.band ?? 'diurnal');
    s.setSleepNeed(o.need ?? 10);
    s.setSleepBout(o.bout ?? 2);
    if (o.standing) s.setSleepsStanding(true);
    if (o.cover) s.setCover(o.cover);
    stampTemplatePathForTest(s, `/nature/idea/species/test/organism-sleep-${seq++}`);
    return s;
  }

  /** A fresh animal, set down in a room of its own; NOT yet touched (its first reconcile places it). */
  function animal(s: Species = species()): Animal {
    const c = makeStuff(() => new Animal());
    c.setSpecies(s);
    c.setLifecycleState('alive');
    ContainmentApi.move(c as never, makeStuff(() => new TestRoom()) as never);
    return c;
  }

  const level = (c: Creature): number => {
    const r = c.reserves[SLEEP_RESERVE_KEY]!;
    return (r.currentValue / r.capacityValue) * 100;
  };
  const setLevel = (c: Creature, pct: number): void => c.adjustReserve(SLEEP_RESERVE_KEY, Quantity.of(pct - level(c), '%'));
  const at = (hour: number): void => {
    now = midnight + hour * HOUR;
  };

  it('the rule by band and hour: under drowsy in the rest phase, only exhausted in the active one', () => {
    const c = animal();
    at(14);
    c.reconcileSleep();
    setLevel(c, 60);
    expect(c.sleepCall()).toBe(false); // 14:00, diurnal — active
    setLevel(c, 5);
    expect(c.sleepCall()).toBe(true);
    const night = animal(species({ band: 'nocturnal' }));
    night.reconcileSleep();
    setLevel(night, 60);
    expect(night.sleepCall()).toBe(true); // 14:00 is a nocturnal kind's rest
  });

  it('every body carries the reserve; a person’s sleep is not its body’s', () => {
    const c = animal();
    expect(c.hasReserve(SLEEP_RESERVE_KEY)).toBe(true);
    expect(c.sleepsOfItself()).toBe(true);
  });

  it('a bout begins, sleeps on while the rule is due, and ends in waking', () => {
    const c = animal(species({ band: 'nocturnal', bout: 2 }));
    c.reconcileSleep(); // placed
    if (c.isSleeping()) c.wake('self');
    setLevel(c, 50);
    c.reconcileSleep();
    expect(c.isSleeping()).toBe(true); // noon is its rest, and it is tired
    expect(c.getPosture()).toBe(Postures.Lie);
    expect(c.sleepNextAtS).toBe(now + 2 * HOUR);
    now += 2 * HOUR;
    c.reconcileSleep();
    expect(c.isSleeping()).toBe(true); // still under drowsy: sleeps on
    expect(c.sleepNextAtS).toBe(now + 2 * HOUR);
    setLevel(c, 90);
    now += 2 * HOUR;
    c.reconcileSleep();
    expect(c.isSleeping()).toBe(false);
    expect(c.boutOver()).toBe(false);
  });

  it('⚠ a sleeper off stage past its bout end is never re-armed in the past (found by the drive: a drain that never ended)', () => {
    const c = animal(species({ band: 'nocturnal', bout: 2 }));
    c.reconcileSleep();
    if (c.isSleeping()) c.wake('self');
    setLevel(c, 50);
    c.reconcileSleep();
    expect(c.isSleeping()).toBe(true);
    vi.spyOn(c, 'awayFromStorySinceS').mockReturnValue(now);
    now += 3 * HOUR; // the bout ended while it was away
    const arm = vi.spyOn(c, 'setSleepNextAtS');
    c.comeIntoView();
    expect(c.isSleeping()).toBe(true); // off stage nothing reconciles
    expect(arm.mock.calls.filter(([at]) => at > 0 && at <= now)).toEqual([]);
  });

  it('the alarm arms watched and not unwatched (D5)', () => {
    at(8);
    const c = animal();
    c.reconcileSleep();
    expect(c.isSleeping()).toBe(false);
    expect(c.sleepNextAtS).toBe(0);
    watched = true;
    c.comeIntoView();
    expect(c.sleepNextAtS).toBeGreaterThan(now);
    expect(c.sleepNextAtS - now).toBeLessThanOrEqual(HOUR);
    watched = false;
    c.comeIntoView();
    expect(c.sleepNextAtS).toBe(0);
  });

  it('woken and read at once, a tired animal stays awake; when its alarm passes still due, it lies down again (D5 — found by the walk)', () => {
    // Moss at midnight: her rest hours, drowsy, asleep in her bout.
    at(0);
    watched = true;
    const c = animal(species({ need: 13, bout: 2 }));
    c.reconcileSleep();
    if (!c.isSleeping()) {
      setLevel(c, 40);
      c.setSleepNextAtS(0);
      c.reconcileSleep();
    }
    expect(c.isSleeping()).toBe(true);
    setLevel(c, 40);
    // `wake moss`.
    c.wake('shaken');
    expect(c.isSleeping()).toBe(false);
    expect(c.sleepCall()).toBe(true); // the rule is still due…
    expect(c.sleepNextAtS).toBeGreaterThan(now); // …and the alarm is armed afresh
    // `look moss` a moment later: every read the look makes.
    now += 1;
    c.reconcileSleep();
    c.sleepinessBand();
    c.sleepLevelPct();
    c.comeIntoView();
    expect(c.isSleeping()).toBe(false);
    // The alarm comes, the rule still due: she beds down.
    now = c.sleepNextAtS;
    c.reconcileSleep();
    expect(c.isSleeping()).toBe(true);
    expect(c.getPosture()).toBe(Postures.Lie);
  });

  for (const band of ['diurnal', 'nocturnal', 'crepuscular', 'aperiodic']) {
    it(`a fresh ${band} body lands on its rhythm, and a minute later has not flipped, watched or not (D6, R3)`, () => {
      for (let i = 0; i < 48; i++) {
        const h = i % 24;
        watched = i >= 24;
        at(h);
        const s = species({ band, need: 10, bout: 2 });
        const c = animal(s);
        c.reconcileSleep();
        const placed = s.getSleepHabit()!.placedAt(h, SHIPPED_SLEEP_DIALS);
        expect(c.isSleeping(), `${band} at ${h}:00`).toBe(placed.asleep);
        expect(level(c)).toBeCloseTo(placed.levelPct, 5);
        const asleep = c.isSleeping();
        now += 60;
        c.reconcileSleep();
        expect(c.isSleeping(), `${band} at ${h}:01`).toBe(asleep);
      }
    });
  }

  it('a three-day gap nobody lived does not read exhausted (D6)', () => {
    at(10);
    const c = animal();
    c.reconcileSleep();
    now += 3 * DAY;
    expect(c.sleepinessBand()).not.toBe('exhausted');
    expect(c.sleepinessBand()).not.toBe('weary');
  });

  it('in harness a standing kind dozes on its feet; a lying kind stays awake (D11)', () => {
    at(22);
    const horse = animal(species({ standing: true, need: 3, bout: 0.25 }));
    horse.reconcileSleep();
    if (horse.isSleeping()) horse.wake('self');
    horse.setPosture(Postures.Stand);
    harnessed = true;
    setLevel(horse, 30);
    horse.reconcileSleep();
    expect(horse.isSleeping()).toBe(true);
    expect(horse.getPosture()).toBe(Postures.Stand);

    const ox = animal(species({ need: 4, bout: 0.5 }));
    ox.reconcileSleep();
    if (ox.isSleeping()) ox.wake('self');
    ox.setPosture(Postures.Stand);
    setLevel(ox, 30);
    ox.reconcileSleep();
    expect(ox.isSleeping()).toBe(false);
    expect(ox.getPosture()).toBe(Postures.Stand);

    harnessed = false;
    now += 120;
    ox.reconcileSleep();
    expect(ox.isSleeping()).toBe(true);
    expect(ox.getPosture()).toBe(Postures.Lie);
  });

  it('a standing kind free and only drowsy dozes standing; weary, it lies down (D11)', () => {
    at(22);
    const horse = animal(species({ standing: true, need: 3, bout: 0.25 }));
    horse.reconcileSleep();
    if (horse.isSleeping()) horse.wake('self');
    horse.setPosture(Postures.Stand);
    setLevel(horse, 60);
    horse.reconcileSleep();
    expect(horse.isSleeping()).toBe(true);
    expect(horse.getPosture()).toBe(Postures.Stand);
    horse.wake('self');
    setLevel(horse, 30);
    horse.reconcileSleep();
    expect(horse.isSleeping()).toBe(true);
    expect(horse.getPosture()).toBe(Postures.Lie);
  });

  it('free, it beds down in the cover its kind names, in its own place (D12)', () => {
    at(22);
    const room = makeStuff(() => new TestRoom());
    const straw = makeStuff(() => new Furniture());
    straw.setFixedInPlace(false);
    straw.setKeywords(['straw', 'heap']);
    straw.setStaticSlots([{ name: 'lie:1', accepts: 'SlottableMixin', capacity: 1, postures: ['lie'] }] as never);
    const cat = animal(species({ cover: ['basket', 'straw'] }));
    ContainmentApi.move(cat as never, room as never);
    cat.reconcileSleep();
    if (cat.isSleeping()) cat.wake('self');
    cat.setPosture(Postures.Stand);
    // The straw is forked in after its placement (placed asleep, it would lie in it).
    ContainmentApi.move(straw as never, room as never);
    setLevel(cat, 40);
    cat.reconcileSleep();
    expect(cat.isSleeping()).toBe(true);
    expect(cat.getPosture()).toBe(Postures.Lie);
    expect(cat.currentPostureBearingSlot()?.host).toBe(straw);
  });

  it('placed asleep at an hour nobody watched, a lying kind lies in its cover, not beside it (D6, D12 — found by the walk)', () => {
    at(0);
    const room = makeStuff(() => new TestRoom());
    const straw = makeStuff(() => new Furniture());
    straw.setFixedInPlace(false);
    straw.setKeywords(['straw', 'heap']);
    straw.setStaticSlots([{ name: 'lie:1', accepts: 'SlottableMixin', capacity: 1, postures: ['lie'] }] as never);
    ContainmentApi.move(straw as never, room as never);
    // As a place's cast is minted: reconciled before the place sets it down…
    const dog = makeStuff(() => new Animal());
    dog.setSpecies(species({ need: 13, bout: 2, cover: ['straw', 'basket'] }));
    dog.setLifecycleState('alive');
    dog.reconcileSleep();
    expect(dog.isSleeping()).toBe(false); // nowhere is not a where: not placed yet
    // …then set down, and placed where it is: asleep, in its straw.
    ContainmentApi.move(dog as never, room as never);
    dog.reconcileSleep();
    expect(dog.isSleeping()).toBe(true);
    expect(dog.getPosture()).toBe(Postures.Lie);
    expect(dog.currentPostureBearingSlot()?.host).toBe(straw);
    // With no cover in its place it lies where it stands.
    const bare = makeStuff(() => new TestRoom());
    const stray = animal(species({ need: 13, bout: 2, cover: ['straw'] }));
    ContainmentApi.move(stray as never, bare as never);
    stray.reconcileSleep();
    expect(stray.isSleeping()).toBe(true);
    expect(stray.getPosture()).toBe(Postures.Lie);
    expect(stray.currentPostureBearingSlot()).toBeNull();
  });

  it('a kept animal asleep of itself is not "watching the stock" — its attention lapses (found by the walk)', () => {
    // By its rule: awake at 22:00, its level under the line, it beds down and sleeps.
    at(22);
    const dog = makeStuff(() => new KeptAnimal());
    dog.setSpecies(species({ need: 13, bout: 2, cover: ['straw'] }));
    dog.setLifecycleState('alive');
    ContainmentApi.move(dog as never, makeStuff(() => new TestRoom()) as never);
    dog.reconcileSleep();
    if (dog.isSleeping()) dog.wake('self');
    dog.setStatus('watching the stock');
    setLevel(dog, 40);
    dog.reconcileSleep();
    expect(dog.isSleeping()).toBe(true);
    expect(dog.getStatus()).toBe('');
    // Placed on its rhythm at an hour nobody watched: the same.
    at(0);
    const placed = makeStuff(() => new KeptAnimal());
    placed.setSpecies(species({ need: 13, bout: 2, cover: ['straw'] }));
    placed.setLifecycleState('alive');
    placed.setStatus('watching the stock');
    ContainmentApi.move(placed as never, makeStuff(() => new TestRoom()) as never);
    placed.reconcileSleep();
    expect(placed.isSleeping()).toBe(true);
    expect(placed.getStatus()).toBe('');
  });

  it('woken in its cover and tired again, it stays in the cover — its own place there is not “full” (D12)', () => {
    at(22);
    const room = makeStuff(() => new TestRoom());
    const straw = makeStuff(() => new Furniture());
    straw.setFixedInPlace(false);
    straw.setKeywords(['straw', 'heap']);
    straw.setStaticSlots([{ name: 'lie:1', accepts: 'SlottableMixin', capacity: 1, postures: ['lie'] }] as never);
    const cat = animal(species({ cover: ['basket', 'straw'] }));
    ContainmentApi.move(cat as never, room as never);
    cat.reconcileSleep();
    if (cat.isSleeping()) cat.wake('self');
    cat.setPosture(Postures.Stand);
    // The straw is forked in after its placement (placed asleep, it would lie in it).
    ContainmentApi.move(straw as never, room as never);
    setLevel(cat, 40);
    cat.reconcileSleep();
    expect(cat.currentPostureBearingSlot()?.host).toBe(straw);
    // Woken where it lay (a walk, a name), still lying in the straw…
    cat.setSleepNextAtS(0);
    cat.wake('self');
    expect(cat.currentPostureBearingSlot()?.host).toBe(straw);
    // …and tired again: it sleeps on in the straw, not on the floor beside it.
    setLevel(cat, 40);
    cat.reconcileSleep();
    expect(cat.isSleeping()).toBe(true);
    expect(cat.currentPostureBearingSlot()?.host).toBe(straw);
  });

  it('a bare Creature with no senses of its own beds down (R5)', () => {
    at(22);
    const c = makeStuff(() => new Creature());
    c.setSpecies(species());
    c.setLifecycleState('alive');
    ContainmentApi.move(c as never, makeStuff(() => new TestRoom()) as never);
    c.reconcileSleep();
    if (c.isSleeping()) c.wake('self');
    c.setPosture(Postures.Stand);
    c.adjustReserve(SLEEP_RESERVE_KEY, Quantity.of(-50, '%'));
    expect(() => c.reconcileSleep()).not.toThrow();
    expect(c.isSleeping()).toBe(true);
  });

  it('⚠⚠ a day of sleep reconciles never reads a stray’s metabolism (R2)', () => {
    at(0);
    watched = true;
    const c = animal(species({ band: 'diurnal', need: 14, bout: 1.5 }));
    const satiation = c.reserves.satiation!.currentValue;
    const hydration = c.reserves.hydration!.currentValue;
    c.reconcileSleep();
    let flips = 0;
    let was = c.isSleeping();
    for (let i = 0; i < 24 * 4; i++) {
      now += HOUR / 4;
      c.reconcileSleep();
      if (c.isSleeping() !== was) flips++;
      was = c.isSleeping();
    }
    c.sleepinessBand();
    expect(flips).toBeGreaterThan(0);
    expect(c.metabolicClockStamp).toBe(0);
    // …nor its heat: the sleep change settles the heat first for a person,
    // and a stray's shiver and sweat would draw the same food and water.
    expect(c.thermalRegStamp).toBe(0);
    expect(c.reserves.satiation!.currentValue).toBe(satiation);
    expect(c.reserves.hydration!.currentValue).toBe(hydration);
  });
});
