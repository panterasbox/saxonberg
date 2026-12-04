/**
 * Case — one row of the `court_cases` collection: *one question put to the
 * court about one moderation act, and where it stands* (court D1).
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
 * | `n` | the case number people type |
 * | `court` | the jurisdiction path — `/compact`, the realm's court |
 * | `matter` · `entry` | what the case is about: a `moderation` entry number |
 * | `respondentKey` · `respondentPlayerId` · `handle` | the accused: the account the act fell on, the character it was aimed at, and what that character was called |
 * | `moderator` · `seat` · `rule` | who filed (moderation's `actorPlayerId`), the seat it acted from, the rule it cited |
 * | `proposal` | the sentence asked for (null: a contested plain hold) |
 * | `filedBy` · `filedAt` | the moderator or the accused; when (moderation-clock ms) |
 * | `state` | `filed` · `contested` · `pleaded` · `decided` · `lapsed` |
 * | `statement` · `contestedAt` · `poll` | the accused's statement, when, and the advisory jury's poll |
 * | `verdict` · `closedAt` | how the court decided; when the case closed |
 * | `evidence` | the lines the act cited, copied at filing (G4) |
 * | `fromAppeal` | the old appeal entry it was adopted from, else null (D9) |
 * | `toldFiled` · `toldOutcome` · `toldModerator` · `toldJury` | the once-each notices (D7) |
 *
 * ⚠ Written only by `CourtLogic`. Times are moderation-clock ms.
 *
 * Module category: a record class (the `Hire` category).
 */

import { Document } from '../persistence/Document';
import { Collections } from '../persistence/Collections';
import type { FieldMeta } from '../mixin';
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

export default class Case extends Document {
  static collectionName = Collections.CourtCases;
  static fieldMeta: FieldMeta = {
    n: { persistent: true },
    court: { persistent: true },
    matter: { persistent: true },
    entry: { persistent: true },
    respondentKey: { persistent: true },
    respondentPlayerId: { persistent: true },
    handle: { persistent: true },
    moderator: { persistent: true },
    seat: { persistent: true },
    rule: { persistent: true },
    proposal: { persistent: true },
    filedBy: { persistent: true },
    filedAt: { persistent: true },
    state: { persistent: true },
    statement: { persistent: true },
    contestedAt: { persistent: true },
    poll: { persistent: true },
    verdict: { persistent: true },
    closedAt: { persistent: true },
    evidence: { persistent: true },
    fromAppeal: { persistent: true },
    toldFiled: { persistent: true },
    toldOutcome: { persistent: true },
    toldModerator: { persistent: true },
    toldJury: { persistent: true },
  };

  n = 0;
  court = '/compact';
  matter: CaseMatter = 'moderation';
  entry = 0;
  respondentKey = '';
  respondentPlayerId: string | null = null;
  handle = '';
  moderator = '';
  seat: ModerationSeatRef | null = null;
  rule: number | null = null;
  proposal: Proposal | null = null;
  filedBy: 'moderator' | 'accused' = 'moderator';
  filedAt = 0;
  state: CaseState = 'filed';
  statement: string | null = null;
  contestedAt: number | null = null;
  poll: number | null = null;
  verdict: CaseVerdict | null = null;
  closedAt: number | null = null;
  evidence: ModerationEvidence[] = [];
  fromAppeal: number | null = null;
  toldFiled = false;
  toldOutcome = false;
  toldModerator: string[] = [];
  toldJury: string[] = [];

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
