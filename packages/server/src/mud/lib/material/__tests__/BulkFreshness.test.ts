/**
 * The spoilage gauge on a bulk slot — the blend half of `FreshnessMixin`,
 * and ⚠ the SPOILAGE subsystem's one impure seam: `lib/bulk` stores the
 * `freshness` field and knows nothing about it, exactly as it stores
 * `nutrients` without knowing metabolism. Hence this suite living beside
 * `Freshness.ts` rather than beside `Bulkable.ts`.
 * The load rides the MATTER (`BulkPayload.freshness`), so it travels with
 * a pour, blends by volume on every transfer, and folds a ptomaine dose in
 * at the ingest read. ⭐ The blend rule is what closes the pour-to-reset
 * exploit: decanting a spoiled pot into a clean bowl must not launder it.
 */

import { MaterialApi } from '../../../api/material';
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { StuffApi } from '../../../api/stuff';
import { BulkableApi } from '../../../api/bulk';
import Good from '../../stuff/Good';
import { BulkableMixin } from '../../bulk/Bulkable';
import { ThermalMixin } from '../../thermal/Thermal';
import Material from '../../material/Material';
import Food from '../../../platform/idea/material/Food';
import { Freshness } from '../Freshness';
import { BlendLabel } from '../../metabolism/BlendLabel';
import type { BulkPayload } from '../../bulk/Bulkable';
import { Quantity } from '../../quantity';
import { WorldClockApi } from '../../../api/worldclock';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import '../../../platform/idea/registry/WorldClockRegistry';

class TestPot extends ThermalMixin(BulkableMixin(Good)) {
  static _mixinName = 'TestPotFreshness';
}

const HOUR = 3600;
const DAY = 24 * HOUR;
const BASE = 1_000_000;
let now = BASE;
const setNow = (s: number): void => {
  now = BASE + s;
};

const BROTH = '/stuff/idea/material/_test/freshness-broth';
const WATER = '/stuff/idea/material/_test/freshness-water';

function ensureMaterial(path: string, ea: number): Material {
  const found = StuffApi.findByTemplatePath<Material>(path);
  if (found) return found;
  return makeStuffAtPath(() => {
    const m = new Food();
    m.setName(path.endsWith('broth') ? 'broth' : 'water');
    m.setAppearance(path.endsWith('broth') ? 'a rich broth' : 'clear water');
    m.setNutrients(['protein']);
    m.setNutrientAmounts({ protein: 12000 });
    m.setSpecificHeat(Quantity.of(4186, 'J/(kg·K)'));
    m.setSpoilActivationEnergy(Quantity.of(ea, 'J/mol'));
    m.setWaterActivity(0.99);
    return m;
  }, path) as unknown as Material;
}

function pot(amountL: number, materialPath: string | null, tempK = 293): TestPot {
  const v = makeStuff(() => new TestPot());
  (v as unknown as { interiorBulk: boolean }).interiorBulk = true;
  v.setInteriorCapacity(Quantity.of(4, 'L'));
  v.setStampedTemperatureK(tempK);
  v.setLastAmbientK(tempK);
  if (materialPath && amountL > 0) {
    (v as unknown as { interiorMaterial: string }).interiorMaterial =
      materialPath;
    v.setInteriorAmount(Quantity.of(amountL, 'L'));
  }
  return v;
}

describe('the spoilage gauge on a bulk slot', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    setNow(0);
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(now) * 1000);
    ensureMaterial(BROTH, 80_000);
    ensureMaterial(WATER, 0); // tabulates nothing → inert
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
  });

  it('perishable matter grows a load on its own; inert matter never does', () => {
    const soup = BulkableApi.slotFor(pot(2, BROTH), undefined)!;
    const tap = BulkableApi.slotFor(pot(2, WATER), undefined)!;
    new Freshness(soup).load(); // seeds the gauge
    new Freshness(tap).load();
    setNow(2 * DAY);
    expect(new Freshness(soup).load()).toBeGreaterThan(0.3);
    expect(new Freshness(tap).load()).toBe(0);
    // Sparse: the inert slot never acquired a payload at all.
    expect(tap.getPayload()).toBeNull();
  });

  it('the holder is the thermal host — a cold pot keeps', () => {
    const warm = BulkableApi.slotFor(pot(2, BROTH, 303), undefined)!;
    const cold = BulkableApi.slotFor(pot(2, BROTH, 277), undefined)!;
    new Freshness(warm).load();
    new Freshness(cold).load();
    setNow(2 * DAY);
    expect(new Freshness(warm).load()).toBeGreaterThan(
      new Freshness(cold).load() * 5,
    );
  });

  it('a pour carries the load into a clean vessel — the matter is what is off', () => {
    const from = BulkableApi.slotFor(pot(2, BROTH), undefined)!;
    const to = BulkableApi.slotFor(pot(0, null), undefined)!;
    new Freshness(from).stampLoad(0.8);

    const res = BulkableApi.transfer(from, to, {
      kind: 'measure',
      liters: 1,
      mode: 'strict',
    });
    expect(res.applied).toBeCloseTo(1, 9);
    expect(new Freshness(to).load()).toBeCloseTo(0.8, 5);
    // …and the source is not laundered by having poured some out.
    expect(new Freshness(from).load()).toBeCloseTo(0.8, 5);
  });

  it('⭐ the pour-to-reset exploit is closed: loads blend by volume', () => {
    const spoiled = BulkableApi.slotFor(pot(1, BROTH), undefined)!;
    const fresh = BulkableApi.slotFor(pot(1, BROTH), undefined)!;
    new Freshness(spoiled).stampLoad(0.9);
    new Freshness(fresh).stampLoad(0);

    // 1 L of spoiled into 1 L of fresh → the average, not zero.
    BulkableApi.transfer(spoiled, fresh, {
      kind: 'measure',
      liters: 1,
      mode: 'strict',
    });
    expect(new Freshness(fresh).load()).toBeCloseTo(0.45, 4);
  });

  it('a small spoiled pour barely moves a big fresh pot (mass-weighted)', () => {
    const spoiled = BulkableApi.slotFor(pot(1, BROTH), undefined)!;
    const fresh = BulkableApi.slotFor(pot(3, BROTH), undefined)!;
    new Freshness(spoiled).stampLoad(0.9);
    new Freshness(fresh).stampLoad(0);
    BulkableApi.transfer(spoiled, fresh, {
      kind: 'measure',
      liters: 0.1,
      mode: 'strict',
    });
    expect(new Freshness(fresh).load()).toBeLessThan(0.05);
    expect(new Freshness(fresh).load()).toBeGreaterThan(0);
  });

  it('⭐ a vessel\'s matter SPEAKS its band to an eye — never fresh, never to the ear (dairy)', () => {
    const slot = BulkableApi.slotFor(pot(2, BROTH), undefined)!;
    new Freshness(slot).stampLoad(0);
    expect(new Freshness(slot).senseLine(['vision'])).toBeNull();
    new Freshness(slot).stampLoad(0.9);
    const seen = new Freshness(slot).senseLine(['vision']);
    expect(seen).toBeTruthy();
    expect(new Freshness(slot).senseLine()).toBe(seen);
    expect(new Freshness(slot).senseLine(['hearing'])).toBeNull();
    // A nose reads rot as a source, not as this sentence.
    expect(new Freshness(slot).senseLine(['smell'])).toBeNull();
    expect(new Freshness(slot).rotNote()?.aroma).toBe('/base-library/aromas/living/rot');
    // An empty vessel says nothing, whatever it once held.
    expect(new Freshness(BulkableApi.slotFor(pot(0, null), undefined)!).senseLine(['vision'])).toBeNull();
  });

  it('⭐ a formed poison poured into a clean pot is there at its share, and no more', () => {
    const bad = BulkableApi.slotFor(pot(1, BROTH), undefined)!;
    bad.setPayload({ formedToxins: [{ type: 'ptomaine', amount: 90 }] });
    const good = BulkableApi.slotFor(pot(2, BROTH), undefined)!;
    BulkableApi.transfer(bad, good, { kind: 'measure', liters: 1, mode: 'strict' });
    expect(good.getPayload()!.formedToxins).toEqual([{ type: 'ptomaine', amount: 30 }]);
  });

  it('the ingest payload carries a ptomaine dose the stored payload does not', () => {
    const slot = BulkableApi.slotFor(pot(2, BROTH), undefined)!;
    new Freshness(slot).stampLoad(0.9);
    const broth = StuffApi.findByTemplatePath<Material>(BROTH) ?? null;
    // ⭐ Read the toxins the way production does — through the derivation,
    // not off a field. A formed dose is CARRIED (nothing in the
    // composition implies it); the ingredients' own doses are DERIVED.
    const toxins = (p: BulkPayload | null): readonly { type: string; amount: number }[] =>
      // A portion's worth: this fixture's broth states no density to weigh by.
      new BlendLabel(p, broth).toxicity(0.4);

    const stored = slot.getPayload()!;
    expect(toxins(stored).some((t) => t.type === 'ptomaine')).toBe(false);

    const ingest = new Freshness(slot).ingestPayload()!;
    const dose = toxins(ingest).find((t) => t.type === 'ptomaine');
    expect(dose).toBeTruthy();
    expect(dose!.amount).toBeGreaterThan(0);
    // ⭐ The dose is DERIVED, never stored — a pot that gets chilled must
    // not keep a dose it no longer deserves.
    expect(toxins(slot.getPayload()!).some((t) => t.type === 'ptomaine')).toBe(
      false,
    );
    // The blend's real nutrition survives the fold — and this is a
    // STRONGER claim than it was: the nutrition is now derived from what
    // went in rather than copied onto the payload, so a fold that lost
    // the composition would fail here.
    expect(new BlendLabel(ingest, broth).amounts(1).protein).toBeGreaterThan(0);
  });

  it('fresh matter ingests exactly as before — no dose, no surprises', () => {
    const slot = BulkableApi.slotFor(pot(2, BROTH), undefined)!;
    setNow(HOUR);
    const broth = StuffApi.findByTemplatePath<Material>(BROTH) ?? null;
    const ingest = new Freshness(slot).ingestPayload();
    expect(
      new BlendLabel(ingest, broth).toxicity(slot.getMassKg()).some((t) => t.type === 'ptomaine'),
    ).toBe(false);
  });

  it('the item gauge and the payload gauge use identical arithmetic', () => {
    const mat = ensureMaterial(BROTH, 80_000);
    const slot = BulkableApi.slotFor(pot(2, BROTH, 300), undefined)!;
    new Freshness(slot).load(); // seed at t=0
    setNow(DAY);
    const viaSlot = new Freshness(slot).load();
    const viaStatic = MaterialApi.advanceSpoilage(0, DAY, mat, 300);
    expect(viaSlot).toBeCloseTo(viaStatic, 6);
  });
});
