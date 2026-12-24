/**
 * CarriedLoads — ⭐ **a live pathogen load that remembers whose it was**
 * (sanitation D19, F4).
 *
 * A gut infection's waste carries its organism: onto the floor under a
 * `relieve here`, into a chamber pot, onto the hands that used the toilet.
 * Those hands then put it into what they handle. Dirt's own row seeds a
 * pathogen by KIND (`contaminates`) and so cannot say whose it was; this is
 * the other half — organism → `{ load, from, actId }`, where `from` is the
 * identity path of the body it left and `actId` the act it left in.
 *
 * A value object over a plain record (`CarriedRecord`), so it rides a
 * persisted field as data (`Soilable.carried`) with no marshaller, and is
 * wrapped again on the read. Immutable: every operation returns a new one.
 */

import type { PathogenLoads } from '../material/Contaminable';

/** One organism's carried load and its source. */
export interface CarriedLoad {
  /** The load, `[0, 1]`, on the scale `PathogenLoads` uses. */
  load: number;
  /** Identity path of the body it left; `''` once forgotten ({@link CarriedLoads.anonymous}). */
  from: string;
  /** The act it left in, when one was running. */
  actId: string | null;
}

/** The plain shape a field stores: organism key → its carried load. */
export type CarriedRecord = Readonly<Record<string, CarriedLoad>>;

/**
 * ⭐ **Whose hands put it into this food** (sanitation D19), declared here
 * — the `Contaminable` move: the payload carries the state, and its own
 * module knows nothing of hands. Organism → the load the maker's hands
 * passed on and `from` THE MAKER (the hands that carried it, re-sourced
 * at the food: whose gut it first left is the hand's record, not the
 * meal's). Only organisms that survived the making into the batch. Read
 * by the eater's body at exposure (`carriedFrom` on the infection it
 * starts); absent on nearly every payload.
 */
declare module '../bulk/Bulkable' {
  interface BulkPayload {
    handCarried?: CarriedRecord;
  }
}

/** Below this a carried load is gone (the deposit rounding's floor). */
const GONE_BELOW = 1e-4;

export class CarriedLoads {
  private readonly held: Record<string, CarriedLoad>;

  constructor(record: CarriedRecord | null | undefined = {}) {
    const out: Record<string, CarriedLoad> = {};
    for (const [organism, c] of Object.entries(record ?? {})) {
      if (!c || !(c.load >= GONE_BELOW) || typeof c.from !== 'string') continue;
      out[organism] = { load: Math.min(1, c.load), from: c.from, actId: c.actId ?? null };
    }
    this.held = out;
  }

  /** Nothing carried. */
  isEmpty(): boolean {
    return Object.keys(this.held).length === 0;
  }

  /** The organisms carried, by key. */
  organisms(): string[] {
    return Object.keys(this.held).sort();
  }

  /** One organism's carried load, or `null`. */
  get(organism: string): CarriedLoad | null {
    const c = this.held[organism];
    return c ? { ...c } : null;
  }

  /** The plain record, for a field. */
  record(): Record<string, CarriedLoad> {
    const out: Record<string, CarriedLoad> = {};
    for (const [k, c] of Object.entries(this.held)) out[k] = { ...c };
    return out;
  }

  /** As a bare load map (organism → load) — what contact puts into food. */
  loads(): PathogenLoads {
    const out: PathogenLoads = {};
    for (const [k, c] of Object.entries(this.held)) out[k] = c.load;
    return out;
  }

  /**
   * Both together: contact ADDS (the `withInoculum` rule), held to 1; a
   * source is the one whose load is larger, so the read names who put
   * most of it there.
   */
  merge(other: CarriedLoads): CarriedLoads {
    const out = this.record();
    for (const [k, c] of Object.entries(other.record())) {
      const have = out[k];
      if (!have) {
        out[k] = c;
        continue;
      }
      out[k] = {
        load: Math.min(1, have.load + c.load),
        from: c.load > have.load ? c.from : have.from,
        actId: c.load > have.load ? c.actId : have.actId,
      };
    }
    return new CarriedLoads(out);
  }

  /**
   * ⭐ The same organisms and loads, whose they were forgotten (`from` `''`,
   * no act) — what a holder keeps that has no business knowing whose (the
   * sewer's water in transit, P31).
   */
  anonymous(): CarriedLoads {
    const out: Record<string, CarriedLoad> = {};
    for (const [k, c] of Object.entries(this.held)) out[k] = { load: c.load, from: '', actId: null };
    return new CarriedLoads(out);
  }

  /** Every load × `factor` (a wash that took part of the deposit). */
  scaled(factor: number): CarriedLoads {
    const f = Math.max(0, Math.min(1, factor));
    const out: Record<string, CarriedLoad> = {};
    for (const [k, c] of Object.entries(this.held)) out[k] = { ...c, load: c.load * f };
    return new CarriedLoads(out);
  }
}
