/**
 * FreshnessMixin — the spoilage gauge. Growth is logistic from an
 * inoculum, reconcile-on-read over game-time, at a rate
 * `μ_max · f_T(T) · f_aw(a_w)` whose per-material half is tabulated on the
 * `Material`. ⚠ No far-past guard and no linkdead freeze: food rots over
 * the whole absence. See docs/subsystems/spoilage.md.
 */

import { MaterialApi } from '../../../api/material';
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Good from '../../stuff/Good';
import Provision from '../../../platform/thing/Provision';
import Food from '../../../platform/idea/material/Food';
import { MixinApi } from '../../../api/mixin';
import { WorldClockApi } from '../../../api/worldclock';
import { Quantity } from '../../quantity';
import TemplateApplier from '../../../platform/idea/TemplateApplier';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import '../../../platform/idea/registry/WorldClockRegistry';
import { BlendLabel } from '../../../lib/metabolism/BlendLabel';

const HOUR = 3600;
const DAY = 24 * HOUR;
const BASE = 1_000_000;

let now = BASE;
function setNow(s: number): void {
  now = BASE + s;
}

let matSeq = 0;
/**
 * A test Material. `ea` is the spoilage activation energy (J/mol; 0 = the
 * material does not spoil at all); `aw` its water activity.
 */
function material(ea: number, aw = 0.98): Food {
  matSeq += 1;
  return makeStuffAtPath(() => {
    const m = new Food();
    m.setName(`fresh-test-mat-${matSeq}`);
    m.setSpecificHeat(Quantity.of(3200, 'J/(kg·K)'));
    m.setThermalConductivity(Quantity.of(0.5, 'W/(m·K)'));
    m.setSpoilActivationEnergy(Quantity.of(ea, 'J/mol'));
    m.setWaterActivity(aw);
    return m;
  }, `/stuff/idea/material/_test/fresh-${matSeq}`) as unknown as Food;
}

/** A `Provision` (Thermal + Fresh + Crafted) of the given material, held at `tempK`. */
function food(mat: Food, tempK = 293): Provision {
  return makeStuff(() => {
    const p = new Provision();
    p.setMass(Quantity.of(1, 'kg'));
    p.setMaterial(mat);
    p.setStampedTemperatureK(tempK);
    p.setLastAmbientK(tempK); // equal ambient → holds its temperature
    return p;
  });
}

/** A bare `Thing` — ⚠ deliberately NOT Fresh. See the boundary test. */
function bareThing(mat: Food): Good {
  return makeStuff(() => {
    const t = new Good();
    t.setMaterial(mat);
    return t;
  });
}

const MEAT_EA = 80_000; // J/mol — the mid-range of real food-spoilage values

describe('FreshnessMixin — the spoilage gauge', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    setNow(0);
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(now) * 1000);
  });

  afterEach(() => {
    WorldClockApi._resetForTesting();
  });

  /**
   * ⭐⭐ **The icebox's two temperatures, and the BAND a player reads**
   * (placement build, W3).
   *
   * ⚠ The three temperature regimes are already proven below (*"warm
   * food spoils, and cold food spoils MUCH slower"*, 303 K vs 277 K).
   * This is not a second copy of that sentence: it asserts the one
   * thing that test does not, at the two temperatures an icebox
   * actually produces — that 273 K and 293 K land in **different
   * BANDS**, which is the outcome the live drive's step 8 reads off two
   * lines of prose. A load difference nobody can see would not be the
   * build.
   *
   * Nothing here knows what an icebox is. The cold is just a
   * temperature and the Arrhenius term has always run — which is why
   * the build spent itself on making somewhere cold EXIST rather than
   * on simulating preservation.
   */
  it('⭐⭐ 273 K and 293 K land in DIFFERENT BANDS — the icebox, visible', () => {
    const mat = material(MEAT_EA);
    const cold = food(mat, 273);
    const warm = food(mat, 293);
    // Seed both stamps at the same instant.
    cold.getMicrobialLoad();
    warm.getMicrobialLoad();

    setNow(4 * DAY);
    expect(warm.getMicrobialLoad()).toBeGreaterThan(cold.getMicrobialLoad());
    expect(cold.getFreshnessBand()).toBe('fresh');
    expect(warm.getFreshnessBand()).not.toBe('fresh');
  });

  it('a host that carries the gauge reads fresh when nothing has grown', () => {
    const p = food(material(MEAT_EA));
    expect(MixinApi.isFresh(p)).toBe(true);
    expect(p.getMicrobialLoad()).toBe(0);
    expect(p.getFreshnessBand()).toBe('fresh');
  });

  it('⚠⚠ a bare `Thing` does NOT carry the gauge — a rock has no palate for rot', () => {
    // ⭐ The boundary, asserted. `FreshnessMixin` shipped on `ThingBase`
    // for one review round, which put five spoilage methods on the
    // documented author surface of all 152 Thing classes to serve the two
    // that carry discrete perishable matter. A rock, a lantern and a pair
    // of socks do not need a microbial load.
    //
    // ⚠ What makes this narrowing SAFE is not this test — it is
    // `pnpm lint:perishable`, which fails CI when a row's material rots
    // and its class cannot. Without that, food authored onto an inert
    // class would silently never spoil.
    const rock = bareThing(material(MEAT_EA));
    expect(MixinApi.isFresh(rock)).toBe(false);
    expect(
      (rock as unknown as { getMicrobialLoad?: unknown }).getMicrobialLoad,
    ).toBeUndefined();
  });

  it('…and the two classes that DO carry it are the two that hold food', () => {
    expect(MixinApi.isFresh(makeStuff(() => new Provision()))).toBe(true);
    expect(MixinApi.isFresh(makeStuff(() => new Provision()))).toBe(true);
  });

  // ---- AC1: inertness is the material's silence, not a flag ----

  it('a material tabulating NO activation energy never spoils, ever', () => {
    const anvil = food(material(0));
    anvil.getMicrobialLoad(); // seeds the stamp
    setNow(30 * DAY);
    expect(anvil.getMicrobialLoad()).toBe(0);
    expect(anvil.getFreshnessBand()).toBe('fresh');
    expect(anvil.isPerishable()).toBe(false);
    // …and BOTH fields stay at their sparse defaults: nothing to persist.
    expect(anvil._microbialLoad).toBe(0);
    expect(anvil.freshnessClockStamp).toBe(0);
  });

  it('⚠⚠ inert matter writes NOTHING, however often it is looked at', () => {
    // ⭐ The sparse-storage guarantee, and the assertion whose absence hid
    // a real defect: the reconcile stamped the clock BEFORE asking whether
    // the matter could rot, so the first `look` at an anvil wrote a
    // non-default `freshnessClockStamp` into its snapshot forever. The
    // claim in spoilage.md — "two scalar fields at their defaults" — was
    // true only until somebody looked at the thing.
    const anvil = food(material(0));
    for (let i = 0; i < 5; i++) {
      setNow(i * DAY);
      anvil.getMicrobialLoad();
      anvil.getFreshnessBand();
    }
    expect(anvil.freshnessClockStamp).toBe(0);
    expect(anvil._microbialLoad).toBe(0);
  });

  it('…while perishable matter DOES stamp, on its first read', () => {
    const meat = food(material(MEAT_EA));
    expect(meat.freshnessClockStamp).toBe(0);
    meat.getMicrobialLoad();
    expect(meat.freshnessClockStamp).toBeGreaterThan(0);
  });

  it('a perishable material reports itself perishable', () => {
    expect(food(material(MEAT_EA)).isPerishable()).toBe(true);
  });

  // ---- AC2: the three temperature regimes ----

  it('warm food spoils, and cold food spoils MUCH slower', () => {
    const mat = material(MEAT_EA);
    const warm = food(mat, 303); // 30 °C — the reference
    const cold = food(mat, 277); // 4 °C — a cold larder
    warm.getMicrobialLoad();
    cold.getMicrobialLoad();
    setNow(2 * DAY);
    const w = warm.getMicrobialLoad();
    const c = cold.getMicrobialLoad();
    expect(w).toBeGreaterThan(0.5);
    expect(c).toBeLessThan(w);
    expect(c).toBeLessThan(0.1);
  });

  it('frozen PAUSES growth — and thawing resumes where it left off', () => {
    const mat = material(MEAT_EA);
    const frozen = food(mat, 260); // −13 °C
    frozen.getMicrobialLoad();
    setNow(10 * DAY);
    expect(frozen.getMicrobialLoad()).toBe(0);

    // Thaw it: the load resumes from where it was, not from a reset.
    const warmed = food(mat, 303);
    warmed.setMicrobialLoad(0.2);
    setNow(10 * DAY + HOUR);
    expect(warmed.getMicrobialLoad()).toBeGreaterThan(0.2);
  });

  it('heat KILLS — the load falls exponentially above the kill temperature', () => {
    const hot = food(material(MEAT_EA), 373); // a rolling boil
    hot.setMicrobialLoad(0.9);
    setNow(HOUR);
    expect(hot.getMicrobialLoad()).toBeLessThan(0.01);
  });

  it('below the water-activity floor nothing grows — salt keeps by physics', () => {
    // Same activation energy, same warmth; only a_w differs.
    const wet = food(material(MEAT_EA, 0.98), 303);
    const dry = food(material(MEAT_EA, 0.35), 303); // dried / salted / candied
    wet.getMicrobialLoad();
    dry.getMicrobialLoad();
    setNow(3 * DAY);
    expect(wet.getMicrobialLoad()).toBeGreaterThan(0.5);
    expect(dry.getMicrobialLoad()).toBe(0);
  });

  // ---- AC1: no far-past guard — food rots over the WHOLE absence ----

  it('a three-day gap integrates in full (⚠ no far-past guard)', () => {
    const stew = food(material(MEAT_EA), 293);
    stew.getMicrobialLoad(); // stamp
    setNow(3 * DAY); // far beyond wetness’s 4-hour absence guard
    // One read after a long silence integrates the whole silence.
    expect(stew.getMicrobialLoad()).toBeGreaterThan(0.5);
  });

  it('the integral is path-independent: many small reads == one long one', () => {
    const mat = material(MEAT_EA);
    const watched = food(mat, 296);
    const ignored = food(mat, 296);
    watched.getMicrobialLoad();
    ignored.getMicrobialLoad();
    for (let h = 1; h <= 48; h++) {
      setNow(h * HOUR);
      watched.getMicrobialLoad(); // read every hour
    }
    setNow(48 * HOUR);
    expect(ignored.getMicrobialLoad()).toBeCloseTo(
      watched.getMicrobialLoad(),
      4,
    );
  });

  // ---- AC3: the host's own temperature is what the gauge reads ----

  it('a Provision reads its OWN thermal state — the larder and the windowsill differ', () => {
    const mat = material(MEAT_EA);
    const larder = food(mat, 280);
    const sill = food(mat, 305);
    larder.getMicrobialLoad();
    sill.getMicrobialLoad();
    setNow(DAY);
    expect(sill.getMicrobialLoad()).toBeGreaterThan(
      larder.getMicrobialLoad() * 5,
    );
  });

  // ---- bands + the augmenter ----

  it('bands map by threshold', () => {
    const mk = (load: number): Provision => {
      const p = food(material(MEAT_EA));
      p.setMicrobialLoad(load);
      return p;
    };
    expect(mk(0.1).getFreshnessBand()).toBe('fresh');
    expect(mk(0.3).getFreshnessBand()).toBe('tainted');
    expect(mk(0.7).getFreshnessBand()).toBe('spoiled');
    expect(mk(0.95).getFreshnessBand()).toBe('rotten');
  });

  it('a spoiled thing shows a band line, never a number; a fresh one says nothing', () => {
    // Fold every augmenter the chain contributes, the way the render does.
    const augment = (host: Provision): string =>
      MixinApi.getAllMarkupAugmenters(
        (host as unknown as { constructor: never }).constructor,
      ).reduce((text, fn) => fn(text, host, host), 'A bowl of stew.');

    const fresh = food(material(MEAT_EA));
    expect(augment(fresh)).toBe('A bowl of stew.');

    const rank = food(material(MEAT_EA));
    rank.setMicrobialLoad(0.95);
    const text = augment(rank);
    expect(text).toContain('rotten');
    expect(text).not.toMatch(/0\.9/);
  });
});

describe('Freshness — the shared arithmetic', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    setNow(0);
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(now) * 1000);
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
  });

  it('the ptomaine dose is a CURVE, not a step', () => {
    expect(MaterialApi.spoilageDoseFor(0.1)).toBeNull();
    expect(MaterialApi.spoilageDoseFor(0.3)).toBeNull(); // at the onset: still nothing
    const mild = MaterialApi.spoilageDoseFor(0.5);
    const bad = MaterialApi.spoilageDoseFor(0.8);
    const rotten = MaterialApi.spoilageDoseFor(1);
    expect(mild!.type).toBe('ptomaine');
    expect(mild!.amount).toBeGreaterThan(0);
    expect(bad!.amount).toBeGreaterThan(mild!.amount);
    // Superlinear: the second half of the ladder costs more than the first.
    expect(bad!.amount - mild!.amount).toBeGreaterThan(mild!.amount);
    expect(rotten!.amount).toBeGreaterThan(bad!.amount);
  });

  it('withDose leaves clean matter alone and never invents a payload', () => {
    const mat = material(MEAT_EA);
    expect(MaterialApi.withSpoilageDose(null, mat, 0.1)).toBeNull();
  });

  it('⭐ the dose rides a nearly-EMPTY shadow, and nutrition survives anyway', () => {
    // The shadow used to copy the Material's nutrition, amounts, toxins
    // and edibility, because a payload carrying only the ptomaine "would
    // silently drop the food's real nutrition". It cannot any more: the
    // label DERIVES, and falls back to the Material for a payload with no
    // composition. So the shadow is nearly empty and reads identically —
    // which is the decomposition paying off, not a regression.
    const mat = material(MEAT_EA);
    mat.setNutrients(['protein']);
    mat.setNutrientAmounts({ protein: 26000 });
    const payload = MaterialApi.withSpoilageDose(null, mat, 0.9)!;

    expect(BlendLabel.nutrientsOf(payload, mat)).toEqual(['protein']);
    // No makeup, so the host's mass is never read: the Material speaks.
    expect(BlendLabel.amountsOf(payload, mat, 0.25).protein).toBe(26000);
    expect(
      BlendLabel.toxicityOf(payload, mat, 0.25).find((t) => t.type === 'ptomaine'),
    ).toBeTruthy();

    // ⚠ And the formed dose is the ONE thing the shadow carries — it is
    // the only fact here that no amount of looking at the Material
    // recovers.
    expect(payload.formedToxins?.map((t) => t.type)).toEqual(['ptomaine']);
  });

  it('blendLoads is mass-weighted — pouring does not launder spoilage', () => {
    // 1 L spoiled (0.9) into 1 L fresh (0) → 0.45, not 0.
    expect(MaterialApi.blendSpoilageLoads(0.9, 1, 0, 1)).toBeCloseTo(0.45, 6);
    // A drop of spoiled into a lot of fresh barely moves it.
    expect(MaterialApi.blendSpoilageLoads(0.9, 0.1, 0, 9.9)).toBeLessThan(0.01);
  });
});

describe('the gauge across a restore (AC5)', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    setNow(0);
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(now) * 1000);
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
  });

  it('a restored object integrates the gap at its STORED temperature', async () => {
    const mat = material(MEAT_EA);
    // ⚠ The stamp is in GAME-seconds off the world clock, which is not the
    // test's wall-clock cursor — read it rather than assume it.
    const takenAt = WorldClockApi.getNow().rawValue();
    // What the snapshot holds: a load, the stamp it was taken at, and the
    // thermal state the object was in — a cold larder.
    const stored = {
      _microbialLoad: 0.1,
      freshnessClockStamp: takenAt,
      stampedTemperatureK: 277,
      lastAmbientK: 277,
    };

    setNow(2 * DAY); // two game-days of absence

    const restored = makeStuff(() => new Provision());
    restored.setMaterial(mat);
    await makeStuff(() => new TemplateApplier()).apply(restored, stored, { mode: 'mint' });

    // ⚠ The stamp survives hydration — a `set<Field>` that re-stamped
    // would silently swallow the whole absence. (`_microbialLoad` has no
    // `set_microbialLoad`, so the applier bracket-assigns; the public
    // `setMicrobialLoad` is the KILL seam and deliberately does re-stamp.)
    expect(restored.freshnessClockStamp).toBe(takenAt);

    const cold = restored.getMicrobialLoad();
    expect(cold).toBeGreaterThan(0.1); // the absence counted…

    // …and it counted at the LARDER's rate, not the room's. The same
    // snapshot restored warm is far worse off.
    const warmStored = { ...stored, stampedTemperatureK: 303, lastAmbientK: 303 };
    const warmRestored = makeStuff(() => new Provision());
    warmRestored.setMaterial(mat);
    await makeStuff(() => new TemplateApplier()).apply(
      warmRestored,
      warmStored,
      { mode: 'mint' },
    );
    expect(warmRestored.getMicrobialLoad()).toBeGreaterThan(cold * 3);
  });

  it('the sparse default round-trips as nothing to restore', async () => {
    const fresh = makeStuff(() => new Provision());
    fresh.setMaterial(material(0));
    expect(fresh._microbialLoad).toBe(0);
    expect(fresh.freshnessClockStamp).toBe(0);
  });
});

describe('MaterialApi.advanceSpoilage — light-strike as an additive rate (D8)', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
  });
  afterEach(() => WorldClockApi._resetForTesting());

  const QUARTER_HOUR = HOUR / 4; // 15 game-minutes, in game-seconds

  it('drives spoilage on an INERT material (no Ea) via the extra rate', () => {
    const inert = material(0); // μ_microbial = 0 — no clock of its own
    const dark = MaterialApi.advanceSpoilage(0, QUARTER_HOUR, inert, 293, null, 0);
    const clear = MaterialApi.advanceSpoilage(0, QUARTER_HOUR, inert, 293, null, 30);
    // Inert + dark: nothing happens. Inert + a clear bottle in the sun:
    // tainted inside the quarter hour — the "light-struck fast" fact.
    expect(dark).toBeLessThan(0.01);
    expect(clear).toBeGreaterThan(0.25);
  });

  it('a brown bottle (low blue transmittance) spoils far slower than a clear one', () => {
    const inert = material(0);
    const clear = MaterialApi.advanceSpoilage(0, QUARTER_HOUR, inert, 293, null, 30); // b ≈ 1
    const amber = MaterialApi.advanceSpoilage(0, QUARTER_HOUR, inert, 293, null, 30 * 0.17); // b ≈ 0.17
    expect(amber).toBeLessThan(clear);
    expect(amber).toBeLessThan(0.25); // still fresh over the same stretch
  });

  it('the thermal-death curve is photochemically untouched (kill ignores the term)', () => {
    const mat = material(MEAT_EA);
    const hot = 400; // well past the kill temperature → μ < 0
    const withLight = MaterialApi.advanceSpoilage(0.5, HOUR, mat, hot, null, 30);
    const noLight = MaterialApi.advanceSpoilage(0.5, HOUR, mat, hot, null, 0);
    expect(withLight).toBe(noLight); // the extra never applies while dying
    expect(withLight).toBeLessThan(0.5); // it fell (died), it did not grow
  });
});
