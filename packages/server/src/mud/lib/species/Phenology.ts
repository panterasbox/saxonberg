/**
 * PhenologyMixin — *a body on a schedule* (species build, plan N2).
 *
 * When and how the kind breeds (a photoperiod season, never a date) and the
 * schedule of conditions a body carries while their triggers hold — the
 * season, the rut, the milk, the den (organism-biology D9). Composed by
 * `Fauna`. A consumer narrows with `MixinApi.hasPhenology(species)`.
 */

import type { FieldMeta, NestingConstructor } from '../mixin';
import type Species from './Species';
import { ConditionApi } from '../../api/condition';
import type { LifeStage } from './Species';

/**
 * ⭐ **Breeding: a photoperiod SEASON, not a date** (D26, D11).
 *
 * Ewes are short-day breeders and lamb in late winter; cattle are
 * near-aseasonal; horses are long-day. **Lambing in spring is a
 * consequence of the calendar rather than a flavour decision anybody
 * authors** — the window is stated in daylength, and the calendar
 * decides when that happens.
 */
/**
 * ⭐⭐ When a body carries a condition on a schedule (organism-biology D9):
 * a conjunction of the terms it authors. A term the world does not model
 * (no clock, no sex recorded, no age curve) reads as HOLDING — the taps'
 * tri-state rule. `stage` is *at or past* that stage (an aged cow still
 * milks). `season: breeding` is the species' own `breeding` band, never
 * re-authored. `event: true` is brought on and off by an ACT (freshening,
 * drying off), never by the reconcile.
 */
export interface PhenologyTrigger {
  daylightFrom?: number;
  daylightTo?: number;
  rising?: boolean;
  season?: 'breeding';
  coreBelowK?: number;
  coreAboveK?: number;
  sex?: string;
  stage?: LifeStage;
  /** Entire (not neutered) — a steer has no rut. */
  entire?: boolean;
  event?: boolean;
}

/** One scheduled condition: carried while its trigger holds, relieved when it stops. */
export interface PhenologyEntry {
  condition: string;
  trigger: PhenologyTrigger;
}

export interface BreedingSpec {
  /**
   * The daylength band, as a fraction of the rotation, in which this
   * species will conceive. A short-day breeder authors a LOW band; a
   * near-aseasonal one authors `[0, 1]` and is never out of season.
   */
  daylightFrom: number;
  daylightTo: number;
  /** Gestation, in game days. */
  gestationDays: number;
  /** Young per birth. */
  litter: number;
}

export interface Phenology {
  getBreeding(): BreedingSpec | null;
  setBreeding(value: BreedingSpec | null): void;
  getPhenology(): readonly PhenologyEntry[];
  setPhenology(value: PhenologyEntry[] | null): Promise<void>;
  applyPhenology(value: PhenologyEntry[] | null): void;
}

export function PhenologyMixin<TBase extends NestingConstructor<Species>>(Base: TBase) {
  return class PhenologyMixin extends Base implements Phenology {
    static _mixinName = 'PhenologyMixin';

    static fieldMeta: FieldMeta = {
      breeding: { persistent: true, authorable: true },
      phenology: { persistent: true, authorable: true },
    };

    /** When and how it breeds (D26), or `null` for a species that does not. */
    protected breeding: BreedingSpec | null = null;

    /** ⭐ This species' schedule of conditions (D9) — the season, the rut, the milk, the den. */
    protected phenology: PhenologyEntry[] = [];

    public getBreeding(): BreedingSpec | null { return this.breeding; }

    /** The species' schedule of conditions (D9). */
    public getPhenology(): readonly PhenologyEntry[] { return this.phenology; }
    /**
     * Name the schedule. ⭐ Async (the `setVariants` shape): every condition
     * it names is ensured, so a schedule naming no row throws at hydration
     * (P3) rather than going silently inert.
     */
    public async setPhenology(value: PhenologyEntry[] | null): Promise<void> {
      const entries = (value ?? []).filter((e) => e && typeof e.condition === 'string' && e.trigger && typeof e.trigger === 'object');
      await Promise.all(entries.map((e) => ConditionApi.conditions().ensure(e.condition)));
      this.applyPhenology(entries);
    }
    /** Name the schedule when its condition rows are already resident (a fixture; the setter above). */
    public applyPhenology(value: PhenologyEntry[] | null): void {
      this.phenology = [...(value ?? [])];
    }
    public setBreeding(value: BreedingSpec | null): void {
      this.breeding = value ?? null;
    }
  };
}
