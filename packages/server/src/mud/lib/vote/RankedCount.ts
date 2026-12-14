/**
 * RankedCount — *the rounds of a weighted ranked count* (floor D30, E2): a
 * Speaker election counted by weighted ranked choice.
 *
 * Each round, every ballot stands behind its highest-ranked answer still
 * in the count, with its weight. An answer holding **more than half** of
 * the weight still standing behind someone wins. Otherwise the answers
 * with the least weight — every one tied at the bottom, together — are
 * dropped and the next round is counted. When the answers left are all
 * level, they are **tied** (the election runs them off: D30). A ballot
 * whose every ranked answer has been dropped is **exhausted**: it stands
 * behind no one, and the majority is of the weight still standing.
 *
 * ⭐ G5: the weight of a ballot is measured at the close — the caller
 * pairs each ranking with its holder's standing *then*, in memory — and
 * what this keeps is each round's totals: never a name, never one
 * ballot's weight. A count with no weight at all (an empty ballot box, or
 * only holders with no standing) has no rounds, no winner and no tie.
 *
 * ⭐ Pure: the rankings and weights in, the rounds out.
 *
 * Module category: a named value object (`lib/vote/`).
 */

import type { RankedRound } from './Vote';

/** One ballot as the count reads it: the answers in the order ranked (1 is the first answer), and its weight. */
export interface RankedBallot {
  readonly ranking: readonly number[];
  readonly weight: number;
}

export class RankedCount {
  /** Every round counted, the deciding one last. */
  public readonly rounds: readonly RankedRound[];

  /** Count `ballots` over `answers` answers (numbered from 1). */
  constructor(ballots: readonly RankedBallot[], answers: number) {
    this.rounds = RankedCount.roundsOf(ballots, answers);
  }

  private static roundsOf(ballots: readonly RankedBallot[], answers: number): RankedRound[] {
    const weighed = ballots.filter((b) => b.weight > 0 && b.ranking.length > 0);
    if (weighed.length === 0) return [];
    const continuing = new Set<number>();
    for (let a = 1; a <= answers; a++) continuing.add(a);
    const rounds: RankedRound[] = [];
    for (;;) {
      const totals = new Array<number>(answers).fill(0);
      let exhausted = 0;
      for (const b of weighed) {
        const choice = b.ranking.find((a) => continuing.has(a));
        if (choice === undefined) exhausted += b.weight;
        else totals[choice - 1]! += b.weight;
      }
      const standing = [...continuing];
      const behind = standing.reduce((acc, a) => acc + totals[a - 1]!, 0);
      const top = standing.find((a) => totals[a - 1]! * 2 > behind);
      if (top !== undefined || standing.length === 1) {
        rounds.push({ totals, exhausted, dropped: [], winner: top ?? standing[0]!, tied: [] });
        return rounds;
      }
      const least = Math.min(...standing.map((a) => totals[a - 1]!));
      const bottom = standing.filter((a) => totals[a - 1] === least);
      if (bottom.length === standing.length) {
        rounds.push({ totals, exhausted, dropped: [], winner: null, tied: [...bottom].sort((x, y) => x - y) });
        return rounds;
      }
      rounds.push({ totals, exhausted, dropped: [...bottom].sort((x, y) => x - y), winner: null, tied: [] });
      for (const a of bottom) continuing.delete(a);
    }
  }

  /**
   * The answer that won, or null — a tie, or nothing to count. (A closed
   * vote's kept rounds say the same on their last round.)
   */
  public winner(): number | null {
    return this.rounds.at(-1)?.winner ?? null;
  }

  /** The answers left level in the last round (a runoff among them), or none. */
  public tied(): readonly number[] {
    return this.rounds.at(-1)?.tied ?? [];
  }

  /** Was there no weight to count at all — an empty ballot box? */
  public isEmpty(): boolean {
    return this.rounds.length === 0;
  }
}
