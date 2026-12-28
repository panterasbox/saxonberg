/**
 * ElectionLedger — *a house's election of its Speaker, read at one moment*
 * (floor D30; requirements E1–E7): who stands and what they said, where the
 * closing count stands, the vote or its runoff, the result and the
 * attestation — and, given the closing count, every event the clock has
 * made due and not yet recorded, each stamped with its true time.
 *
 * ⭐ Pure, as {@link BillLedger} is: built from the election's own record,
 * never reading the store or the clock. `FloorLogic` reads it, appends what
 * it says is due, and does what it asks for (opening the vote, counting
 * it, seating the winner); nothing here writes.
 *
 * The rules, every one the requirements' (E1–E5, G5) or the plan's:
 *
 * - **nobody runs it.** Nominations are open while the seat is vacant;
 *   anyone of the house stands with a statement, or withdraws, while they
 *   are open;
 * - the house **closes nominations by a bill's count** (E1) in its own
 *   stock — `close` is support, `keep` oppose — which crosses, waits its
 *   certification window, and certifies itself if it still carries then
 *   (D15, N1); the seat is vacant, so nobody certifies it early or holds it;
 * - nominations closed, the **vote** opens for its window (E2), a ranked,
 *   weighted, secret ballot among those standing; at its close the ranked
 *   count decides: a winner is **seated**; a tie opens a **runoff** among
 *   the tied for another window; a vote nobody cast in **reopens
 *   nominations** (those who stood still stand — they never withdrew);
 * - after seating, the Clerk of the Courts **attests** with one act; with
 *   the Clerk's seat empty it stays unattested — the duty passes to nobody
 *   (E3: the caller asks for the SEATED Clerk, never the vacancy walk).
 *
 * Module category: a named value object (`lib/governance/` — the Compact's
 * institutions). Built (`new ElectionLedger(record)`) by `FloorLogic` only.
 */

import type { HouseCount } from '../vote/HouseCount';

/** A member stood, with their statement. */
export interface StoodEvent {
  kind: 'stood';
  /** The candidate's identity path. */
  subject: string;
  statement: string;
  atS: number;
}

/** A candidate stopped standing. */
export interface WithdrewEvent {
  kind: 'withdrew';
  subject: string;
  atS: number;
}

/** The closing count's vote was opened (the first `close` or `keep` of a round of nominations). */
export interface ClosingOpenedEvent {
  kind: 'closing-opened';
  vote: string;
  atS: number;
}

/** The closing count began to carry: its certification window opens. */
export interface ClosingCrossedEvent {
  kind: 'crossed';
  atS: number;
}

/** A crossing that no longer carried at its window's end (N1): void. */
export interface ClosingVoidedEvent {
  kind: 'voided';
  atS: number;
}

/** The closing count certified itself: nominations are closed. Support's and keep's shares, whole percents. */
export interface ClosedEvent {
  kind: 'closed';
  atS: number;
  support: number;
  keep: number;
}

/** The vote (or a runoff among the tied) opened, among `candidates`, until `closesAtS`. */
export interface VoteOpenedEvent {
  kind: 'vote-opened' | 'runoff-opened';
  vote: string;
  atS: number;
  closesAtS: number;
  /** The candidates' identity paths, in the vote's answer order (answer 1 first). */
  candidates: string[];
}

/** The ranked count at a vote's close: a winner, or the tied — or neither, when nobody voted. */
export interface CountedEvent {
  kind: 'counted';
  vote: string;
  atS: number;
  winner: string | null;
  tied: string[];
}

/** Why nominations opened again. */
export type ReopenedWhy = 'empty-runoff' | 'empty-vote' | 'nobody-standing' | 'winner-ineligible';

/** Nominations opened again (a vote nobody cast in, among others). */
export interface ReopenedEvent {
  kind: 'reopened';
  atS: number;
  why: ReopenedWhy;
  /** The winner who could not take the seat (`winner-ineligible` only). */
  subject?: string;
}

/** The winner was seated (`CompactApi.seatElected`). */
export interface SeatedEvent {
  kind: 'seated';
  subject: string;
  atS: number;
  /** The vote that decided it. */
  vote: string;
}

/** The Clerk of the Courts attested the election. */
export interface AttestedEvent {
  kind: 'attested';
  /** The Clerk's identity path. */
  by: string;
  atS: number;
}

/**
 * ⭐ The seat this election filled fell vacant (sweep-2 review): its holder
 * closed their account. What was decided stays on the record; the house
 * chooses again (constitution III.5) in a new election.
 */
export interface VacatedEvent {
  kind: 'vacated';
  /** Who held it — the subject of the seating it ends. */
  subject: string;
  atS: number;
  why: 'account-closed';
}

/** What has happened in an election. */
export type ElectionEvent =
  | StoodEvent
  | WithdrewEvent
  | ClosingOpenedEvent
  | ClosingCrossedEvent
  | ClosingVoidedEvent
  | ClosedEvent
  | VoteOpenedEvent
  | CountedEvent
  | ReopenedEvent
  | SeatedEvent
  | AttestedEvent
  | VacatedEvent;

/** An election's record, as its document holds it. */
export interface ElectionRecord {
  /** The house's key (the body's declaration — the Compact's are its stocks' words). */
  house: string;
  n: number;
  events: ElectionEvent[];
  wipedWithAccounts: true;
}

/** One candidate standing, with their statement. */
export interface Candidate {
  subject: string;
  statement: string;
}

/** An election at one moment. */
export type ElectionPhase =
  | {
      kind: 'nominations';
      candidates: Candidate[];
      /** The closing count's vote this round of nominations, and an undecided crossing of it; null before anyone takes a position. */
      closing: { vote: string; crossing: { crossedAtS: number; deadlineS: number } | null } | null;
      /** How nominations last opened again, or null for the first round. */
      reopened: ReopenedEvent | null;
    }
  | {
      kind: 'voting';
      vote: string;
      runoff: boolean;
      /** When nominations closed. */
      closedAtS: number;
      closesAtS: number;
      candidates: Candidate[];
    }
  | {
      kind: 'seated';
      subject: string;
      atS: number;
      vote: string;
      attested: AttestedEvent | null;
      candidates: Candidate[];
    };

/** What the clock asks of the logic beyond appending events: open the vote, or count it. */
export type ElectionAction =
  | { kind: 'open-vote'; atS: number; candidates: string[] }
  | { kind: 'count'; vote: string; atS: number };

/** What the clock has made due: events to append in time order, an action, and the next moment anything falls due. */
export interface ElectionDue {
  events: ElectionEvent[];
  action: ElectionAction | null;
  nextS: number | null;
}

/** A refusal's reason code — worded by its row. */
export type ElectionRefusal =
  | 'floor-election-seat-held'
  | 'floor-election-nominations-closed'
  | 'floor-election-no-statement'
  | 'floor-election-already-stand'
  | 'floor-election-not-standing'
  | 'floor-election-vote-nominations-open'
  | 'floor-vote-not-open'
  | 'floor-election-attest-not-clerk'
  | 'floor-election-attest-nothing'
  | 'floor-election-already-attested';

export class ElectionLedger {
  private readonly record: ElectionRecord;

  constructor(record: ElectionRecord) {
    this.record = record;
    for (const e of record.events) {
      if (!this.knows(e)) {
        throw new Error(
          `ElectionLedger: election ${record.house}/${record.n} has an event it does not know: ${String((e as { kind?: unknown }).kind)}`,
        );
      }
    }
  }

  /** ⭐ The election's phase (D3's rule for elections): its events alone — the clock's deadlines are appended by `due`. */
  public phase(certifyWindowS: number): ElectionPhase {
    const events = this.record.events;
    const candidates = this.candidates();
    const seated = this.last('seated');
    if (seated !== null) {
      return {
        kind: 'seated',
        subject: seated.subject,
        atS: seated.atS,
        vote: seated.vote,
        attested: this.last('attested'),
        candidates,
      };
    }
    const round = this.roundEvents();
    const opened = [...round].reverse().find((e): e is VoteOpenedEvent => e.kind === 'vote-opened' || e.kind === 'runoff-opened');
    if (opened !== undefined && !round.some((e) => e.kind === 'counted' && e.vote === opened.vote)) {
      const closed = round.find((e): e is ClosedEvent => e.kind === 'closed');
      return {
        kind: 'voting',
        vote: opened.vote,
        runoff: opened.kind === 'runoff-opened',
        closedAtS: closed?.atS ?? opened.atS,
        closesAtS: opened.closesAtS,
        candidates: opened.candidates.map((s) => ({ subject: s, statement: this.statementOf(s) })),
      };
    }
    const closingOpened = [...round].reverse().find((e): e is ClosingOpenedEvent => e.kind === 'closing-opened');
    let closing: Extract<ElectionPhase, { kind: 'nominations' }>['closing'] = null;
    if (closingOpened !== undefined) {
      const after = round.slice(round.indexOf(closingOpened) + 1);
      const crossed = [...after].reverse().find((e) => e.kind === 'crossed');
      const voided = [...after].reverse().find((e) => e.kind === 'voided');
      const open = crossed !== undefined && (voided === undefined || voided.atS < crossed.atS) ? crossed : null;
      closing = { vote: closingOpened.vote, crossing: open !== null ? { crossedAtS: open.atS, deadlineS: open.atS + certifyWindowS } : null };
    }
    const reopened = [...events].reverse().find((e): e is ReopenedEvent => e.kind === 'reopened') ?? null;
    return { kind: 'nominations', candidates, closing, reopened };
  }

  /**
   * ⭐⭐ What the clock has made due by `nowS` (D11, D15, D30): the closing
   * count's crossings, voids and its certification — `closed` — each at its
   * true time; then what the logic must do: open the vote at the moment
   * nominations closed, or count a vote whose window has ended. `closing`
   * is the house's count of the closing vote, its ballots as they stand
   * (null when there is none). ⭐ D74: no crossing before `notBeforeS`.
   */
  public due(
    nowS: number,
    certifyWindowS: number,
    closing: HouseCount | null,
    notBeforeS = Number.NEGATIVE_INFINITY,
  ): ElectionDue {
    const phase = this.phase(certifyWindowS);
    if (phase.kind === 'seated') return { events: [], action: null, nextS: null };
    if (phase.kind === 'voting') {
      if (phase.closesAtS <= nowS) return { events: [], action: { kind: 'count', vote: phase.vote, atS: phase.closesAtS }, nextS: null };
      return { events: [], action: null, nextS: phase.closesAtS };
    }
    // Nominations: closed already (the vote not yet opened)?
    const round = this.roundEvents();
    const closed = round.find((e): e is ClosedEvent => e.kind === 'closed');
    if (closed !== undefined) {
      return { events: [], action: { kind: 'open-vote', atS: closed.atS, candidates: phase.candidates.map((c) => c.subject) }, nextS: null };
    }
    if (phase.closing === null || closing === null) return { events: [], action: null, nextS: null };
    const opened = round.find((e): e is ClosingOpenedEvent => e.kind === 'closing-opened' && e.vote === phase.closing?.vote);
    const voided = round.filter((e) => e.kind === 'voided').at(-1);
    const from = voided !== undefined ? voided.atS + 1 : opened?.atS ?? Number.NEGATIVE_INFINITY;
    const walk = closing.walk(from, phase.closing.crossing, nowS, certifyWindowS, notBeforeS);
    const events: ElectionEvent[] = [];
    for (const step of walk.steps) {
      if (step.kind === 'certified') {
        const at = step.count;
        const share = (w: number): number => (at.total > 0 ? Math.round((w / at.total) * 100) : 0);
        events.push({ kind: 'closed', atS: step.atS, support: share(at.support), keep: share(at.oppose) });
        return {
          events,
          action: { kind: 'open-vote', atS: step.atS, candidates: phase.candidates.map((c) => c.subject) },
          nextS: null,
        };
      }
      events.push({ kind: step.kind, atS: step.atS });
    }
    return { events, action: null, nextS: walk.nextS };
  }

  /* ─────────────────────────── the acts, as refusals ─────────────────────────── */

  /** May `subject` stand with `statement` now? Null when they may.
   * @nothing no refusal: the act may proceed.
   */
  public standRefusal(subject: string, statement: string): ElectionRefusal | null {
    const phase = this.phase(0);
    if (phase.kind === 'seated') return 'floor-election-seat-held';
    if (phase.kind === 'voting') return 'floor-election-nominations-closed';
    if (statement.trim() === '') return 'floor-election-no-statement';
    if (phase.candidates.some((c) => c.subject === subject)) return 'floor-election-already-stand';
    return null;
  }

  /** May `subject` withdraw now? Null when they may.
   * @nothing no refusal: the act may proceed.
   */
  public withdrawRefusal(subject: string): ElectionRefusal | null {
    const phase = this.phase(0);
    const standing = phase.candidates.some((c) => c.subject === subject);
    if (phase.kind === 'voting' && standing) return 'floor-election-nominations-closed';
    if (phase.kind !== 'nominations' || !standing) return 'floor-election-not-standing';
    return null;
  }

  /** May a member take or drop a position on closing nominations now? Null when they may.
   * @nothing no refusal: the act may proceed.
   */
  public closingRefusal(): ElectionRefusal | null {
    const phase = this.phase(0);
    if (phase.kind === 'seated') return 'floor-election-seat-held';
    if (phase.kind === 'voting') return 'floor-election-nominations-closed';
    return null;
  }

  /** May a member cast a ballot now? Null when the vote is open (the vote substrate decides its own close).
   * @nothing no refusal: the act may proceed.
   */
  public ballotRefusal(): ElectionRefusal | null {
    const phase = this.phase(0);
    if (phase.kind === 'nominations') return 'floor-election-vote-nominations-open';
    if (phase.kind === 'seated') return 'floor-vote-not-open';
    return null;
  }

  /**
   * ⭐ E3: may `actor` attest? Only the SEATED Clerk of the Courts — `clerk`
   * is the seat's holder's identity path, null while it is vacant (never
   * the office that would carry its duties: the duty passes to nobody) —
   * and only an election whose winner is seated, once.
   * @nothing no refusal: the act may proceed.
   */
  public attestRefusal(actor: string, clerk: string | null): ElectionRefusal | null {
    if (clerk === null || clerk !== actor) return 'floor-election-attest-not-clerk';
    const phase = this.phase(0);
    if (phase.kind !== 'seated') return 'floor-election-attest-nothing';
    if (phase.attested !== null) return 'floor-election-already-attested';
    return null;
  }

  /* ─────────────────────────── the record ─────────────────────────── */

  /** The closing vote this round of nominations (null before anyone takes a position). */
  public closingVote(): string | null {
    const opened = [...this.roundEvents()].reverse().find((e): e is ClosingOpenedEvent => e.kind === 'closing-opened');
    return opened?.vote ?? null;
  }

  /** The result of the vote that decided the seat, or of the latest counted vote. */
  public lastCounted(): CountedEvent | null {
    return this.last('counted');
  }

  /** The vote opened as `vote`, with its candidates in answer order. */
  public opening(vote: string): VoteOpenedEvent | null {
    return (
      this.record.events.find(
        (e): e is VoteOpenedEvent => (e.kind === 'vote-opened' || e.kind === 'runoff-opened') && e.vote === vote,
      ) ?? null
    );
  }

  /** Those standing now: every member who stood and has not since withdrawn, in the order they stood. */
  public candidates(): Candidate[] {
    const out = new Map<string, Candidate>();
    for (const e of this.record.events) {
      if (e.kind === 'stood') out.set(e.subject, { subject: e.subject, statement: e.statement });
      else if (e.kind === 'withdrew') out.delete(e.subject);
    }
    return [...out.values()];
  }

  /**
   * ⭐ What the record's card says of it, derived from its events at each
   * filing: whether it is still under way, and whose leaving would change it —
   * who stands, then who holds the seat it filled (nobody once vacated).
   */
  public card(): { open: boolean; people: string[] } {
    const seated = this.last('seated');
    if (seated === null) return { open: true, people: this.candidates().map((c) => c.subject) };
    const left = this.record.events.some((e) => e.kind === 'vacated' && e.subject === seated.subject);
    return { open: false, people: left ? [] : [seated.subject] };
  }

  /** Did `subject` stand and then leave? One whose account closed while the vote was open did (sweep-2 review). */
  public hasLeft(subject: string): boolean {
    const last = this.record.events.filter((e) => (e.kind === 'stood' || e.kind === 'withdrew') && e.subject === subject).at(-1);
    return last?.kind === 'withdrew';
  }

  /** A candidate's latest statement (the empty string for none). */
  private statementOf(subject: string): string {
    const stood = this.record.events.filter((e): e is StoodEvent => e.kind === 'stood' && e.subject === subject).at(-1);
    return stood?.statement ?? '';
  }

  /** The events since nominations last opened again (all of them in the first round). */
  private roundEvents(): ElectionEvent[] {
    const events = this.record.events;
    let start = 0;
    events.forEach((e, i) => {
      if (e.kind === 'reopened') start = i + 1;
    });
    return events.slice(start);
  }

  private last<K extends 'seated' | 'attested' | 'counted'>(kind: K): Extract<ElectionEvent, { kind: K }> | null {
    const found = this.record.events.filter((e): e is Extract<ElectionEvent, { kind: K }> => e.kind === kind);
    return found.at(-1) ?? null;
  }

  /** Is `e` an event this record knows? (One the phase function does not know throws — P3.) */
  private knows(e: { kind?: unknown }): boolean {
    return (
      e.kind === 'stood' ||
      e.kind === 'withdrew' ||
      e.kind === 'closing-opened' ||
      e.kind === 'crossed' ||
      e.kind === 'voided' ||
      e.kind === 'closed' ||
      e.kind === 'vote-opened' ||
      e.kind === 'runoff-opened' ||
      e.kind === 'counted' ||
      e.kind === 'reopened' ||
      e.kind === 'seated' ||
      e.kind === 'attested' ||
      e.kind === 'vacated'
    );
  }
}
