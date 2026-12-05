/**
 * DegradationMixin — *it BREAKS DOWN in its surroundings.*
 *
 * Which decay mechanisms attack this material and how hard: iron rusts,
 * oak rots and molds, brick spalls. ⚠ Fade is never a key here: what fades
 * is the DYE on a thing, at the sun law's rate (`Dyed`), not the fiber
 * (decomposition D8). A mechanism key PRESENT
 * means the material suffers it — the legality test an authored decay state
 * is checked against (*iron does not rot*); `perYear` is the progress it
 * makes per game year at a driver of 1, and an absent `perYear` means the
 * mechanism can be authored but not derived. Corrosion names its `product`
 * (rust · verdigris · tarnish), the word `look` prints.
 *
 * A capability of a material, named for the substance's physics, never for
 * a process that reads it (material-decomposition D1). A consumer narrows
 * with `MixinApi.hasDegradation(m)` and never on a material's class. Nothing
 * here reads a clock: the rate is folded over an authored history once, at
 * mint (decomposition D7).
 */

import type { FieldMeta, MixinConstructor } from "../mixin";
import type { Stuff } from "../stuff/Stuff";
import {
  DECAY_MECHANISMS,
  DecayLadder,
  type DecayMarkRecord,
  type DecayMechanism,
  type MarkMechanism,
} from "./DecayMark";
import type { DecayEnvironment } from "./DecayEnvironment";

/** One stay of a thing's history: where it was, and for how long. */
export interface DecayStay {
  environment: DecayEnvironment;
  years: number;
}

/** How one mechanism attacks this material. */
export interface DegradationSpec {
  /** Progress per game year at a driver of 1; absent = authored only. */
  perYear?: number;
  /** Corrosion's product, as `look` words it (`rust`). Required on corrosion. */
  product?: string;
}

/** Mechanism → how it attacks. A key present = the material suffers it. */
export type DegradationTable = Partial<Record<MarkMechanism, DegradationSpec>>;

export interface Degradation {
  getDegradation(): Readonly<DegradationTable>;
  setDegradation(value: DegradationTable | null): void;
  /** ⚠ Fade answers no: a material has no fade (decomposition D8). */
  suffers(mechanism: DecayMechanism): boolean;
  productOf(mechanism: DecayMechanism): string | null;
  ratePerYear(mechanism: DecayMechanism): number | null;
  marksFrom(entry: unknown): DecayMarkRecord[];
  decayOver(stays: readonly DecayStay[]): DecayMarkRecord[];
}

export function DegradationMixin<TBase extends MixinConstructor<Stuff>>(
  Base: TBase,
) {
  return class DegradationMixin extends Base implements Degradation {
    static _mixinName = "DegradationMixin";

    static fieldMeta: FieldMeta = {
      // ⭐ `by-key`: a child row overrides ONE mechanism (charred oak's rot)
      // and keeps its parent's others. Spoiler 1 with the name visible: that
      // oak rots is open; how fast is the trade's to learn.
      degradation: {
        persistent: true,
        authorable: true,
        inherit: "by-key",
        spoiler: 1,
        spoilerName: 0,
      },
    };

    protected degradation: DegradationTable = {};

    public getDegradation(): Readonly<DegradationTable> {
      return this.degradation;
    }

    /**
     * Validating setter — refuses an unknown mechanism, a corrosion with no
     * `product`, and a `perYear` that is not a finite number ≥ 0.
     */
    public setDegradation(value: DegradationTable | null): void {
      if (value == null) {
        this.degradation = {};
        return;
      }
      if (typeof value !== "object" || Array.isArray(value)) {
        throw new TypeError(
          `degradation must be a map of mechanism → { perYear?, product? }`,
        );
      }
      const out: DegradationTable = {};
      for (const [key, raw] of Object.entries(value)) {
        const ladder = new DecayLadder(key).mechanism;
        if (ladder === "fade") {
          throw new TypeError(
            `degradation.fade: fade is the dye's — a material has no rate for it (the sun law on the dyed thing decides)`,
          );
        }
        const mechanism: MarkMechanism = ladder;
        const spec = (raw ?? {}) as DegradationSpec;
        if (typeof spec !== "object" || Array.isArray(spec)) {
          throw new TypeError(
            `degradation.${key} must be { perYear?, product? }`,
          );
        }
        const entry: DegradationSpec = {};
        if (spec.perYear !== undefined) {
          if (
            typeof spec.perYear !== "number" ||
            !Number.isFinite(spec.perYear) ||
            spec.perYear < 0
          ) {
            throw new RangeError(
              `degradation.${key}.perYear must be a number ≥ 0; got ${String(spec.perYear)}`,
            );
          }
          entry.perYear = spec.perYear;
        }
        if (spec.product !== undefined) {
          if (typeof spec.product !== "string" || spec.product.trim() === "") {
            throw new TypeError(`degradation.${key}.product must be a word`);
          }
          entry.product = spec.product.trim();
        }
        if (mechanism === "corrosion" && !entry.product) {
          throw new TypeError(
            `degradation.corrosion needs a product (rust, verdigris, tarnish)`,
          );
        }
        out[mechanism] = entry;
      }
      this.degradation = out;
    }

    /** Whether this material suffers `mechanism` at all. */
    public suffers(mechanism: DecayMechanism): boolean {
      return mechanism !== "fade" && this.degradation[mechanism] !== undefined;
    }

    /** The material's word for what `mechanism` leaves on it (`rust`); `null` if none. */
    public productOf(mechanism: DecayMechanism): string | null {
      if (mechanism === "fade") return null;
      return this.degradation[mechanism]?.product ?? null;
    }

    /** Progress per game year at a driver of 1; `null` = not derivable on this material. */
    public ratePerYear(mechanism: DecayMechanism): number | null {
      if (mechanism === "fade") return null;
      return this.degradation[mechanism]?.perYear ?? null;
    }

    /**
     * ⭐ An authored decay state for a part of this material —
     * `{ corrosion: pitted, mold: spotted }` — as marks, or a throw naming
     * what is wrong: not a map, an unknown mechanism or band, or a
     * mechanism this material does not suffer (*iron does not rot*). The
     * legality is the MATERIAL's (decomposition D3, D6); the host decides
     * where the marks go, and names the row, the part and the material
     * when it reports a refusal.
     */
    public marksFrom(entry: unknown): DecayMarkRecord[] {
      if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
        throw new TypeError(
          "a decay state is a map of mechanism → band ({ corrosion: pitted })",
        );
      }
      const out: DecayMarkRecord[] = [];
      for (const [mechanism, band] of Object.entries(entry)) {
        const ladder = new DecayLadder(mechanism);
        if (ladder.mechanism === "fade") {
          // ⚠ Fade is the HOST's dye, never the material's (D8): the host
          // takes it under `whole:` before a part's marks are read here.
          throw new RangeError(
            `fade is the dye's: author it under whole: on a dyed thing, never as a material's decay`,
          );
        }
        if (!this.suffers(ladder.mechanism)) {
          throw new RangeError(`does not suffer ${mechanism}`);
        }
        if (!ladder.hasBand(String(band))) {
          throw new RangeError(
            `'${String(band)}' is not a band of ${mechanism} (one of: ${ladder.bands().join(", ")})`,
          );
        }
        out.push(ladder.mark(String(band)).record());
      }
      return out;
    }

    /**
     * ⭐⭐ The one-time fold (decomposition D7): what an ordered history of
     * stays has done to this material, as marks. For each mechanism with a
     * rate, `progress = Σ perYear × driver × years`, and the band is the
     * last one the progress reaches. A closed form over authored data — no
     * clock, no state, nothing named `reconcile*`; it is called at mint and
     * never again.
     */
    public decayOver(stays: readonly DecayStay[]): DecayMarkRecord[] {
      const out: DecayMarkRecord[] = [];
      for (const mechanism of DECAY_MECHANISMS) {
        if (mechanism === "fade") continue;
        const rate = this.ratePerYear(mechanism);
        if (rate === null || rate <= 0) continue;
        let progress = 0;
        for (const stay of stays) {
          progress += rate * stay.environment.driverFor(mechanism) * stay.years;
        }
        const ladder = new DecayLadder(mechanism);
        const band = ladder.bandAt(progress);
        if (band !== null) out.push(ladder.mark(band).record());
      }
      return out;
    }
  };
}
