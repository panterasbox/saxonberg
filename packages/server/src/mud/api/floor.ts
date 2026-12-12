/**
 * FloorApi — the Compact's legislature (floor S1, D1): bills and their
 * lifecycle, the houses' counts and certification, the Prime Minister's
 * window, and the elections of the houses' Speakers (an `election` document
 * per vacancy, `/compact/legislature/elections/<house>/<n>`).
 *
 * ⭐ **One institution, one facade.** A bill is a `bill` document the
 * legislature's register keeps (`/compact/legislature/bills/<n>`); each
 * version on the floor has one vote on the vote substrate (public, counted
 * by standing, its electorate the Compact characters); its discussion is a
 * subject (`bill-<n>`, under the law it amends or the floor). Nothing about
 * a bill is held in memory: its stage — seeking a second, on the floor,
 * lapsed, … — is derived from its versions, its events and the game clock
 * (D3, D12).
 *
 * Every act reads its actor from the execution context, never a parameter
 * (`lint:object-verbs`); a refusal and a reply alike come back as `{ ok,
 * reason, facts }`, worded by the reason's row. Who may do what is the
 * logic's answer (membership is standing, authorship is the record, the
 * seat is the office) — the views carry no validators.
 *
 * A thin forwarding shell: the logic lives in the hot-reloadable
 * {@link FloorLogic} singleton at `/platform/idea/api/floor`.
 */

import { fileURLToPath } from 'url';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { SecurityApi } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import { Mixins } from '../lib/mixin';
import { MixinApi } from './mixin';
import type { Mml } from './mml';
import type { Stuff } from '../lib/stuff/Stuff';
import type { Refusal } from '../lib/errors';
import type { DocumentDiffLine } from '../lib/document/Edition';
import { FloorLogic } from '../platform/idea/api/FloorLogic';

/** An act's answer: done or refused, worded by its reason row either way. */
export type FloorAnswer =
  | { ok: true; reason: string; facts: Record<string, unknown> }
  | { ok: false; reason: string; facts: Record<string, unknown> };

/** A house of the legislature by its word. */
export type HouseWord = 'Capital' | 'Labor' | 'Consumer';

/** One house's count of a bill's version on the floor, now — the figures its lines print. */
export interface HouseFigures {
  house: HouseWord;
  /** The weight behind support, and behind oppose, now (ramped), whole. */
  support: number;
  oppose: number;
  /** Each side's share of the house's total weight, a whole percent. */
  supportShare: number;
  opposeShare: number;
  /** The standing of everyone holding support or oppose (no ramp), whole. */
  present: number;
  /** The house's whole weight, whole. */
  total: number;
  /** The weight a quorum needs, whole. */
  needed: number;
  quorumMet: boolean;
  carries: boolean;
  /** Where its certification stands for the version on the floor. */
  certification: HouseCertificationView;
}

/**
 * A house's certification of the version on the floor, in the floor's date
 * words: still counting · carried and waiting (when it crossed, when it
 * certifies itself) · held by its Speaker · certified.
 */
export type HouseCertificationView =
  | { kind: 'counting' }
  | { kind: 'waiting'; crossed: string; deadline: string }
  | { kind: 'held'; reason: string; since: string }
  | { kind: 'certified'; at: string; bySpeaker: boolean };

/** The Prime Minister's part in a passed bill: the window open, or what they did — or silence. */
export type PrimeMinisterView =
  | { kind: 'window'; until: string }
  | { kind: 'signed'; at: string }
  | { kind: 'vetoed'; at: string; reason: string }
  | { kind: 'silence'; at: string };

/** One house as `chamber` shows it. */
export interface ChamberView {
  house: HouseWord;
  /** Its Speaker by name (and since when, where the record says), or null while the seat is vacant. */
  speaker: { name: string; since: string | null } | null;
  /** How many members carry weight in it — its roll. */
  members: number;
  /** The weight a quorum needs, and the house's whole weight, whole. */
  quorum: number;
  total: number;
  /** Its room, where one is kept, and whether everyone reads it. */
  room: { path: string; readers: 'public' | 'private' } | null;
  /** The counts carried and waiting certification: when each crossed, and when it certifies itself. */
  waiting: Array<{ n: number; carried: string; deadline: string }>;
  /** The counts its Speaker holds, with the public reason. */
  held: Array<{ n: number; reason: string; since: string }>;
}

/** One bill as the docket lists it. */
export interface DocketBill {
  n: number;
  title: string;
  /** The name of who filed the version in question. */
  author: string;
  /** When that version was filed, in the floor's date words. */
  filed: string;
  /** Who seconded the version on the floor, by name; null while it seeks a second. */
  seconder: string | null;
  /** Each house's count, on the floor; null while it seeks a second. */
  houses: HouseFigures[] | null;
  /** For a bill awaiting the Prime Minister: until when, in the floor's date words. */
  pmUntil: string | null;
}

/** A bill that left the floor lately (or was vetoed), and how. */
export interface RecentBill {
  n: number;
  how: 'lapsed-unseconded' | 'lapsed-floor' | 'signed' | 'enacted-by-silence' | 'vetoed' | 'overridden';
  /** For a lapse: the days it had (to find a second, or on the floor). */
  days?: number;
  /** For a veto: the Prime Minister's reason. */
  reason?: string;
}

/** The docket (`bill`): the four lists. */
export interface FloorDocket {
  seeking: DocketBill[];
  floor: DocketBill[];
  awaiting: DocketBill[];
  recently: RecentBill[];
}

/** One named position on a bill: whose, and its weight (whole) in each house that weighs it. */
export interface BillPosition {
  name: string;
  weights: Array<{ house: HouseWord; weight: number }>;
}

/** A version by its number and filing date words. */
export interface BillVersionLine {
  version: number;
  filed: string;
}

/** One bill in full (`bill <n>`). */
export interface BillView {
  n: number;
  title: string;
  /** The version shown: the one on the floor, else the one seeking a second. */
  version: number;
  author: string;
  seconder: string | null;
  /** The version on the floor and the earlier ones — null for a bill of one version. */
  versions: { current: BillVersionLine; earlier: BillVersionLine[] } | null;
  /** The version's text, line by line. */
  text: string[];
  /** The law it amends, by title — null for a new law (no diff). */
  against: string | null;
  diff: DocumentDiffLine[];
  /** Each house's count, on the floor; null while it seeks a second. */
  houses: HouseFigures[] | null;
  /** The Prime Minister's part, once the bill has passed; null before. */
  pm: PrimeMinisterView | null;
  supporting: BillPosition[];
  opposing: BillPosition[];
  /** The leaf its discussion is named by (`forum bill-12`). */
  discussion: string;
}

/** A candidate for Speaker, by name, with their statement. */
export interface ElectionCandidateView {
  name: string;
  statement: string;
}

/**
 * The closing count of a round of nominations (E1), as its line prints it:
 * the shares of the house's weight behind closing and behind keeping them
 * open, a quorum or not, and — once it carries — when it certifies itself.
 */
export interface ClosingFigures {
  support: number;
  keep: number;
  quorumMet: boolean;
  carries: boolean;
  /** When a crossing certifies itself, in the floor's date words; null while it does not carry. */
  certifies: string | null;
}

/** One round of a ranked count, published without names of voters or weights (G5): each candidate's share, and who was dropped. */
export interface ElectionRoundView {
  shares: Array<{ name: string; share: number }>;
  out: string[];
}

/**
 * A house's election of its Speaker, as `election` shows it: nominations
 * open (who stands, the closing count) · the vote or its runoff open ·
 * the seat filled by its election (the rounds, the rankings, the
 * attestation) · or held with no election on the record (a seat filled by
 * the test seam).
 */
export type ElectionView = { house: HouseWord } & (
  | { kind: 'nominations'; candidates: ElectionCandidateView[]; closing: ClosingFigures | null; reopened: boolean }
  | { kind: 'voting'; runoff: boolean; closed: string; until: string; candidates: ElectionCandidateView[] }
  | {
      kind: 'seated';
      name: string;
      /** When the winner was seated: the full time words, and the day alone. */
      seated: string;
      seatedDay: string;
      attested: { by: string; at: string } | null;
      rounds: ElectionRoundView[];
      /** Every ballot's ranking, by candidate name — no voter, no weight. */
      rankings: string[][];
      candidates: ElectionCandidateView[];
    }
  | { kind: 'held'; name: string }
);

/**
 * ⭐ The told-once read (D33, the court's shape): a body asks for ITSELF —
 * its own identity path — at `Avatar.enter`.
 */
const FromTheOwedThemselves = SecurityPolicies.FromMixin(Mixins.Citizen, {
  where: (caller, _target, _method, args) => {
    const body = caller as Stuff;
    return MixinApi.isCitizen(body) && body.getIdentityPath() === args[0];
  },
});

const LOGIC_PATH = '/platform/idea/api/floor';
const LOGIC_CLASS_FILE = fileURLToPath(new URL('../platform/idea/api/FloorLogic', import.meta.url));

/** Resolve the HMR-able FloorLogic singleton (sync). */
function logic(): FloorLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(LOGIC_CLASS_FILE, 'FloorLogic') as typeof FloorLogic | null) ??
        FloorLogic)(),
  );
}

export class FloorApi {
  /** The docket: seeking a second · on the floor (each house's count) · awaiting the PM · recently. Public. */
  public static docket(): Promise<FloorDocket> {
    return logic().docket();
  }

  /** One bill by the number typed — its text, its diff, each house's count, the positions by name. Public. */
  public static bill(which: string): Promise<BillView | Refusal> {
    return logic().bill(which);
  }

  /**
   * Draft a bill: a private `law` document in the actor's home
   * (`/home/<you>/bills/<name>`), a copy of the law `amends` names (by its
   * leaf), or a new law's skeleton. They write its text as any document.
   */
  public static draft(title: string, amends?: string): Promise<FloorAnswer> {
    return logic().draft(title, amends);
  }

  /**
   * File a draft (its author, as their Compact character): its text is
   * frozen into a bill seeking a second — or, for a draft made by `amend`,
   * into that bill's next version.
   */
  public static file(draft: string): Promise<FloorAnswer> {
    return logic().file(draft);
  }

  /** Second a bill: puts its version seeking a second on the floor. Another account's Compact character, with some standing. */
  public static second(which: string): Promise<FloorAnswer> {
    return logic().second(which);
  }

  /** Hold a position on a bill on the floor — support or oppose, in every house at once. */
  public static hold(which: string, side: 'support' | 'oppose'): Promise<FloorAnswer> {
    return logic().hold(which, side);
  }

  /** Drop the actor's position on a bill on the floor. */
  public static drop(which: string): Promise<FloorAnswer> {
    return logic().drop(which);
  }

  /** A new draft from a bill on the floor, to be filed beside it as its next version (G9). */
  public static amend(which: string): Promise<FloorAnswer> {
    return logic().amend(which);
  }

  /** The Prime Minister signs a bill awaiting them, within the window: it is enacted. */
  public static sign(which: string): Promise<FloorAnswer> {
    return logic().sign(which);
  }

  /**
   * The Prime Minister vetoes a bill awaiting them, within the window, with
   * a reason: it stays on the floor, and all three houses can override.
   * Refused for a bill they ever took a position on, on any version (G8).
   */
  public static veto(which: string, reason: string): Promise<FloorAnswer> {
    return logic().veto(which, reason);
  }

  /** The three houses: Speaker, members, quorum, the counts waiting certification. Public. */
  public static chambers(): Promise<ChamberView[]> {
    return logic().chambers();
  }

  /** One house by its word — its roll, quorum, Speaker, room, its counts waiting and held. Public. */
  public static chamber(house: string): Promise<ChamberView | Refusal> {
    return logic().chamber(house);
  }

  /** The house's Speaker certifies its count on a bill now, ahead of the window, while it carries. */
  public static certify(which: string): Promise<FloorAnswer> {
    return logic().certify(which);
  }

  /** The house's Speaker holds its count on a bill from certifying itself, with a public reason. */
  public static holdCount(which: string, reason: string): Promise<FloorAnswer> {
    return logic().holdCount(which, reason);
  }

  /** The house's Speaker releases a held count; past its window, it is decided at once. */
  public static releaseCount(which: string): Promise<FloorAnswer> {
    return logic().releaseCount(which);
  }

  /** Every Speaker seat: held or vacant; for a vacant one, who stands, the closing count, or the vote. Public. */
  public static elections(): Promise<ElectionView[]> {
    return logic().elections();
  }

  /**
   * One house's election in full by the house's word — candidates and
   * statements, the closing count, the vote's window, the result with its
   * anonymous rounds and rankings, the attestation. Public.
   */
  public static election(house: string): Promise<ElectionView | Refusal> {
    return logic().election(house);
  }

  /** Stand for the house's Speaker, with a statement on the record — while nominations are open (an account's Compact character). */
  public static stand(house: string, statement: string): Promise<FloorAnswer> {
    return logic().stand(house, statement);
  }

  /** Stop standing for the house's Speaker, while nominations are open. */
  public static withdraw(house: string): Promise<FloorAnswer> {
    return logic().withdraw(house);
  }

  /**
   * A position on closing the house's nominations (E1) — `close` supports,
   * `keep` opposes, `drop` lets it go — counted as a bill's, in the house's
   * own stock, and certifying itself.
   */
  public static closing(house: string, side: 'close' | 'keep' | 'drop'): Promise<FloorAnswer> {
    return logic().closing(house, side);
  }

  /**
   * A ranked ballot for the house's Speaker, by the candidates' names,
   * first choice first — secret, and changeable until the vote's window
   * closes. A ballot answer's facts carry the names in order (`names`).
   */
  public static ballot(house: string, names: readonly string[]): Promise<FloorAnswer> {
    return logic().ballot(house, names);
  }

  /** The Clerk of the Courts attests the house's election, after its winner is seated (E3). */
  public static attest(house: string): Promise<FloorAnswer> {
    return logic().attest(house);
  }

  /**
   * ⭐ The notices owed to a bill's author (G12, D33) — seconded, carried,
   * law, vetoed, lapsed — each told once: those not told when they happened,
   * read at the author's next entry. Reading marks them told.
   */
  @CallSecurity(FromTheOwedThemselves)
  public static owedNotices(identityPath: string): Promise<Mml[]> {
    return logic().owedNotices(identityPath);
  }

  /** The Capital House's total capital and member count — the front page's Fund row (G20). Public. */
  public static capitalHouseFigures(): Promise<{ total: number; members: number }> {
    return logic().capitalHouseFigures();
  }
}

SecurityApi.decorateApiClass(FloorApi);
