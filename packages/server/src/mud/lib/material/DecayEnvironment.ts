/**
 * DecayEnvironment — *a named surroundings a thing has stayed in*: a peat
 * bog, salt water, fresh-water silt, damp ground, the open air, a dry
 * shelter. A `decay-environment` document, read by the path a row's
 * `history:` names (decomposition D5).
 *
 * ⭐ An AUTHORED SUMMARY of a place nobody can visit — fifty years ago, in
 * a bog — not a live read of a place. It states what the breakdown of a
 * thing depends on, in the terms the world already uses for them:
 *
 *   - `wetness` (0..1) — the `Wet` gauge's own scale;
 *   - `oxygen` (0..1) — new: nothing shipped carries it;
 *   - `sky` (0..1) — `Exposure`'s sky light;
 *   - `pH`, `salinityPpt` — `WaterChemistry`'s, so a later live clock can
 *     be handed exactly what the water a wreck lies in carries;
 *   - `temperatureC` — the mean it sat at (the lens pass, lens 1: rot and
 *     mold are biological and stop in the cold, so a glacier, a cold deep
 *     lake and a Baltic wreck preserve wood a warm swamp eats).
 *
 * `driverFor(mechanism)` turns those into the one multiplier a material's
 * `perYear` is folded against (D7). ⭐ It is a closed form with no state:
 * nothing here reads a clock or integrates anything, so it cannot run
 * twice. ⚠ Not a `Medium` (decomposition C5): a medium is a kernel tag read
 * on hot paths and says nothing of wetness, oxygen or salt.
 *
 * Served by `DecayEnvironmentCatalogue`, reached as
 * `MaterialApi.decayEnvironments()`.
 */

import type { FieldMeta } from '../mixin';
import type { DecayMechanism } from './DecayMark';

/** The warmth a stay's rates are stated at: a temperate soil's mean. */
const REFERENCE_C = 10;

/**
 * ⭐ Rates double every 10 °C (a Q10 of 2 — the biologist's rule of thumb,
 * and near enough for rusting too).
 */
const Q10 = 2;

/** Below this wetness, wood and hide do not rot: the moisture threshold. */
const ROT_WETNESS_FLOOR = 0.2;

/** Mold needs damp AIR: from this wetness, and short of being under water. */
const MOLD_WETNESS = { from: 0.2, below: 0.9 } as const;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export class DecayEnvironment {
  static fieldMeta: FieldMeta = {
    name: { persistent: true, authorable: true },
    description: { persistent: true, authorable: true },
    wetness: { persistent: true, authorable: true },
    oxygen: { persistent: true, authorable: true },
    sky: { persistent: true, authorable: true },
    pH: { persistent: true, authorable: true },
    salinityPpt: { persistent: true, authorable: true },
    temperatureC: { persistent: true, authorable: true },
  };

  /** An environment as its document says (read through `DecayEnvironmentCatalogue.parse`). */
  public constructor(
    private readonly path: string,
    private readonly name: string,
    private readonly description: string,
    private readonly wetness: number,
    private readonly oxygen: number,
    private readonly sky: number,
    private readonly pH: number,
    private readonly salinityPpt: number,
    private readonly temperatureC: number,
  ) {}

  public getPath(): string {
    return this.path;
  }

  public getName(): string {
    return this.name;
  }

  public getDescription(): string {
    return this.description;
  }

  /** How wet a thing in it is, on the `Wet` gauge's 0..1. */
  public getWetness(): number {
    return this.wetness;
  }

  /** How much of the sky reaches it (0 buried or roofed, 1 open). */
  public getSky(): number {
    return this.sky;
  }

  public getTemperatureC(): number {
    return this.temperatureC;
  }

  /** 0 at neutral and above, 1 at pH 3 — peat's acid preserves. */
  public acidTerm(): number {
    return clamp01((7 - this.pH) / 4);
  }

  /** 0 fresh, 1 at sea water's 35 ‰. */
  public saltTerm(): number {
    return Math.min(1, Math.max(0, this.salinityPpt / 35));
  }

  /**
   * ⭐ The warmth factor: 1 at 10 °C, doubling every 10 °C. Microbial
   * mechanisms (rot, mold) stop at or below freezing; corrosion slows by
   * the same law and never quite stops.
   */
  public warmthFor(mechanism: DecayMechanism): number {
    const microbial = mechanism === 'rot' || mechanism === 'mold';
    if (microbial && this.temperatureC <= 0) return 0;
    return Math.pow(Q10, (this.temperatureC - REFERENCE_C) / 10);
  }

  /**
   * ⭐ The multiplier a material's `perYear` is folded against (D7):
   *
   *   - corrosion = wetness × oxygen × (1 + 3·salt)
   *   - rot = oxygen × damp × (1 − acid) × (1 − 0.7·salt), damp = wetness
   *     from the moisture threshold, else 0
   *   - mold = oxygen × wetness in damp air (not dry, not under water)
   *   - frost, fade = 0 (frost is authored only; fade is the dye's, by the
   *     sun law on `DyedMixin` — D8)
   *
   * each times the warmth factor.
   */
  public driverFor(mechanism: DecayMechanism): number {
    const base = this.baseDriver(mechanism);
    return base <= 0 ? 0 : base * this.warmthFor(mechanism);
  }

  private baseDriver(mechanism: DecayMechanism): number {
    switch (mechanism) {
      case 'corrosion':
        return this.wetness * this.oxygen * (1 + 3 * this.saltTerm());
      case 'rot': {
        const damp = this.wetness >= ROT_WETNESS_FLOOR ? this.wetness : 0;
        return this.oxygen * damp * (1 - this.acidTerm()) * (1 - 0.7 * this.saltTerm());
      }
      case 'mold':
        return this.wetness >= MOLD_WETNESS.from && this.wetness < MOLD_WETNESS.below
          ? this.oxygen * this.wetness
          : 0;
      case 'frost':
      case 'fade':
        return 0;
    }
  }
}
