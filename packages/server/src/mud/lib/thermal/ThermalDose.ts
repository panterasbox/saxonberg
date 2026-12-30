/**
 * ThermalDose — **how much cooking a thing has had**, as an integral over
 * time and temperature rather than a flag set by the verb that made it.
 *
 * ⭐⭐ The distinction this gauge exists for: `Batch` already
 * models the *microbial* consequence of heat, but nothing modelled the
 * *culinary* one. A loaf was done because `bake` said so, and then stayed
 * done forever inside a 500 K oven. Doneness is a **dose**: the food
 * accumulates it while it is hot and keeps accumulating after the working
 * ends, which is the whole of "you left it in too long".
 *
 * The model is the thermal-death-time (F-value) form, borrowed from food
 * science and used here for browning rather than killing:
 *
 * ```
 *   doseS   += INTEGRAL 10^((T(s) - Tref) / z) ds     for T >= floorK
 *   scorchS += INTEGRAL 1 ds                          for T >  ceilingK
 * ```
 *
 * `z` is the temperature interval that changes the rate tenfold. ⚠ This
 * is a **browning** z (≈ 33 K), NOT the kill's (`Freshness`'s Arrhenius
 * `Ea = 200 kJ/mol` is roughly z ≈ 7 K near 333 K). The two curves are
 * genuinely different physics and **must not be re-based onto one
 * integrator** — a single z would make either the kill or the browning a
 * lie. See spoilage.md.
 *
 * ⭐ **Why the integral and not a sample.** A body in an oven is on a
 * Newton trajectory, not at a constant temperature, and the rate is
 * exponential in T — so a rectangle over the gap would under-read a
 * warm-up badly. The gauge stores the temperature at its last reconcile
 * and integrates along `Decay.toward` between the two samples (Simpson,
 * sub-stepped), which reproduces the real trajectory whenever the ambient
 * was constant across the gap — the same assumption `ThermalMixin` itself
 * makes. That is a dose.
 *
 * ⚠ **No far-past guard and no linkdead freeze** — `Freshness`'s
 * reasoning applies unchanged: an item has no Interactive, and *a loaf
 * left in an oven overnight burns*. `ThermalMixin`'s own guard keeps the
 * loaf's temperature stamped hot across the gap, and this gauge bills it.
 *
 * A discrete food carries the gauge on {@link ThermalDoseMixin}'s fields;
 * a dish in a pot carries it on `BulkPayload.dose` and reconciles through
 * the vessel. The arithmetic is crafting's (`CraftingApi.doseOver`,
 * `scorchOver`, `donenessBandFor`), so the two can never drift.
 *
 * See [docs/subsystems/spoilage.md] + [thermal.md].
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { BulkSlot } from '../bulk/Bulkable';
import { Recipe } from '../craft/Recipe';
import { ExecutionContextApi } from '../../api/execution-context';
import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';
import { WorldClockApi } from '../../api/worldclock';
import { TemplatePaths } from '../paths';
import { Piecewise } from '../Trajectory';
import { BlendLabel } from '../metabolism/BlendLabel';
import { MaterialApi } from '../../api/material';
import type { MarkupAugmenter } from '../../api/mml';
import { CraftingApi } from '../../api/crafting';

/**
 * ⭐ **The dose's own field on the blend payload, declared here.** The
 * gauge hangs per-instance and the payload is that something — but
 * `lib/bulk` has no business knowing what a doneness dose is. Declared
 * from the folder that owns it (the five-extender pattern).
 */
declare module '../bulk/Bulkable' {
  interface BulkPayload {
    /** Accumulated cooking dose, scorch time, and the sample they ran from. */
    dose?: { doseS: number; scorchS: number; stamp: number; tempK: number };
  }
}

/**
 * The player-facing doneness band. `raw` through `burnt` is the dose
 * ladder; `scorched` is the *separate* ceiling breach, and a thing can be
 * both (an outside burnt by too fierce a fire while the middle is still
 * underdone — which is exactly what a too-hot oven does).
 */
export type DonenessBand =
  | 'raw'
  | 'underdone'
  | 'done'
  | 'overdone'
  | 'burnt';

/** Ambient a materialless / non-Thermal host reads (K). */
const AMBIENT_K = 293;

/** Game-seconds now, or `null` when no world clock stands. */
function nowSeconds(): number | null {
  if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) return null;
  return WorldClockApi.getNow().rawValue();
}

/** A holder's temperature (K), or the ambient default. */
function temperatureOf(holder: Stuff | null): number {
  return holder !== null && MixinApi.isThermal(holder) ? holder.getTemperature().rawValue() : AMBIENT_K;
}

/** Burnt through by the dose, or scorched black by too fierce a fire. */
function isRuinedBy(doseS: number, scorchS: number, recipe: Recipe | null): boolean {
  return CraftingApi.isScorched(scorchS) || CraftingApi.donenessBandFor(doseS, recipe) === 'burnt';
}

/** The senses doneness answers to: you see it, you smell it and you taste it. */
const DONENESS_CHANNELS: readonly string[] = ['vision', 'smell', 'taste'];

/**
 * The player-facing phrase per band (never a raw number — the
 * banding-is-presentation rule). `done` says nothing: a thing that came
 * out right is just the thing.
 */
const DONENESS_PHRASE: Record<Exclude<DonenessBand, 'done'>, string> = {
  raw: 'It is raw.',
  underdone: 'It is not cooked through.',
  overdone: 'It has caught a little too much heat.',
  burnt: 'It is burnt through, black and bitter.',
};

/** Said in addition to the band when the fire itself was too fierce. */
const SCORCHED_PHRASE = 'The outside is scorched black.';

/** The band a ruined working's output is written down to. */
const RUINED_BAND = 'poor';

/**
 * ⭐ What being burnt through does to the parts of a food (food-and-drink
 * D15): a minute at a black heat. One fact, so a thing that reads *burnt
 * through, black and bitter* tastes it, and goes on tasting it when it is
 * scraped into the next pot. The mint applies it to a working that scorched
 * (`Batch`), the gauge to a thing left on too long.
 */
export const BLACKENING = new Piecewise([
  { fromS: 0, toS: 60, startValue: 900, target: 900, tau: 0 },
]);

/**
 * Append the doneness line(s) to a host's long description. A host that
 * has never been near heat says nothing.
 */
function donenessAugmenter(
  text: string,
  host: Stuff,
  _viewer: Stuff,
  opts?: { filter?: readonly string[] },
): string {
  if (opts?.filter && !opts.filter.some((c) => DONENESS_CHANNELS.includes(c))) {
    return text;
  }
  if (!MixinApi.isDosed(host)) return text;
  if (host.isDestroyed()) return text;
  const dosed = host as unknown as Dosed;
  const lines: string[] = [];
  const band = dosed.getDonenessBand();
  if (band === 'raw' || band === 'underdone') {
    // A thing that has taken no heat at all is not "raw", it is uncooked
    // matter nobody has tried to cook — say nothing. Nor is a loaf from the
    // shop raw because it stood by a fire: there is nothing in it to cook.
    if (dosed.getDoseSeconds() > 0 && dosed.isStillToCook()) lines.push(DONENESS_PHRASE[band]);
  } else if (band !== 'done') {
    lines.push(DONENESS_PHRASE[band]);
  }
  if (dosed.isScorched()) lines.push(SCORCHED_PHRASE);
  if (lines.length === 0) return text;
  const added = lines.join(' ');
  return text && text.length > 0 ? `${text}\n\n${added}` : added;
}

/**
 * The bulk half of the gauge — a slot's payload, stamped at the mint. It
 * lives here because this is doneness POLICY, and `lib/bulk` should carry the
 * `dose` field as data without importing the subsystem that means something
 * by it.
 */
export class ThermalDose {
  constructor(private readonly slot: BulkSlot) {}

  /**
   * Stamp a blend's dose outright — the mint's "this came out of the
   * working exactly as long as it needed" call, and the test seam.
   */
  stampDose(doseS: number, scorchS = 0): void {
    const payload = this.slot.getPayload();
    if (!payload) return;
    const nowS = nowSeconds() ?? 0;
    this.slot.setPayload({
      ...payload,
      dose: {
        doseS: doseS > 0 ? doseS : 0,
        scorchS: scorchS > 0 ? scorchS : 0,
        stamp: nowS,
        tempK: temperatureOf(this.slot.getHolder()),
      },
    });
  }

  /**
   * ⭐ A ruined batch is a POOR batch: `ThermalDoseMixin`'s rule
   * (`writeDownIfRuined`), for matter in a vessel. Called by the mint once
   * the batch has a grade to write down. It only ever lowers.
   */
  writeDownIfRuined(recipe: Recipe): void {
    const payload = this.slot.getPayload();
    const dose = payload?.dose;
    if (!payload || !dose || payload.grade === RUINED_BAND) return;
    if (isRuinedBy(dose.doseS, dose.scorchS, recipe)) this.slot.setPayload({ ...payload, grade: RUINED_BAND });
  }
}

/** The doneness capability surface. */
export interface Dosed {
  /** Accumulated dose in reference-seconds (reconciles on read). */
  getDoseSeconds(): number;
  /** Accumulated seconds above the ceiling (reconciles on read). */
  getScorchSeconds(): number;
  /** Current banded doneness against this host's own working. */
  getDonenessBand(): DonenessBand;
  /** Has the fire been too fierce for too long? */
  isScorched(): boolean;
  /** Is there cooking still to be done in it: by the recipe that made it, or in any of its parts? */
  isStillToCook(): boolean;
  /** Reconcile the elapsed dose (sync). */
  reconcileDose(): void;
  /** Stamp the gauge outright — the mint, and the test seam. */
  stampThermalDose(doseS: number, scorchS?: number): void;

  // Public so the applier can reflect into them.
  _doseS: number;
  _scorchS: number;
  doseClockStamp: number;
  doseSampleK: number;
}

export function ThermalDoseMixin<TBase extends MixinConstructor<Stuff>>(
  Base: TBase,
) {
  return class ThermalDoseMixin extends Base implements Dosed {
    static _mixinName: string = 'ThermalDoseMixin';

    static fieldMeta: FieldMeta = {
      _doseS: { persistent: true },
      _scorchS: { persistent: true },
      doseClockStamp: { persistent: true, clock: 's' },
      doseSampleK: { persistent: true },
    };

    /** Derived doneness line appended to the host's long description. */
    static markupAugmenters: MarkupAugmenter[] = [donenessAugmenter];

    /** Accumulated reference-seconds; `0` = never near heat. */
    public _doseS = 0;
    /** Accumulated seconds above the ceiling. */
    public _scorchS = 0;
    /** Game-seconds stamp of the last reconcile. */
    public doseClockStamp = 0;
    /** The host's temperature at that stamp — the integral's left edge; `0` = never touched. */
    public doseSampleK = 0;

    /** Reentry guard — a reconcile must never recurse through a read. */
    private _reconcilingDose = false;

    // ---------- reads ----------

    public getDoseSeconds(): number {
      if (!this._reconcilingDose) this.reconcileDose();
      return this._doseS;
    }

    public getScorchSeconds(): number {
      if (!this._reconcilingDose) this.reconcileDose();
      return this._scorchS;
    }

    public getDonenessBand(): DonenessBand {
      return CraftingApi.donenessBandFor(this.getDoseSeconds(), this.doseRecipe());
    }

    public isScorched(): boolean {
      return CraftingApi.isScorched(this.getScorchSeconds());
    }

    public isStillToCook(): boolean {
      // What a recipe made is judged against that recipe (the bands).
      if (this.doseRecipe() !== null) return true;
      const self = this as unknown as Stuff;
      const material = MixinApi.isTangible(self) ? self.getMaterial() : null;
      if (material === null) return true;
      const own = MixinApi.isComposition(self) ? self.effectiveMakeup() : undefined;
      return MaterialApi.makeupOf(material, own).some((e) => {
        const part = MaterialApi.materials().peek(e.materialPath);
        return part !== null && MixinApi.hasKinetic(part) && part.getKinetics()?.isUncooked(e.changes) === true;
      });
    }

    // ---------- writes ----------

    public stampThermalDose(doseS: number, scorchS = 0): void {
      if (!Number.isFinite(doseS)) return;
      this._doseS = doseS > 0 ? doseS : 0;
      this._scorchS = Number.isFinite(scorchS) && scorchS > 0 ? scorchS : 0;
      const nowS = nowSeconds();
      if (nowS !== null) this.doseClockStamp = nowS;
      this.doseSampleK = this.doseTemperatureK();
    }

    // ---------- reconcile-on-read ----------

    /**
     * Accrue the dose over elapsed game-time. ⚠ **No far-past guard and
     * no linkdead freeze** — a loaf left in an oven overnight burns.
     */
    public reconcileDose(): void {
      if (this._reconcilingDose) return;
      // A room's reading holds the world still (crowded-rooms D9), its heat with
      // it: a loaf billed here for the oven it is in would be billed cold.
      if (ExecutionContextApi.worldHeldStill) return;
      const self = this as unknown as Stuff;
      // Nothing that is not Thermal has a temperature to integrate.
      if (!MixinApi.isThermal(self)) return;

      const nowS = nowSeconds();
      if (nowS === null) return;

      const currentK = this.doseTemperatureK();

      // First touch: seed the sample; integrate nothing from epoch. ⚠ Known
      // by the sample, never by a stamp of 0: a new world's clock starts at 0.
      if (this.doseSampleK === 0) {
        this.doseClockStamp = nowS;
        this.doseSampleK = currentK;
        return;
      }

      this._reconcilingDose = true;
      try {
        const ceilingK = CraftingApi.scorchCeilingFor(this.doseRecipe());
        const wasRuined = this.isRuined();
        if (nowS > this.doseClockStamp) {
          // ⭐ Integrate the dose over the body's PUBLISHED temperature
          // trajectory, not a single constant-ambient reconstruction. Each
          // stretch is one of the body's own Newton decays (startValue →
          // target over tau), so the exact scalar `doseOver` / `scorchOver`
          // apply per stretch and SUM — identical numbers for a constant
          // ambient (one stretch), correct for a pot whose fire went out
          // mid-cook (several).
          const pw = self.temperatureTrajectory(this.doseClockStamp, nowS);
          for (const st of pw.stretches) {
            const dur = st.toS - st.fromS;
            if (!(dur > 0)) continue;
            this._doseS += CraftingApi.doseOver(
              st.startValue,
              st.target,
              dur,
              st.tau,
            );
            this._scorchS += CraftingApi.scorchOver(
              st.startValue,
              st.target,
              dur,
              st.tau,
              ceilingK,
            );
          }
          this.doseClockStamp = nowS;
          this.doseSampleK = currentK;
        }
        if (this.isRuined()) {
          if (!wasRuined) this.blacken();
          this.writeDown();
        }
      } finally {
        this._reconcilingDose = false;
      }
    }

    /**
     * ⭐ **A ruined thing is a POOR thing** — burnt through, or scorched
     * black because the fire was too fierce, writes the host's Grade down
     * to the bottom band.
     *
     * Monotone minimum, the `Maturing.gradeBatch` shape: it only ever
     * lowers, so nothing can be nursed back by cooling it down. That
     * one-way property is load-bearing — a grade that could be recovered
     * is a grade worth grinding, which is the failure our whole band model
     * exists to avoid.
     *
     * ⚠ No new terminal object and no burnt template: burnt is **the
     * object with the band**. The player is holding the loaf they ruined.
     */
    private writeDown(): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isGraded(self)) return;
      const graded = self as unknown as {
        getGradeBand(): string;
        setGradeBand(band: string): void;
      };
      if (graded.getGradeBand() === RUINED_BAND) return;
      graded.setGradeBand(RUINED_BAND);
    }

    /** Burnt through, or scorched black, by the dose as it is stored. */
    private isRuined(): boolean {
      return isRuinedBy(this._doseS, this._scorchS, this.doseRecipe());
    }

    /** ⭐ Its parts char as it is ruined, once ({@link BLACKENING}): the taste of it. */
    private blacken(): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isComposition(self) || !MixinApi.isTangible(self)) return;
      const material = self.getMaterial();
      if (material === null || !MixinApi.hasEdibility(material)) return;
      const parts = MaterialApi.makeupOf(material, self.effectiveMakeup());
      const black = new BlendLabel({ makeup: parts }, material).partsAfter(BLACKENING);
      if (black !== parts) self.setMakeup(black);
    }

    /** This host's live temperature (K). */
    private doseTemperatureK(): number {
      return temperatureOf(this as unknown as Stuff);
    }

    /**
     * The working this host was made by, whose `requiresHeatK`/`holdS`
     * are the yardstick its doneness is read against. `null` for matter
     * nobody cooked to a recipe — a cut in a pan, judged against the
     * reference alone.
     */
    private doseRecipe(): Recipe | null {
      const self = this as unknown as Stuff;
      if (!MixinApi.isCrafted(self)) return null;
      return doseRecipeFor(self.getRecipe());
    }
  };
}

/**
 * Resolve a stamped recipe reference into its `Recipe`. Held as a
 * module-local indirection so `lib/thermal` does not import the recipe
 * catalogue's singleton at module scope.
 */
function doseRecipeFor(recipeRef: string): Recipe | null {
  if (!recipeRef || recipeRef.length === 0) return null;
  // ⚠ A scheme-prefixed mark (the retired `ferment:<key>`; a batch's mark
  // rides its payload since matter-model-overlaps D1) names no working and
  // has no hold to be judged by.
  if (recipeRef.includes(':')) return null;
  // ⭐ Resident by construction (`Crafted.setRecipe` loads the dictionary at
  // restore; a craft held its recipe). A miss throws — never a quiet null.
  return CraftingApi.recipes().getRecipe(recipeRef);
}
