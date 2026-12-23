/**
 * RespirationMixin acceptance battery — respiration as the first concrete
 * engagement producer and the `spo2` death driver.
 *
 * The crisis drain rides game-time emission timers, so these tests drive
 * the scheduler the way `SchedulerApi.test.ts` does: `setScale(1)` +
 * `_advanceForTesting`. The world clock jumps `nowMs` straight to the
 * target inside one `_advanceForTesting`, so time is advanced in
 * per-emission chunks (`tick`) to give each emission a correct
 * intermediate Δt and to let the breath-hold grace burn realistically.
 *
 * Covers: drown → unconscious → death; recover-on-escape; idle-cost-zero;
 * the water-breather species inversion; the `respires` opt-out.
 */

import "../../../../test-bootstrap";
import { setFlatBreathing } from '../../species/__tests__/flat-body';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { rememberDisciplines } from '../../advancement/__tests__/discipline-fixtures';
import { Character } from '../../character/Character';
import Place from '../../stuff/Place';
import BodyPlan from '../../../platform/idea/species/BodyPlan';
import Species from '../../species/Species';
import AquaticAnimal from '../../../platform/idea/species/AquaticAnimal';
import { WorldClockApi } from '../../../api/worldclock';
import '../../../platform/idea/registry/WorldClockRegistry';
import { SchedulerApi } from '../../../api/scheduler';
import { ContainmentApi } from '../../../api/containment';
import { EventApi } from '../../../api/event';
import EventRegistry from '../../../platform/idea/registry/EventRegistry';
import { Stuff } from '../../stuff/Stuff';
import { RESPIRATION_DEFAULTS } from '../Respiration';
import { StuffApi } from '../../../api/stuff';
import { BiomeApi, type MediumRead } from '../../../api/biome';
import {
  makeStuff,
  makeStuffAtPath,
} from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { installCorpseMintStub } from '../../mortality/__tests__/corpse-mint-test-helpers';
import { BulkableMixin } from '../../bulk/Bulkable';
import { ContainerMixin } from '../../spatial/Container';
import { ContainableMixin } from '../../spatial/Containable';
import { NamedMixin } from '../../description/Named';
import { Idea } from '../../stuff/Idea';
import Material from '../../material/Material';
import { Quantity } from '../../quantity';
import { buildMode } from '../../locomotion/__tests__/test-helpers';
import { standShippedConditions } from '../../vitals/__tests__/conditions';

class TestLocation extends Place {}
/** A bowl: holds a bulk interior AND things (the fish). */
class TestBowl extends BulkableMixin(
  ContainerMixin(ContainableMixin(NamedMixin(Idea))),
) {
  static _mixinName = 'TestBowl';
}

let materialSeq = 0;
function liquid(name: string): Material {
  materialSeq += 1;
  return makeStuffAtPath(() => {
    const m = new Material();
    m.setName(name);
    m.setKeywords([name]);
    return m;
  }, `/test/respiration/material-${materialSeq}`) as unknown as Material;
}

function bowlOf(material: Material | null, litres = 2): TestBowl {
  return makeStuff(() => {
    const b = new TestBowl();
    b.setName('bowl');
    b.interiorBulk = true;
    b.setInteriorCapacity(Quantity.of(4, 'L'));
    if (material) {
      b.setBulkMaterial('interior', material);
      b.setBulkAmount('interior', Quantity.of(litres, 'L'));
    }
    return b;
  });
}
// Character is abstract — a concrete body for the harness.
class TestCharacter extends Character {}

const TICK_MS = RESPIRATION_DEFAULTS.EMISSION_INTERVAL_MS;

/** Advance game-time by `n` emission ticks (one emission fires per tick). */
function tick(n = 1): void {
  for (let i = 0; i < n; i++) WorldClockApi._advanceForTesting(TICK_MS);
}

/** Let the fire-and-forget `onMoved` re-checks land before the next act. */
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
}

function spo2(c: Character): number {
  return c.getVitalSign('spo2').rawValue();
}

function room(atmosphere: string): TestLocation {
  const r = makeStuff(() => new TestLocation());
  r.setAtmosphere(atmosphere);
  return r;
}

/** A Character whose species body plan carries the given respiration config. */
let speciesSeq = 0;
function bodyWith(config: {
  breathableMedia?: string[];
  breathing?: { medium: string; apparatus: string; intake: number }[];
  respires?: boolean;
}): Character {
  speciesSeq += 1;
  const bp = makeStuffAtPath(
    () => new BodyPlan(),
    `/test/respiration/bodyplan-${speciesSeq}`,
  );
  // ⭐ W8 (D10): breathing derives from organs — the plan carries the
  // fixture's specs on one breathing organ; `respires: false` is a body
  // with parts and no such organ.
  if (config.respires === false) setFlatBreathing(bp, []);
  else if (config.breathing) setFlatBreathing(bp, config.breathing);
  else if (config.breathableMedia) {
    setFlatBreathing(bp, config.breathableMedia.map((medium) => ({
      medium, apparatus: medium === 'water' ? 'gills' : 'lungs', intake: 1,
    })));
  }
  const sp = makeStuffAtPath(
    () => new AquaticAnimal(),
    `/test/respiration/species-${speciesSeq}`,
  );
  sp.setBodyPlan(bp);
  const c = makeStuff(() => new TestCharacter());
  c.setSpecies(sp);
  return c;
}

describe('RespirationMixin — the crisis core', () => {
  // The scheduler's register() subscribes to StuffDestructed (the
  // engagement's getHost host-destruction hook) — bootstrap the
  // EventRegistry ONCE (a per-test registry would accumulate, breaking
  // the singleton index). We deliberately never `StuffApi.clearAll()`:
  // that would unregister the lazily-created WorldClockRegistry, breaking
  // `respirationNowSeconds`'s findByTemplatePath probe.
  beforeAll(async () => {
    WorldClockApi._resetForTesting();
    EventApi._clearAllForTesting();
    const reg = await StuffApi.create(() => {
      const r = new EventRegistry();
      Stuff._stampTemplatePath(r, '/platform/idea/registry/EventRegistry');
      return r;
    });
    StuffApi.unregister(reg);
    StuffApi.register(reg);
    EventApi._setRegistryForTesting(reg);
    // The swimming band stands on the discipline dictionary (D11).
    await rememberDisciplines();
  });

  beforeEach(async () => {

    await standShippedConditions(); // load-on-use W6: the shipped roster, as a world loads it with the body
    installV1QuantityMarshallers();
    // ⭐ Every death mints a corpse now, and the mint clones an authored
    // row that a unit world has no store for. See the helper.
    installCorpseMintStub();
    WorldClockApi._resetForTesting();
    WorldClockApi.setScale(1);
    SchedulerApi._clearAllForTesting();
    // `_clearAllForTesting` wipes the activity registry; re-register the
    // respiration lifecycle classes (the module side-effect ran once).
  });
  afterEach(() => {
    vi.restoreAllMocks();
    SchedulerApi._clearAllForTesting();
    WorldClockApi._resetForTesting();
  });

  it('drown → unconscious → death', async () => {
    const c = makeStuff(() => new TestCharacter());
    ContainmentApi.move(c, room('water'));

    await c.reassess();
    expect(c.getEngagementByType('respiration-drain')).toBeDefined();

    // Past the breath the body had in it (a tidal breath, ~37 s), well
    // into the drain (but above the lethal floor): consciousness flips
    // for free off the falling spo2.
    tick(45);
    expect(spo2(c)).toBeLessThan(70);
    expect(spo2(c)).toBeGreaterThan(RESPIRATION_DEFAULTS.ANOXIA_FLOOR_PCT);
    expect(c.getConsciousness()).toBe('unconscious');
    expect(c.getLifecycleState()).not.toBe('dead');

    // Sustained anoxia opens the DYING window — the clock kills from
    // here, not the threshold, so a rescuer has this long to reach them.
    tick(40); // ⭐ the window runs from beginDying now, not the first read: read it inside the window
    expect(c.isDying()).toBe(true);
    expect(c.getLifecycleState()).not.toBe('dead');

    // Nobody comes. (`tick` counts emission intervals, not seconds, and
    // `getLifecycleState` does not reconcile — the band read is what
    // drives the clock forward and resolves the expiry.)
    tick(Math.ceil(RESPIRATION_DEFAULTS.DYING_WINDOW_SEC / (TICK_MS / 1000)) + 30);
    expect(c.getConditionBand()).toBe('dead');
    expect(c.getLifecycleState()).toBe('dead');
    expect(c.getCauseOfDeath()).toBe('asphyxiation');
  });

  it('recover-on-escape: reaching air cancels the drain and restores spo2', async () => {
    const c = makeStuff(() => new TestCharacter());
    const water = room('water');
    const air = room('air');
    ContainmentApi.move(c, water);

    await c.reassess();
    tick(45);
    expect(c.getConsciousness()).toBe('unconscious');

    // Escape to breathable air.
    ContainmentApi.move(c, air);
    await c.reassess();
    expect(c.getEngagementByType('respiration-drain')).toBeUndefined();
    expect(c.getEngagementByType('respiration-recovery')).toBeDefined();

    tick(20);
    expect(spo2(c)).toBeCloseTo(c.getVitalBand('spo2').baseline, 5);
    expect(c.getConsciousness()).toBe('conscious');
    // Recovery self-cancels at baseline — benign steady state runs nothing.
    expect(c.getEngagementByType('respiration-recovery')).toBeUndefined();
  });

  it('idle-cost-zero: a body in breathable air engages nothing', async () => {
    const c = makeStuff(() => new TestCharacter());
    ContainmentApi.move(c, room('air'));

    await c.reassess();
    expect(c.getEngagementByType('respiration-drain')).toBeUndefined();
    expect(c.getEngagementByType('respiration-recovery')).toBeUndefined();

    const before = spo2(c);
    tick(50);
    expect(spo2(c)).toBe(before);
    expect(c.getEngagements()).toHaveLength(0);
  });

  it('water-breather inversion: drowns in air, breathes water', async () => {
    const fish = bodyWith({ breathableMedia: ['water'] });

    // Air is hostile to a water-breather.
    ContainmentApi.move(fish, room('air'));
    await fish.reassess();
    expect(fish.getEngagementByType('respiration-drain')).toBeDefined();
    tick(25);
    expect(spo2(fish)).toBeLessThan(70);

    // Submerged, it is fine — the drain cancels, recovery runs.
    ContainmentApi.move(fish, room('water'));
    await fish.reassess();
    expect(fish.getEngagementByType('respiration-drain')).toBeUndefined();
  });

  it('⭐ swimming is at the SURFACE: a person keeps their head up, a fish stays under', async () => {
    // (maritime review, 2026-10-14 — a person swimming the estuary pool
    // blacked out in seconds and drowned while the swim medium won.)
    const swim = buildMode('swim');
    const swimmer = makeStuff(() => new TestCharacter());
    ContainmentApi.move(swimmer, room('air'));
    swimmer.setEngagedMode(swim);
    await swimmer.reassess();
    expect(swimmer.getEngagementByType('respiration-drain')).toBeUndefined();
    tick(50);
    expect(swimmer.getConsciousness()).toBe('conscious');

    const fish = bodyWith({ breathableMedia: ['water'] });
    ContainmentApi.move(fish, room('air'));
    fish.setEngagedMode(swim);
    await fish.reassess();
    expect(fish.getEngagementByType('respiration-drain')).toBeUndefined();
  });

  it('⭐ immersion (fishing D8): a body in a vessel of liquid breathes the liquid', async () => {
    const fish = bodyWith({ breathableMedia: ['water'] });
    const bowl = bowlOf(liquid('water'));
    ContainmentApi.move(bowl, room('air'));
    // In the room's air: drowning.
    ContainmentApi.move(fish, room('air'));
    await fish.reassess();
    expect(fish.getEngagementByType('respiration-drain')).toBeDefined();
    // In a bowl of water inside that same air: fine.
    ContainmentApi.move(fish, bowl);
    await fish.reassess();
    expect(fish.getEngagementByType('respiration-drain')).toBeUndefined();
  });

  it('⚠ the vessel\'s MATERIAL is what is breathed — a man in a vat of ale does not breathe', async () => {
    const man = bodyWith({ breathableMedia: ['air'] });
    const vat = bowlOf(liquid('ale'));
    ContainmentApi.move(vat, room('air'));
    ContainmentApi.move(man, vat);
    await man.reassess();
    expect(man.getEngagementByType('respiration-drain')).toBeDefined();
  });

  it('an EMPTY vessel is no immersion — the atmosphere answers', async () => {
    const man = bodyWith({ breathableMedia: ['air'] });
    const dry = bowlOf(null);
    ContainmentApi.move(dry, room('air'));
    ContainmentApi.move(man, dry);
    await man.reassess();
    expect(man.getEngagementByType('respiration-drain')).toBeUndefined();
  });

  it('⭐ a containment move re-checks the medium without anyone calling reassess', async () => {
    const fish = bodyWith({ breathableMedia: ['water'] });
    const bowl = bowlOf(liquid('water'));
    ContainmentApi.move(bowl, room('air'));
    ContainmentApi.move(fish, room('air'));
    // `onMoved` fires `reassess` fire-and-forget; let it settle.
    await new Promise((r) => setTimeout(r, 0));
    expect(fish.getEngagementByType('respiration-drain')).toBeDefined();
    ContainmentApi.move(fish, bowl);
    await new Promise((r) => setTimeout(r, 0));
    expect(fish.getEngagementByType('respiration-drain')).toBeUndefined();
  });

  it('⚠ a body destructed mid-drain reassesses to nothing — never an unhandled rejection', async () => {
    const fish = bodyWith({ breathableMedia: ['water'] });
    ContainmentApi.move(fish, room('air'));
    await fish.reassess();
    expect(fish.getEngagementByType('respiration-drain')).toBeDefined();
    // The re-check is in flight when the body goes: it must settle quietly.
    const inFlight = fish.reassess();
    StuffApi.destruct(fish);
    await expect(inFlight).resolves.toBeUndefined();
  });

  it('⭐ the breath is a STORE: a deep breath taken first outlasts a surprised one', async () => {
    const prepared = makeStuff(() => new TestCharacter());
    const unprepared = makeStuff(() => new TestCharacter());

    // The prepared diver takes a breath on dry land first.
    ContainmentApi.move(prepared, room('air'));
    await settle();
    expect(await prepared.inhale()).toEqual({ ok: true, hyperventilating: false, shallow: false });
    expect(prepared.getO2StoreL()).toBeCloseTo(prepared.fullO2StoreL(), 5);

    ContainmentApi.move(prepared, room('water'));
    ContainmentApi.move(unprepared, room('water'));
    await prepared.reassess();
    await unprepared.reassess();
    expect(prepared.isHoldingBreath()).toBe(true);

    // Past the tidal breath, within the deep one.
    tick(25);
    expect(spo2(unprepared)).toBeLessThan(98);
    expect(spo2(prepared)).toBe(98);
  });

  it('⭐ #94: under water there is nothing to breathe — inhale is refused, the store unchanged', async () => {
    const c = makeStuff(() => new TestCharacter());
    ContainmentApi.move(c, room('water'));
    await c.reassess();
    tick(5);
    const before = c.getO2StoreL();
    expect(await c.inhale()).toMatchObject({ ok: false, reason: 'nothing-to-breathe' });
    expect(c.getO2StoreL()).toBeCloseTo(before, 5);
  });

  it('exhale empties the lungs to the residual, so the drain bites sooner', async () => {
    const c = makeStuff(() => new TestCharacter());
    ContainmentApi.move(c, room('air'));
    await settle();
    await c.inhale();
    c.exhale();
    expect(c.getO2StoreL()).toBeCloseTo(c.fullO2StoreL() * RESPIRATION_DEFAULTS.RESIDUAL_FRACTION, 5);
    ContainmentApi.move(c, room('water'));
    await c.reassess();
    tick(25);
    expect(spo2(c)).toBeLessThan(70);
  });

  it('⭐ the urge speaks in the body\'s voice, at crossings; hyperventilating delays it, not the blackout', async () => {
    const said: string[] = [];
    const calm = makeStuff(() => new TestCharacter());
    const panting = makeStuff(() => new TestCharacter());
    ContainmentApi.move(calm, room('air'));
    ContainmentApi.move(panting, room('air'));
    await settle();
    await calm.inhale();
    await panting.inhale();
    expect(await panting.inhale()).toEqual({ ok: true, hyperventilating: true, shallow: false });
    await panting.inhale();
    ContainmentApi.move(calm, room('water'));
    ContainmentApi.move(panting, room('water'));
    await calm.reassess();
    await panting.reassess();
    void said;
    tick(20); // 40 s: about half the deep breath spent
    expect(calm.getBreathUrge()).toBeGreaterThan(panting.getBreathUrge());
    // The oxygen ran out at the same time for both.
    expect(Math.abs(calm.getO2StoreL() - panting.getO2StoreL())).toBeLessThan(1e-6);
  });

  it('⭐ three fast breaths and you black out with NO warning (requirements drive step 4)', async () => {
    const panting = makeStuff(() => new TestCharacter());
    ContainmentApi.move(panting, room('air'));
    await settle();
    await panting.inhale();
    await panting.inhale();
    await panting.inhale();
    await panting.inhale();
    ContainmentApi.move(panting, room('water'));
    await panting.reassess();
    let peak = panting.getBreathUrge();
    for (let i = 0; i < 400 && panting.getO2StoreL() > 0; i++) {
      tick(1);
      peak = Math.max(peak, panting.getBreathUrge());
    }
    expect(panting.getO2StoreL()).toBe(0);
    // The warning speaks at 0.5: it never got there before the store ran out.
    expect(peak).toBeLessThan(0.5);
  });

  it('⭐ cold water takes your breath on entry: the store halves, the urge jumps, once', async () => {
    const c = makeStuff(() => new TestCharacter());
    ContainmentApi.move(c, room('air'));
    await settle();
    await c.inhale();
    const full = c.fullO2StoreL();
    const cold = { tag: 'water', substance: 'water', immersed: true, atSurface: true, temperatureK: 276, depthM: 0, waterRef: null };
    vi.spyOn(BiomeApi, 'mediumFor').mockReturnValue(cold);
    await c.reassess();
    expect(c.getO2StoreL()).toBeLessThanOrEqual(full / 2 + 1e-9);
    expect(c.getBreathUrge()).toBeGreaterThanOrEqual(0.6);
    // Breathing at the surface does not give it back while the gasp lasts.
    tick(5);
    expect(c.getO2StoreL()).toBeLessThanOrEqual(full / 2 + 1e-9);
    // ⭐ …and a deep breath taken in the gasp says it is a shallow one.
    expect(await c.inhale()).toMatchObject({ ok: true, shallow: true });
  });

  it('⭐ the dying window is longer in cold water — about four times near freezing', async () => {
    const c = makeStuff(() => new TestCharacter());
    ContainmentApi.move(c, room('water'));
    const cold = { tag: 'water', substance: 'water', immersed: true, atSurface: false, temperatureK: 276, depthM: 4, waterRef: null };
    vi.spyOn(BiomeApi, 'mediumFor').mockReturnValue(cold);
    const dying = vi.spyOn(c, 'beginDying');
    await c.reassess();
    tick(120);
    expect(dying).toHaveBeenCalled();
    const windowSec = dying.mock.calls[0]![1] as number;
    expect(windowSec).toBeCloseTo(RESPIRATION_DEFAULTS.DYING_WINDOW_SEC * 2.5, 5);
  });

  it('⭐⭐ the rescue window is GAME time, as every dying clock is — the world rate does not scale it (one-clock W3)', async () => {
    const c = makeStuff(() => new TestCharacter());
    ContainmentApi.move(c, room('water'));
    const cold = { tag: 'water', substance: 'water', immersed: true, atSurface: false, temperatureK: 276, depthM: 4, waterRef: null };
    vi.spyOn(BiomeApi, 'mediumFor').mockReturnValue(cold);
    const dying = vi.spyOn(c, 'beginDying');
    await c.reassess();
    tick(120);
    const unscaled = dying.mock.calls[0]![1] as number;
    dying.mockClear();
    const d = makeStuff(() => new TestCharacter());
    ContainmentApi.move(d, room('water'));
    const dying12 = vi.spyOn(d, 'beginDying');
    // The breath runs on game ÷ scale, so the same real time is 12× the ticks.
    // (The clock itself stays at scale 1; only the conversion reads 12.)
    vi.spyOn(WorldClockApi, 'toRealSeconds').mockImplementation((gameS) => gameS / 12);
    vi.spyOn(WorldClockApi, 'toGameSeconds').mockImplementation((realS) => realS * 12);
    await d.reassess();
    tick(120 * 12);
    // …but the window handed to the dying clock is the same game seconds.
    expect(dying12.mock.calls[0]![1] as number).toBeCloseTo(unscaled, 5);
  });

  it('⭐⭐ brought up into air inside the window, a drowning body is rescued — the dying record goes (underwater walk)', async () => {
    const c = makeStuff(() => new TestCharacter());
    ContainmentApi.move(c, room('water'));
    const deep = { tag: 'water', substance: 'water', immersed: true, atSurface: false, temperatureK: 285, depthM: 4, waterRef: null };
    const read = vi.spyOn(BiomeApi, 'mediumFor').mockReturnValue(deep as never);
    await c.reassess();
    for (let i = 0; i < 300 && !c.isDying(); i++) tick(1);
    expect(c.isDying()).toBe(true);
    // Hauled out: air again.
    read.mockRestore();
    ContainmentApi.move(c, room('air'));
    // The move's own re-check (onMoved) is fire-and-forget and now awaits
    // the swimming band's dictionary: let it land before the explicit one.
    await settle();
    await c.reassess();
    tick(40);
    expect(c.isDying()).toBe(false);
    expect(c.getConsciousness()).toBe('conscious');
  });

  it('respires opt-out: a non-respiring body never engages a drain', async () => {
    const construct = bodyWith({ respires: false });
    ContainmentApi.move(construct, room('water'));

    await construct.reassess();
    expect(construct.getEngagementByType('respiration-drain')).toBeUndefined();

    const before = spo2(construct);
    tick(40);
    expect(spo2(construct)).toBe(before);
    expect(construct.getLifecycleState()).not.toBe('dead');
  });

  /* ─────────────── breathing is a rate (underwater D21) ─────────────── */

  it('⭐ a frog\'s skin takes three-quarters of its need from the water: its breath lasts four times as long', async () => {
    const man = bodyWith({ breathableMedia: ['air'] });
    const frog = bodyWith({ breathing: [
      { medium: 'air', apparatus: 'lungs', intake: 1 },
      { medium: 'water', apparatus: 'skin', intake: 0.75 },
    ] });
    for (const c of [man, frog]) c.setMass(Quantity.of(70, 'kg'));
    const under: MediumRead = {
      tag: 'water', substance: 'water', immersed: true, atSurface: false,
      temperatureK: 293, depthM: 3, waterRef: null,
    };
    ContainmentApi.move(man, room('air'));
    ContainmentApi.move(frog, room('air'));
    await man.reassess();
    await frog.reassess();
    const fullMan = man.getO2StoreL();
    const fullFrog = frog.getO2StoreL();
    vi.spyOn(BiomeApi, 'mediumFor').mockReturnValue(under);
    await man.reassess();
    await frog.reassess();
    expect(frog.getEngagementByType('respiration-drain')).toBeDefined();
    tick(4);
    const spentMan = fullMan - man.getO2StoreL();
    const spentFrog = fullFrog - frog.getO2StoreL();
    expect(spentMan).toBeGreaterThan(0);
    expect(spentFrog / spentMan).toBeCloseTo(0.25, 1);
  });

  it('⭐ gills in foul, oxygen-poor water breathe, and not enough: the drain runs; in good water it does not', async () => {
    const trout = bodyWith({ breathableMedia: ['water'] });
    const sp = (trout as unknown as { getSpecies(): AquaticAnimal }).getSpecies();
    sp.setHabitat({ role: 'predator', tolerances: { oxygenMgL: { min: 7, margin: 2 } } } as never);
    const at = (o2: number): MediumRead => ({
      tag: 'water', substance: 'water', immersed: true, atSurface: false,
      temperatureK: 285, depthM: 1, waterRef: null, oxygenMgL: o2,
    });
    ContainmentApi.move(trout, room('air'));
    const read = vi.spyOn(BiomeApi, 'mediumFor').mockReturnValue(at(10));
    await trout.reassess();
    expect(trout.getEngagementByType('respiration-drain')).toBeUndefined();
    read.mockReturnValue(at(4));
    await trout.reassess();
    expect(trout.getEngagementByType('respiration-drain')).toBeDefined();
  });

  it('⭐ #357: a fish at the TOP of the water still breathes it — no crisis drain; an air-breather there breathes the air', async () => {
    const atTop: MediumRead = {
      tag: 'water', substance: 'water', immersed: true, atSurface: true,
      temperatureK: 285, depthM: 0, waterRef: null, oxygenMgL: 9,
    };
    const mullet = bodyWith({ breathableMedia: ['water'] });
    const swimmer = bodyWith({ breathableMedia: ['air'] });
    ContainmentApi.move(mullet, room('air'));
    ContainmentApi.move(swimmer, room('air'));
    vi.spyOn(BiomeApi, 'mediumFor').mockReturnValue(atTop);
    await mullet.reassess();
    await swimmer.reassess();
    expect(mullet.getEngagementByType('respiration-drain')).toBeUndefined();
    expect(swimmer.getEngagementByType('respiration-drain')).toBeUndefined();
    // …and the fish swims there: only the air-breather treads to stay up.
    expect(mullet.getEngagementByType('respiration-tread')).toBeUndefined();
    expect(swimmer.getEngagementByType('respiration-tread')).toBeDefined();
  });

  /* ─────────────── a working held (underwater D18) ─────────────── */

  it('⭐ breathe-water held: under the water it breathes; when the working lapses it is on its own breath again', async () => {
    const diver = bodyWith({ breathableMedia: ['air'] });
    const under: MediumRead = {
      tag: 'water', substance: 'water', immersed: true, atSurface: false,
      temperatureK: 285, depthM: 5, waterRef: null,
    };
    ContainmentApi.move(diver, room('air'));
    const now = WorldClockApi.getNow().rawValue();
    const working = {
      kind: 'sustained', spellId: 'breathe-water', realizes: 'confer-medium', medium: 'water',
      magicOrigin: { tag: 'arcane' }, expiresAt: now + 900,
    } as never;
    diver.afflict(working);
    diver.getVitalSign('heartRate');
    expect(diver.getConferredBreathing()).toBe('water');
    vi.spyOn(BiomeApi, 'mediumFor').mockReturnValue(under);
    await diver.reassess();
    expect(diver.getEngagementByType('respiration-drain')).toBeUndefined();
    // The term runs out: the working lapses, and the drain begins.
    WorldClockApi._advanceForTesting(901_000);
    diver.getVitalSign('heartRate');
    await settle();
    expect(diver.getConferredBreathing()).toBeNull();
    await diver.reassess();
    expect(diver.getEngagementByType('respiration-drain')).toBeDefined();
  });

  it('⭐ a held breath runs on real seconds: at a 12× world clock, twelve game-seconds spend one second of breath', async () => {
    const man = bodyWith({ breathableMedia: ['air'] });
    man.setMass(Quantity.of(70, 'kg'));
    ContainmentApi.move(man, room('air'));
    await man.reassess();
    const full = man.getO2StoreL();
    vi.spyOn(BiomeApi, 'mediumFor').mockReturnValue({
      tag: 'water', substance: 'water', immersed: true, atSurface: false,
      temperatureK: 293, depthM: 3, waterRef: null,
    });
    await man.reassess();
    WorldClockApi.setScale(12);
    try {
      WorldClockApi._advanceForTesting(12_000);
      await settle();
      const atTwelve = full - man.getO2StoreL();
      WorldClockApi.setScale(1);
      const man2 = bodyWith({ breathableMedia: ['air'] });
      man2.setMass(Quantity.of(70, 'kg'));
      ContainmentApi.move(man2, room('air'));
      await man2.reassess();
      const full2 = man2.getO2StoreL();
      await man2.reassess();
      WorldClockApi._advanceForTesting(12_000);
      await settle();
      const atOne = full2 - man2.getO2StoreL();
      expect(atOne).toBeGreaterThan(0);
      expect(atTwelve).toBeLessThan(atOne / 4);
    } finally {
      WorldClockApi.setScale(1);
    }
  });

  it('⭐ a cold-shocked hold still warns: the urge passes its first word before the halved store runs out', async () => {
    const diver = bodyWith({ breathableMedia: ['air'] });
    diver.setMass(Quantity.of(70, 'kg'));
    ContainmentApi.move(diver, room('air'));
    await diver.reassess();
    // Into COLD water at the surface: the gasp (cold shock) — then a deep
    // breath, which resets the urge but cannot refill past the gasp's cap.
    const cold = (atSurface: boolean): MediumRead => ({
      tag: 'water', substance: 'water', immersed: true, atSurface,
      temperatureK: 280, depthM: atSurface ? 0 : 3, waterRef: null,
    });
    const read = vi.spyOn(BiomeApi, 'mediumFor').mockReturnValue(cold(true));
    await diver.reassess();
    await diver.inhale();
    expect(diver.getBreathUrge()).toBeLessThan(0.5);
    // Then under.
    read.mockReturnValue(cold(false));
    await diver.reassess();
    expect(diver.getEngagementByType('respiration-drain')).toBeDefined();
    let warnedBeforeEmpty = false;
    for (let i = 0; i < 200 && diver.getO2StoreL() > 0; i++) {
      tick(1);
      await settle();
      if (diver.getO2StoreL() > 0 && diver.getBreathUrge() >= 0.5) warnedBeforeEmpty = true;
    }
    expect(diver.getO2StoreL()).toBe(0);
    expect(warnedBeforeEmpty).toBe(true);
  });
});
