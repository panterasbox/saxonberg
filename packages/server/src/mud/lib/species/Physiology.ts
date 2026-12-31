/**
 * PhysiologyMixin — *a living body that runs* (species build, plan N2).
 *
 * The kind's vital baselines and survivable bands, its blood, how it holds
 * its temperature, how often it moults, and what a living body of it smells
 * of. Composed by `Fauna` (so every animal and person). A consumer narrows
 * with `MixinApi.hasPhysiology(species)`; a species without it reads the
 * engine's defaults, which is exactly what an unauthored profile read.
 */

import type { FieldMeta, NestingConstructor } from '../mixin';
import type Species from './Species';
import { KindMeasures } from './Inheritance';
import { type OdorTag } from '../perception/Aroma';
import { PerceptionApi } from '../../api/perception';

/**
 * One vital sign's healthy baseline + survivable band, per species
 * (Vitals substrate). Values are plain numbers in the sign's
 * canonical unit (K / bpm / mmHg / % / L). Leaving the band is what
 * eventually flips the lifecycle state (a future driver consumes it).
 * Shaped to admit a later age-curve without reshaping.
 */
export interface VitalBand {
  baseline: number;
  survivableMin: number;
  survivableMax: number;
  // reserved: a per-sign age curve — still an empty seam. The
  // WHOLE-ORGANISM age curve is {@link AgeCurveSpec} below; this one
  // would be "how does a lamb's resting heart rate differ from a ewe's",
  // which nothing asks yet.
}

/**
 * Per-species vital baselines + survivable bands. Keyed by the
 * `VitalSign` field names as literal keys deliberately — so `Species`
 * needs no import from `lib/vitals` (`VitalsMixin` maps its `VitalSign`
 * union onto these keys internally). Flat nested record → default
 * JSON serialization, no marshaller (same as `visionProfile`).
 */
export interface VitalProfile {
  coreTemperature: VitalBand; // K
  heartRate: VitalBand; // bpm
  respiratoryRate: VitalBand; // bpm
  bloodPressureSystolic: VitalBand; // mmHg
  bloodPressureDiastolic: VitalBand; // mmHg
  spo2: VitalBand; // %
  bloodVolume: VitalBand; // L
}

export interface Physiology {
  getThermalStrategy(): 'endotherm' | 'ectotherm';
  setThermalStrategy(value: 'endotherm' | 'ectotherm'): void;
  getMoultEveryDays(): number;
  setMoultEveryDays(value: number): void;
  getSmells(): readonly OdorTag[];
  setSmells(value: readonly OdorTag[]): Promise<void>;
  getVitalProfile(): VitalProfile | null;
  setVitalProfile(value: VitalProfile | null): void;
  getBloodGroups(): { alleles: Record<string, number>; system?: string } | null;
  setBloodGroups(value: { alleles: Record<string, number>; system?: string } | null): void;
  /** The substance a carcass of it bleeds, for whoever has a vessel ready; `''` for nothing worth catching. */
  getBleeds(): string;
  setBleeds(value: string): void;
  /** How a member's born measures vary and are inherited. */
  getBodyLoci(): BodyLoci;
  setBodyLoci(value: BodyLociSpec | null): void;
}

/**
 * ⭐ How the kind's members differ in size. The mean height is the species'
 * own `stature`; the mean foot is a share of it unless stated.
 */
export interface BodyLoci {
  readonly stature: { readonly spread: number; readonly heritability: number };
  readonly foot: {
    /** The mean foot length, metres; unstated = the usual share of the height. */
    readonly mean?: number;
    readonly spread: number;
    readonly heritability: number;
    /** How closely the foot goes with the height, −1 to 1. */
    readonly withStature: number;
  };
}

/** What a row states of {@link BodyLoci}: only what differs from the usual. */
export interface BodyLociSpec {
  stature?: Partial<BodyLoci['stature']>;
  foot?: Partial<BodyLoci['foot']>;
}

/** What a kind that states nothing varies by: a human-like 4 %, mostly inherited. */
const USUAL_LOCI: BodyLoci = {
  stature: { spread: 0.04, heritability: 0.8 },
  foot: { spread: 0.04, heritability: 0.8, withStature: 0.7 },
};

/** The widest a kind may vary (a coefficient of variation). */
const WIDEST_SPREAD = 0.2;

export function PhysiologyMixin<TBase extends NestingConstructor<Species>>(Base: TBase) {
  return class PhysiologyMixin extends Base implements Physiology {
    static _mixinName = 'PhysiologyMixin';

    static fieldMeta: FieldMeta = {
      thermalStrategy: { persistent: true, authorable: true },
      moultEveryDays: { persistent: true, authorable: true },
      smells: { persistent: true },
      // ── What you learn by meeting it ──
      vitalProfile: { persistent: true, spoiler: 1, spoilerName: 0 },
      bloodGroups: { persistent: true, authorable: true, spoiler: 1, spoilerName: 0 },
      bleeds: { persistent: true, authorable: true, ref: 'identity:relation' },
      bodyLoci: { persistent: true, authorable: true, spoiler: 1, spoilerName: 0 },
    };

    /**
     * Thermoregulatory strategy — physiology, so the species' (idea-rows D10;
     * it was the body plan's). `endotherm` (the default) defends a setpoint by
     * spending metabolism's reserves (the mammal/bird path); `ectotherm` lets
     * its core float to the effective ambient (the reptile/amphibian path —
     * cold → torpor, hot → critical-thermal-max death). The fish, amphibian
     * and arthropod kinds state `ectotherm`. Read by `ThermalRegulationMixin`'s
     * strategy branch and metabolism's Q10 `thermalMultiplier`.
     */
    protected thermalStrategy: 'endotherm' | 'ectotherm' = 'endotherm';

    /**
     * ⭐ How often a body of this species moults, game-days (organism-biology
     * D7) — a crab sheds its shell and a lost claw comes back at the next
     * one. `0` = it does not moult.
     */
    protected moultEveryDays: number = 0;

    /** What a carcass of it bleeds: a food, and never a living body's typed unit. */
    protected bleeds: string = '';

    /** What a living body of this kind smells of (OU of one kilogram). */
    protected smells: OdorTag[] = [];

    /**
     * Per-species vital baselines + survivable bands (Vitals substrate).
     * `null` falls back to the engine universe-default biological
     * profile. Flat nested record; default JSON serialization handles it
     * (no marshaller, like `visionProfile`).
     */
    protected vitalProfile: VitalProfile | null = null;

    /**
     * ⭐ **The species' ABO allele frequencies** (blood build D2). A
     * frequency table over `A`/`B`/`O` a member's blood type is rolled from
     * (seeded on identity, never drawn). `null` = unauthored, and the
     * engine default is *one allele `O` at frequency 1* — every member is
     * `O` and compatible within its species. That is data, not a promise: a
     * wolf has blood and one type until an author says otherwise.
     *
     * ⚠ Spoiler 1, like `vitalProfile`: what a species' blood is like is
     * learned by testing it, not printed in a field guide. The frequencies
     * are pure fiction; the ABO PATTERN is the transferable clinical
     * judgment (D14).
     *
     * ⭐ **`system` (D3)** — an optional blood-system key this species shares
     * with others. Two bodies are ABO-comparable iff their systems match, so
     * authoring the same `system` on several species lets their members
     * cross-transfuse (a `hominid` cluster over dwarf/halfling/human), while
     * two members of species in different systems always react. Unauthored
     * (`undefined`) = the species is its own system (its own path), which is
     * the flat per-species behaviour every shipped species keeps.
     */
    protected bloodGroups: {
      alleles: Record<string, number>;
      system?: string;
    } | null = null;

    /**
     * ⭐ How this kind's members differ in height and foot — the spread, how
     * much of it runs in families, and how the foot goes with the height.
     * `null` = the usual ({@link USUAL_LOCI}); a row states what differs.
     */
    protected bodyLoci: BodyLociSpec | null = null;

    public getBodyLoci(): BodyLoci {
      return {
        stature: { ...USUAL_LOCI.stature, ...this.bodyLoci?.stature },
        foot: { ...USUAL_LOCI.foot, ...this.bodyLoci?.foot },
      };
    }
    public setBodyLoci(value: BodyLociSpec | null): void {
      const within = (what: string, n: number | undefined, low: number, high: number): void => {
        if (n !== undefined && !(Number.isFinite(n) && n >= low && n <= high)) {
          throw new RangeError(`Species.setBodyLoci: ${what} must be from ${low} to ${high}, got ${n}`);
        }
      };
      for (const locus of ['stature', 'foot'] as const) {
        within(`${locus}.spread`, value?.[locus]?.spread, 0, WIDEST_SPREAD);
        within(`${locus}.heritability`, value?.[locus]?.heritability, 0, 1);
      }
      within('foot.withStature', value?.foot?.withStature, -1, 1);
      const mean = value?.foot?.mean;
      if (mean !== undefined && !(Number.isFinite(mean) && mean > 0)) {
        throw new RangeError(`Species.setBodyLoci: foot.mean must be a length in metres, got ${mean}`);
      }
      this.bodyLoci = value;
      this.remeasure();
    }

    protected override measuresNow(): KindMeasures {
      const loci = this.getBodyLoci();
      return new KindMeasures({ mean: this.getStature(), ...loci.stature }, { ...loci.foot, mean: this.getFootMean() }, this.planHeight());
    }

    public override getFootMean(): number {
      return this.bodyLoci?.foot?.mean ?? super.getFootMean();
    }

    public getThermalStrategy(): 'endotherm' | 'ectotherm' {
      return this.thermalStrategy;
    }
    public setThermalStrategy(value: 'endotherm' | 'ectotherm'): void {
      if (value !== 'endotherm' && value !== 'ectotherm') {
        throw new RangeError(
          `Species.setThermalStrategy: expected 'endotherm' | 'ectotherm', ` +
            `got ${String(value)}`,
        );
      }
      this.thermalStrategy = value;
    }

    /** How often a body of this species moults, game-days; 0 = never (D7). */
    public getMoultEveryDays(): number { return this.moultEveryDays; }
    public setMoultEveryDays(value: number): void {
      this.moultEveryDays = Number.isFinite(value) && value > 0 ? value : 0;
    }

    public getBleeds(): string {
      return this.bleeds;
    }
    public setBleeds(value: string): void {
      this.bleeds = typeof value === 'string' ? value : '';
    }

    public getSmells(): readonly OdorTag[] {
      return this.smells;
    }

    /** Loads each word's row, so a species naming a word nobody ships fails here. */
    public async setSmells(value: readonly OdorTag[]): Promise<void> {
      this.smells = await PerceptionApi.aromas().resolveOdorTags(value, 'Species.smells');
    }

    public getVitalProfile(): VitalProfile | null {
      return this.vitalProfile;
    }

    /** The ABO allele frequency table, or `null` (unauthored → the engine
     * default single-allele `O` species). See {@link bloodGroups}. */
    public getBloodGroups(): {
      alleles: Record<string, number>;
      system?: string;
    } | null {
      return this.bloodGroups;
    }
    public setBloodGroups(
      value: { alleles: Record<string, number>; system?: string } | null,
    ): void {
      this.bloodGroups = value;
    }
    public setVitalProfile(value: VitalProfile | null): void {
      if (value !== null) {
        if (typeof value !== 'object') {
          throw new TypeError(
            'Species.setVitalProfile: must be null or a profile object',
          );
        }
        for (const [sign, band] of Object.entries(value)) {
          if (
            !band ||
            typeof band !== 'object' ||
            typeof (band as VitalBand).baseline !== 'number' ||
            typeof (band as VitalBand).survivableMin !== 'number' ||
            typeof (band as VitalBand).survivableMax !== 'number'
          ) {
            throw new TypeError(
              `Species.setVitalProfile: band '${sign}' must have numeric ` +
                `baseline / survivableMin / survivableMax`,
            );
          }
        }
      }
      this.vitalProfile = value;
    }
  };
}
