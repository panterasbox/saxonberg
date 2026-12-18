/**
 * Case — *one question put to a court about one moderation act, and where
 * it stands* (court D1), as the court logic reads its `case` document
 * (paths S5). ⭐ Its identity is its PATH — `<court>/cases/<n>`, numbered per
 * court (the Compact's: `/compact/court/cases/<n>`).
 *
 * A moderator files one in the act that holds (`mod mute | ban …
 * --propose <duration>`): the hold stands, and the court is asked to make
 * it a sentence. The accused pleads (the proposal is entered, no hearing)
 * or contests (a statement on the record; the jury pool decides). A case
 * whose hold ends undecided lapses — closed on the record at the next read
 * of the court (D6: reconcile on read, nothing scheduled).
 *
 * | field | says |
 * |---|---|
 * | `path` · `court` · `n` | where it is kept, the court that keeps it (`/compact/court`), and the court's own number |
 * | `matter` · `entry` | what the case is about: a `moderation` entry number |
 * | `respondentKey` · `respondentPlayerId` · `handle` | the accused: the account the act fell on, the character it was aimed at, and what that character was called |
 * | `moderator` · `seat` · `rule` | who filed (moderation's `actorPlayerId`), the seat it acted from, the rule it cited |
 * | `proposal` | the sentence asked for (null: a contested plain hold) |
 * | `filedBy` · `filedAt` | the moderator or the accused; when (moderation-clock ms) |
 * | `state` | `filed` · `contested` · `pleaded` · `decided` · `lapsed` |
 * | `statement` · `contestedAt` · `poll` | the accused's statement, when, and the advisory jury's vote (its path, `<case>/jury`) |
 * | `verdict` · `closedAt` | how the court decided; when the case closed |
 * | `evidence` | the lines the act cited, copied at filing (G4) |
 * | `toldFiled` · `toldOutcome` · `toldModerator` · `toldJury` | the once-each notices (D7) |
 *
 * ⚠ Built and filed only by `CourtLogic`. Times are moderation-clock ms.
 *
 * Module category: a named value object (the record is the `case` document).
 */

import type { ModerationEvidence, ModerationSeatRef } from '../moderation/ModerationEvent';
import type { BanLevel } from '../moderation/Sanction';

/** Where a case stands. */
export const CASE_STATES = ['filed', 'contested', 'pleaded', 'decided', 'lapsed'] as const;
export type CaseState = (typeof CASE_STATES)[number];

/** The states a case is open in — on the docket, and lapsing when its hold ends. */
export const OPEN_CASE_STATES: readonly CaseState[] = ['filed', 'contested'];

/** What a case is about. One matter today (court C5a: no `Matter` protocol until a second). */
export type CaseMatter = 'moderation';

/** The sentence a moderator asks for: a length (ms) or permanent, at a level (null: the act's own). */
export interface Proposal {
  span: number | 'permanent';
  level: BanLevel | null;
}

/** How the court decided a case. */
export interface CaseVerdict {
  outcome: 'upheld' | 'lifted' | 'varied';
  /** The sentence entered (ms), permanent, or null for a lift. */
  span: number | 'permanent' | null;
  /** Who decided — an identity path. */
  by: string;
  at: number;
  /** The advisory jury's totals, as words, or null when no poll closed. */
  advice: string | null;
}

/** A case's path: `<court>/cases/<n>`. */
const CASE_PATH = /^(.+)\/cases\/(\d+)$/;

export default class Case {
  /** Where it is kept — its identity. */
  public readonly path: string;
  /** The court that keeps it (`/compact/court`), and the court's own number. */
  public readonly court: string;
  public readonly n: number;
  matter: CaseMatter;
  entry: number;
  respondentKey: string;
  respondentPlayerId: string | null;
  handle: string;
  moderator: string;
  seat: ModerationSeatRef | null;
  rule: number | null;
  proposal: Proposal | null;
  filedBy: 'moderator' | 'accused';
  filedAt: number;
  state: CaseState;
  statement: string | null;
  contestedAt: number | null;
  poll: string | null;
  verdict: CaseVerdict | null;
  closedAt: number | null;
  evidence: ModerationEvidence[];
  toldFiled: boolean;
  toldOutcome: boolean;
  toldModerator: string[];
  toldJury: string[];

  /** A case read from its document (`data`) at `path`. A path not of the form `<court>/cases/<n>` is a defect. */
  constructor(path: string, data: Readonly<Record<string, unknown>>) {
    const m = CASE_PATH.exec(path);
    if (m === null) throw new Error(`Case: '${path}' is not a case's path (<court>/cases/<n>)`);
    const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
    const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
    this.path = path;
    this.court = m[1]!;
    this.n = Number(m[2]);
    this.matter = 'moderation';
    this.entry = num(data.entry) ?? 0;
    this.respondentKey = str(data.respondentKey) ?? '';
    this.respondentPlayerId = str(data.respondentPlayerId);
    this.handle = str(data.handle) ?? '';
    this.moderator = str(data.moderator) ?? '';
    this.seat = data.seat !== null && typeof data.seat === 'object' ? (data.seat as ModerationSeatRef) : null;
    this.rule = num(data.rule);
    this.proposal = data.proposal !== null && typeof data.proposal === 'object' ? (data.proposal as Proposal) : null;
    this.filedBy = data.filedBy === 'accused' ? 'accused' : 'moderator';
    this.filedAt = num(data.filedAt) ?? 0;
    this.state = CASE_STATES.includes(data.state as CaseState) ? (data.state as CaseState) : 'filed';
    this.statement = str(data.statement);
    this.contestedAt = num(data.contestedAt);
    this.poll = str(data.poll);
    this.verdict = data.verdict !== null && typeof data.verdict === 'object' ? (data.verdict as CaseVerdict) : null;
    this.closedAt = num(data.closedAt);
    this.evidence = Array.isArray(data.evidence) ? (data.evidence as ModerationEvidence[]) : [];
    this.toldFiled = data.toldFiled === true;
    this.toldOutcome = data.toldOutcome === true;
    this.toldModerator = list(data.toldModerator);
    this.toldJury = list(data.toldJury);
  }

  /** The document it is filed as (its number is the transport's). `filedOn` is the one-case-per-entry card key. */
  public toData(): Record<string, unknown> {
    return {
      matter: this.matter,
      entry: this.entry,
      filedOn: `${this.matter}:${this.entry}`,
      respondentKey: this.respondentKey,
      respondentPlayerId: this.respondentPlayerId,
      handle: this.handle,
      moderator: this.moderator === '' ? null : this.moderator,
      seat: this.seat,
      rule: this.rule,
      proposal: this.proposal,
      filedBy: this.filedBy,
      filedAt: this.filedAt,
      state: this.state,
      statement: this.statement,
      contestedAt: this.contestedAt,
      poll: this.poll,
      verdict: this.verdict,
      closedAt: this.closedAt,
      evidence: this.evidence,
      toldFiled: this.toldFiled,
      toldOutcome: this.toldOutcome,
      toldModerator: this.toldModerator,
      toldJury: this.toldJury,
    };
  }

  /** Is the case still before the court (on the docket)? */
  public isOpen(): boolean {
    return OPEN_CASE_STATES.includes(this.state);
  }

  /**
   * The seat that acted, in the public log's words (`a constable`, `the
   * High Constable`, `automod`) — from the seat stored at filing, so the
   * reversal rate reads no act per case. ⚠ The same rule as
   * `Sanction.seatLabel` (the log's own): a person's seat carries its label,
   * an automod seat names its check's kind, no seat reads *a moderator*.
   */
  public seatWords(): string {
    const seat = this.seat;
    if (seat === null) return 'a moderator';
    // A stored union, read by its discriminating field (as `Sanction` does).
    if ((seat as { automod?: string }).automod !== undefined) return 'automod';
    if ((seat as { court?: string }).court !== undefined) return 'the court';
    return (seat as { label: string }).label;
  }
}
