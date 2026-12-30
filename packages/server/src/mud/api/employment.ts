/**
 * EmploymentApi — the gated surface for the employment engine:
 * organizations, positions, rosters, and an actor's employment
 * relationships.
 *
 * An **organization** owns the chart — positions, holders, and the
 * authority that fills them — and answers *who holds position P in
 * organization O?* the same way for a ministry, a shop and a newspaper. A
 * `Business` is an organization that also **trades**: a standalone `Idea`
 * (not a mixin on a place) adding an account, a bank, and its operating
 * locations. An actor's `EmployedMixin` holds the `Employment` records the
 * roster materializes; on-shift confers the Position's duties via the
 * augment substrate (so an on-shift bartender fulfils `order` and an
 * off-shift one does not).
 *
 * ⚠ **Employment is independent of money movement.** `postTransaction`
 * takes no employment argument and consults none: paying someone with no
 * employment record is identical to paying an employee off-book, which is
 * what makes paying under the table an emergent act rather than an
 * unmodellable one. Do not couple them.
 *
 * Thin forwarding shell: the logic lives in the hot-reloadable
 * {@link EmploymentLogic} singleton at `/platform/idea/api/employment`, reached
 * synchronously via `StuffApi.singletonSync`. `dest /platform/idea/api/employment`
 * reloads it.
 */

import type { NameAnswer } from './grammar';
import { Stuff as StuffBase } from '../lib/stuff/Stuff';
import type { Stuff } from '../lib/stuff/Stuff';
import { MixinApi } from './mixin';
import { ExecutionContextApi } from './execution-context';
import { ProxyApi } from './proxy';
import type { Business } from '../platform/idea/Business';
import type { Organization } from '../lib/employment/Organization';
import type { Opening } from '../lib/employment/Opening';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { EmploymentLogic } from '../platform/idea/api/EmploymentLogic';
import type { WagePayment } from '../platform/idea/api/EmploymentLogic';
import type { PnlCategory } from '../lib/banking/LedgerEntry';
import { fileURLToPath } from 'url';

export type {
  PrincipalRef,
  PrincipalRefKind,
  EntityPrincipalRef,
  OfficePrincipalRef,
  SeatPrincipalRef,
  CommitteePrincipalRef,
} from '../lib/employment/Authority';
export { Authority, PRINCIPAL_REF_KINDS } from '../lib/employment/Authority';
export type { WagePayment };
export type { Position, PositionData } from '../lib/employment/Position';
export type {
  Employment,
  EmploymentData,
  EmploymentStatus,
} from '../lib/employment/Employment';
export type {
  Roster,
  RosterAssignment,
  ShiftEntry,
} from '../lib/employment/Roster';
export type { Business, OpeningOrder, SupplyCounter } from '../platform/idea/Business';
export type { ParLine, ParLineData, ParUnit } from '../lib/employment/ParLine';
export { PAR_UNITS } from '../lib/employment/ParLine';
export type {
  StockSheetLine,
  AdJob,
  AdListing,
  AdListingJob,
  HiringBoard,
  AdConsidered,
  ApplicationFiled,
  ApplicationLine,
  Withdrawn,
  WaitingApplication,
  ApplicationRead,
  Declined,
  RosterView,
  RosterMember,
  RosterSeat,
} from '../platform/idea/api/EmploymentLogic';
export type { AppointVerdict } from '../lib/employment/Organization';
export type { Organization } from '../lib/employment/Organization';
export type { Employed } from '../lib/employment/Employed';

import type { Employment } from '../lib/employment/Employment';
import type {
  StockSheetLine,
  AdJob,
  AdListing,
  HiringBoard,
  AdConsidered,
  ApplicationFiled,
  ApplicationLine,
  Withdrawn,
  WaitingApplication,
  ApplicationRead,
  Declined,
  RosterView,
} from '../platform/idea/api/EmploymentLogic';
import type { AnyActRefusal } from '../lib/craft/ActPlan';
import type { PrincipalRef } from '../lib/employment/Authority';
import type { RemittanceSplit, SettlementReceipt } from './banking';
import { SecurityApi } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import { Mixins } from '../lib/mixin';
import type { Mml } from './mml';
import type { CompetenceBandName } from '../lib/advancement/CompetenceBand';
import type { FrontHiring, FrontPlayGig, FrontPlayList } from '@saxonberg/types';

const LOGIC_PATH = '/platform/idea/api/employment';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/EmploymentLogic', import.meta.url),
);

/** A Business as a live Stuff. */
export type BusinessStuff = Stuff & Business;
/** Any organization as a live Stuff — a Business, a ministry, a publisher. */
export type OrganizationStuff = Stuff & Organization;

/** Resolve the HMR-able EmploymentLogic singleton (sync). */
function logic(): EmploymentLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'EmploymentLogic',
      ) as typeof EmploymentLogic | null) ?? EmploymentLogic)(),
  );
}

/**
 * A body asks about ITSELF: the caller composes `EmployedMixin` and the
 * identity it names is its own (`Avatar.enter`, for the notices it is
 * owed) — never another person's applications.
 */
const FromTheBodyItself = SecurityPolicies.FromMixin(Mixins.Employed, {
  where: (caller, _target, _method, args) => (caller as Stuff).getIdentityPath() === args[0],
});

/** Is `person` whoever is acting — the same object, or the same person by identity? */
function isActing(person: Stuff): boolean {
  const actor = ExecutionContextApi.getActor();
  if (!(actor instanceof StuffBase)) return false;
  if (ProxyApi.identityOf(actor) === ProxyApi.identityOf(person)) return true;
  const id = person.getIdentityPath();
  return id !== null && actor.getIdentityPath() === id;
}

/**
 * ⭐ Whose working band an ORGANIZATION may read (privacy-holes D95): a
 * person it is deciding on — the system deciding, the person themselves
 * asking (they apply, they tick a job), someone holding a seat here, someone with an
 * application waiting here, or anyone its proprietor is appointing (the
 * employer judges). Never a stranger it merely names.
 */
const OrganizationDecidingOn = SecurityPolicies.FromMixin(Mixins.Organization, {
  where: async (caller, _target, _method, args) => {
    const person = args[0];
    if (!(person instanceof StuffBase) || !(caller instanceof StuffBase) || !MixinApi.isOrganization(caller)) return false;
    // The world deciding (a roster tick, a standup) decides as the system.
    if (ExecutionContextApi.actingSystem() !== null || isActing(person)) return true;
    if (MixinApi.isEmployed(person) && (await caller.seatsOf(person)).length > 0) return true;
    const who = person.getIdentityPath();
    // An application waiting here: a hire under the organization's path
    // (paths D7) with a seat still waiting — asked of the keeper, by the
    // organization of itself (finalize #18).
    if (who && (await logic().awaitsApplicationAt(caller.getOrganizationPath(), who))) return true;
    const actor = ExecutionContextApi.getActor();
    return actor instanceof StuffBase && (await caller.hasProprietor(actor));
  },
});

/**
 * ⭐ Whose working band a TARIFF may read (D95): the hand filling its
 * order — someone on the active roster of the house that posts it.
 */
const TariffsOwnHand = SecurityPolicies.AllOf(
  SecurityPolicies.FromModule('/platform/thing/Tariff'),
  SecurityPolicies.Custom(async (caller, _target, _method, args) => {
    const person = args?.[0];
    if (!(person instanceof StuffBase) || !MixinApi.isEmployed(person)) return false;
    if (!(caller instanceof StuffBase) || !MixinApi.isPricedOffer(caller)) return false;
    const house = await caller.house();
    if (house === null) return false;
    const path = house.getOrganizationPath();
    return person.getActiveEmployments().some((e) => e.organizationPath === path);
  }, 'TariffsOwnHand'),
);

export class EmploymentApi {
  /**
   * ⭐ Does `principal` hold `ref` — **the** authority question, and the
   * only one. Dispatches on the tag: `entity` matches a templatePath,
   * `office` asks `CompactApi.holdsOffice`, `seat` asks
   * `GovernmentApi.holdsSeat`, `committee` asks
   * `CompactApi.isCommitteeMember`. Fails closed on an unauthored
   * authority, an unresolvable registry, or a non-Avatar where a playerId
   * is required.
   *
   * ⚠ Holding an organization's appointing authority is the power to
   * **fill** a position, never to exercise one — nothing that does the
   * work of a position may consult this.
   */
  public static holdsAuthority(
    principal: Stuff | null,
    ref: PrincipalRef | null,
  ): Promise<boolean> {
    return logic().holdsAuthority(principal, ref);
  }

  /**
   * The goods `viewer` perceives that count against a par `category` —
   * the sheet's own matcher returned as items, so a buyer at a counter
   * can name what to `buy`.
   */
  public static goodsFor(viewer: Stuff, category: string): Stuff[] {
    return logic().goodsFor(viewer, category);
  }

  /**
   * The present on-shift server a tip should reach — a present, active
   * maker in `patron`'s location, or null. Shared by the EFT tip route and
   * `collect`'s gate.
   */
  public static tipRecipientFor(patron: Stuff): Stuff | null {
    return logic().tipRecipientFor(patron);
  }

  /** The **live** Business operating at `locationPath`, or null (keyed). */
  public static businessAt(locationPath: string): BusinessStuff | null {
    return logic().businessAt(locationPath);
  }

  /**
   * ⭐ Every **live** business operating `here` — the room itself, or a
   * fixture standing in it (a bank's business operates its counter, not
   * the hall the counter stands in). The one candidate walk, shared by
   * the `house` verb's seat resolution and the help-wanted sign.
   *
   * ⚠ Live only. Standing a house up is an economic act; walking into a
   * room must not be one.
   */
  public static operatorsAt(here: Stuff | null): BusinessStuff[] {
    return logic().operatorsAt(here);
  }

  /**
   * ⭐⭐ **The help-wanted sign**: every opening advertised where `here`
   * is — the live operating businesses' `openings()`, closed houses
   * skipped.
   *
   * There is no sign OBJECT and no mixin: a venue with an open seat
   * cannot fail to advertise, because the advertisement is derived from
   * the same arithmetic that decides whether the seat is open at all.
   * `look` prints it the way it prints a puddle.
   */
  public static noticesAt(here: Stuff | null): Promise<Opening[]> {
    return logic().noticesAt(here);
  }

  /**
   * ⭐ **The jobs an ad is for** (hiring D8) — every `{organization,
   * position}` the ad at `adPath` names whose seat names the ad back,
   * each organization loaded by its path at the act. A claim the seat
   * does not return is not on the ad: nobody advertises someone else's
   * job. `null` when no ad stands at `adPath`; a malformed ad throws.
   */
  public static jobsOf(adPath: string): Promise<readonly AdJob[] | null> {
    return logic().jobsOf(adPath);
  }

  /**
   * ⭐⭐ **What can be applied to from where `here` is** (hiring W2, D8,
   * D9): the ads named by the seats of the houses here, plus every ad read
   * from anywhere (`realm: ooc`, honored only where its poster agrees),
   * each open one numbered in a deterministic order — title, then poster —
   * so a number is a position in a listing computed at the act, never
   * remembered. Beside them the openings: every one advertised here (a
   * reviewed seat's names the ads it is applied through), and every seat
   * that hires from an out-of-fiction guild (both rows agreeing).
   */
  public static boardAt(here: Stuff | null): Promise<HiringBoard> {
    return logic().boardAt(here);
  }

  /**
   * The ad `text` names on `here`'s board — its number, or a title that
   * is unambiguous there (two with one title tie, each titled with its
   * number and who posted it). ⭐ A `/`-leading `text` is the ad's
   * document path (hiring G15 — the front page's link): the board's
   * listing when it is on the board, and — only when `reading` — from
   * anywhere (reading an ad needs no board; applying still does). A path
   * naming no ad, or an ad with no agreed job, is `none`.
   */
  public static adNamed(
    here: Stuff | null,
    text: string,
    how: { reading?: boolean } = {},
  ): Promise<NameAnswer<AdListing>> {
    return logic().adNamed(here, text, how);
  }

  /**
   * ⭐ May the acting person apply through the ad at `adPath` for the
   * jobs `ticked` names (words — a seat's noun or key)? Asked before any
   * question: already applied · no such job · already held · no opening ·
   * what the seat requires. With nothing ticked and several jobs, every
   * job comes back with `choose` set. The actor is context-derived.
   */
  public static considerAd(adPath: string, ticked: readonly string[]): Promise<AdConsidered | AnyActRefusal> {
    return logic().considerAd(adPath, ticked);
  }

  /**
   * ⭐⭐ File the acting person's application through `ad` for `jobs`
   * (words, as {@link considerAd} reads them), with one answer per
   * question the ad asks of those jobs, in order. Re-asks `considerAd`,
   * checks every answer, files one `hire` per organization the jobs are at
   * (`<org>/hires/<n>`, each numbered by its own organization — paths D7)
   * inside those organizations' turns (#195), and tells each job's
   * appointing authority who is signed in. Returns each application's
   * number, its organization and who reads it.
   */
  public static fileApplication(filing: {
    ad: string;
    jobs: readonly string[];
    answers: readonly string[];
  }): Promise<ApplicationFiled | AnyActRefusal> {
    return logic().fileApplication(filing);
  }

  /** The acting person's own applications, each job and where it stands — only their rows. */
  public static applicationsMine(): Promise<readonly ApplicationLine[]> {
    return logic().applicationsMine();
  }

  /**
   * Withdraw the acting person's waiting applications: one (by its number,
   * or its ad's title), one job of it (`position`), or — with neither —
   * everything still waiting.
   */
  public static withdraw(which: { application?: string; position?: string }): Promise<Withdrawn | AnyActRefusal> {
    return logic().withdraw(which);
  }

  /**
   * ⭐⭐ **What waits on the jobs the acting person appoints for** (hiring
   * W3, D4): each waiting application with only the reader's jobs on it —
   * never another employer's. Bare, it finds them by every authority the
   * reader holds; `organizationPath` reads one organization's instead (a
   * row whose authority was re-authored since filing is still reachable
   * there). Every row is admitted by the live gate — the reader holds the
   * loaded organization's appointing authority now. The actor is
   * context-derived.
   */
  public static applicationsAwaiting(organizationPath?: string): Promise<readonly WaitingApplication[]> {
    return logic().applicationsAwaiting(organizationPath);
  }

  /**
   * ⭐ Application `n` as the acting person may read it: the reader's jobs
   * on it and where each stands, the shared answers and the reader's jobs'
   * supplements. One with none of the reader's jobs on it refuses exactly
   * as one that does not exist (`hiring-not-yours`). The number is the
   * organization's (paths D7): `at` names the organization — a path, a
   * trailing part of one, or its name — when more than one the reader
   * appoints for keeps an application `n` (`hiring-application-ambiguous`);
   * a word naming none of them refuses (`hiring-no-such-house`).
   */
  public static applicationFor(n: string, at?: string): Promise<ApplicationRead | AnyActRefusal> {
    return logic().applicationFor(n, at);
  }

  /**
   * ⭐ Decline application `n`'s waiting jobs that the acting person
   * appoints for — or one of them (`position`) — with an optional `note`
   * the applicant reads. The applicant is told at once if signed in, else
   * at their next sign-in. `at` as {@link applicationFor}'s.
   */
  public static decline(
    n: string,
    how: { position?: string; note?: string; at?: string },
  ): Promise<Declined | AnyActRefusal> {
    return logic().decline(n, how);
  }

  /**
   * ⭐⭐ **Who holds an organization's seat, on the durable record**
   * (bodies plan B7, D127) — the un-ended appointments at the seat, unioned
   * with live holders who have no record, as identity paths. A holder who
   * is signed out is still one (`holdersOf` reads live bodies only). The
   * same set the roster's members and the front page's count read. Gated
   * to the vote substrate, which reads a body's roll through it. ⭐ Given
   * `atMs`, who held it at that real instant, off the same record (#319).
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/VoteLogic#VoteLogic'))
  public static rollOf(organizationPath: string, positionKey: string, atMs?: number): Promise<string[]> {
    return logic().rollOf(organizationPath, positionKey, atMs);
  }

  /**
   * ⭐⭐ **An organization's roster, as the acting person may read it**
   * (hiring D7): for a guild, its members from the durable record — each
   * with since when and the kinds of work they said they want — and the
   * chart of every other seat. Read by the organization's keeper, anyone
   * holding a seat there, or — for a guild — the appointing authority of
   * an employer that hires from it (both rows agreeing, D8). Anyone else
   * is refused (`hiring-roster-closed`). `organization` is a path, or a
   * name among the live organizations; one that names nothing refuses
   * (`no-such-name`). The actor is context-derived.
   */
  public static rosterOf(organization: string): Promise<RosterView | AnyActRefusal> {
    return logic().rosterOf(organization);
  }

  /**
   * ⭐⭐ **The front page's hiring block** (hiring D15) — takes no actor and
   * reaches nothing private: every ad, by title then path; for each ad
   * that is open (G14) and whose poster's membership seat names it, a
   * guild box (its name, its own `description`, its member count from the
   * durable record, whether membership is paid, the ad's path) with each
   * employer that hires from it where both rows agree (name, seat noun,
   * filled of `headcount`, the seat's `label`, paid or not); and up to
   * three other open ads (title, the poster's name — absent out of the
   * fiction — and path). Counts and authored words only: no person's
   * name, answer or application number. `null` when nothing is open.
   *
   * ⚠ *Every open ad, wherever it is* is a listing of a kind, not a
   * followed reference (D15's recorded P7 note): one indexed read at the
   * act, which the front route memoizes.
   */
  public static frontHiring(): Promise<FrontHiring | null> {
    return logic().frontHiring();
  }

  /**
   * ⭐ Play's gigs on the front page (front-page D81): every live house's
   * open paid seats — the help-wanted sign's openings — highest pay first,
   * the top `limit` with how many are open in all. Each is the seat in
   * words, the house's public name and the seat's own pay phrase (*1
   * zorkmid a game-hour*, *the rate is agreed when you're hired*). A seat
   * hired from a guild is Make's, and one no ad lets you apply for is left
   * off. Anonymous (B6): no person, holder, path or id.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static frontGigs(limit: number): Promise<FrontPlayList<FrontPlayGig>> {
    return logic().frontGigs(limit);
  }

  /**
   * ⭐ The hiring notices owed at sign-in (D5), once each: the person's
   * decided jobs not yet told, then one count of the applications waiting
   * on jobs they appoint for that they have not been told of. Gated to the
   * body whose identity it is (the `ModerationApi.activeSanctions` shape) —
   * `Avatar.enter`, for itself.
   */
  @CallSecurity(FromTheBodyItself)
  public static owedHiringNotices(identityPath: string): Promise<Mml[]> {
    return logic().owedHiringNotices(identityPath);
  }

  /**
   * ⭐ **Who works at `organizationPath`** — the durable identity path of
   * every actor holding an employment record there, terminal records
   * included (an exit has to be visible to suppress the authored roster
   * entry). In no guaranteed order.
   *
   * This is the *keyed* form of a question that used to be asked of the
   * whole world once per wage settlement and once per holder read. The
   * roster behind it is kept current by the workers: every write of their records
   * reports them.
   *
   * ⚠ Identity paths, not live objects — resolve with
   * `StuffApi.findByTemplatePath` and skip what is not loaded: somebody
   * away keeps their job, so they keep their entry.
   */
  public static employeesOf(organizationPath: string): readonly string[] {
    return logic().employeesOf(organizationPath);
  }

  /**
   * The standing organizations whose roster names the person at
   * `identityPath` — a seat somebody may hold with no record of their own.
   * What their records say is theirs to answer (`Employed.getEmployments`).
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/PressLogic#PressLogic'))
  public static rosteredBy(identityPath: string): readonly Stuff[] {
    return logic().rosteredBy(identityPath);
  }

  /**
   * WHO could hold the authority `ref`, by identity path — found from its own
   * side (its office, its seat, its table, its committee), never by asking
   * everybody. ⚠ Candidates, not holders: it may name one too many, and
   * `holdsAuthority` still decides each.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/CompactLogic#CompactLogic'))
  public static couldHold(ref: PrincipalRef | null): Promise<readonly string[]> {
    return logic().couldHold(ref);
  }

  /**
   * A live organization by the phrase someone typed — a whole-word match on
   * its label first, then a loose label/path match. Viewer-blind: an
   * organization is an `Idea` standing nowhere, so no anchored seed finds
   * one, and a body of people is not something a viewer's fog hides.
   */
  public static findOrganization(asked: string): Stuff | null {
    return logic().findOrganization(asked);
  }

  /**
   * ⭐ An organization by what someone typed — a template path followed at
   * the act (load on use: the row need not be loaded yet), else a name
   * among the live organizations ({@link findOrganization}). The one
   * resolution `rosterOf` and the fiscal acts (`treasury appropriate`,
   * `reserve override`, `reserve retire`) share. `null` when nothing
   * answers.
   */
  public static resolveOrganization(asked: string): Promise<Stuff | null> {
    return logic().resolveOrganization(asked);
  }

  /**
   * ⭐ Which of `paths` (organizations) a player's words name — by what
   * each calls itself and its row key, through the one rule (naming
   * overhaul D-C5 rule 6). For a verb whose houses are already in hand
   * (your employers, the openings here): a player never types a path.
   */
  public static organizationNamed(text: string, paths: readonly string[]): NameAnswer<string> {
    return logic().organizationNamed(text, paths);
  }

  /**
   * ⭐ **The band a person works at in one Discipline, read as the world**
   * (privacy-holes D4, W5) — the one *working band* read behind a piecework
   * order's fulfilling hand and an employer's decision on an applicant. A
   * band that decides work, never one shown: a player who keeps their
   * competence private still fills an order at their own band and is still
   * hired on it. Callable only by the tariff, of its own order's hand, and
   * an organization, of a person it is deciding on (D95) — a thing and a
   * mixin, which cannot elevate themselves; the floor for a body with no
   * transcript.
   */
  @CallSecurity(SecurityPolicies.AnyOf(TariffsOwnHand, OrganizationDecidingOn))
  public static async workingBand(person: Stuff, discipline: string): Promise<CompetenceBandName> {
    return logic().workingBand(person, discipline);
  }

  /**
   * The Business operating at `locationPath` — standing it up **lazily** from
   * its authored template if it isn't live yet. Attribution keys on the
   * **fixture** (a terminal / vending unit), not the room, so two venues
   * sharing a room each resolve their own operator. The derived-standup path:
   * no manifest entry, no per-venue standup hook — the Business's own
   * `operatingLocations` data drives it. Async (the standup clones). Returns
   * null when no authored Business operates the path.
   */
  public static async ensureOperatorAt(
    locationPath: string,
  ): Promise<BusinessStuff | null> {
    return logic().ensureOperatorAt(locationPath);
  }


  /** The Business `subject` proprietors, or null. */
  public static businessOfProprietor(subject: Stuff): BusinessStuff | null {
    return logic().businessOfProprietor(subject);
  }

  /**
   * Run one roster-maintenance pass now: evaluate every Business's roster
   * against the game clock and update each assignee's shift state (lazy-
   * materializing records, settling wages on shift-end). Normally the boot-
   * installed recurring tick drives this; exposed for tests / manual fire.
   */
  public static tickRoster(): void {
    return logic().tickRoster();
  }

  /**
   * The one resolution seam for a Business's operating account — custody
   * is the business's **authored `banksAt`** (where a business banks is a
   * fact about the business, a term of its arrangement: the branch's Terms
   * price its fees, the fees route a royalty to that bank's corpo — never
   * a call-site default). Throws when the Business authors no `banksAt`
   * (an authoring error, loud). Idempotent (finds the existing account).
   */
  public static operatingAccountOf(business: BusinessStuff): Promise<string> {
    return logic().operatingAccountOf(business);
  }

  /**
   * Pay a per-settlement (piece-rate) employee for `units` attributed
   * settlements — `units × rate` from the Business account as a
   * `wage`/`piecework` posting. Verifies the participant relationship (a
   * live Employment at this business whose Position basis is
   * `per-settlement`); throws otherwise. The piece-rate venue calls this
   * at each attributed settlement (no shipped venue yet — the mine is the
   * named future consumer).
   */
  public static settlePiecework(
    business: BusinessStuff,
    employeeKey: string,
    units = 1,
  ): Promise<void> {
    return logic().settlePiecework(business, employeeKey, units);
  }

  /**
   * The share-of-flow remittance splits for a revenue moment at
   * `business` — one split per live Employment whose Position basis is
   * `share-of-flow` (`floor(share × amount)`, category `commission`),
   * capped below the flow. The revenue seam appends these to its Charge
   * before `BankingApi.settle`; empty for all shipped content.
   */
  public static flowSplitsFor(
    business: BusinessStuff,
    amountMinor: number,
  ): Promise<RemittanceSplit[]> {
    return logic().flowSplitsFor(business, amountMinor);
  }

  /**
   * Settle the wage for one completed shift (`rate × shift-hours`) from the
   * Business account to `employeeKey`, skipping a proprietor's unpaid cover.
   * Called by the roster tick on shift-end; exposed for tests / manual fire
   * (settles to the current game-clock instant).
   */
  /**
   * ⭐ The one way a house pays a wage (economic bootstrap D18): arrears
   * first; a working-capital draw at the house's bank where its ledger has
   * earned one; else the wage is refused, recorded as an arrear with the
   * worker as creditor by name, and the proprietor is told why. A landed
   * wage discharges the worker's Arrival Note.
   */
  public static payHouseWage(
    business: BusinessStuff,
    workerKey: string,
    amountMinor: number,
    category?: PnlCategory,
    memo?: string,
  ): Promise<WagePayment> {
    return logic().payHouseWage(business, workerKey, amountMinor, category, memo);
  }

  /**
   * ⭐ What a wage DID, said to the worker (money-sweep Q2): paid in coin into
   * their hands, landed in their account, or nothing settled (empty) — never
   * "settles" when it didn't.
   */
  public static wageLine(wage: { paidInCoinMinor?: number; settledMinor?: number }): string {
    return logic().wageLine(wage);
  }

  /**
   * ⭐ `house payroll` (money-sweep Q3): pay `worker` from the house's
   * account — someone on its roster, or anybody it still owes wages (arrears
   * outlive the job), only up to what it owes them, and only by whoever keeps
   * it (its staff or its proprietor). Throws `Refusal` (`not-keeper`,
   * `payroll-not-on-roster`, `payroll-over-owed`); a worker with no account
   * is paid in coin into their hands.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/cmd/banking/house/HousePayrollController'))
  public static payroll(business: BusinessStuff, worker: Stuff, amountMinor: number): Promise<WagePayment> {
    return logic().payroll(business, worker, amountMinor);
  }

  /**
   * ⭐ Vacate every seat `actor` holds (economic bootstrap D16) — the
   * absence exit: each record flips to `vacated` (terminal, never
   * resurrected by the roster) and the house account leaves the wallet.
   * Run by the estate touch when a member returns from past the short
   * clock. Returns the organizations vacated.
   */
  public static vacate(actor: Stuff): Promise<string[]> {
    return logic().vacate(actor);
  }

  /**
   * ⭐ Bring one house's ESTATE reads current (D16): vacate member holders
   * away past the short clock, and write the closed sign if every
   * principal who could run it is away and no NPC holds a position. The
   * roster tick runs it for every house; a customer's approach and the
   * chart run it for one. Returns whether the house is closed.
   */
  public static bringCurrent(business: BusinessStuff): Promise<boolean> {
    return logic().bringCurrent(business);
  }

  public static settleShiftWage(
    business: BusinessStuff,
    employeeKey: string,
    employment: Employment,
  ): Promise<void> {
    return logic().settleShiftWage(business, employeeKey, employment);
  }

  /**
   * ⭐ Take payment for a sale at a venue — the one settle-a-sale path both
   * `buy` and `order` run. Stands the venue's operator up, resolves its
   * authored account, settles a presented Charge (credential → cash),
   * appends the venue's share-of-flow splits plus any `extraSplits` the
   * caller carries (a consignment remainder), and remits the demo sales
   * tax on `taxable`. Returns the `(amount, corpo)` scene tail + the
   * receipt, or null when there is no operator / account / funds (served
   * on the house). The customer is the acting principal — `settle` derives
   * the payer, so a sale is always bought by whoever asks.
   */
  public static settleSale(
    venuePath: string | null,
    amountMinor: number,
    taxableMinor: number,
    reason: string,
    extraSplits?: RemittanceSplit[],
  ): Promise<{ tail: string; receipt: SettlementReceipt } | null> {
    return logic().settleSale(
      venuePath,
      amountMinor,
      taxableMinor,
      reason,
      extraSplits ?? [],
    );
  }

}

SecurityApi.decorateApiClass(EmploymentApi);
