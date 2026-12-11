/**
 * HouseCount — *one house's count of one vote at one moment* (floor D10):
 * how much weight stands behind support and behind oppose, how much of the
 * house has taken a position at all, whether that is a quorum, whether the
 * vote carries — and, with the ballots as they stand, the first moment it
 * would.
 *
 * The rule, every term the requirements' (Questions 3; G6):
 *
 * - a ballot weighs `scalar × clamp01((atS − sinceS) / buildPeriodS)` — its
 *   holder's standing in the house's stock, ramped over the build period
 *   from the game second it took its answer (a changed answer restarts
 *   `sinceS`; the same answer cast again keeps it);
 * - `present` is the scalars of everyone holding support or oppose, with
 *   no ramp — there is no abstention;
 * - `total` is the house's roll: every member's scalar;
 * - `quorumMet = total > 0 ∧ present ≥ quorumShare × total` (an empty house
 *   has no quorum);
 * - `carries = quorumMet ∧ support > oppose ∧ support ≥ carryShare × total`.
 *
 * A ballot whose holder is not on the roll (no standing in this stock)
 * weighs nothing and is not present: it is skipped (P3), and listed nowhere.
 *
 * ⭐ Pure: built from the rows, the roll and the rule's numbers, never
 * reading the store or the clock. The times are game seconds (D12).
 *
 * Module category: a named value object (`lib/vote/` — the vote's counting
 * rules). Built (`new HouseCount(ballots, roll, rule)`) by
 * `VoteLogic.houseCount`; it replaced the conviction store's tally.
 */

/** One position as the count reads it: whose, which answer (1 support, 2 oppose), held since when. */
export interface HouseBallot {
  /** The holder's identity path — the key their standing is under. */
  readonly subject: string;
  /** 1 is support (the vote's first answer), 2 is oppose (its second). */
  readonly answer: number;
  /** The game second the holder took this answer. */
  readonly sinceS: number;
}

/** One member of a house's roll: their standing in its stock. */
export interface HouseMember {
  readonly subject: string;
  readonly scalar: number;
}

/** The rule a house counts by — its two shares and its ramp, and the moment counted. */
export interface HouseRule {
  /** Support must reach this share of the house's total weight (and exceed oppose). */
  readonly carryShare: number;
  /** This share of the house's total weight must hold support or oppose. */
  readonly quorumShare: number;
  /** Game seconds for a position to reach its full weight. */
  readonly buildPeriodS: number;
  /** The game second counted. */
  readonly atS: number;
}

/** One named position in the count: whose, which side, its standing, and its weight now. */
export interface HouseRow {
  readonly subject: string;
  readonly answer: number;
  readonly scalar: number;
  readonly weight: number;
  readonly sinceS: number;
}

/** The answer that is support; the one that is oppose. */
const SUPPORT = 1;
const OPPOSE = 2;

export class HouseCount {
  /** The house's whole weight — every member's scalar. */
  public readonly total: number;
  /** The scalars of everyone holding support or oppose. */
  public readonly present: number;
  /** The weight behind support now. */
  public readonly support: number;
  /** The weight behind oppose now. */
  public readonly oppose: number;
  /** Every counted position, heaviest first. */
  public readonly rows: readonly HouseRow[];
  private readonly rule: HouseRule;
  /** What was counted, kept to count again at another moment ({@link at}). */
  private readonly ballots: readonly HouseBallot[];
  private readonly roll: readonly HouseMember[];

  /** Count `ballots` against `roll` by `rule` (floor D10). */
  constructor(ballots: readonly HouseBallot[], roll: readonly HouseMember[], rule: HouseRule) {
    this.ballots = ballots;
    this.roll = roll;
    const scalars = new Map<string, number>();
    let total = 0;
    for (const m of roll) {
      if (!(m.scalar > 0)) continue;
      scalars.set(m.subject, m.scalar);
      total += m.scalar;
    }
    const rows: HouseRow[] = [];
    for (const b of ballots) {
      if (b.answer !== SUPPORT && b.answer !== OPPOSE) continue;
      const scalar = scalars.get(b.subject);
      if (scalar === undefined) continue;
      rows.push({
        subject: b.subject,
        answer: b.answer,
        scalar,
        sinceS: b.sinceS,
        weight: scalar * HouseCount.ramp(rule.atS, b.sinceS, rule.buildPeriodS),
      });
    }
    rows.sort((a, b) => b.weight - a.weight || b.scalar - a.scalar);
    const sum = (answer: number): number =>
      rows.filter((r) => r.answer === answer).reduce((acc, r) => acc + r.weight, 0);
    this.total = total;
    this.present = rows.reduce((acc, r) => acc + r.scalar, 0);
    this.support = sum(SUPPORT);
    this.oppose = sum(OPPOSE);
    this.rows = rows;
    this.rule = rule;
  }

  /** The weight a quorum needs: `quorumShare × total`. */
  public quorumNeeded(): number {
    return this.rule.quorumShare * this.total;
  }

  /**
   * Has enough of the house taken a position? ⚠ A house with no weight at
   * all has no quorum (nothing of it can take a position) — not a quorum
   * of nothing: the Labor House has no faucet at go-live (floor W4).
   */
  public quorumMet(): boolean {
    return this.total > 0 && this.present >= this.quorumNeeded();
  }

  /** Does the vote carry now? */
  public carries(): boolean {
    return HouseCount.carriesWith(this.quorumMet(), this.support, this.oppose, this.total, this.rule.carryShare);
  }

  /**
   * ⭐ The earliest game second, at or after the moment counted, at which
   * the vote carries with the ballots as they stand — or null if it never
   * will. Quorum does not move with time (presence has no ramp), so a vote
   * short of one never carries; otherwise support and oppose are piecewise
   * linear in time, bending only where a ramp ends, so each piece is solved
   * in closed form and the answer is a whole second (the count at it
   * carries).
   */
  public nextCrossingS(): number | null {
    if (!this.quorumMet()) return null;
    const { atS } = this.rule;
    if (this.carries()) return atS;
    const bends = new Set<number>();
    for (const r of this.rows) {
      const end = r.sinceS + this.rule.buildPeriodS;
      if (r.sinceS > atS) bends.add(r.sinceS);
      if (end > atS) bends.add(end);
    }
    const edges = [atS, ...[...bends].sort((a, b) => a - b), Number.POSITIVE_INFINITY];
    for (let i = 0; i + 1 < edges.length; i++) {
      const found = this.crossingWithin(edges[i]!, edges[i + 1]!);
      if (found !== null) return found;
    }
    return null;
  }

  /** The count at another moment — the same ballots and roll, the rule's clock moved to `atS`. */
  public at(atS: number): HouseCount {
    return new HouseCount(this.ballots, this.roll, { ...this.rule, atS });
  }

  /**
   * The earliest whole second in `[from, to)` at which the vote carries, or
   * null. Inside the piece both margins are linear — `support − oppose`
   * (must be > 0) and `support − carryShare × total` (must be ≥ 0) — so
   * the set where both hold is one interval; its lower end, rounded up to
   * a whole second, is checked by counting there.
   */
  private crossingWithin(from: number, to: number): number | null {
    const a = this.at(from);
    const probe = Number.isFinite(to) ? (from + to) / 2 : from + 1;
    const b = this.at(probe);
    const dt = probe - from;
    const f0 = a.support - a.oppose;
    const fs = (b.support - b.oppose - f0) / dt;
    const g0 = a.support - this.rule.carryShare * this.total;
    const gs = (b.support - this.rule.carryShare * this.total - g0) / dt;
    // The lower end of each half-line, or null when the margin never holds in the piece.
    const lowF = HouseCount.firstAtOrAfter(from, f0, fs);
    const lowG = HouseCount.firstAtOrAfter(from, g0, gs);
    if (lowF === null || lowG === null) return null;
    const low = Math.max(lowF, lowG, from);
    // A whole second at the edge may round either way in floating point:
    // try the one at it and the two after, and let the count decide.
    const first = Math.ceil(low - 1e-6);
    for (const t of [first, first + 1, first + 2]) {
      if (t < from || t >= to) continue;
      if (this.at(t).carries()) return t;
    }
    return null;
  }

  /**
   * Where a linear margin `m(t) = m0 + slope × (t − from)` first reaches
   * zero at or after `from`, when it climbs; `from` when it already holds;
   * null when it never does in the piece (a falling or flat margin below
   * zero). The strict/loose edge is settled by the caller's count.
   */
  private static firstAtOrAfter(from: number, m0: number, slope: number): number | null {
    if (m0 > 0) return from;
    if (slope <= 0) return m0 === 0 && slope === 0 ? from : null;
    return from + -m0 / slope;
  }

  private static carriesWith(quorumMet: boolean, support: number, oppose: number, total: number, carryShare: number): boolean {
    return quorumMet && support > oppose && support >= carryShare * total;
  }

  /** How far up its ramp a position held since `sinceS` is at `atS`: 0 to 1. A zero period is full at once. */
  private static ramp(atS: number, sinceS: number, buildPeriodS: number): number {
    if (!(buildPeriodS > 0)) return atS >= sinceS ? 1 : 0;
    return Math.min(1, Math.max(0, (atS - sinceS) / buildPeriodS));
  }
}
