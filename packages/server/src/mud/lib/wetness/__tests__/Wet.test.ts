/**
 * WetMixin — the per-object wetness gauge (weather Wave 2). Accrual is
 * pushed (`wet`), drainage is reconcile-on-read over game-time,
 * presence-frozen (far-past guard), scaled by the air it is in and the
 * matter's own heat (one law with curing, B56), banded for the
 * player. See docs/subsystems/weather.md.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Good from '../../stuff/Good';
import { Vessel } from '../../stuff/Vessel';
import { Agent } from '../../stuff/Agent';
import { HasInteractiveMixin } from '../../connection/HasInteractive';
import { ContainerMixin } from '../../spatial/Container';
import { ContainableMixin } from '../../spatial/Containable';
import { ContainmentApi } from '../../../api/containment';
import Place from '../../stuff/Place';
import { Idea } from '../../stuff/Idea';
import { ThermalMixin } from '../../thermal/Thermal';
import Material from '../../material/Material';
import Fiber from '../../../platform/idea/material/Fiber';
import { MixinApi } from '../../../api/mixin';
import { WorldClockApi } from '../../../api/worldclock';
import { Quantity } from '../../quantity';
import {
  makeStuff,
  makeStuffAtPath,
} from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import '../../../platform/idea/registry/WorldClockRegistry';

class WetThing extends ContainableMixin(Good) {}
/** A person-shaped holder: the far-past guard is about a body's absence. */
class Person extends HasInteractiveMixin(ContainerMixin(Agent)) {
  protected handleMessage(): void {}
  protected handleEnvelope(): void {}
}
class WarmWetThing extends ThermalMixin(Good) {
  static _mixinName = 'WarmWetThing';
}

const HOUR = 3600;
// A realistic game-time base — production clocks never sit at exactly 0, so
// the `stamp === 0` first-touch sentinel is only a fresh-object marker.
const BASE = 1_000_000;

let now = BASE;
function setNow(s: number): void {
  now = BASE + s;
}

let matCounter = 0;
function material(): Material {
  matCounter += 1;
  return makeStuffAtPath(() => {
    const m = new Fiber();
    m.setName(`wet-test-mat-${matCounter}`);
    m.setSpecificHeat(Quantity.of(4186, 'J/(kg·K)'));
    m.setThermalConductivity(Quantity.of(0.6, 'W/(m·K)'));
    m.setWaterAbsorptionCapacity(Quantity.of(5, '%')); // neutral, so the warmth test isolates warmth
    return m;
  }, `/nature/idea/material/_test/wet-mat-${matCounter}`) as unknown as Material;
}

let absSeq = 0;
/** A WetThing made of a material with the given water absorption capacity (%). */
function capacityThing(capacityPct: number): WetThing {
  absSeq += 1;
  const mat = makeStuffAtPath(() => {
    const m = new Fiber();
    m.setName(`cap-mat-${absSeq}`);
    m.setWaterAbsorptionCapacity(Quantity.of(capacityPct, '%'));
    return m;
  }, `/nature/idea/material/_test/cap-${absSeq}`) as unknown as Material;
  const t = makeStuff(() => new WetThing());
  (t as unknown as { setMaterial(m: Material): void }).setMaterial(mat);
  return t;
}

function warmThing(tempK: number): WarmWetThing {
  return makeStuff(() => {
    const t = new WarmWetThing();
    t.setMass(Quantity.of(1, 'kg'));
    t.setMaterial(material());
    t.setStampedTemperatureK(tempK);
    t.setLastAmbientK(tempK); // equal ambient → holds temperature
    return t;
  });
}

describe('WetMixin — the wetness gauge', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    setNow(0);
    // Drive game-time directly (game-seconds == `now`).
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(now) * 1000);
  });

  afterEach(() => {
    WorldClockApi._resetForTesting();
  });

  it('a fresh object is dry and first-touch integrates nothing', () => {
    const t = makeStuff(() => new WetThing());
    expect(t.getWetness()).toBe(0);
    expect(t.getWetnessBand()).toBe('dry');
  });

  it('accrual (wet) raises saturation and the band', () => {
    const t = makeStuff(() => new WetThing());
    t.wet(0.5);
    expect(t.getWetness()).toBeCloseTo(0.5, 5);
    expect(t.getWetnessBand()).toBe('wet');
    t.wet(0.5); // clamps at 1
    expect(t.getWetness()).toBe(1);
    expect(t.getWetnessBand()).toBe('soaked');
  });

  it('dries over game-time on read', () => {
    const t = makeStuff(() => new WetThing());
    t.wet(1); // seeds the stamp at now=BASE
    setNow(HOUR); // one game-hour later
    // No material → default capacity 5% → dry rate = evap 1.25 / 5 =
    // 0.25 saturation/hr, so 1 - 0.25 == 0.75.
    expect(t.getWetness()).toBeCloseTo(0.75, 5);
    setNow(2 * HOUR);
    expect(t.getWetness()).toBeCloseTo(0.5, 5);
  });

  it('never dries below zero', () => {
    const t = makeStuff(() => new WetThing());
    t.wet(0.1); // stamp at 0
    setNow(4 * HOUR); // in-range gap; 0.25*4 = 1.0 of drying >> 0.1
    expect(t.getWetness()).toBe(0);
  });

  it('presence-freeze: on a BODY, a far-past gap integrates nothing (drops it)', () => {
    // ⭐ (cleanliness D11) The absence rule is a body's: a shirt on a
    // logged-out swimmer stays as wet as she does.
    const body = makeStuff(() => new Person());
    const t = makeStuff(() => new WetThing());
    ContainmentApi.move(t, body);
    t.wet(1); // stamp at 0
    setNow(5 * HOUR); // gap > 4h far-past guard
    expect(t.getWetness()).toBe(1); // no drying across an absence
  });

  it('⭐ a thing NOBODY holds dries across the whole gap — a shirt left out overnight', () => {
    const t = makeStuff(() => new WetThing());
    t.wet(1); // stamp at 0
    setNow(8 * HOUR);
    expect(t.getWetness()).toBeLessThan(1);
  });

  it('warmth dries faster than cold', () => {
    // The matter's own heat is the Evaporation heat term (B56): at the
    // 20 °C reference it dries at the material rate, and doubles per 10 K.
    const warm = warmThing(330);
    const cool = warmThing(293);
    warm.wet(1);
    cool.wet(1);
    setNow(HOUR);
    const w = warm.getWetness();
    const c = cool.getWetness();
    expect(c).toBeCloseTo(0.75, 2); // neutral warmth
    expect(w).toBeLessThan(c); // warmth accelerated the drain
  });

  it('⭐⭐ ONE law: saturated air dries nothing; dry air dries fast; the forecast is the rate (B56)', () => {
    const room = (rh: number) => {
      const r = makeStuff(() => new Place());
      r.setHumidity(Quantity.of(rh, '%'));
      return r;
    };
    const humid = room(100);
    const dry = room(20);
    const a = makeStuff(() => new WetThing());
    const b = makeStuff(() => new WetThing());
    ContainmentApi.move(a, humid);
    ContainmentApi.move(b, dry);
    a.wet(1);
    b.wet(1);
    // The forecast: never in saturated air; hours in dry air — and it is
    // the closed form of the same rate the reconcile integrates.
    expect(a.dryingHours()).toBeNull();
    const hours = b.dryingHours()!;
    expect(hours).toBeGreaterThan(0);
    setNow(HOUR);
    expect(a.getWetness()).toBe(1);
    expect(b.getWetness()).toBeLessThan(1);
    setNow(Math.min(Math.ceil(hours * HOUR) + 1, 4 * HOUR - 1));
    if (hours < 3.9) expect(b.getWetnessBand()).toBe('dry');
  });

  it('shut in something that is not air (a chest), nothing dries', () => {
    const chest = makeStuff(() => new Vessel());
    const t = makeStuff(() => new WetThing());
    ContainmentApi.move(t, chest);
    t.wet(1);
    expect(t.dryingHours()).toBeNull();
  });

  it('a wet object shows a band line in its long description (not a number)', () => {
    const t = makeStuff(() => new WetThing());
    // ⚠ Fold EVERY augmenter the chain contributes, the way the render does
    // (`MixinApi.getAllMarkupAugmenters`). Indexing position 0 used to work
    // and stopped the moment a second attribute mixin joined `Thing` — the
    // aggregate has no stable order to index into.
    const augment = (host: WetThing): string =>
      MixinApi.getAllMarkupAugmenters(
        (host as unknown as { constructor: never }).constructor,
      ).reduce((text, fn) => fn(text, host, host), 'A plain cloak.');

    // Dry: no wetness line appended.
    expect(augment(t)).toBe('A plain cloak.');

    // Soaked: a band phrase, never the raw saturation number.
    t.wet(0.9);
    const wetText = augment(t);
    expect(wetText).toContain('soaked');
    expect(wetText).not.toMatch(/0\.9|0\.[0-9]/); // no raw number
  });

  it('a high-capacity material dries slower than a low one (real absorption %)', () => {
    const wool = capacityThing(33); // wool ≈ 33% water by dry mass — holds it
    const steel = capacityThing(0.5); // metal ≈ surface film — sheds
    wool.wet(1);
    steel.wet(1);
    setNow(2 * HOUR);
    // Same evaporation rate, but the wool holds far more water, so its
    // saturation decays far slower (ds/dt = evap / capacity).
    expect(wool.getWetness()).toBeGreaterThan(steel.getWetness());
    // The metal has dried out; the wool has barely.
    expect(steel.getWetness()).toBeLessThan(0.4);
    expect(wool.getWetness()).toBeGreaterThan(0.6);
  });

  it('bands map by threshold', () => {
    const mk = (s: number): WetThing => {
      const t = makeStuff(() => new WetThing());
      t.wet(s);
      return t;
    };
    expect(mk(0.05).getWetnessBand()).toBe('dry');
    expect(mk(0.2).getWetnessBand()).toBe('damp');
    expect(mk(0.5).getWetnessBand()).toBe('wet');
    expect(mk(0.9).getWetnessBand()).toBe('soaked');
  });
});

describe('WetMixin — the host set is the matter seam', () => {
  afterEach(() => WorldClockApi._resetForTesting());

  it('matter (Thing / Vessel / Agent) is wettable; space + Ideas are not', () => {
    // "Can get wet" ⟺ "is matter" (Tangible). A Place is *space*, not
    // matter, so it is neither Tangible nor Wet; a pure Idea is neither.
    expect(MixinApi.isWet(makeStuff(() => new Good()))).toBe(true);
    expect(MixinApi.isWet(makeStuff(() => new Vessel()))).toBe(true);
    expect(MixinApi.isWet(makeStuff(() => new Agent()))).toBe(true);
    expect(MixinApi.isWet(makeStuff(() => new Place()))).toBe(false);
    expect(MixinApi.isWet(makeStuff(() => new Idea()))).toBe(false);
  });
});
