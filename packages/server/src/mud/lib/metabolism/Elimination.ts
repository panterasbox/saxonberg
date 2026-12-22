/**
 * EliminationMixin — ⭐⭐ **what a digesting body puts out** (sanitation N1).
 *
 * Metabolism had no output: water and food went in, reserves rose and fell,
 * and nothing left but by `vomit`. This is the other end. A body whose kind
 * produces waste (`WasteMixin` on its species, D4) keeps two stocks in
 * physical units — the **bladder** in litres and the **bowel** in kg — and
 * fills them on metabolism's own slice, so every freeze metabolism already
 * honours (linkdead, out of the story, the night's slices, a world held
 * still) is honoured here for free. There is no second clock.
 *
 * ⭐ **Stocks, not reserves** (D1). A reserve would appear in every reserve
 * reader and inherit the floor-effect cascades; a bladder is not a pool the
 * body draws on. What it holds scales with the body's mass: 0.5 L and
 * 0.4 kg at 70 kg (`body.relief.bladderL` · `body.relief.bowelKg`).
 *
 * ⭐ **The fill** (D2), per slice, in the overrides below:
 * - the kidney's share of the basal water drain (`basalDrain`), falling
 *   under the 30 % thirst line and halved asleep;
 * - the water absorbed that a full hydration reserve could not hold — drink
 *   more and you go more (`absorbDigestion`, measured around the shipped one);
 * - a diuretic's draw: alcohol grams and caffeine points absorbed, each × a
 *   dial, taken OUT of hydration — alcohol and coffee make you go sooner.
 * Sweat lowers hydration elsewhere, so a sweating body spills less.
 *
 * ⭐ **Fiber is derived** (D3): what a food's row does not account for as
 * water, carb, sugar, fat or protein is the residue that waits in the gut
 * (`gutTransitKg`) and moves to the bowel as the stomach empties.
 *
 * ⭐ **The urge** is a band over the fuller of the two (D5): `could` 40 %,
 * `need` 70 %, `now` 90 %; a cramping gut (`bowelWaterL`) reads `now`. The
 * body tells it in words (`ExertingMixin`'s ladder) and the mind feels it
 * (`EquanimityMixin`'s `relief` feed). A body that holds it accrues
 * `urgentDwellS` while awake at `now` — the long hold toward the limit.
 *
 * Composed by `Creature`, directly outer of `MetabolicMixin` (it overrides
 * that layer's slice, intake and vomit, each chaining `super`). ⚠ Metabolism's
 * reconcile brings the heat budget current FIRST, inside its reentry guard
 * (#317, D32); nothing here re-solves the regulation or reconciles — the
 * reads below are of stored state only.
 */

import type { FieldMeta, NestingConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { Reserved } from '../reserve/Reserved';
import type { Vitals } from '../vitals/Vitals';
import type { Organism } from '../species/Organism';
import type { Tangible } from '../material/Tangible';
import type Material from '../material/Material';
import type { BulkPayload } from '../bulk/Bulkable';
import { METABOLIC_DEFAULTS, type MetabolicMixin } from './Metabolic';
import { Quantity } from '../quantity';
import { MixinApi } from '../../api/mixin';
import { MaterialApi } from '../../api/material';
import { AppApi } from '../../api/app';
import { AppSettingKeys } from '../config/AppSettings';

/** The urge's bands, emptiest first — a closed, ordinal vocabulary (D5). */
export const URGE_BANDS = ['none', 'could', 'need', 'now'] as const;
export type UrgeBand = (typeof URGE_BANDS)[number];

/** The nutrient tags a food's row accounts its digested mass by (D3). */
const DIGESTED_TAGS = ['water', 'carb', 'sugar', 'fat', 'protein'] as const;

/** A row's `nutrientAmounts` unit: mg, read per kg of the material (D33). */
const MG_PER_KG = 1_000_000;

/** The reference body the capacities are quoted for (metabolism's own). */
const REFERENCE_MASS_KG = 70;

/** Numeric AppSetting read, falling back to the seeded literal (the `Metabolic.ts` shape). */
function dial(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    if (raw === '' || raw == null) return fallback;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    // @quiet no settings bag stands (a unit world): the seeded literal is the dial
    return fallback;
  }
}

/** The one switch (D4): `on` unless a game set it `off`. */
function reliefOn(): boolean {
  try {
    return AppApi.setting(AppSettingKeys.bodyReliefMode) !== 'off';
  } catch {
    // @quiet no settings bag stands (a unit world): the shipped default is on
    return true;
  }
}

function assertFiniteNonNeg(value: number, what: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${what}: expected a finite number >= 0, got ${String(value)}`);
  }
}

/** The metabolism layer as a class — its protected slice, intake and stomach. */
type MetabolicBody = InstanceType<ReturnType<typeof MetabolicMixin>>;

/** What elimination composes over: a digesting body. */
export type EliminationHost = Stuff & Reserved & Vitals & Organism & Tangible & MetabolicBody;

/** The public surface (sanitation N1). */
export interface Elimination {
  /** Does this body make waste now — its kind's capability, living, the switch on? */
  producesWaste(): boolean;
  /** The urge, from stored state (never reconciles): `none` · `could` · `need` · `now`. */
  urgeBand(): UrgeBand;
  /** ⭐ Gone unseen: the stocks to zero, nothing deposited anywhere — an
   * off-stage return, a role's fresh body, a staged feed. */
  emptyUnseen(): void;
  /** What the bladder holds, litres. */
  getBladderL(): number;
  /** What the bowel holds, kg. */
  getBowelKg(): number;
  /** The water a gut infection drains by the bowel, litres. */
  getBowelWaterL(): number;
  /** The residue still in the gut, on its way to the bowel, kg. */
  getGutTransitKg(): number;
  /** Game seconds held, awake, at `now`. */
  getUrgentDwellS(): number;
  setBladderL(value: number): void;
  setBowelKg(value: number): void;
  setBowelWaterL(value: number): void;
  setGutTransitKg(value: number): void;
  setUrgentDwellS(value: number): void;
}

export function EliminationMixin<TBase extends NestingConstructor<EliminationHost>>(Base: TBase) {
  return class EliminationMixin extends Base implements Elimination {
    static _mixinName = 'EliminationMixin';

    /** The body's own snapshot carries them (`holder_snapshots`); a body that
     * makes no waste reads zero in every one. */
    static fieldMeta: FieldMeta = {
      bladderL: { persistent: true, runtimeState: true },
      bowelKg: { persistent: true, runtimeState: true },
      bowelWaterL: { persistent: true, runtimeState: true },
      gutTransitKg: { persistent: true, runtimeState: true },
      urgentDwellS: { persistent: true, runtimeState: true },
    };

    public bladderL = 0;
    public bowelKg = 0;
    public bowelWaterL = 0;
    public gutTransitKg = 0;
    public urgentDwellS = 0;

    // ---------- restore doors (invariants on the setter) ----------

    public setBladderL(value: number): void {
      assertFiniteNonNeg(value, 'EliminationMixin.setBladderL');
      this.bladderL = value;
    }
    public setBowelKg(value: number): void {
      assertFiniteNonNeg(value, 'EliminationMixin.setBowelKg');
      this.bowelKg = value;
    }
    public setBowelWaterL(value: number): void {
      assertFiniteNonNeg(value, 'EliminationMixin.setBowelWaterL');
      this.bowelWaterL = value;
    }
    public setGutTransitKg(value: number): void {
      assertFiniteNonNeg(value, 'EliminationMixin.setGutTransitKg');
      this.gutTransitKg = value;
    }
    public setUrgentDwellS(value: number): void {
      assertFiniteNonNeg(value, 'EliminationMixin.setUrgentDwellS');
      this.urgentDwellS = value;
    }

    public getBladderL(): number { return this.bladderL; }
    public getBowelKg(): number { return this.bowelKg; }
    public getBowelWaterL(): number { return this.bowelWaterL; }
    public getGutTransitKg(): number { return this.gutTransitKg; }
    public getUrgentDwellS(): number { return this.urgentDwellS; }

    // ---------- who, and how full ----------

    public producesWaste(): boolean {
      const self = this as unknown as EliminationHost;
      if (!self.isLivingBody()) return false;
      // ⭐ A kind declares it by composing `Waste` (D4); a body citing no
      // species has declared nothing, and makes nothing.
      if (!MixinApi.hasWaste(self.getSpecies())) return false;
      return reliefOn();
    }

    /**
     * @hook Does this body HOLD it until it chooses to go (and so meet the
     * limit if it never does)? `false` — an animal goes where it stands when
     * it is due. `Character` answers `true`; `KeptAnimal` its `housetrained`.
     */
    protected holdsIt(): boolean {
      return false;
    }

    /** The mass factor every capacity scales by (D1). */
    private massFactor(): number {
      const kg = (this as unknown as EliminationHost).getMass().rawValue();
      return kg > 0 ? kg / REFERENCE_MASS_KG : 1;
    }

    private bladderCapL(): number {
      return dial(AppSettingKeys.bodyReliefBladderL, 0.5) * this.massFactor();
    }

    private bowelCapKg(): number {
      return dial(AppSettingKeys.bodyReliefBowelKg, 0.4) * this.massFactor();
    }

    public urgeBand(): UrgeBand {
      // ⭐ A cramping gut is `now` whatever the fill (D8's water by the bowel).
      if (this.bowelWaterL > 1e-9) return 'now';
      const bladder = this.bladderL / this.bladderCapL();
      const bowel = this.bowelKg / this.bowelCapKg();
      const pct = Math.max(bladder, bowel) * 100;
      if (pct >= dial(AppSettingKeys.bodyReliefNowPct, 90)) return 'now';
      if (pct >= dial(AppSettingKeys.bodyReliefNeedPct, 70)) return 'need';
      if (pct >= dial(AppSettingKeys.bodyReliefCouldPct, 40)) return 'could';
      return 'none';
    }

    public emptyUnseen(): void {
      this.bladderL = 0;
      this.bowelKg = 0;
      this.bowelWaterL = 0;
      this.urgentDwellS = 0;
    }

    // ---------- the fill, on metabolism's slice ----------

    /** Litres into the bladder, held to what it holds. */
    private fillBladder(litres: number): void {
      if (!(litres > 0)) return;
      this.bladderL = Math.min(this.bladderCapL(), this.bladderL + litres);
    }

    /** Hydration's level, % of capacity, off storage (no reconcile). */
    private hydrationPct(): number {
      const r = (this as unknown as Reserved).reserves['hydration'];
      return r && r.capacityValue > 0 ? (r.currentValue / r.capacityValue) * 100 : 0;
    }

    /** Hydration's points as stored (the unit `routeIntake` yields in). */
    private hydrationPoints(): number {
      return (this as unknown as Reserved).reserves['hydration']?.currentValue ?? 0;
    }

    /** Litres per hydration point — the water route's own yield. */
    private litresPerPoint(): number {
      const yieldPerLitre = this.routeTag('water')?.yieldPerLitre ?? 0;
      return yieldPerLitre > 0 ? 1 / yieldPerLitre : 0;
    }

    /**
     * The slice, then the hold (D5): a body that holds it accrues the dwell
     * while awake at `now`, and starts again once it is under `now`. Asleep it
     * neither accrues nor restarts — so a night (the absence's slices) never
     * brings the limit nearer.
     */
    protected override integrateSlice(sliceSec: number): void {
      super.integrateSlice(sliceSec);
      if (!this.producesWaste()) return;
      if (this.urgeBand() !== 'now') {
        this.urgentDwellS = 0;
        return;
      }
      const self = this as unknown as EliminationHost;
      if (this.holdsIt() && !self.isSleeping()) this.urgentDwellS += sliceSec;
    }

    /**
     * ⭐ Around the shipped absorption (D2, D3): the water the full reserve
     * could not take spills to the bladder; the diuretics absorbed draw water
     * out of hydration into it; the share of the stomach that emptied carries
     * the same share of the gut's residue on to the bowel.
     */
    protected override absorbDigestion(stepMin: number): void {
      if (!this.producesWaste()) {
        super.absorbDigestion(stepMin);
        return;
      }
      const pools = this.digestionPools;
      const waterBefore = pools['water'] ?? 0;
      const alcoholBefore = pools['alcohol'] ?? 0;
      const caffeineBefore = pools['caffeine'] ?? 0;
      const hydBefore = this.hydrationPoints();
      const volBefore = this.solidVolume + this.liquidVolume;
      super.absorbDigestion(stepMin);
      const perPoint = this.litresPerPoint();
      // Drink more and you go more: what the reserve could not hold.
      const waterIn = Math.max(0, waterBefore - (pools['water'] ?? 0));
      const held = Math.max(0, this.hydrationPoints() - hydBefore);
      this.fillBladder(Math.max(0, waterIn - held) * perPoint);
      // Breaking the seal: a diuretic draws water out of hydration.
      const alcohol = Math.max(0, alcoholBefore - (pools['alcohol'] ?? 0));
      const caffeine = Math.max(0, caffeineBefore - (pools['caffeine'] ?? 0));
      const drawL =
        alcohol * dial(AppSettingKeys.bodyReliefAlcoholLPerGram, 0.01) +
        caffeine * dial(AppSettingKeys.bodyReliefCaffeineLPerPoint, 0.004);
      if (drawL > 0 && perPoint > 0) {
        const points = Math.min(drawL / perPoint, this.hydrationPoints());
        if (points > 0) {
          (this as unknown as EliminationHost).adjustReserve('hydration', Quantity.of(-points, '%'));
          this.fillBladder(points * perPoint);
        }
      }
      // The residue moves on as the stomach empties (D3).
      if (this.gutTransitKg > 0) {
        const volAfter = this.solidVolume + this.liquidVolume;
        const share = volBefore > 1e-9 ? Math.max(0, 1 - volAfter / volBefore) : 1;
        const room = Math.max(0, this.bowelCapKg() - this.bowelKg);
        const move = Math.min(this.gutTransitKg * share, room);
        if (move > 0) {
          this.gutTransitKg -= move;
          this.bowelKg += move;
        }
      }
    }

    /**
     * ⭐ The kidney's share of the basal water drain fills the bladder (D2):
     * it falls under the 30 % line (a dry body keeps its water) and halves
     * asleep. Measured around the shipped drain, so the cold's Q10 and the
     * body's mass are already in it.
     */
    protected override basalDrain(stepMin: number): void {
      if (!this.producesWaste()) {
        super.basalDrain(stepMin);
        return;
      }
      const before = this.hydrationPoints();
      super.basalDrain(stepMin);
      const drained = Math.max(0, before - this.hydrationPoints());
      if (drained <= 0) return;
      let share = dial(AppSettingKeys.bodyReliefKidneyShare, 0.7);
      const pct = this.hydrationPct();
      const line = METABOLIC_DEFAULTS.RECOVERY_HYDRATION_THROTTLE_PCT;
      if (pct < line) share *= Math.max(0, pct) / line;
      if ((this as unknown as EliminationHost).isSleeping()) share *= dial(AppSettingKeys.bodyReliefAsleepFactor, 0.5);
      this.fillBladder(drained * share * this.litresPerPoint());
    }

    /**
     * ⭐ Fiber is what you don't digest (D3): of what went down, the mass the
     * food's row does not account for as water, carb, sugar, fat or protein
     * waits in the gut. A row with no amounts yields none (a skip): water,
     * a drink that lists only its tags.
     */
    protected override routeIntake(
      material: Material,
      litres: number,
      payload: BulkPayload | null = null,
      hostKg?: number,
    ): void {
      super.routeIntake(material, litres, payload, hostKg);
      if (!this.producesWaste()) return;
      const kg = (litres * material.getDensity().rawValue()) / 1000;
      if (!(kg > 0)) return;
      this.gutTransitKg += kg * this.residueShareOf(material, payload);
    }

    /** The residue share of a mouthful: its parts' by mass, or its material's. */
    private residueShareOf(material: Material, payload: BulkPayload | null): number {
      const makeup = payload?.makeup ?? [];
      if (makeup.length === 0) return this.residueShare(material);
      let share = 0;
      for (const part of makeup) {
        const m = MaterialApi.materials().peek(part.materialPath);
        if (m) share += part.fraction * this.residueShare(m);
      }
      return Math.max(0, Math.min(1, share));
    }

    /**
     * One material's residue share (D3, D33): `1 − Σ digested mg / 1e6`, the
     * row's amounts read per kg — what the shipped rows author (bread 585 g,
     * milk 985 g). A row with no amounts is a skip (0).
     */
    private residueShare(material: Material): number {
      if (!MixinApi.hasEdibility(material)) return 0;
      const amounts = material.getNutrientAmounts();
      if (Object.keys(amounts).length === 0) return 0;
      let digested = 0;
      for (const tag of DIGESTED_TAGS) digested += amounts[tag] ?? 0;
      return Math.max(0, Math.min(1, 1 - digested / MG_PER_KG));
    }

    /** ⭐ Vomit clears what had not yet gone through (D3). */
    public override vomit(): void {
      super.vomit();
      this.gutTransitKg = 0;
    }
  };
}
