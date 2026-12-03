/**
 * Dispatch — ⭐⭐ **one supply's plan at an instant** (power-utility S6, D7).
 *
 * Given what each source on a supply can make and its rate, and what each
 * premises on it is asking for, the plan says how much each source carries:
 * **cheapest first** — the next source takes up what the cheaper ones cannot
 * make — and which source is **marginal** (the dearest one carrying anything,
 * whose rate a moving utility rate follows). With nothing asked of it, the
 * marginal source is the cheapest that can make anything: it is the one
 * that would carry the next watt.
 *
 * A pure computation, built by its constructor: the same inputs always give
 * the same plan, and nothing here reads the world. `GridCatalogue` builds one
 * per trunk whenever a load or a source changes.
 *
 * ⚠ The shed outputs (the posted loads and whole premises switched off when
 * supply is short) are the shedding wave's: the plan carries the shape, and
 * computes the shortfall they will be decided from.
 *
 * A value class in the pack's `lib/` — inherited by nothing, instanced only
 * as a plan.
 */

/** A source as dispatch sees it: what it can make now, and its rate. */
export interface DispatchSource {
  /** The source row's template path. */
  path: string;
  /** Watts it can make now (its cached `outputW`). */
  outputW: number;
  /** Zorkmids a kWh. */
  rate: number;
}

/** A premises as dispatch sees it: what it is asking of the supply. */
export interface DispatchPremises {
  /** The premises extent. */
  extent: string;
  /** Watts asked — its posted draws, capped by its posture. */
  loadW: number;
}

/** A posted load switched off for want of supply (the shedding wave fills it). */
export interface ShedLine {
  extent: string;
  line: string;
}

export class Dispatch {
  /** Watts asked of the supply. */
  readonly loadW: number;
  /** Watts its sources can make, together. */
  readonly supplyW: number;
  /** Watts each source carries, by path — every source named, 0 for none. */
  readonly supplied: ReadonlyMap<string, number>;
  /** The sources in the order they take up load — cheapest first. */
  readonly meritOrder: readonly string[];
  /** The marginal source's path, or `null` when nothing can make anything. */
  readonly marginal: string | null;
  /** The marginal source's rate, or `null` with no marginal source. */
  readonly marginalRate: number | null;
  /** Watts asked that no source can make (0 when supply covers load). */
  readonly shortW: number;
  /** Posted loads shed (the shedding wave's). */
  readonly shedLines: readonly ShedLine[];
  /** Premises shed whole (the shedding wave's). */
  readonly shedPremises: readonly string[];
  /** The utility's posted shedding order it was planned under. */
  readonly order: readonly string[];

  /**
   * Plan `premises`' load over `sources`. `order` is the utility's posted
   * shedding order (class words and extents) — carried for the shedding
   * wave; it does not change who supplies.
   */
  constructor(
    sources: readonly DispatchSource[],
    premises: readonly DispatchPremises[],
    order: readonly string[] = [],
  ) {
    const usable = sources.map((s, i) => ({
      ...s,
      outputW: Number.isFinite(s.outputW) && s.outputW > 0 ? s.outputW : 0,
      i,
    }));
    // Cheapest first; a tie keeps the order the feeder names them in.
    usable.sort((a, b) => a.rate - b.rate || a.i - b.i);

    let load = 0;
    for (const p of premises) {
      if (Number.isFinite(p.loadW) && p.loadW > 0) load += p.loadW;
    }

    const supplied = new Map<string, number>();
    let remaining = load;
    let supply = 0;
    let marginal: (typeof usable)[number] | null = null;
    for (const s of usable) {
      supply += s.outputW;
      const take = Math.min(remaining, s.outputW);
      supplied.set(s.path, (supplied.get(s.path) ?? 0) + take);
      remaining -= take;
      if (take > 0) marginal = s;
    }
    // Nothing asked: the next watt would come from the cheapest that can
    // make one.
    if (marginal === null) marginal = usable.find((s) => s.outputW > 0) ?? null;

    this.loadW = load;
    this.supplyW = supply;
    this.supplied = supplied;
    this.meritOrder = usable.map((s) => s.path);
    this.marginal = marginal?.path ?? null;
    this.marginalRate = marginal?.rate ?? null;
    this.shortW = remaining > 0 ? remaining : 0;
    this.shedLines = [];
    this.shedPremises = [];
    this.order = [...order];
  }

  /** Watts `path` carries under this plan (0 for a source it does not name). */
  carrying(path: string): number {
    return this.supplied.get(path) ?? 0;
  }

  /** The sources carrying anything, cheapest first. */
  carriers(): string[] {
    return this.meritOrder.filter((p) => this.carrying(p) > 0);
  }
}
