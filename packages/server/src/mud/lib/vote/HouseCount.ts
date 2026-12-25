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
 *   from the real second it took its answer (a changed answer restarts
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
 * ⭐ The method (standing W10, the Votes Act 4.1–4.5, D35–D36): a rule may
 * name how its house counts. `standing` (4.4) is the above; `heads` (4.5)
 * is the same arithmetic over a roll of ones; the **double majority** (4.1)
 * also needs more heads for than against, a head being a counted ballot
 * whose holder's own scalar is at least the head floor (no ramp, so the
 * head test does not move with time). A rule with no method counts by
 * standing alone — a bill seconded before the method was stamped.
 *
 * ⭐ A ballot may be a delegation's (the Votes Act art. 5): `via` names the
 * delegate whose position it follows, and `share` the part of it that
 * counts — the cap scales every delegation a delegate carries evenly
 * (`Delegations.resolve`). A ballot weighs and is present by its share; a
 * head is a head whatever its share (the delegator's own standing).
 *
 * ⭐ Pure: built from the rows, the roll and the rule's numbers, never
 * reading the store or the clock. The times are real seconds since the epoch (front-page D1).
 *
 * Module category: a named value object (`lib/vote/` — the vote's counting
 * rules). Built (`new HouseCount(ballots, roll, rule)`) by
 * `VoteLogic.houseCount`; it replaced the conviction store's tally.
 */

import type { CountingKind } from '../governance/Law';

/** One position as the count reads it: whose, which answer (1 support, 2 oppose), held since when. */
export interface HouseBallot {
  /** The holder's identity path — the key their standing is under. */
  readonly subject: string;
  /** 1 is support (the vote's first answer), 2 is oppose (its second). */
  readonly answer: number;
  /** The real second the holder took this answer. */
  readonly sinceS: number;
  /** The part of it that counts, 0 to 1 — a delegation scaled by the cap (art. 5.3); absent, all of it. */
  readonly share?: number;
  /** The delegate whose position it follows (their identity path) — absent for the holder's own. */
  readonly via?: string;
}

/** How a house counts (the Votes Act 4.1, 4.4, 4.5): its kind, and the standing a head needs. */
export interface HouseMethod {
  readonly kind: CountingKind;
  /** The scalar a ballot's holder needs to count as a head (4.2); null: every ballot is one. */
  readonly headFloor: number | null;
}

/** Which test a count fails (4.1: *the count says which test a measure failed*), or null when it carries. */
export type FailedBy = 'standing' | 'head' | 'quorum' | null;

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
  /** Real seconds for a position to reach its full weight. */
  readonly buildPeriodS: number;
  /** The real second counted. */
  readonly atS: number;
  /** How the house counts; absent, by standing alone. */
  readonly method?: HouseMethod;
}

/** One named position in the count: whose, which side, its standing, and its weight now. */
export interface HouseRow {
  readonly subject: string;
  readonly answer: number;
  readonly scalar: number;
  readonly weight: number;
  readonly sinceS: number;
  /** The part of it that counts (1 for a holder's own). */
  readonly share: number;
  /** The delegate it follows, for a delegation's ballot. */
  readonly via?: string;
}

/** One step of a count's certification chain ({@link HouseCount.walk}): a crossing, a void, or the certification (with the count at it). */
export type CountStep =
  | { readonly kind: 'crossed'; readonly atS: number }
  | { readonly kind: 'voided'; readonly atS: number }
  | { readonly kind: 'certified'; readonly atS: number; readonly count: HouseCount };

/** A walk of the chain: its steps, and the next moment anything falls due. */
export interface CountWalk {
  readonly steps: readonly CountStep[];
  readonly nextS: number | null;
}

/** A runaway guard: crossings and voids within one reading (each a whole second apart). */
const MAX_WALK = 64;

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
  /** The heads behind support, and behind oppose (4.1–4.2, 4.5). */
  public readonly headsFor: number;
  public readonly headsAgainst: number;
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
      const share = b.share === undefined ? 1 : Math.min(1, Math.max(0, b.share));
      rows.push({
        subject: b.subject,
        answer: b.answer,
        scalar,
        sinceS: b.sinceS,
        share,
        weight: scalar * share * HouseCount.ramp(rule.atS, b.sinceS, rule.buildPeriodS),
        ...(b.via !== undefined ? { via: b.via } : {}),
      });
    }
    rows.sort((a, b) => b.weight - a.weight || b.scalar - a.scalar);
    const sum = (answer: number): number =>
      rows.filter((r) => r.answer === answer).reduce((acc, r) => acc + r.weight, 0);
    const floor = rule.method?.headFloor ?? null;
    const heads = (answer: number): number => rows.filter((r) => r.answer === answer && (floor === null || r.scalar >= floor)).length;
    this.headsFor = heads(SUPPORT);
    this.headsAgainst = heads(OPPOSE);
    this.total = total;
    this.present = rows.reduce((acc, r) => acc + r.scalar * r.share, 0);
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

  /** Does the vote carry now? A double majority needs both tests (4.1). */
  public carries(): boolean {
    return (
      HouseCount.carriesWith(this.quorumMet(), this.support, this.oppose, this.total, this.rule.carryShare) &&
      (this.rule.method?.kind !== 'double-majority' || this.carriesByHead())
    );
  }

  /** The test by standing alone: support outweighs oppose and reaches its share of the house. */
  public carriesByStanding(): boolean {
    return this.support > this.oppose && this.support >= this.rule.carryShare * this.total;
  }

  /** The test by head: more heads for than against (4.1, 4.5). */
  public carriesByHead(): boolean {
    return this.headsFor > this.headsAgainst;
  }

  /** How the house counts — absent from the rule, by standing alone. */
  public methodKind(): CountingKind {
    return this.rule.method?.kind ?? 'standing';
  }

  /**
   * ⭐ Which test the count fails now (4.1: *the count says which test a
   * measure failed*) — `quorum` before either, `standing` before `head`
   * where both fail; a house counting by head fails by head. Null when it
   * carries.
   */
  public failedBy(): FailedBy {
    if (this.carries()) return null;
    if (!this.quorumMet()) return 'quorum';
    const kind = this.methodKind();
    if (kind === 'heads') return 'head';
    if (!this.carriesByStanding()) return 'standing';
    return kind === 'double-majority' ? 'head' : 'standing';
  }

  /**
   * ⭐ The earliest real second, at or after the moment counted, at which
   * the vote carries with the ballots as they stand — or null if it never
   * will. Quorum does not move with time (presence has no ramp), so a vote
   * short of one never carries; otherwise support and oppose are piecewise
   * linear in time, bending only where a ramp ends, so each piece is solved
   * in closed form and the answer is a whole second (the count at it
   * carries).
   */
  public nextCrossingS(): number | null {
    if (!this.quorumMet()) return null;
    // The head test has no ramp: a double majority short of it never carries with these ballots.
    if (this.rule.method?.kind === 'double-majority' && !this.carriesByHead()) return null;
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

  /**
   * ⭐⭐ D15's chain, walked from where a record stands (N1): with the
   * ballots as they stand, a crossing at the count's next crossing, decided
   * at its window's end — certified if the count still carries then, else
   * void and the count read again from the second after — up to `nowS`.
   * `open` is a crossing already on the record and not yet decided (its
   * deadline, which a release may have moved), or null; `fromS` is where a
   * new crossing may start (the vote's opening, or the second after the
   * last void).
   *
   * ⭐ D74: a crossing is never stamped earlier than `notBeforeS` — the
   * last moment the record was read. The roll is read NOW, so a standing
   * that changed since that reading would otherwise reach back before the
   * change; with the ballots and standings unchanged, the next crossing
   * after a reading that found none is after it anyway, so the floor moves
   * nothing true.
   *
   * Steps in time order, and the next moment anything falls due (null for
   * none). A held count is the caller's to stop before walking.
   */
  public walk(
    fromS: number,
    open: { crossedAtS: number; deadlineS: number } | null,
    nowS: number,
    windowS: number,
    notBeforeS: number,
  ): CountWalk {
    const steps: CountStep[] = [];
    let crossing = open;
    let from = fromS;
    for (let step = 0; step < MAX_WALK; step++) {
      if (crossing !== null) {
        if (crossing.deadlineS > nowS) return { steps, nextS: crossing.deadlineS };
        const at = this.at(crossing.deadlineS);
        if (at.carries()) {
          steps.push({ kind: 'certified', atS: crossing.deadlineS, count: at });
          return { steps, nextS: null };
        }
        steps.push({ kind: 'voided', atS: crossing.deadlineS });
        from = crossing.deadlineS + 1;
        crossing = null;
        continue;
      }
      const t = this.at(Math.max(from, notBeforeS)).nextCrossingS();
      if (t === null) return { steps, nextS: null };
      if (t > nowS) return { steps, nextS: t };
      steps.push({ kind: 'crossed', atS: t });
      crossing = { crossedAtS: t, deadlineS: t + windowS };
    }
    throw new Error(`HouseCount.walk: the count crossed and voided ${MAX_WALK} times in one reading`);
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
