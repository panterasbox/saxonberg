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
 * ## Shedding (D10) — a gate, not a switch
 *
 * When the supply cannot carry what is asked, the plan sheds until it can:
 *
 * 1. **posted loads of enrolled premises**, round by round — every enrolled
 *    premises' first choice across the feeder, then every second choice,
 *    the biggest draw first within a round;
 * 2. then **whole premises**, in the utility's order: its classes (a
 *    premises in arrears is in `arrears`, whatever its posture; otherwise
 *    its posture) with the premises drawing the most first within a class
 *    (between streets, the junior street first — their order was written
 *    in advance),
 *    and the premises it NAMES at their named place. A premises in no
 *    class the order names sheds after all of them — **nothing is immune**.
 *
 * At zero supply every premises is shed, a named-last one included.
 * Restoration is the same computation with more supply: nothing here
 * remembers what was shed before.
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

/** One posted load of a premises: an appliance line and what it asks. */
export interface DispatchLine {
  /** The line — the appliances' template path. */
  line: string;
  /** Watts it asks, uncapped. */
  drawW: number;
}

/** A premises as dispatch sees it: what it is asking of the supply. */
export interface DispatchPremises {
  /** The premises extent. */
  extent: string;
  /**
   * Watts asked — its posted draws, capped by its posture. With `lines`
   * given, the plan derives it from them and `ceilingW` instead.
   */
  loadW: number;
  /** Its posted loads, by line — what a line shed takes off it. */
  lines?: readonly DispatchLine[];
  /** Its posture ceiling, W (with `lines`). */
  ceilingW?: number;
  /** Its posture — the class it sheds in (`commercial`, …). */
  band?: string;
  /** In arrears — sheds in the `arrears` class, first. */
  arrears?: boolean;
  /** Enrolled in the utility's demand response. */
  enrolled?: boolean;
  /** Its holder's posted order — line keys, first to go first. */
  order?: readonly string[];
  /**
   * A street's place in its town's lighting order, lowest first (S14):
   * within a class, the junior street (the highest) sheds first.
   */
  seniority?: number | null;
}

/** A posted load switched off for want of supply. */
export interface ShedLine {
  extent: string;
  line: string;
}

export class Dispatch {
  /** Watts asked of the supply. */
  readonly loadW: number;
  /** Watts the supply carries once the plan has shed what it must. */
  readonly servedW: number;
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
  /** Posted loads shed — of enrolled premises not shed whole. */
  readonly shedLines: readonly ShedLine[];
  /** Premises shed whole. */
  readonly shedPremises: readonly string[];
  /** The utility's posted shedding order it was planned under. */
  readonly order: readonly string[];

  /**
   * Plan `premises`' load over `sources`, shedding in `order` — the
   * utility's shedding order (class words and premises extents,
   * `Utility.shedOrder()`) — until what is left fits.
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

    let supply = 0;
    for (const s of usable) supply += s.outputW;

    const books = premises.map((p) => new Asked(p));
    let load = 0;
    for (const b of books) load += b.loadW();
    const shed = this.planShedding(books, supply, order);

    let served = 0;
    for (const b of books) if (!shed.whole.has(b.extent)) served += b.loadW();

    const supplied = new Map<string, number>();
    let remaining = served;
    let marginal: (typeof usable)[number] | null = null;
    for (const s of usable) {
      const take = Math.min(remaining, s.outputW);
      supplied.set(s.path, (supplied.get(s.path) ?? 0) + take);
      remaining -= take;
      if (take > 0) marginal = s;
    }
    // Nothing asked: the next watt would come from the cheapest that can
    // make one.
    if (marginal === null) marginal = usable.find((s) => s.outputW > 0) ?? null;

    this.loadW = load;
    this.servedW = served;
    this.supplyW = supply;
    this.supplied = supplied;
    this.meritOrder = usable.map((s) => s.path);
    this.marginal = marginal?.path ?? null;
    this.marginalRate = marginal?.rate ?? null;
    this.shortW = load > supply ? load - supply : 0;
    this.shedPremises = [...shed.whole];
    this.shedLines = shed.lines.filter((l) => !shed.whole.has(l.extent));
    this.order = [...order];
  }

  /** Is premises `extent` shed whole under this plan? */
  isShedWhole(extent: string): boolean {
    return this.shedPremises.includes(extent);
  }

  /** The lines of premises `extent` shed under this plan (none if shed whole). */
  shedLinesOf(extent: string): string[] {
    return this.shedLines.filter((l) => l.extent === extent).map((l) => l.line);
  }

  /** Watts `path` carries under this plan (0 for a source it does not name). */
  carrying(path: string): number {
    return this.supplied.get(path) ?? 0;
  }

  /** The sources carrying anything, cheapest first. */
  carriers(): string[] {
    return this.meritOrder.filter((p) => this.carrying(p) > 0);
  }

  /**
   * ⭐ The shed plan (D10): posted loads of enrolled premises round by round,
   * then whole premises in the utility's order, until what is left fits.
   */
  private planShedding(
    books: readonly Asked[],
    supplyW: number,
    order: readonly string[],
  ): { lines: ShedLine[]; whole: Set<string> } {
    const lines: ShedLine[] = [];
    const whole = new Set<string>();
    let load = 0;
    for (const b of books) load += b.loadW();

    // At zero supply everything is dark — every premises, named-last too.
    if (!(supplyW > 0)) {
      for (const b of books) whole.add(b.extent);
      return { lines, whole };
    }
    if (load <= supplyW) return { lines, whole };

    // 1. Posted loads of enrolled premises, round by round: every enrolled
    //    premises' first choice, then every second choice, …
    const enrolled = books.filter((b) => b.enrolled);
    let rounds = 0;
    for (const b of enrolled) rounds = Math.max(rounds, b.order.length);
    for (let rank = 0; rank < rounds && load > supplyW; rank++) {
      const round = enrolled
        .map((b) => ({ b, line: b.choice(rank) }))
        .filter((c): c is { b: Asked; line: string } => c.line !== null)
        .map((c) => ({ ...c, relief: c.b.relief(c.line) }))
        // A line whose shedding relieves nothing (its premises sits at its
        // posture ceiling either way) is not switched off for nothing.
        .filter((c) => c.relief > 0)
        .sort((x, y) => y.relief - x.relief || x.b.extent.localeCompare(y.b.extent));
      for (const c of round) {
        if (load <= supplyW) break;
        c.b.shedLine(c.line);
        lines.push({ extent: c.b.extent, line: c.line });
        load -= c.relief;
      }
    }

    // 2. Whole premises, in the utility's order; the biggest draw first
    //    within a class; a named premises at its named place; anything the
    //    order does not reach, last.
    for (const b of this.shedSequence(books, order)) {
      if (load <= supplyW) break;
      const w = b.loadW();
      if (!(w > 0)) continue;
      whole.add(b.extent);
      load -= w;
    }
    return { lines, whole };
  }

  /** Every premises in the order it sheds whole. */
  private shedSequence(books: readonly Asked[], order: readonly string[]): Asked[] {
    const named = new Set(order.filter((w) => w.startsWith('/')));
    // Within a class the biggest draw goes first — except between streets,
    // whose order was written in advance: the junior street first (S14).
    const biggestFirst = (xs: Asked[]): Asked[] =>
      xs.sort(
        (a, b) =>
          (a.seniority !== null && b.seniority !== null ? b.seniority - a.seniority : 0) ||
          b.loadW() - a.loadW() ||
          a.extent.localeCompare(b.extent),
      );
    const out: Asked[] = [];
    const taken = new Set<string>();
    const take = (xs: Asked[]): void => {
      for (const b of xs) {
        if (taken.has(b.extent)) continue;
        taken.add(b.extent);
        out.push(b);
      }
    };
    for (const word of order) {
      if (word.startsWith('/')) {
        take(books.filter((b) => b.extent === word));
      } else {
        take(biggestFirst(books.filter((b) => !named.has(b.extent) && b.cls === word)));
      }
    }
    take(biggestFirst(books.filter((b) => !named.has(b.extent))));
    take(books.filter((b) => named.has(b.extent)));
    return out;
  }
}

/**
 * One premises' ask while a plan sheds: its lines, its ceiling, and what is
 * already shed of it. Module-private working state of the constructor.
 */
class Asked {
  readonly extent: string;
  readonly cls: string;
  readonly enrolled: boolean;
  readonly order: readonly string[];
  readonly seniority: number | null;
  private readonly lines: Map<string, number> | null;
  private readonly ceilingW: number;
  private readonly flatW: number;
  private readonly off = new Set<string>();

  constructor(p: DispatchPremises) {
    this.extent = p.extent;
    this.cls = p.arrears === true ? 'arrears' : p.band ?? '';
    this.enrolled = p.enrolled === true;
    this.order = p.order ?? [];
    this.seniority =
      typeof p.seniority === 'number' && Number.isFinite(p.seniority) ? p.seniority : null;
    this.flatW = Number.isFinite(p.loadW) && p.loadW > 0 ? p.loadW : 0;
    if (p.lines === undefined) {
      this.lines = null;
      this.ceilingW = Infinity;
    } else {
      this.lines = new Map();
      for (const l of p.lines) {
        const w = Number.isFinite(l.drawW) && l.drawW > 0 ? l.drawW : 0;
        this.lines.set(l.line, (this.lines.get(l.line) ?? 0) + w);
      }
      this.ceilingW =
        typeof p.ceilingW === 'number' && Number.isFinite(p.ceilingW) ? p.ceilingW : Infinity;
    }
  }

  /** Watts it asks now — its unshed lines, capped by its posture. */
  loadW(): number {
    if (this.lines === null) return this.flatW;
    let sum = 0;
    for (const [line, w] of this.lines) if (!this.off.has(line)) sum += w;
    return Math.min(sum, this.ceilingW);
  }

  /** Its `rank`-th posted choice (0 first), if that line asks anything and is not yet shed. */
  choice(rank: number): string | null {
    const line = this.order[rank];
    if (line === undefined || this.lines === null || this.off.has(line)) return null;
    return (this.lines.get(line) ?? 0) > 0 ? line : null;
  }

  /** What shedding `line` would take off its load. */
  relief(line: string): number {
    const before = this.loadW();
    this.off.add(line);
    const after = this.loadW();
    this.off.delete(line);
    return before - after;
  }

  shedLine(line: string): void {
    this.off.add(line);
  }
}
