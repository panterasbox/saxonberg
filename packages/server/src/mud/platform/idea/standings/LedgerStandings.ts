/**
 * LedgerStandings — the self-warming home of the standing ledger's fold
 * (capital-faucet D3; one ledger for three chambers, standing plan W1),
 * stood at boot as `StandingApi`'s declared need.
 *
 * It holds, in memory, everything the ledger folds into: the units each
 * holder (a platform identity, a character's identity) has in each chamber
 * — Fund per era, Make and Play as fading sums (D21); the clauses that pay
 * once and have paid; the pledge book (Make promised, not yet minted —
 * D13); the Compact
 * subject each holder answers to (derived from who has linked it — never
 * stored on a line, D2); each era's weight; the terms' state (the newest
 * `post` or `withdraw` line — posting is the switch, D8); and the ledger's
 * bookkeeping (the last line number, what each line's match and reversal
 * are). `StandingApi`'s declared need stands it and folds the whole ledger
 * into it — no `onCreate` (the ceiling); {@link warm} folds it again. The login listener
 * the founding-supporter deed rides (D12) is `LaborStandings`'.
 *
 * The fold is read synchronously — the Capital House count and `standing`
 * read the SAME map, so they cannot disagree. `StandingLogic` is its only
 * writer and reader (the {@link LedgerFold} is handed to nobody else).
 */

import { Idea } from '../../../lib/stuff/Idea';
import type { Stock } from '../../../lib/standing/InfluenceStanding';
import { CHARTER_MATCH_HOLDER, PRIME_HOLDER } from '../../../lib/standing/StandingLine';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import type { VetoResult } from '../../../lib/errors';
import type { EvictionContext } from '../../../lib/stuff/Stuff';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';

/** The terms' state, as the newest `post` / `withdraw` line says. */
export type TermsState =
  | { state: 'draft' }
  | { state: 'posted'; version: number; rate: number; era: string; at: number; edition: string; line: number }
  | { state: 'withdrawn'; version: number; at: number; line: number };

/** One holder's fading standing in one chamber (D21): the sum kept against a fixed origin. */
interface FadingSum {
  /** Σ centi × 2^((at − origin)/H), at the half-life `h` it was summed under. */
  sum: number;
  h: number;
  /** Each line's own instant and centi-units — kept so a changed half-life refolds. */
  entries: Array<[number, number]>;
}

/** One outstanding pledge (D13): Make promised by a body, not yet minted or released. */
export interface Pledge {
  /** The pledge line's number. */
  n: number;
  /** The body that pledged it: a seat's organization, or a branch (`/compact/executive` — the executive pledges B.3's merit award, paths D23). */
  body: string;
  holder: string;
  /** Centi-units promised. */
  units: number;
  /** The provision it is pledged under, and the act behind it. */
  rule: string;
  act?: string;
  /** When it was pledged (real ms). */
  at: number;
}

/**
 * ⭐ Staged standing (floor D31): `<stock>|<subject>` → what a test world set,
 * each from its instant (real ms), null where it was cleared. Beside the
 * ledger, never of it: no line of the fold reads it.
 */
export class StagedStanding extends Map<string, Array<[at: number, scalar: number | null]>> {
  /** The figure staged for `subject` in `stock` as it stood at `atMs`, or null. */
  figureAt(stock: Stock, subject: string, atMs: number): number | null {
    let was: number | null = null;
    for (const [from, scalar] of this.get(`${stock}|${subject}`) ?? []) if (from <= atMs) was = scalar;
    return was;
  }
}

/**
 * The standing ledger, folded (see the module header). A plain value the
 * singleton owns; every field is the logic's to read and move.
 *
 * ⭐ Make and Play fade (standing plan D21): a holder's fading units are kept
 * as one sum against a fixed origin, `Σ units × 2^((at − T0)/H)`, so a read
 * at `now` is one multiplication — `sum × 2^(−(now − T0)/H)` — and stays
 * synchronous. Fund and a line written `fades: false` (membership) never fade.
 */
export class LedgerFold {
  /** `<stock>|<holder>` → era → centi-units that never fade (Fund; membership). */
  readonly units = new Map<string, Map<string, number>>();
  /** `<stock>|<holder>` → the fading sum. */
  readonly fading = new Map<string, FadingSum>();
  /** Holder → its Play debt, a fading sum of debts recorded less debts paid (D19). */
  readonly debts = new Map<string, FadingSum>();
  /** The origin every fading sum is kept against (real ms). */
  origin = Date.now();
  /**
   * Holder → the Compact subject it answers to (null: nobody). ⚠ Written only
   * through {@link setAnswer}, which keeps {@link unclaimed} beside it.
   */
  readonly answers = new Map<string, string | null>();
  /**
   * ⭐ The holders nobody answers for yet that a person could claim by
   * linking them (front-page D20): a broadcast platform's identity
   * (`twitch:…`, `kick:…`, `youtube:…`) answered null. Never Prime (no
   * account can link Twitch itself), the founder's match, or a git author
   * (Make's, not Fund's).
   */
  readonly unclaimed = new Set<string>();
  /** Era → weight (absent → 1 until a row says otherwise). */
  readonly eraWeight = new Map<string, number>();
  /** A minted gift's line → its match's line. */
  readonly matchOf = new Map<number, number>();
  /** A reversed line → the reversal's line. */
  readonly reversedBy = new Map<number, number>();
  /** A line → its holder, for every line that carries units. */
  readonly holderOf = new Map<number, string>();
  /** A fading line → its instant (a reversal fades from the line it reverses). */
  readonly fadesFrom = new Map<number, number>();
  /** `<rule>|<act>` for every line a clause that pays once has paid (D12). */
  readonly paid = new Set<string>();
  /** ⭐ The pledge book (D13): every pledge line with no closing `award` or `release`, by its line number. */
  readonly pledges = new Map<number, Pledge>();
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
  /** What a test world set beside the ledger (floor D31): a refold keeps it, a restart loses it. */
  readonly staged = new StagedStanding();

  /** Record who `holder` answers to now — and whether it waits to be claimed. */
  setAnswer(holder: string, answer: string | null): void {
    this.answers.set(holder, answer);
    if (answer === null && LedgerFold.claimable(holder)) this.unclaimed.add(holder);
    else this.unclaimed.delete(holder);
  }

  /** A holder a person can claim by linking it: `<platform>:<id>`, not Prime, the match or a git author. */
  private static claimable(holder: string): boolean {
    if (holder === PRIME_HOLDER || holder === CHARTER_MATCH_HOLDER) return false;
    const at = holder.indexOf(':');
    return at > 0 && at < holder.length - 1 && holder.slice(0, at) !== 'git';
  }

  /** Forget everything the ledger said (a recompute starts here). */
  clear(): void {
    this.units.clear();
    this.fading.clear();
    this.debts.clear();
    this.origin = Date.now();
    this.answers.clear();
    this.unclaimed.clear();
    this.eraWeight.clear();
    this.matchOf.clear();
    this.reversedBy.clear();
    this.holderOf.clear();
    this.fadesFrom.clear();
    this.paid.clear();
    this.pledges.clear();
    this.firstMinted.clear();
    this.terms = { state: 'draft' };
    this.posts = 0;
    this.lastN = 0;
    this.plusOne = false;
    this.warmed = false;
    this.lastEdition = '';
    this.zone = null;
  }

  /** Add `centi` never-fading units to `holder` in `stock`'s chamber, in `era` ('' — none, weight 1). */
  add(stock: Stock, holder: string, era: string, centi: number): void {
    const key = `${stock}|${holder}`;
    let byEra = this.units.get(key);
    if (!byEra) this.units.set(key, (byEra = new Map()));
    byEra.set(era, (byEra.get(era) ?? 0) + centi);
  }

  /** Add `centi` units to `holder` in `stock`, fading from `at` (real ms) at half-life `h` seconds. */
  addFading(stock: Stock, holder: string, at: number, centi: number, h: number): void {
    this.addTo(this.fading, `${stock}|${holder}`, at, centi, h);
  }

  /** Add `centi` to `holder`'s Play debt (a payment is negative), fading from `at` (D19). */
  addDebt(holder: string, at: number, centi: number, h: number): void {
    this.addTo(this.debts, holder, at, centi, h);
  }

  /** A holder's Play debt at `now` (centi-units), decayed — never below zero. */
  debtOf(holder: string, now: number, h: number): number {
    const f = this.debts.get(holder);
    if (!f) return 0;
    if (f.h !== h) this.resum(f, h);
    return Math.max(0, f.sum / LedgerFold.grow(now - this.origin, h));
  }

  /** One entry into a fading sum kept against the origin. */
  private addTo(sums: Map<string, FadingSum>, key: string, at: number, centi: number, h: number): void {
    let f = sums.get(key);
    if (!f) sums.set(key, (f = { sum: 0, h, entries: [] }));
    if (f.h !== h) this.resum(f, h);
    f.entries.push([at, centi]);
    f.sum += centi * LedgerFold.grow(at - this.origin, h);
  }

  /** A holder's weighted units in `stock` at `now` (centi-units): never-fading × era weight, plus the fading sum decayed. */
  weighted(stock: Stock, holder: string, now: number, h: number): number {
    let total = 0;
    for (const [era, centi] of this.units.get(`${stock}|${holder}`) ?? []) total += centi * (this.eraWeight.get(era) ?? 1);
    const f = this.fading.get(`${stock}|${holder}`);
    if (f) {
      if (f.h !== h) this.resum(f, h);
      total += f.sum / LedgerFold.grow(now - this.origin, h);
    }
    return total;
  }

  /** Has `holder` any line that moved a figure in `stock`? (What was lost since still counts: a figure can be nothing.) */
  holds(stock: Stock, holder: string): boolean {
    const key = `${stock}|${holder}`;
    return this.units.has(key) || this.fading.has(key);
  }

  /** Re-sum a fading sum under a new half-life (the law changed it). */
  private resum(f: FadingSum, h: number): void {
    f.h = h;
    f.sum = 0;
    for (const [at, centi] of f.entries) f.sum += centi * LedgerFold.grow(at - this.origin, h);
  }

  /** 2^(Δms / H): what a unit written Δ after the origin counts against it (H = ∞ — never fades). */
  private static grow(deltaMs: number, h: number): number {
    return Number.isFinite(h) && h > 0 ? Math.pow(2, deltaMs / 1000 / h) : 1;
  }
}

const CapitalLogicOnly = SecurityPolicies.FromModule('/platform/idea/api/StandingLogic#StandingLogic');

const CapitalStandingsBase = Idea;

export default class LedgerStandings extends CapitalStandingsBase {
  /** Everybody's standing, folded in memory from the ledger. A circle reads it through `StandingLogic`; a line written there would be real. */
  static boundaryRole: BoundaryRole = 'place';

  private readonly foldState = new LedgerFold();

  /** Residency veto — it holds the fold; a culled singleton would read zero. */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  public canDestruct(): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  /**
   * Fold the whole ledger again (idempotent), through the ledger's Api.
   * ⚠ Never from inside `StandingApi`'s need — the Api would wait on the
   * need it is part of; the need folds through its own logic.
   */
  public async warm(): Promise<void> {
    // Dynamic: the Api module imports this one (its need stands it).
    const { StandingApi } = await import('../../../api/standing');
    await StandingApi.refoldLedger();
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
