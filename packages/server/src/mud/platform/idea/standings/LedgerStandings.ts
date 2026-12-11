/**
 * LedgerStandings — the self-warming home of the capital standing fold
 * (capital-faucet D3): the fourth `*Standings` singleton, stood at boot as
 * `StandingApi`'s declared need.
 *
 * It holds, in memory, everything the capital ledger folds into: the units
 * each holder (a platform identity) has earned, per era; the Compact
 * subject each holder answers to (derived from who has linked it — never
 * stored on a line, D2); each era's weight; the terms' state (the newest
 * `post` or `withdraw` line — posting is the switch, D8); and the ledger's
 * bookkeeping (the last line number, what each line's match and reversal
 * are). `StandingApi`'s declared need stands it and calls {@link warm}, which
 * folds the whole ledger — no `onCreate` (the ceiling). The login listener
 * the founding-supporter deed rides (D12) is the Api's.
 *
 * The fold is read synchronously — the Capital House count and `standing`
 * read the SAME map, so they cannot disagree. `StandingLogic` is its only
 * writer and reader (the {@link LedgerFold} is handed to nobody else).
 */

import { Idea } from '../../../lib/stuff/Idea';
import type { Stock } from '../../../lib/standing/InfluenceStanding';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { StuffApi } from '../../../api/stuff';
import { StandingLogic } from '../api/StandingLogic';
import type { VetoResult } from '../../../lib/errors';
import type { EvictionContext } from '../../../lib/stuff/Stuff';

/** The terms' state, as the newest `post` / `withdraw` line says. */
export type TermsState =
  | { state: 'draft' }
  | { state: 'posted'; version: number; rate: number; era: string; at: number; edition: string; line: number }
  | { state: 'withdrawn'; version: number; at: number; line: number };

/**
 * The capital ledger, folded (see the module header). A plain value the
 * singleton owns; every field is the logic's to read and move.
 */
export class LedgerFold {
  /** `<stock>|<holder>` → era → centi-units. */
  readonly units = new Map<string, Map<string, number>>();
  /** Holder → the Compact subject it answers to (null: nobody). */
  readonly answers = new Map<string, string | null>();
  /** Era → weight (absent → 1 until a row says otherwise). */
  readonly eraWeight = new Map<string, number>();
  /** A minted gift's line → its match's line. */
  readonly matchOf = new Map<number, number>();
  /** A reversed line → the reversal's line. */
  readonly reversedBy = new Map<number, number>();
  /** A line → its holder, for every line that carries units. */
  readonly holderOf = new Map<number, string>();
  /** Holder → the broadcast its first minted gift was given during (the deed's words, D12). */
  readonly firstMinted = new Map<string, string>();
  terms: TermsState = { state: 'draft' };
  /** Posts ever made (the next version is this + 1). */
  posts = 0;
  /** The highest line number written. */
  lastN = 0;
  /** The plus one has been written. */
  plusOne = false;
  /** The fold has read the ledger since the process started. */
  warmed = false;
  /** The edition the newest post froze (kept after a withdrawal). */
  lastEdition = '';
  /** The zone the last broadcast dated its lines in (D15). */
  zone: string | null = null;

  /** Forget everything (a recompute starts here). */
  clear(): void {
    this.units.clear();
    this.answers.clear();
    this.eraWeight.clear();
    this.matchOf.clear();
    this.reversedBy.clear();
    this.holderOf.clear();
    this.firstMinted.clear();
    this.terms = { state: 'draft' };
    this.posts = 0;
    this.lastN = 0;
    this.plusOne = false;
    this.warmed = false;
    this.lastEdition = '';
    this.zone = null;
  }

  /** Add `centi` units to `holder` in `stock`'s chamber, in `era` ('' — none, weight 1). */
  add(stock: Stock, holder: string, era: string, centi: number): void {
    const key = `${stock}|${holder}`;
    let byEra = this.units.get(key);
    if (!byEra) this.units.set(key, (byEra = new Map()));
    byEra.set(era, (byEra.get(era) ?? 0) + centi);
  }

  /** A holder's weighted units in `stock` (centi-units × era weight). */
  weighted(stock: Stock, holder: string): number {
    let total = 0;
    for (const [era, centi] of this.units.get(`${stock}|${holder}`) ?? []) total += centi * (this.eraWeight.get(era) ?? 1);
    return total;
  }

  /** A subject's weighted units in `stock`, over every holder that answers to it. */
  weightedForSubject(subject: string, stock: Stock): number {
    let total = 0;
    for (const [holder, answer] of this.answers) if (answer === subject) total += this.weighted(stock, holder);
    return total;
  }
}

const CapitalLogicOnly = SecurityPolicies.FromModule('/platform/idea/api/StandingLogic#StandingLogic');

const CapitalStandingsBase = Idea;

export default class LedgerStandings extends CapitalStandingsBase {
  private readonly foldState = new LedgerFold();

  /** Residency veto — it holds the fold; a culled singleton would read zero. */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  public canDestruct(): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  /** Fold the whole ledger (idempotent). The login listener is the Api's. */
  public async warm(): Promise<void> {
    // Straight to the logic: this runs INSIDE `StandingApi`'s need, so going
    // back through the Api would ask for the need again.
    await StuffApi.singletonSync('/platform/idea/api/standing', () => new StandingLogic()).recompute();
  }

  /** Has the fold read the ledger since the process started? (The need's idempotence.) */
  public isWarm(): boolean {
    return this.foldState.warmed;
  }

  /** The fold — the ledger logic's alone. */
  @CallSecurity(CapitalLogicOnly)
  public getFold(): LedgerFold {
    return this.foldState;
  }
}
