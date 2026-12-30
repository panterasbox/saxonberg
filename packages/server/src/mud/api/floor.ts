/**
 * FloorApi — a body's floor (floor S1, D1; bodies D118): its bills and
 * their lifecycle, its houses' counts and certification, its executive's
 * window, and the elections of its houses' seats (an `election` document
 * per vacancy, `<body>/elections/<house>/<n>`). A body is a `body`
 * document at a path that declares its houses, seats, executive,
 * attester, laws and rule; the Compact's legislature is the body at
 * `/compact/legislature`, and every act is in it.
 *
 * ⭐ **One institution, one facade.** A bill is a `bill` document the
 * body's register keeps (`<body>/bills/<n>`); each
 * version on the floor has one vote on the vote substrate (public, counted
 * by standing, its electorate the Compact characters); its discussion is a
 * subject (`bill-<n>`, under the law it amends or the floor). Nothing about
 * a bill is held in memory: its stage — seeking a second, on the floor,
 * lapsed, … — is derived from its versions, its events and the wall clock (front-page D1)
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
import { ExecutionContextApi } from './execution-context';
import type { Mml } from './mml';
import { Stuff } from '../lib/stuff/Stuff';
import type { Refusal } from '../lib/errors';
import type {
  HouseNames,
  HouseFigures,
  HouseCertificationView,
  PrimeMinisterView,
  ChamberView,
  ChamberCountView,
  ChamberCounts,
  DocketBill,
  RecentBill,
  FloorDocket,
  BillPosition,
  BillVersionLine,
  BillView,
  ElectionCandidateView,
  ClosingFigures,
  ElectionRoundView,
  ElectionView,
  FloorMine,
  FloorBody,
} from '@saxonberg/types';
import { FloorLogic } from '../platform/idea/api/FloorLogic';

/** An act's answer: done or refused, worded by its reason row either way. */
/**
 * What a floor write tells the floor's source (`SubscriptionApi.poke`'s
 * hint, bodies D141): the body written — its path, and whether it is the
 * default body (the scopes that name none read it).
 */
export interface FloorPoke {
  body: string;
  isDefault: boolean;
}

export type FloorAnswer =
  | { ok: true; reason: string; facts: Record<string, unknown> }
  | { ok: false; reason: string; facts: Record<string, unknown> };

/** `bill delegate --clear`'s answer: the houses whose delegation ended (none when there was none), or refused. */
export type FloorDelegationsCleared = { ok: true; houses: string[] } | { ok: false; reason: string; facts: Record<string, unknown> };

/**
 * `bill delegates`: whom the member follows — each delegate with the houses
 * (`Labor House`, `Capital and Consumer Houses`) — and who follows them,
 * house by house, by name.
 */
export interface FloorDelegations {
  follow: Array<{ name: string; houses: string }>;
  following: Array<{ house: string; names: string[] }>;
}

/**
 * ⭐ One row of a body's calendar (front-page D8) — derived from its
 * elections on every read, never stored: a vacant seat whose nominations
 * are open is an undated row; a seat whose vote is open is a dated one
 * (when the vote opened and when it closes, epoch ms). A held seat is no
 * row. Seat names and instants only — never a candidate, a count or a
 * member (B6).
 */
export interface BodyCalendarRow {
  /** The house's key (`capital`). */
  house: string;
  /** The seat's full name — `Speaker of the Capital House`. */
  label: string;
  phase: 'nominations' | 'vote';
  /** When the vote opened (nominations closed) — present on a `vote` row. */
  openedAtMs?: number;
  /** When the vote closes — present on a `vote` row. */
  closesAtMs?: number;
  /**
   * The dated entry a `vote` row is on a calendar (front-page G5):
   * *Speaker of the Capital House — the vote closes* — what a follower's
   * `calendar` and the front page's *Coming up* both print.
   */
  entry?: string;
}

/**
 * A body's calendar: the body's path, its name as a calendar (`the
 * Compact`), its rows in the houses' order, and — while any seat's
 * nominations are open — the one undated sentence that stands for them
 * (front-page G5): *Elections for the Speakers of all three houses. Every
 * seat is vacant.* while every house is vacant and undated; else the
 * houses still undated (*… of the Labor and Consumer Houses.*, *Election
 * for the Speaker of the Consumer House.*).
 */
export interface BodyCalendar {
  path: string;
  name: string;
  rows: BodyCalendarRow[];
  undated?: string;
}

/** One body caught up at boot ({@link FloorApi.catchUp}): how long it took, and why it failed when it did. */
export interface FloorCaughtUp {
  body: string;
  tookMs: number;
  failed: string | null;
}

/** The legislature's reads, as the client and the Govern screen read them too (`@saxonberg/types`). */
export type {
  HouseNames,
  HouseFigures,
  HouseCertificationView,
  PrimeMinisterView,
  ChamberView,
  ChamberCountView,
  ChamberCounts,
  DocketBill,
  RecentBill,
  FloorDocket,
  BillPosition,
  BillVersionLine,
  BillView,
  ElectionCandidateView,
  ClosingFigures,
  ElectionRoundView,
  ElectionView,
  FloorMine,
  FloorBody,
};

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

/**
 * ⭐ The viewer's own read (owner, 2026-12-11): a citizen reading ITSELF —
 * the caller is the body acting (`Citizen.ownFloor`, run as itself), so no
 * body reads another's position, ballot or seats through it.
 */
const FromTheActorThemselves = SecurityPolicies.FromMixin(Mixins.Citizen, {
  where: (caller) => {
    const body = caller as Stuff;
    const actor: unknown = ExecutionContextApi.getActor();
    const self = body.getIdentityPath();
    return (
      MixinApi.isCitizen(body) &&
      self !== null &&
      actor instanceof Stuff &&
      MixinApi.isCitizen(actor) &&
      actor.getIdentityPath() === self
    );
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

/**
 * ⭐ A body's floor (bodies plan D118): its bills, its houses' counts, its
 * seats' elections. Every static takes a trailing `inBody` — a body's path;
 * absent, the Compact's legislature (`/compact/legislature`). A body's
 * books may be private to its people: every read asks whether the person
 * asking may read the body's path, and refuses with the store's own line
 * when not; an act asks the body's roll instead.
 */
export class FloorApi {
  /** The docket: seeking a second · on the floor (each house's count) · awaiting the PM · recently. Public. */
  public static docket(inBody?: string): Promise<FloorDocket | Refusal> {
    return logic().docket(inBody);
  }

  /** One bill by the number typed — its text, its diff, each house's count, the positions by name. Public. */
  public static bill(which: string, inBody?: string): Promise<BillView | Refusal> {
    return logic().bill(which, inBody);
  }

  /**
   * Draft a bill: a private `law` document in the actor's home
   * (`/home/<you>/bills/<name>`), a copy of the law `amends` names (by its
   * leaf), or a new law's skeleton. They write its text as any document.
   */
  public static draft(title: string, amends?: string, inBody?: string): Promise<FloorAnswer> {
    return logic().draft(title, amends, inBody);
  }

  /**
   * File a draft (its author, as their Compact character): its text is
   * frozen into a bill seeking a second — or, for a draft made by `amend`,
   * into that bill's next version. The draft names its body; `inBody`,
   * when given, must name the same one (`floor-draft-other-body`).
   */
  public static file(draft: string, inBody?: string): Promise<FloorAnswer> {
    return logic().file(draft, inBody);
  }

  /** Second a bill: puts its version seeking a second on the floor. Another account's Compact character, with some standing. */
  public static second(which: string, inBody?: string): Promise<FloorAnswer> {
    return logic().second(which, inBody);
  }

  /** Hold a position on a bill on the floor — support or oppose, in every house at once. */
  public static hold(which: string, side: 'support' | 'oppose', inBody?: string): Promise<FloorAnswer> {
    return logic().hold(which, side, inBody);
  }

  /** Drop the actor's position on a bill on the floor. */
  public static drop(which: string, inBody?: string): Promise<FloorAnswer> {
    return logic().drop(which, inBody);
  }

  /**
   * ⭐ Recuse from a bill on the floor in some of the body's houses (all,
   * when none is named) — the Votes Act 4.3: the member's ballot counts in
   * neither test and toward no quorum there, and the count lists it with
   * their measured stake. Holding a position again, or dropping it, ends it.
   */
  public static recuse(which: string, houses: readonly string[], inBody?: string): Promise<FloorAnswer> {
    return logic().recuse(which, houses, inBody);
  }

  /**
   * ⭐ Delegate the member's position in some of the body's houses (all,
   * when none is named) to another member, by name — the Votes Act art. 5:
   * on every bill where they hold no position, their ballot follows the
   * delegate's, weighing their own standing. Public; never for an election.
   */
  public static delegate(who: string, houses: readonly string[], inBody?: string): Promise<FloorAnswer> {
    return logic().delegate(who, houses, inBody);
  }

  /**
   * ⭐ End the member's delegation in some of the body's houses — every
   * house they follow someone in, when none is named (the Votes Act art. 5;
   * owner, 2026-12-17). Answers the houses cleared.
   */
  public static undelegate(houses: readonly string[], inBody?: string): Promise<FloorDelegationsCleared> {
    return logic().undelegate(houses, inBody);
  }

  /** ⭐ Whom the member follows, and who follows them, house by house (the Votes Act art. 5). Public (5.4). */
  public static delegations(inBody?: string): Promise<FloorDelegations | Refusal> {
    return logic().delegations(inBody);
  }

  /** A new draft from a bill on the floor, to be filed beside it as its next version (G9). */
  public static amend(which: string, inBody?: string): Promise<FloorAnswer> {
    return logic().amend(which, inBody);
  }

  /** The Prime Minister signs a bill awaiting them, within the window: it is enacted. */
  public static sign(which: string, inBody?: string): Promise<FloorAnswer> {
    return logic().sign(which, inBody);
  }

  /**
   * The Prime Minister vetoes a bill awaiting them, within the window, with
   * a reason: it stays on the floor, and all three houses can override.
   * Refused for a bill they ever took a position on, on any version (G8).
   */
  public static veto(which: string, reason: string, inBody?: string): Promise<FloorAnswer> {
    return logic().veto(which, reason, inBody);
  }

  /**
   * The body's houses: Speaker, members, quorum, the counts waiting
   * certification. ⭐ For somebody who may not read the body's books, each
   * house's count and its seat's holder alone (R2: {@link ChamberCounts}).
   */
  public static chambers(inBody?: string): Promise<ChamberView[] | ChamberCounts | Refusal> {
    return logic().chambers(inBody);
  }

  /** One house by its word — its roll, quorum, Speaker, room, its counts waiting and held. Public. */
  public static chamber(house: string, inBody?: string): Promise<ChamberView | Refusal> {
    return logic().chamber(house, inBody);
  }

  /** The house's Speaker certifies its count on a bill now, ahead of the window, while it carries. */
  public static certify(which: string, inBody?: string): Promise<FloorAnswer> {
    return logic().certify(which, inBody);
  }

  /** The house's Speaker holds its count on a bill from certifying itself, with a public reason. */
  public static holdCount(which: string, reason: string, inBody?: string): Promise<FloorAnswer> {
    return logic().holdCount(which, reason, inBody);
  }

  /** The house's Speaker releases a held count; past its window, it is decided at once. */
  public static releaseCount(which: string, inBody?: string): Promise<FloorAnswer> {
    return logic().releaseCount(which, inBody);
  }

  /** Every Speaker seat: held or vacant; for a vacant one, who stands, the closing count, or the vote. Public. */
  public static elections(inBody?: string): Promise<ElectionView[] | Refusal> {
    return logic().elections(inBody);
  }

  /**
   * ⭐ A body's calendar (front-page D8): its elections' dates, derived on
   * read — the verb's `--as`, a follower's `calendar` and the front page's
   * *Coming up* read this one projection. Public, and answered for ANY
   * reader (anyone may follow any body's calendar): it carries seat names,
   * a phase and instants only. `floor-no-such-body` for a path that keeps no
   * body. With no path, the default body's (the Compact's) — the floor's
   * every-static rule.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static calendarOf(bodyPath?: string): Promise<BodyCalendar | Refusal> {
    return logic().calendarOf(bodyPath);
  }

  /**
   * One house's election in full by the house's word — candidates and
   * statements, the closing count, the vote's window, the result with its
   * anonymous rounds and rankings, the attestation. Public.
   */
  public static election(house: string, inBody?: string): Promise<ElectionView | Refusal> {
    return logic().election(house, inBody);
  }

  /**
   * Stand for the house's seat, with a statement on the record — while
   * nominations are open. ⭐ The election acts take their positionals as
   * typed (D138): a body of several houses reads the house word first, a
   * body of one none — here `[house?, statement]`.
   */
  public static stand(words: readonly string[], inBody?: string): Promise<FloorAnswer> {
    return logic().stand(words, inBody);
  }

  /** Stop standing for the house's seat, while nominations are open (`[house?]`). */
  public static withdraw(words: readonly string[], inBody?: string): Promise<FloorAnswer> {
    return logic().withdraw(words, inBody);
  }

  /**
   * A position on closing the house's nominations (E1) — `close` supports,
   * `keep` opposes, `drop` lets it go — counted as a bill's, by the house's
   * roll, and certifying itself (`[house?]`).
   */
  public static closing(words: readonly string[], side: 'close' | 'keep' | 'drop', inBody?: string): Promise<FloorAnswer> {
    return logic().closing(words, side, inBody);
  }

  /**
   * A ranked ballot for the house's Speaker, by the candidates' names,
   * first choice first — secret, and changeable until the vote's window
   * closes (`[house?, ...names]`). A ballot answer's facts carry the names
   * in order (`names`).
   */
  public static ballot(words: readonly string[], inBody?: string): Promise<FloorAnswer> {
    return logic().ballot(words, inBody);
  }

  /** The body's attester (the Clerk of the Courts) attests the house's election, after its winner is seated (E3; `[house?]`). */
  public static attest(words: readonly string[], inBody?: string): Promise<FloorAnswer> {
    return logic().attest(words, inBody);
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

  /**
   * ⭐ The acting citizen's OWN part of the floor (owner, 2026-12-11): the
   * position they hold on each bill on the floor, the ranking they cast in
   * each open Speaker vote (by their own slip — `VoteApi.ownRanking`), and
   * the seats they hold (the law's own `holdsOffice`). For the Govern
   * screen's marks and buttons; the session's own subscription alone.
   */
  @CallSecurity(FromTheActorThemselves)
  public static mine(inBody?: string): Promise<FloorMine | Refusal> {
    return logic().mine(inBody);
  }

  /**
   * ⭐ The bodies the acting citizen is on the roll of (bodies D157, G-B7)
   * — the default body (the Compact's legislature) first, then each other
   * body whose roll admits them, by name — for the Govern rail, which lists
   * each by its name. The session's own subscription alone, as `mine`.
   */
  @CallSecurity(FromTheActorThemselves)
  public static myBodies(): Promise<FloorBody[]> {
    return logic().myBodies();
  }

  /**
   * ⭐ Who holds a body's seat now (bodies D150, D151) — an identity path,
   * or `null` while it is vacant: the read a `body-seat` authority resolves
   * through (its caretaker acts while the seat is vacant — the authority's
   * rule, not this read's). It takes no turn, walks nothing and asks no
   * reader: it is asked from inside the access gates the floor's own reads
   * and writes pass through. A seat won in a vote no read has yet counted
   * is not held until a read counts it (D11). ⭐ Every seat is the body's
   * own (paths D9) — a Speaker's office answers its holder from here, so the
   * office registry asks it too, as it asks who seats a body's office.
   */
  @CallSecurity(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromModule('/platform/idea/api/EmploymentLogic#EmploymentLogic'),
      SecurityPolicies.FromModule('/platform/idea/registry/OfficeRegistry'),
    ),
  )
  public static seatHolder(bodyPath: string, houseKey: string): Promise<string | null> {
    return logic().seatHolder(bodyPath, houseKey);
  }

  /**
   * ⭐ Empty every elected seat the characters of a closed account held, in
   * every body, by identity path (sweep-2 review) — the twin of
   * `CompactApi.vacateSeatsOf`, which empties the appointed ones. The vacancy
   * is filed on the record of the election that filled the seat: what was
   * decided stays there, and the house chooses again (constitution III.5; an
   * elected seat's duties pass to nobody meanwhile). One who only stands for
   * a seat stands no longer. Only the account closing calls it. Returns how
   * many seats went vacant.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/PlayerLogic#PlayerLogic'))
  public static vacateSeatsOf(subjects: readonly string[]): Promise<number> {
    return logic().vacateSeatsOf(subjects);
  }

  /**
   * ⭐⭐ The floor catches up (sweep-2 review, #319): every body with
   * something under way counts what ended while the server was down, stamped with its true time, and arms its
   * wake for what ends next. Called once per boot, before the listener opens:
   * nobody can join or leave a group while the server is down, so a vote whose
   * roll is a group is counted on the members it had when it closed. A body
   * that fails is named with its reason and stops neither the others nor the
   * boot.
   *
   * Gated to the boot root: the one caller is `AppBootstrap`.
   */
  @CallSecurity(SecurityPolicies.SystemRootOf('boot'))
  public static catchUp(): Promise<FloorCaughtUp[]> {
    return logic().catchUp();
  }
}

SecurityApi.decorateApiClass(FloorApi);
