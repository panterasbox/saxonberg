/**
 * Delegations — *one body's delegations read at one moment* (standing plan
 * N15, D40; the Votes Act art. 5; delegation-slate): who follows whom, in
 * which house, since when — and, given a house's own positions, its
 * recusals and its roll, the ballots that count.
 *
 * ⭐ **You delegate your position, never your standing.** On a measure where
 * a member holds no position of their own and has not recused, their ballot
 * follows their delegate's, house by house, and through the delegate's own
 * delegation (liquid); their own position always overrides it. A cycle, a
 * dead end, a delegate off the roll or a recused delegate gives no position
 * (5.1). A followed ballot weighs the DELEGATOR's standing and is a head by
 * the delegator's own standing (5.2); it builds conviction from the later
 * of the delegate's position and every delegation it followed (R-E2). A
 * delegate carries at most `cap × total` of the house's standing; past it,
 * every delegation the delegate carries is scaled down evenly, and what was
 * scaled away counted for no position (5.3, R-E2).
 *
 * The record is a ledger that only grows (`delegated`, `cleared`): the
 * current rows are the latest event per member and house. A delegation is
 * re-resolved at every count, never trusted as stored (P29); a row whose
 * account is off the house's roll is ignored.
 *
 * ⭐ Pure: built from the record's events; `resolve` reads only what it is
 * handed. Elections never call it (5.4).
 *
 * Module category: a named value object (`lib/governance/` — the
 * legislature's own values, beside `BillLedger`). Built by `FloorLogic`.
 */

import type { HouseBallot } from '../vote/HouseCount';

/** A member began to follow another in a house. */
export interface DelegatedEvent {
  kind: 'delegated';
  /** The delegator's account (`account:<userId>`). */
  from: string;
  /** The delegate's account. */
  to: string;
  /** The house's key (the body's declaration). */
  house: string;
  atS: number;
}

/** A member ended their delegation in a house. */
export interface ClearedEvent {
  kind: 'cleared';
  from: string;
  house: string;
  atS: number;
}

/** What happened to a body's delegations. */
export type DelegationEvent = DelegatedEvent | ClearedEvent;

/** The record, as its document holds it (one per body). */
export interface DelegationRecord {
  n: number;
  events: DelegationEvent[];
  wipedWithAccounts: true;
}

/** One standing delegation: who follows whom, in which house, since when. */
export interface DelegationRow {
  from: string;
  to: string;
  house: string;
  sinceS: number;
}

/** One member of a house's roll as the resolver reads it: their account, their identity path, their standing. */
export interface DelegationMember {
  readonly accountKey: string;
  readonly subject: string;
  readonly scalar: number;
}

/** A delegate and the delegators whose ballots follow theirs in one house. */
export interface CarriedDelegations {
  /** The delegate's identity path (the member holding the position). */
  delegate: string;
  /** Their answer (1 support, 2 oppose). */
  answer: number;
  /** The delegators' identity paths, in the roll's order. */
  delegators: string[];
  /** The standing carried past the cap, which counted for no position. */
  uncounted: number;
  /** What each delegation carried counts at: 1 under the cap, the even scale past it (5.3). */
  share: number;
  /**
   * For a delegator whose ballot reached the delegate along a chain, the
   * member they named themselves (identity path) — keyed by the delegator.
   */
  through: Record<string, string>;
}

/** What a house's count reads: the ballots that count, who carries whom, and what counted for nothing. */
export interface DelegationResolution {
  /** The own positions (recusals removed) and every followed ballot. */
  ballots: HouseBallot[];
  carried: CarriedDelegations[];
  /** The standing scaled away by the cap across the house, which counted for no position. */
  uncounted: number;
}

export class Delegations {
  private readonly events: readonly DelegationEvent[];

  constructor(events: readonly DelegationEvent[]) {
    this.events = events;
  }

  /** The delegations standing now — the latest event per member and house — in one house, or all. */
  public rows(house?: string): DelegationRow[] {
    const latest = new Map<string, DelegationEvent>();
    for (const e of this.events) latest.set(`${e.house}|${e.from}`, e);
    const out: DelegationRow[] = [];
    for (const e of latest.values()) {
      if (e.kind !== 'delegated') continue;
      if (house !== undefined && e.house !== house) continue;
      out.push({ from: e.from, to: e.to, house: e.house, sinceS: e.atS });
    }
    return out;
  }

  /** The delegation a member stands under in a house, or null. */
  public of(from: string, house: string): DelegationRow | null {
    return this.rows(house).find((r) => r.from === from) ?? null;
  }

  /**
   * ⭐⭐ One house's ballots (art. 5): each member's own position unless
   * recused; for a member with none and not recused, the position at the end
   * of their chain of delegations, weighing their own standing; then the cap.
   * `positions` are the vote's (identity-keyed), `recused` the identity
   * paths recused in this house, `roll` the house's members, `cap` the
   * share of the house's standing one delegate may carry (null: no cap).
   */
  public resolve(
    house: string,
    positions: readonly HouseBallot[],
    recused: ReadonlySet<string>,
    roll: readonly DelegationMember[],
    cap: number | null,
  ): DelegationResolution {
    const own = new Map<string, HouseBallot>();
    for (const p of positions) if (!recused.has(p.subject)) own.set(p.subject, p);
    const byAccount = new Map<string, DelegationMember>();
    for (const m of roll) if (m.scalar > 0) byAccount.set(m.accountKey, m);
    const follows = new Map<string, DelegationRow>();
    for (const r of this.rows(house)) follows.set(r.from, r);

    const carriers = new Map<string, { answer: number; followers: Array<{ member: DelegationMember; sinceS: number; first: string }> }>();
    for (const member of byAccount.values()) {
      if (own.has(member.subject) || recused.has(member.subject)) continue;
      const end = this.follow(member, own, recused, byAccount, follows);
      if (end === null) continue;
      const entry = carriers.get(end.delegate.subject) ?? { answer: end.position.answer, followers: [] };
      entry.followers.push({ member, sinceS: end.sinceS, first: end.first });
      carriers.set(end.delegate.subject, entry);
    }

    const total = [...byAccount.values()].reduce((sum, m) => sum + m.scalar, 0);
    const limit = cap === null ? Number.POSITIVE_INFINITY : cap * total;
    const ballots: HouseBallot[] = [...own.values()];
    const carried: CarriedDelegations[] = [];
    let uncounted = 0;
    const order = [...byAccount.values()].map((m) => m.subject);
    for (const [delegate, entry] of carriers) {
      const weight = entry.followers.reduce((sum, f) => sum + f.member.scalar, 0);
      // ⭐ R-E2 (owner): past the cap EVERY delegation is scaled down evenly.
      const share = weight > limit ? limit / weight : 1;
      const lost = weight > limit ? weight - limit : 0;
      uncounted += lost;
      for (const f of entry.followers) {
        ballots.push({ subject: f.member.subject, answer: entry.answer, sinceS: f.sinceS, via: delegate, ...(share < 1 ? { share } : {}) });
      }
      const through: Record<string, string> = {};
      for (const f of entry.followers) if (f.first !== delegate) through[f.member.subject] = f.first;
      carried.push({
        delegate,
        answer: entry.answer,
        delegators: entry.followers.map((f) => f.member.subject).sort((a, b) => order.indexOf(a) - order.indexOf(b)),
        uncounted: lost,
        share,
        through,
      });
    }
    carried.sort((a, b) => order.indexOf(a.delegate) - order.indexOf(b.delegate));
    return { ballots, carried, uncounted };
  }

  /**
   * Follow one member's chain to the first member holding a position: that
   * member, their position, the conviction's start (the latest of the
   * position and every delegation on the way) and the member the delegator
   * named themselves (`first`) — or null for a cycle, a dead
   * end, a delegate off the roll, or a recused delegate.
   */
  private follow(
    from: DelegationMember,
    own: ReadonlyMap<string, HouseBallot>,
    recused: ReadonlySet<string>,
    byAccount: ReadonlyMap<string, DelegationMember>,
    follows: ReadonlyMap<string, DelegationRow>,
  ): { delegate: DelegationMember; position: HouseBallot; sinceS: number; first: string } | null {
    const seen = new Set<string>([from.accountKey]);
    let at = from;
    let sinceS = Number.NEGATIVE_INFINITY;
    let first: string | null = null;
    for (;;) {
      const row = follows.get(at.accountKey);
      if (row === undefined) return null;
      sinceS = Math.max(sinceS, row.sinceS);
      if (seen.has(row.to)) return null;
      seen.add(row.to);
      const next = byAccount.get(row.to);
      if (next === undefined || recused.has(next.subject)) return null;
      first ??= next.subject;
      const position = own.get(next.subject);
      if (position !== undefined) return { delegate: next, position, sinceS: Math.max(sinceS, position.sinceS), first };
      at = next;
    }
  }
}
