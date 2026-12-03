/**
 * CourtApi — the realm's court (the court build): a **case** is one
 * question put to the court about one moderation act — *should this hold
 * stand, become the sentence the moderator proposes, or be lifted?*
 *
 * ⭐ **The judge is the jury pool** (courts-slate: *the jury is the
 * anti-office*) — `CompactApi.inJuryPool`, asked and nothing else; today its
 * founding pool of one. **The clerk is automatic**: the notices, the
 * record, lapsing. Nothing is scheduled — a case whose hold has ended is
 * closed *lapsed* at the next read of the court (D6).
 *
 * ⭐ **Not moderation's.** The case is the court's own record
 * (`court_cases`, D1); its outcome on the act is entered in moderation's
 * record through `ModerationApi.enterCourt` (D2), one fold with a seat's
 * amendments. A second matter (the fiction's courts, later) is a second
 * `Case.matter`, not a second court.
 *
 * Statics take numbers and words: the reader is the execution context's
 * actor, as in `ModerationApi` (`lint:object-verbs`).
 *
 * A thin forwarding shell: the logic lives in the hot-reloadable
 * {@link CourtLogic} singleton at `/platform/idea/api/court`.
 */

import { fileURLToPath } from 'url';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { SecurityApi } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import type { Refusal } from '../lib/errors';
import { CourtLogic } from '../platform/idea/api/CourtLogic';
import type { CaseState, Proposal } from '../lib/court/Case';

export type { CaseState, Proposal };

/** A case filed — its number, and the sentence asked for in words (`30 days`; null: none). */
export interface CaseFiled {
  case: number;
  proposed: string | null;
}

/**
 * ⭐ One open case on the docket, projected for the reader (G3): the
 * accused by handle once the case is contested, else *a player* — except
 * to the accused, the moderator who filed and the jury pool.
 */
export interface DocketRow {
  case: number;
  /** The accused's handle, or `a player`. */
  who: string;
  /** The act and where (`muted in help`, `banned from the plaza`). */
  what: string;
  /** `rule 1`, or `uncited`. */
  rule: string;
  /** The proposed sentence (`30 days`, `permanent`), or null — a contested plain hold. */
  proposed: string | null;
  state: CaseState;
  /** How long until the hold ends (`2 days`), or null when it has no end. */
  ends: string | null;
}

/** One evidence line as the reader may see it: its text, or that it is private (G4). */
export type CaseEvidenceLine = { kind: 'public'; line: string } | { kind: 'private' };

/** ⭐ One case, projected for the reader (G3, G4). */
export interface CaseView {
  case: number;
  /** The accused's handle, or `a player`. */
  who: string;
  what: string;
  /** `rule 1`, or `uncited`. */
  rule: string;
  /** The seat's words (`a constable`). */
  seat: string;
  state: CaseState;
  proposed: string | null;
  /** How long until the hold ends, or null when it is not in force (or has no end). */
  ends: string | null;
  /** The lines the act cited, copied at filing; empty — *no line cited*. */
  evidence: CaseEvidenceLine[];
}

/** `file`'s answer. */
export type FileCaseAnswer = CaseFiled | Refusal;

/** Moderation files a case in the act that holds; the court files one when a plain hold is contested. */
const FromFilers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/api/ModerationLogic#ModerationLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/CourtLogic#CourtLogic'),
);

const LOGIC_PATH = '/platform/idea/api/court';
const LOGIC_CLASS_FILE = fileURLToPath(new URL('../platform/idea/api/CourtLogic', import.meta.url));

/** Resolve the HMR-able CourtLogic singleton (sync). */
function logic(): CourtLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(LOGIC_CLASS_FILE, 'CourtLogic') as typeof CourtLogic | null) ??
        CourtLogic)(),
  );
}

export class CourtApi {
  /**
   * ⭐ Open a case on a moderation entry (court D1, D4): `proposal` is the
   * sentence asked for (null: a contested plain hold), `by` who asked. One
   * case per entry — filing an entry that has one answers that case. Refused
   * when the entry is not a hold in force (a node's mode, a delete, an
   * eject — G1) or, filed by the accused, not a hold on their account. The
   * accused is told at once when a moderator files.
   */
  @CallSecurity(FromFilers)
  public static file(
    entry: number,
    proposal: Proposal | null,
    by: 'moderator' | 'accused',
  ): Promise<FileCaseAnswer> {
    return logic().file(entry, proposal, by);
  }

  /**
   * The docket: every open case, soonest hold end first, projected for the
   * acting reader. A case whose hold has ended is lapsed first (D6).
   */
  public static docket(): Promise<DocketRow[]> {
    return logic().docket();
  }

  /**
   * One case by the number typed, projected for the acting reader (G3,
   * G4); lapsed first if its hold has ended (D6). Refused when there is no
   * such case.
   */
  public static caseOf(which: string): Promise<CaseView | Refusal> {
    return logic().caseOf(which);
  }
}

SecurityApi.decorateApiClass(CourtApi);
