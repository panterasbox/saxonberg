/**
 * MakeupFold — ⭐ **several makeups becoming one**, the arithmetic behind every
 * pour, mix, cast and craft: shares add by weight, and what heat did to a
 * share is averaged over the matter it was done to.
 *
 * ⭐ That average is why a seared cutlet dropped in a stew stays seared, and
 * why a raw onion added late drags the pot's onion back toward raw: the two
 * onions are one entry, half of it cooked.
 *
 * The weight is whatever the caller folds by (kilograms, liters, a share);
 * {@link entries} divides by the total it is given.
 */

import type { CompositionEntry } from './Mixture';

/** The smallest share worth keeping. */
const EPSILON = 1e-6;

export class MakeupFold {
  private readonly parts = new Map<string, { weight: number; changed: Record<string, number> }>();

  /** Add one entry, at `weight` for the whole it is a fraction of. */
  public add(entry: CompositionEntry, weight: number): void {
    const share = entry.fraction * weight;
    const had = this.parts.get(entry.materialPath) ?? { weight: 0, changed: {} };
    had.weight += share;
    for (const [key, extent] of Object.entries(entry.changes ?? {})) {
      had.changed[key] = (had.changed[key] ?? 0) + extent * share;
    }
    this.parts.set(entry.materialPath, had);
  }

  /** Everything added, in weight. */
  public total(): number {
    let sum = 0;
    for (const p of this.parts.values()) sum += p.weight;
    return sum;
  }

  /** The one makeup, each share over `total`; an entry no heat touched carries no `changes`. */
  public entries(total = 1): CompositionEntry[] {
    const out: CompositionEntry[] = [];
    for (const [materialPath, { weight, changed }] of this.parts) {
      const fraction = weight / total;
      if (!(fraction > EPSILON)) continue;
      const changes: Record<string, number> = {};
      for (const [key, sum] of Object.entries(changed)) {
        const extent = Math.min(1, sum / weight);
        if (extent > EPSILON) changes[key] = extent;
      }
      out.push(
        Object.keys(changes).length > 0
          ? { materialPath, fraction, changes }
          : { materialPath, fraction },
      );
    }
    return out;
  }
}
