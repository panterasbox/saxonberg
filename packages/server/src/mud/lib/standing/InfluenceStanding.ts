/**
 * InfluenceStanding — the cross-stock output shape of the influence
 * substrate: a subject's measured standing in one stock, carrying the
 * `stock` identity tag and its qualitative `band`.
 *
 * This is the **shared three-stock contract** made concrete. Every stock
 * (consumer / capital / producer) emits this same shape, read uniformly by
 * the future chamber-weighting; only the `stock` tag and the faucet that
 * produced `scalar` differ. The contract lives here at the standing/band
 * layer — never at the formula layer (capital is linear in net dollars, not
 * `engagement × quality`, so a shared formula would not fit). Homed in
 * `lib/standing/` (the consumer-influence measurement substrate)
 * rather than a single-module `lib/influence/`.
 *
 * Immutable value object. `scalar` is the raw influence magnitude (host-
 * internal / reserved for the eventual ballot); `band` is the player-facing
 * representation (register D6).
 */

import { Band } from './Band';

/**
 * The three influence stocks: `consumer` (play), `producer` (make) and
 * `capital` (fund — the capital ledger of real-dollar support).
 */
export type Stock = 'consumer' | 'capital' | 'labor';

/** A chamber as a person names it — Play, Make, Fund (`standing`'s argument). */
export type Chamber = 'play' | 'make' | 'fund';

/** Each chamber's stock: the one vocabulary for the words and the engine. */
export const STOCK_OF_CHAMBER: Readonly<Record<Chamber, Stock>> = { play: 'consumer', make: 'labor', fund: 'capital' };

/** Each stock's chamber, the other way. */
export const CHAMBER_OF_STOCK: Readonly<Record<Stock, Chamber>> = { consumer: 'play', labor: 'make', capital: 'fund' };

/**
 * ⭐ One entry of a stock's warmed read index (db-performance D5): the
 * figure a scoring pass computed and the instant it computed it at, so a
 * read decays it to now — an idle subject needs no pass for its standing
 * to fall. `at` absent: read flat (a test seam, or a row written before
 * the instant was kept). Participation and producer keep real-time ms;
 * renown keeps game seconds and the three sums its figure is built from.
 */
export interface StandingPoint {
  value: number;
  at?: number;
}

export class InfluenceStanding {
  constructor(
    public readonly subject: string,
    public readonly stock: Stock,
    public readonly scalar: number,
    public readonly band: Band
  ) {}

  /**
   * Whether there is any standing here at all — `standing` says *none yet*
   * for a stock with nothing in it rather than a band (floor D109).
   */
  isNone(): boolean {
    return this.scalar <= 0;
  }

  /** A neutral, zero standing tagged with `stock`. */
  static zero(subject: string, stock: Stock): InfluenceStanding {
    return new InfluenceStanding(subject, stock, 0, Band.fromScalar(0));
  }
}
