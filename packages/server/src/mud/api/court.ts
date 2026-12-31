/**
 * CourtApi — the realm's court (the court build): a **case** is one
 * question put to the court about one moderation act — *should this hold
 * stand, become the sentence the moderator proposes, or be lifted?*
 *
 * ⭐ **The judge is the jury pool** (courts-slate: *the jury is the
 * anti-office*) — `CompactApi.inJuryPool`, asked and nothing else: account
 * tenure (`court.juryTenure`; unset, the oldest account). **The clerk is automatic**: the notices, the
 * record, lapsing. Nothing is scheduled — a case whose hold has ended is
 * closed *lapsed* at the next read of the court (D6).
 *
 * ⭐ **Not moderation's.** The case is the court's own record — a `case`
 * document kept under its court, `<court>/cases/<n>`, numbered per court
 * (D1; paths W7: the Compact's court is the `court` document at
 * `/compact/court`); its outcome on the act is entered in moderation's
 * record through `ModerationApi.enterCourt` (D2), one fold with a seat's
 * amendments. A second matter (the fiction's courts, later) is a second
 * `Case.matter`, not a second court.
 *
 * Statics take numbers and words — a case's number is its court's own, and
 * `inCourt` names the court by the bodies' rule (`--in`; absent, the
 * Compact's): the reader is the execution context's actor, as in
 * `ModerationApi` (`lint:object-verbs`).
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
import type { WaitingOn } from '../lib/social/Notice';
import type { Stuff } from '../lib/stuff/Stuff';
import { CourtLogic } from '../platform/idea/api/CourtLogic';
import type { CaseState, Proposal } from '../lib/court/Case';
import type { StreamCourtDay } from '@saxonberg/types';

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
  /** The court that keeps it, in a sentence (`the Compact's court`), and the case's path. */
  court: string;
  path: string;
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
  /** A pleaded case: the sentence entered (`14 days`); else null. */
  sentence: string | null;
  /** A decided case: how (`varied to 7 days`, `lifted`, `upheld at 30 days`); else null. */
  verdict: string | null;
  /** The accused's statement, once contested; else null. */
  statement: string | null;
  /** The advisory jury's poll — its number under the case — once contested; else null. */
  poll: number | null;
  /** The words `poll … --in` names the case by (`cases/1`), once contested; else null. */
  pollIn: string | null;
  /** The jury's totals once its poll has closed (`uphold 5 · lift 9 · vary 3`); null while it is open, or with no poll. */
  advice: string | null;
}

/**
 * ⭐ One seat's reversal rate (D12) — *a constable — 12 acts taken to court
 * · 3 reversed or changed*. The seat's words and two counts: never a
 * case, an entry or a person.
 */
export interface SeatRate {
  /** The seat's words (`a constable`), as the log names it. */
  seat: string;
  /** Every case on this seat's acts, in any state. */
  taken: number;
  /** The cases the court decided *lifted* or *varied*. */
  reversed: number;
}

/** `file`'s answer. */
export type FileCaseAnswer = CaseFiled | Refusal;

/** A plea entered: the case, and the sentence in words (`banned from the plaza for 14 days`). */
export type PleaAnswer = { case: number; sentence: string } | Refusal;

/**
 * A case contested: its number, and — when it was contested by the hold's
 * entry (`--entry`) — that entry; else null.
 */
export type ContestAnswer = { case: number; entry: number | null } | Refusal;

/** A verdict entered: the case, how it was decided in words, and the advisory jury's totals (null: no poll). */
export type VerdictAnswer = { case: number; verdict: string; advice: string | null } | Refusal;

/** Moderation files a case in the act that holds; the court files one when a plain hold is contested. */
const FromFilers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/api/ModerationLogic#ModerationLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/CourtLogic#CourtLogic'),
);

/** What waits on somebody is read by the one that tells it: as they arrive, at the door, in their inbox. */
const FromTheInbox = SecurityPolicies.FromModule('/platform/idea/api/SocialLogic#SocialLogic');

/** Moderation asks before a seat amends an entry (the verdict is final; a case's act is the court's). */
const FromModeration = SecurityPolicies.FromModule('/platform/idea/api/ModerationLogic#ModerationLogic');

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
  public static docket(inCourt?: string): Promise<DocketRow[] | Refusal> {
    return logic().docket(inCourt);
  }

  /**
   * One case by the number typed, projected for the acting reader (G3,
   * G4); lapsed first if its hold has ended (D6). Refused when there is no
   * such case.
   */
  public static caseOf(which: string, inCourt?: string): Promise<CaseView | Refusal> {
    return logic().caseOf(which, inCourt);
  }

  /**
   * ⭐ The accused accepts the proposed sentence (`court plead <#>`): the
   * case closes *pleaded* and the sentence is entered — counted from when
   * the act was recorded (D3) — with no hearing and no poll. Refused unless
   * the case is the acting person's own and still only filed.
   */
  public static plead(which: string, inCourt?: string): Promise<PleaAnswer> {
    return logic().plead(which, inCourt);
  }

  /**
   * ⭐ The accused contests (`court contest <#> <statement>`): the statement
   * goes on the record, the accused is named on the docket from now on
   * (contesting is public), and the advisory jury's poll opens. With
   * `entry`, a plain hold on the acting person's account is contested by
   * its entry number — filing its case (D5: an entry that has a case
   * contests that case). The first word of `words` is the case number
   * unless `entry` is given; the rest is the statement, which is required.
   */
  public static contest(ask: { words: string; entry?: number; in?: string }): Promise<ContestAnswer> {
    return logic().contest(ask);
  }

  /**
   * ⭐ The jury pool decides (`court decide <#> uphold | lift | vary
   * <duration>`) — `CompactApi.inJuryPool`, asked and nothing else.
   * *uphold* makes the proposal (or the hold) the sentence; *lift* ends
   * the hold now; *vary* sets a sentence of `duration`, counted from when
   * the act was recorded (D3). The advisory jury's poll closes and its
   * totals are recorded beside the verdict. A filed case nobody contested
   * may be decided on the record.
   */
  public static decide(which: string, verdict: string, duration?: string, inCourt?: string): Promise<VerdictAnswer> {
    return logic().decide(which, verdict, duration, inCourt);
  }

  /**
   * ⭐ Whether a seat may amend moderation entry `entry` — the court's
   * answer, asked by moderation before any `mod … --entry` amendment (a
   * lift, a new end, a late citation). **A case's act is the court's**:
   * refused `court-before-the-court` while its case is filed or contested,
   * and **the verdict is final** — `court-already-decided` (*Case 7 was
   * decided: varied to 7 days.*, or *was pleaded: …*) once it is decided or
   * pleaded. Null — the seats' to amend — when the entry has no case, or
   * its case lapsed (the hold ended before the court decided). A hold that
   * has ended lapses its case first (D6).
   */
  @CallSecurity(FromModeration)
  public static amendRefusal(entry: number): Promise<Refusal | null> {
    return logic().amendRefusal(entry);
  }

  /**
   * ⭐ Each seat's reversal rate, for the public log (D12): per seat, the
   * acts taken to court (every case on its acts, in any state) and how
   * many the court reversed or changed (decided *lifted* or *varied*).
   * Busiest seat first. Public, carries no person, and writes nothing.
   */
  public static reversalRates(): Promise<SeatRate[]> {
    return logic().reversalRates();
  }

  /**
   * ⭐ The overlay's Court Day (D11): the contested cases, lowest first —
   * the accused by handle (contesting is public), the rule, the statement's
   * first line, and the jury's totals once its poll has closed. Never a
   * filed, pleaded or closed case. Null when nothing is contested — the
   * panel is absent — and null on the overlay of a host who does not hold
   * the court (not in the jury pool; G5). Lapses first (D6). Public, and
   * read with nobody acting (the broadcast feed).
   */
  public static courtDay(hostPlayerId: string): Promise<StreamCourtDay | null> {
    return logic().courtDay(hostPlayerId);
  }

  /**
   * ⭐ What the court waits on somebody for (Court Act 5.1): the case filed on
   * a hold of the account at `accountKey` (`account:<userId>`), until they plead
   * or contest; and, when `person` is in the jury pool, each contested case
   * until it is decided. A case whose hold has ended is closed first.
   */
  @CallSecurity(FromTheInbox)
  public static waitingOn(accountKey: string | null, person: Stuff | null): Promise<WaitingOn[]> {
    return logic().waitingOn(accountKey, person);
  }
}

SecurityApi.decorateApiClass(CourtApi);
