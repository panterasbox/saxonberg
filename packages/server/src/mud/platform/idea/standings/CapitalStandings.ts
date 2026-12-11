/**
 * CapitalStandings — the self-warming home of the capital standing fold
 * (capital-faucet D3): the fourth `*Standings` singleton, stood at boot as
 * `CapitalApi`'s declared need.
 *
 * It holds, in memory, everything the capital ledger folds into: the units
 * each holder (a platform identity) has earned, per era; the Compact
 * subject each holder answers to (derived from who has linked it — never
 * stored on a line, D2); each era's weight; the terms' state (the newest
 * `post` or `withdraw` line — posting is the switch, D8); and the ledger's
 * bookkeeping (the last line number, what each line's match and reversal
 * are). `CapitalApi`'s declared need stands it and calls {@link warm}, which
 * folds the whole ledger (`CapitalApi.recompute`) and arms the login listener
 * the founding-supporter deed rides (D12) — no `onCreate` (the ceiling).
 *
 * The fold is read synchronously — the Capital House count and `standing`
 * read the SAME map, so they cannot disagree. `CapitalLogic` is its only
 * writer and reader (the {@link CapitalFold} is handed to nobody else).
 */

import { Idea } from '../../../lib/stuff/Idea';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { StuffApi } from '../../../api/stuff';
import { CapitalLogic } from '../api/CapitalLogic';
import type { VetoResult } from '../../../lib/errors';
import type { EvictionContext } from '../../../lib/stuff/Stuff';

/** The terms' state, as the newest `post` / `withdraw` line says. */
export type CapitalTermsState =
  | { state: 'draft' }
  | { state: 'posted'; version: number; rate: number; era: string; at: number; edition: string; line: number }
  | { state: 'withdrawn'; version: number; at: number; line: number };

/**
 * The capital ledger, folded (see the module header). A plain value the
 * singleton owns; every field is the logic's to read and move.
 */
export class CapitalFold {
  /** Holder → era → centi-units. */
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
  terms: CapitalTermsState = { state: 'draft' };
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

  /** Add `centi` units to `holder` in `era`. */
  add(holder: string, era: string, centi: number): void {
    let byEra = this.units.get(holder);
    if (!byEra) this.units.set(holder, (byEra = new Map()));
    byEra.set(era, (byEra.get(era) ?? 0) + centi);
  }

  /** A holder's weighted units (centi-units × era weight). */
  weighted(holder: string): number {
    let total = 0;
    for (const [era, centi] of this.units.get(holder) ?? []) total += centi * (this.eraWeight.get(era) ?? 1);
    return total;
  }

  /** A subject's weighted units, over every holder that answers to it. */
  weightedForSubject(subject: string): number {
    let total = 0;
    for (const [holder, answer] of this.answers) if (answer === subject) total += this.weighted(holder);
    return total;
  }
}

const CapitalLogicOnly = SecurityPolicies.FromModule('/platform/idea/api/CapitalLogic#CapitalLogic');

const CapitalStandingsBase = Idea;

export default class CapitalStandings extends CapitalStandingsBase {
  private readonly foldState = new CapitalFold();

  /** Residency veto — it holds the fold; a culled singleton would read zero. */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  public canDestruct(): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  /** Fold the whole ledger and arm the login listener (idempotent). */
  public async warm(): Promise<void> {
    // Straight to the logic: this runs INSIDE `CapitalApi`'s need, so going
    // back through the Api would ask for the need again.
    const logic = StuffApi.singletonSync('/platform/idea/api/capital', () => new CapitalLogic());
    await logic.recompute();
    // The Api's own logic() factory is authoritative; at boot the
    // statically-imported class is identical (the ProducerStandings shape).
    try {
      logic.installLoginListener();
    } catch (err) {
      // @quiet only a world with no event bus (a unit test); logged loudly, the next warm re-arms
      // Only a world with no event bus (a unit test that boots none): the
      // deed and the login re-answer then wait for the next warm. Loud.
      console.error('CapitalStandings: the login listener could not be armed', err);
    }
  }

  /** The fold — the capital logic's alone. */
  @CallSecurity(CapitalLogicOnly)
  public getFold(): CapitalFold {
    return this.foldState;
  }
}
