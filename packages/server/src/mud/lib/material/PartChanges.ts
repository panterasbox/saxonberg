/**
 * PartChanges — ⭐⭐ **what heat does to one PART of a food**: a material's
 * flavor changes, run on the onion in the stew and never on the stew.
 *
 * How far each has gone is on the makeup entry (`CompositionEntry.changes`), so
 * everything here is asked with those extents and hands back new ones. Cooking,
 * browning, caramelizing and charring are the row's own `kinetics:` entries with a
 * `flavor:` ({@link Kinetics.parts}); this is the arithmetic over them. What a good
 * undergoes as a whole stays with {@link Kinetics}.
 */

import type { Piecewise } from '../Trajectory';
import type { KineticChange, RawNotes } from './Kinetics';

/** `fades: [smells]`: everything the row itself smells of. */
export const OWN_SMELLS = 'smells';
/** The change that is cooking, as the food kinds' rows key it. */
const COOKING = 'cooking';
/** How far along it is before a thing stops being raw. */
const HALF_COOKED = 0.5;

/** How far each change has gone in one part; `undefined` for one no heat has touched. */
export type PartExtents = Readonly<Record<string, number>> | undefined;

export class PartChanges {
  constructor(private readonly flavored: readonly KineticChange[]) {}

  /**
   * Whether heat has cooking still to do in a part whose changes have gone as
   * far as `extents`: raw meat, and not the flour of a loaf. Matter no cooking
   * is written for has none to do.
   */
  public isUncooked(extents: PartExtents): boolean {
    return this.flavored.some((c) => c.getKey() === COOKING && (extents?.[COOKING] ?? 0) < HALF_COOKED);
  }

  /**
   * ⭐ Move ONE part's flavor changes along a temperature trajectory:
   * `extents` is its makeup entry's `changes`. Hands the same record back when
   * nothing moved, so a cold larder writes nothing.
   */
  public advancePart(
    extents: PartExtents,
    trajectory: Piecewise,
    ceilingK = Number.POSITIVE_INFINITY,
  ): PartExtents {
    let next = extents;
    for (const c of this.flavored) {
      const had = extents?.[c.getKey()] ?? 0;
      const hours = trajectory.integrate((k) => c.rateAt(Math.min(k, ceilingK)), 8) / 3_600;
      const extent = c.advance(had, hours);
      if (Math.abs(extent - had) > 1e-6) next = { ...next, [c.getKey()]: extent };
    }
    return next;
  }

  /**
   * ⭐ What matter that tastes of `tastes` and smells of `smells` raw is like
   * once its changes have gone as far as `extents`: each change in the row's
   * order fades what is there and adds what it brings, so a char can take
   * away what the browning had given.
   */
  public flavorOf(raw: RawNotes, extents: PartExtents): RawNotes {
    if (extents === undefined) return raw;
    const tastes = new Map(raw.tastes.map((t) => [t.type, t.amount]));
    const smells = new Map(raw.smells.map((s) => [s.aroma, s.strength]));
    const sensations = new Map(raw.sensations.map((s) => [s.type, s.amount]));
    for (const c of this.flavored) {
      const flavor = c.getFlavor();
      if (flavor === null) continue;
      const after = flavor.after ?? 0;
      const x = ((extents[c.getKey()] ?? 0) - after) / (1 - after);
      if (!(x > 0)) continue;
      for (const note of flavor.fades ?? []) {
        const gone = note === OWN_SMELLS ? raw.smells.map((s) => s.aroma) : [note];
        for (const g of gone) {
          for (const into of [tastes, smells, sensations]) {
            const had = into.get(g);
            if (had !== undefined) into.set(g, had * (1 - x));
          }
        }
      }
      for (const gain of flavor.gains ?? []) {
        const into = gain.taste !== undefined ? tastes : gain.sensation !== undefined ? sensations : smells;
        const note = gain.taste ?? gain.sensation ?? gain.aroma ?? '';
        into.set(note, (into.get(note) ?? 0) + gain.amount * x);
      }
    }
    return {
      tastes: [...tastes].map(([type, amount]) => ({ type, amount })).filter((t) => t.amount > 0),
      smells: [...smells].map(([aroma, strength]) => ({ aroma, strength })).filter((s) => s.strength > 0),
      sensations: [...sensations].map(([type, amount]) => ({ type, amount })).filter((s) => s.amount > 0),
    };
  }
}
