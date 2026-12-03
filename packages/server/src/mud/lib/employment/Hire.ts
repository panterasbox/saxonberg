/**
 * Hire — one row of the `hires` collection: *one job a person applied for
 * through an ad, and where it stands* (hiring D1).
 *
 * A filed application is one row per **ticked job**, every row of one
 * filing sharing its number `n` — the application number people type. The
 * row is exactly what that job's employer may read (never another
 * employer's job: structural, not a filter), and a `Document` saves whole,
 * so two employers deciding one filing never write the same row.
 *
 * | field | says |
 * |---|---|
 * | `n` | the application number, shared by one filing's rows |
 * | `ad` · `adTitle` | the ad it was filed through (`null` for a direct appointment) and its title then |
 * | `applicant` · `applicantName` | the person's identity path, and what they were called |
 * | `organization` · `position` | the job |
 * | `authority` · `authorityKey` | who appointed for the job at filing, and that as one string (the list's key) |
 * | `state` | `waiting` · `appointed` · `declined` · `withdrawn` |
 * | `filedAt` · `decidedAt` · `decidedBy` · `note` · `endedAt` | game seconds; who decided; a decline's note; when an appointment ended |
 * | `answers` · `supplement` | the shared answers, and this job's own — each beside the words asked |
 * | `toldApplicant` · `toldAuthority` | the once-each notices (D5) |
 *
 * ⚠ Written only by `EmploymentLogic`. Times are game seconds.
 */

import { Document } from '../persistence/Document';
import { Collections } from '../persistence/Collections';
import type { FieldMeta } from '../mixin';
import type { PrincipalRef } from './Authority';
import type { AnsweredQuestion } from './Ad';

/** Where one ticked job stands. */
export const HIRE_STATES = ['waiting', 'appointed', 'declined', 'withdrawn'] as const;
export type HireState = (typeof HIRE_STATES)[number];

export default class Hire extends Document {
  static collectionName = Collections.Hires;
  static fieldMeta: FieldMeta = {
    n: { persistent: true },
    ad: { persistent: true },
    adTitle: { persistent: true },
    applicant: { persistent: true },
    applicantName: { persistent: true },
    organization: { persistent: true },
    position: { persistent: true },
    authority: { persistent: true },
    authorityKey: { persistent: true },
    state: { persistent: true },
    filedAt: { persistent: true },
    decidedAt: { persistent: true },
    decidedBy: { persistent: true },
    note: { persistent: true },
    endedAt: { persistent: true },
    answers: { persistent: true },
    supplement: { persistent: true },
    toldApplicant: { persistent: true },
    toldAuthority: { persistent: true },
  };

  n = 0;
  ad: string | null = null;
  adTitle = '';
  applicant = '';
  applicantName = '';
  organization = '';
  position = '';
  authority: PrincipalRef | null = null;
  authorityKey = '';
  state: HireState = 'waiting';
  filedAt = 0;
  decidedAt: number | null = null;
  decidedBy: string | null = null;
  note: string | null = null;
  endedAt: number | null = null;
  answers: AnsweredQuestion[] = [];
  supplement: AnsweredQuestion[] = [];
  toldApplicant = false;
  toldAuthority: string[] = [];

  /**
   * ⭐ Where the job stands, in the applicant's words: *waiting*,
   * *appointed*, *withdrawn*, or *declined* — with the employer's note in
   * quotes when one was written.
   */
  public stateWords(): string {
    if (this.state === 'declined' && this.note) return `declined — "${this.note}"`;
    return this.state;
  }
}
