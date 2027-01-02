// EmploymentLogic — the hot-reloadable logic singleton behind EmploymentApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import { DiagnosticApi } from '../../../api/diagnostics';
import { GrammarApi, type NameAnswer } from '../../../api/grammar';
import { NavigationApi } from '../../../api/navigation';
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { Stuff } from '../../../lib/stuff/Stuff';
import { CelestialApi } from '../../../api/celestial';
import { ZoneApi } from '../../../api/zone';
import type { CelestialProfile, Season } from '../../../lib/time/CelestialProfile';
import { StuffApi } from '../../../api/stuff';
import { MixinApi } from '../../../api/mixin';
import { Template } from '../../../lib/stuff/Template';
import { CompetenceBand, type CompetenceBandName } from '../../../lib/advancement/CompetenceBand';
import { Opening } from '../../../lib/employment/Opening';
import { Ad } from '../../../lib/employment/Ad';
import type { StoredDocument } from '../../../lib/document/StoredDocument';
import type { OpeningVia } from '../../../lib/employment/Opening';
import type { Question } from '../../../lib/employment/Question';
import type { HiringMode, SeatRef } from '../../../lib/employment/Position';
import type {
  AppointVerdict,
  RequirementRefusal,
  ReviewerWords,
  ThroughVerdict,
} from '../../../lib/employment/Organization';
import type { AnsweredQuestion } from '../../../lib/employment/Ad';
import type { AnyActRefusal } from '../../../lib/craft/ActPlan';
import { ExecutionContextApi } from '../../../api/execution-context';
import { CommandApi } from '../../../api/command';
import { DocumentApi } from '../../../api/document';
import { SocialApi } from '../../../api/social';
import { AVATAR_IDENTITY_PREFIX } from '../../../lib/character/Estate';
import type { WaitingOn } from '../../../lib/social/Notice';
import type { Position } from '../../../lib/employment/Position';
import { CategoryMeasure } from '../../../lib/employment/CategoryMeasure';
import { MqlApi } from '../../../api/mql';
// ⭐ The own-Api self-import (the `PressLogic` precedent). A free
// function in this module has no dispatched frame of its own, so it
// re-enters through the face to acquire one — which is what lets the
// gated methods below name a caller at all.
import { EmploymentApi } from '../../../api/employment';
import { TrackedApi, type TrackedDeclaration } from '../../../api/tracked';
import { CompactApi } from '../../../api/compact';
import { FloorApi } from '../../../api/floor';
import { GovernmentApi } from '../../../api/government';
import { PlayerApi } from '../../../api/player';
import { GroupApi } from '../../../api/group';
import { PersistableApi } from '../../../api/persistable';
import { AppApi } from '../../../api/app';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import { PerceptionApi } from '../../../api/perception';
import { BankingApi, Money } from '../../../api/banking';
import type {
  RemittanceSplit,
  PnlCategory as PnlCategoryArg,
  Charge,
  SettlementReceipt,
  WageSetAside,
} from '../../../api/banking';
import { WorldClockApi } from '../../../api/worldclock';
import { SUBSCRIPTION_SOURCES } from '@saxonberg/types';
import type { FrontEmployer, FrontGuild, FrontHiring, FrontPlayGig, FrontPlayList, RuntimeDiagnostic } from '@saxonberg/types';
import { SubscriptionApi } from '../../../api/subscription';
import { ContractApi } from '../../../api/contract';
import { MessageApi } from '../../../api/message';
import { Mml } from '../../../api/mml';
import { LocomotionApi } from '../../../api/locomotion';
import { Move } from '../../../lib/locomotion/Move';
import type { ClockHandle } from '../../../api/worldclock';
import { Quantity } from '../../../lib/quantity';
import { DefaultCalendar } from '../../../lib/time/DefaultCalendar';
import type { RosterAssignment } from '../../../lib/employment/Roster';
import type { Container } from '../../../lib/spatial/Container';
import type { Containable } from '../../../lib/spatial/Containable';
import { ContainmentApi } from '../../../api/containment';
import { Mixins } from '../../../lib/mixin';
import type { Business } from '../Business';
import type { Organization } from '../../../lib/employment/Organization';
import type { PrincipalRef } from '../../../lib/employment/Authority';
import type { Employed, ClockResult } from '../../../lib/employment/Employed';
import { ParLine } from '../../../lib/employment/ParLine';
import type Stock from '../../../lib/retail/Stock';
import {
  Employment,
  EXITED_STATUSES,
  type EmploymentStatus,
} from '../../../lib/employment/Employment';
import { Currency } from "../../../lib/banking/Currency";
import { UNCAPPED } from '../../../lib/credential/Credential';
import { AccessApi } from '../../../api/access';
import { Refusal } from '../../../lib/errors';

/** One game-hour in game-seconds — the roster tick cadence. */
const ONE_GAME_HOUR_S = 3_600;

/** Statuses the roster no longer governs (explicit exit — not resurrected). */
const TERMINAL: readonly EmploymentStatus[] = EXITED_STATUSES;

const EmploymentApiCallers = SecurityPolicies.FromModule(
  '/api/employment#EmploymentApi',
);
/** The F4 org face (Organization hosts) forwards here as the org. */
const OrgCallers = SecurityPolicies.AnyOf(
  EmploymentApiCallers,
  SecurityPolicies.AllOf(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromModule('/platform/idea/Business', { includeSubclasses: true }),
      SecurityPolicies.FromModule('/platform/idea/Organization', { includeSubclasses: true }),
    ),
    SecurityPolicies.SelfSubject(0),
  ),
);
/** Org-face methods whose ORG is the second argument. */
const OrgArg1Callers = SecurityPolicies.AnyOf(
  EmploymentApiCallers,
  SecurityPolicies.AllOf(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromModule('/platform/idea/Business', { includeSubclasses: true }),
      SecurityPolicies.FromModule('/platform/idea/Organization', { includeSubclasses: true }),
    ),
    SecurityPolicies.SelfSubject(1),
  ),
);
/**
 * ⭐ An organization asking about an application waiting under ITS OWN path
 * — the read `api/employment`'s band gate makes while that organization is
 * the caller (privacy-holes D95; finalize #18: through the keeper, never a
 * raw store read). Any other path is refused.
 */
const OrganizationAskingOfItself = SecurityPolicies.FromMixin(Mixins.Organization, {
  where: (caller, _target, _method, args) =>
    caller instanceof Stuff && MixinApi.isOrganization(caller) && caller.getOrganizationPath() === args[0],
});

/** The F4 actor face (Employed hosts) forwards here as the actor. */
const EmployedCallers = SecurityPolicies.AnyOf(
  EmploymentApiCallers,
  SecurityPolicies.AllOf(
    SecurityPolicies.FromMixin('EmployedMixin'),
    SecurityPolicies.SelfSubject(0),
  ),
);

/**
 * The roster-schedule install is also callable by the self-warming
 * `EmploymentEngine` singleton (the boot()-retirement shape). The
 * IMMEDIATE boot-time roster pass is the sequencer's
 * `EmploymentApi.tickRoster()` line (P2 — it must see every pack's
 * manifest entries stood).
 */
const EmploymentBootCallers = SecurityPolicies.AnyOf(
  EmploymentApiCallers,
  SecurityPolicies.FromTemplate('/platform/idea/EmploymentEngine'),
);

/** The tracked businesses, organizations and rosters — this logic's own reads. */
const EmploymentLogicOnly = SecurityPolicies.FromModule('/platform/idea/api/EmploymentLogic#EmploymentLogic');

/** A Business as a live Stuff — the enumerable seeded entity. */
type BusinessStuff = Stuff & Business;
/** Any organization as a live Stuff — a Business, a ministry, a publisher. */
type OrganizationStuff = Stuff & Organization;
/** An employable actor. */
type EmployedActor = Stuff & Employed;

/**
 * **The** authority resolver: does `principal` hold `ref`? One function
 * answering one question, dispatching on the tag and nothing else.
 *
 * There is deliberately **no** "which authority does this actor satisfy?"
 * helper — that shape turns a refusal into a downgrade.
 *
 * Fails **closed** throughout: an unauthored (`null`) authority refuses
 * everyone, and each delegate already fails closed with no registry. On
 * a cold box the Prime Minister passes `office` only (a vacant executive
 * seat's duties are the PM's); see {@link PrincipalRef} for why that
 * column decides what a cold box can do at all.
 */
async function holdsAuthorityImpl(
  principal: Stuff | null,
  ref: PrincipalRef | null,
  depth = 0,
): Promise<boolean> {
  if (principal === null || ref === null) return false;
  switch (ref.kind) {
    case 'entity': {
      const path = principal.getIdentityPath();
      return path !== null && path === ref.path;
    }
    case 'office':
      return CompactApi.holdsOffice(principal, ref.office);
    case 'seat':
      return GovernmentApi.holdsSeat(principal, ref.government, ref.seat);
    case 'committee':
      // Committee membership is a group read keyed on a playerId, so the
      // Avatar narrowing comes first — a non-Avatar fails closed without
      // touching the registry.
      return PlayerApi.isAvatarStuff(principal)
        ? CompactApi.isCommitteeMember(principal, ref.parcel)
        : false;
    case 'owners':
      return holdsOwnersAuthority(principal, ref.organization ?? '', depth);
    case 'body-seat':
      // ⭐ D150: the seat's holder; while it is vacant, its caretaker (the
      // charter's — the appointing authority until the first election).
      {
        const holder = await FloorApi.seatHolder(ref.body, ref.house);
        if (holder === null) return holdsAuthorityImpl(principal, ref.caretaker, depth + 1);
        return principal.getIdentityPath() === holder;
      }
  }
}

/**
 * ⭐ Who answers for a house under `ref`, by identity path, in the world or not:
 * whoever {@link holdsAuthorityImpl} says holds it, kind by kind. An office
 * or a seat nobody sits in is whoever carries its duties; a committee an
 * organization holds is whoever heads that organization. ⭐ A table nobody
 * controls appoints no one, but it still has owners to TELL: whoever holds the
 * largest share, every one of them when it is tied (owner, 2026-12-28). So this
 * says whom to tell, never who may act.
 */
async function whoAnswersFor(ref: PrincipalRef | null, depth = 0): Promise<string[]> {
  if (ref === null || depth > 4) return [];
  const headOf = async (path: string): Promise<string[]> => {
    const org = await organizationAt(path);
    return org !== null && MixinApi.isOrganization(org) ? whoAnswersFor(org.getAppointingAuthority(), depth + 1) : [];
  };
  switch (ref.kind) {
    case 'entity':
      return [ref.path];
    case 'office': {
      const held = await CompactApi.officeHolderOf(ref.office);
      if (held.kind === 'seated') return [`${AVATAR_IDENTITY_PREFIX}${held.holderPlayerId}`];
      return held.kind === 'vacant' && held.dutiesWith !== null
        ? whoAnswersFor({ kind: 'office', office: held.dutiesWith }, depth + 1)
        : [];
    }
    case 'seat': {
      const seats = await GovernmentApi.seatsOf(ref.government);
      return seats.flatMap((s) => (s.seat.key === ref.seat && s.holder !== null ? [s.holder] : []));
    }
    case 'committee': {
      const committee = await CompactApi.committeeOf(ref.parcel);
      if (committee === null) return [];
      return committee.kind === 'group' ? GroupApi.rollOf(committee.groupRef) : headOf(committee.templatePath);
    }
    case 'owners': {
      const org = await organizationAt(ref.organization ?? '');
      const owners = org !== null && MixinApi.isCapTable(org) ? org.largestHolders() : [];
      const told = await Promise.all(owners.map((o) => (o.kind === 'player' ? [o.path] : headOf(o.path))));
      return [...new Set(told.flat())];
    }
    case 'body-seat': {
      const holder = await FloorApi.seatHolder(ref.body, ref.house);
      return holder === null ? whoAnswersFor(ref.caretaker, depth + 1) : [holder];
    }
  }
}

/**
 * ⭐ WHO could hold `ref` — the identities to ask, for whoever must be told:
 * found from the authority's own side (its office, its seat, its table, its
 * committee), never by asking everybody. A name here is a candidate, and
 * {@link holdsAuthorityImpl} still decides each: this may name one too many
 * (a holder on the roster who has left), never one too few.
 */
async function authorityCandidates(ref: PrincipalRef | null, depth = 0): Promise<readonly string[]> {
  if (ref === null || depth > 4) return [];
  switch (ref.kind) {
    case 'entity':
      return [ref.path];
    case 'office':
      return CompactApi.officeExercisers(ref.office);
    case 'seat': {
      const seat = GovernmentApi.getGovernment(ref.government)?.seats.find((x) => x.key === ref.seat);
      if (!seat) return [];
      const authored = (await organizationAt(seat.department)) ?? null;
      const rostered = authored !== null && MixinApi.isOrganization(authored) ? authored.getRosterAssignments() : [];
      return [
        ...workersUnder(seatKey(seat.department, seat.positionKey)),
        ...rostered.filter((a) => a.positionKey === seat.positionKey).map((a) => a.assignee),
      ];
    }
    case 'committee':
      return (await CompactApi.committeeMembersOf(ref.parcel)).map((m) => m.getIdentityPath() ?? '');
    case 'owners': {
      const org = await organizationAt(ref.organization ?? '');
      const owner = org !== null && MixinApi.isCapTable(org) ? org.majorityHolder() : null;
      if (owner === null) return [];
      if (owner.kind === 'player') return [owner.path];
      const holder = await organizationAt(owner.path);
      return holder !== null && MixinApi.isOrganization(holder)
        ? authorityCandidates(holder.getAppointingAuthority(), depth + 1)
        : [];
    }
    case 'body-seat': {
      const holder = await FloorApi.seatHolder(ref.body, ref.house);
      return holder === null ? authorityCandidates(ref.caretaker, depth + 1) : [holder];
    }
  }
}

/**
 * ⭐ The `owners` authority (the institutions slate's cap
 * table): whoever holds a MAJORITY of the organization's table. A player
 * holder is an identity match; an organization holder's OWN authority is
 * asked in turn (the line's office appoints the Hesper's master). Fails
 * closed: an organization that is not standing or keeps no table, a table
 * with no majority, or a chain of organizations holding each other deeper
 * than a handful.
 */
async function holdsOwnersAuthority(
  principal: Stuff,
  organization: string,
  depth: number,
): Promise<boolean> {
  if (depth > 4 || organization === '') return false;
  const org = await organizationAt(organization);
  if (org === null || !MixinApi.isCapTable(org)) return false;
  const owner = org.majorityHolder();
  if (owner === null) return false;
  if (owner.kind === 'player') {
    const path = principal.getIdentityPath();
    return path !== null && path === owner.path;
  }
  const holder = await organizationAt(owner.path);
  if (holder === null || !MixinApi.isOrganization(holder)) return false;
  return holdsAuthorityImpl(principal, holder.getAppointingAuthority(), depth + 1);
}

/**
 * The organization at `path`: the live one with that identity (a minted
 * company stands with whatever minted it), else its row stood up. `null`
 * when neither stands.
 */
async function organizationAt(path: string): Promise<Stuff | null> {
  const live = StuffApi.findByIdentityPath<Stuff>(path).find((s) => !s.isDestroyed());
  if (live !== undefined) return live;
  return StuffApi.singleton<Stuff>(path).catch(() => null);
}

/* ─────────────────────────── hiring (W2) ─────────────────────────── */

/** An ad read at the act, with only the jobs whose seats name it back (D8). */
async function agreedJobs(adPath: string): Promise<{ ad: Ad; jobs: AdJob[] } | null> {
  const doc = await DocumentApi.read(adPath);
  if (doc === null || doc.getKind() !== 'ad') return null;
  const ad = new Ad(adPath, doc.getData());
  const jobs: AdJob[] = [];
  for (const job of ad.jobs()) {
    // ⭐ Followed on use (P7): each named organization loaded by its
    // path at the act, and a job kept only where its seat consents.
    const organization = await organizationAt(job.organization);
    if (organization === null || !MixinApi.isOrganization(organization)) continue;
    const position = organization.getPosition(job.position);
    if (!position || !position.ads.includes(adPath)) continue;
    jobs.push({ organizationPath: job.organization, organization, position });
  }
  return { ad, jobs };
}

/**
 * ⭐ Is the seat open to an application (G14)? A seat with a place
 * unfilled — and a membership seat with no `headcount`, which has no cap
 * (D3): a guild admits whoever it judges fit.
 */
function seatOpen(organization: OrganizationStuff, position: Position): boolean {
  if (position.membership && position.headcount === undefined) return true;
  return organization.openingsFor(position.key) > 0;
}

/** The identities under one of `EmploymentLogic.ROSTER`'s keys. */
function workersUnder(key: string): string[] {
  return [...TrackedApi.members(EmploymentLogic.ROSTER, key)] as string[];
}

/** What a person is called in a line someone else reads. */
function personName(body: Stuff): string {
  if (MixinApi.isNamed(body) && body.getName() !== '') return body.getName();
  return body.getPresentation();
}

/**
 * A seat holder's live body by its IDENTITY path (`holdersOf` keys people
 * by `getIdentityPath()` — every player body shares one template path, so a
 * template lookup throws on two and misses on one), or `null` when away.
 */
function holderBody(identityPath: string): Stuff | null {
  return StuffApi.findByIdentityPath<Stuff>(identityPath).find((b) => !b.isDestroyed()) ?? null;
}

/** Who is acting, as an identity path — `''` when nobody is (a roster, a boot). */
function actingIdentity(): string {
  const actor: unknown = ExecutionContextApi.getActor();
  return actor instanceof Stuff ? (actor.getIdentityPath() ?? '') : '';
}

/**
 * ⭐ The `negotiated` fact a hiring line carries (front-page D19, G6): `yes`
 * when the seat pays at a rate agreed when you're hired, and nothing
 * otherwise — so the clause rides only those seats' lines.
 */
function negotiatedFact(seat: Position | undefined): { negotiated?: string } {
  return seat?.basis() === 'negotiated' ? { negotiated: 'yes' } : {};
}

/**
 * The person's signed-in body, or `null` (D5: a line is said at once
 * only to a body that is there to read it).
 *
 * @nothing nobody with that identity is signed in.
 */
function liveBodyOf(identityPath: string): Stuff | null {
  return PlayerApi.connectedAvatarAt(identityPath);
}

/** *just now*, *4 minutes ago*, *2 hours ago*, *3 days ago* — on the game clock. */
function agoWords(at: number, now: number): string {
  const s = Math.max(0, Math.floor(now - at));
  if (s < 60) return 'just now';
  const unit = (n: number, word: string): string => `${String(n)} ${n === 1 ? word : `${word}s`} ago`;
  if (s < 3_600) return unit(Math.floor(s / 60), 'minute');
  if (s < 86_400) return unit(Math.floor(s / 3_600), 'hour');
  return unit(Math.floor(s / 86_400), 'day');
}

/**
 * *today*, *yesterday*, or the date — on the game calendar — of a moment
 * at or before `now` (the roster's *since*, hiring D7).
 */
function sinceWords(at: number, now: number): string {
  const calendar = DefaultCalendar.singleton();
  const day = (t: number): string => {
    const d = calendar.decompose(Quantity.of(t, 's'));
    return `${String(d.year)}-${String(d.month)}-${String(d.day)}`;
  };
  if (day(at) === day(now)) return 'today';
  if (day(at) === day(now - calendar.hoursPerDay * 3_600)) return 'yesterday';
  return calendar.formatDate(Quantity.of(at, 's'), '{month} {day}');
}

/** ⚠ An act with no acting person is a defect, not a refusal (P3). */
function requireApplicant(what: string): Stuff {
  const actor: unknown = ExecutionContextApi.getActor();
  if (!(actor instanceof Stuff)) throw new Error(`EmploymentApi.${what}: nobody is acting`);
  return actor;
}

/** An authority as the one string the waiting list is keyed by (D4). */
function authorityKeyOf(ref: PrincipalRef | null): string {
  if (ref === null) return '';
  switch (ref.kind) {
    case 'entity':
      return `entity:${ref.path}`;
    case 'office':
      return `office:${ref.office}`;
    case 'seat':
      return `seat:${ref.government}/${ref.seat}`;
    case 'committee':
      return `committee:${ref.parcel}`;
    case 'owners':
      return `owners:${ref.organization ?? ''}`;
    case 'body-seat':
      return `body-seat:${ref.body}/${ref.house}`;
  }
}

/* ───────────────── hires — kept under their organization (paths D7) ───────────────── */

/** The kind a hire is kept as: `<org>/hires/<n>`, numbered per organization. */
const HIRE_KIND = 'hire';

/** Where one ticked job stands. */
type HireState = 'waiting' | 'appointed' | 'declined' | 'withdrawn';

/** One seat of a hire — one ticked job, and where it stands (what a `hires` row was). */
interface HireSeat {
  position: string;
  /** Who appointed for the job at filing, and that as one string (the waiting list's key, D4). */
  authority: PrincipalRef | null;
  authorityKey: string;
  state: HireState;
  decidedAt: number | null;
  decidedBy: string | null;
  note: string | null;
  endedAt: number | null;
  /** This job's own questions, answered — beside the hire's shared `answers`. */
  supplement: AnsweredQuestion[];
}

/** A hire document's data (`hire.kind.yaml`). */
interface HireData {
  n: number;
  /** The ad it was filed through — absent for a direct appointment. */
  ad?: string;
  adTitle: string;
  applicant: string;
  applicantName: string;
  filedAt: number;
  answers: AnsweredQuestion[];
  seats: HireSeat[];
  /** The card's source: the authority key of every seat still waiting. */
  awaiting: string[];
  /** The card's other source: every seat this hire filled, as `<organization>#<position>`. */
  appointed: string[];
}

/** A hire as read: its path, the organization that keeps it, its data. */
interface KeptHire {
  path: string;
  organization: string;
  data: HireData;
}

/** One seat flattened with its hire — the unit every read and decision walks. */
interface HireRow {
  hire: KeptHire;
  seat: HireSeat;
}

/**
 * Run `step` holding every organization's turn in `organizations` (sorted, so
 * two acts never wait on each other). The writes to each organization's
 * hires, in turn (paths D7, #195): a filing's check and its write, a
 * decision's read and its write, share the organization's turn
 * ({@link DocumentApi.keptTurns}) — so two applications to one ad at one
 * moment cannot both pass the one-waiting check. ⚠ Never entered from inside
 * itself for the same organization (SerialQueue's rule): only the public acts
 * take it.
 */
function inHireTurns<T>(organizations: readonly string[], step: () => Promise<T>): Promise<T> {
  const [first, ...rest] = [...new Set(organizations)].sort();
  if (first === undefined) return step();
  return DocumentApi.keptTurns(HIRE_KIND).run(first, () => inHireTurns(rest, step));
}

/** The organization a hire is kept under — its path less `/hires/<n>`. */
function hireOrganizationOf(path: string): string {
  return path.replace(/\/hires\/\d+$/, '');
}

/** A stored hire, read. */
function keptHireOf(doc: StoredDocument): KeptHire {
  return { path: doc.getPath(), organization: hireOrganizationOf(doc.getPath()), data: doc.getData() as unknown as HireData };
}

/** Every seat of `hires`, flattened with its hire. */
function rowsOf(hires: readonly KeptHire[]): HireRow[] {
  return hires.flatMap((hire) => hire.data.seats.map((seat) => ({ hire, seat })));
}

/**
 * The hires filed under one of the card's keys — a person's (`applicant`),
 * or those that filled a seat (`appointed`, by {@link seatKey}) — oldest first.
 */
async function hiresFiledUnder(key: 'applicant' | 'appointed', value: string): Promise<KeptHire[]> {
  if (value === '') return [];
  return (await DocumentApi.findKept(HIRE_KIND, key, { eq: value }))
    .map(keptHireOf)
    .sort((a, b) => a.data.filedAt - b.data.filedAt || a.path.localeCompare(b.path));
}

/** One hire by its path, read as its keeper — null when there is none. */
async function hireAt(path: string): Promise<KeptHire | null> {
  const doc = await DocumentApi.readKept(HIRE_KIND, path);
  return doc === null ? null : keptHireOf(doc);
}

/** One seat of one organization, as the roster keeps it and the hire's card names it. */
function seatKey(organizationPath: string, positionKey: string): string {
  return `${organizationPath}#${positionKey}`;
}

/**
 * The card's sources, from the seats of a hire at `organizationPath`: the
 * authority key of each seat still waiting (`''` for one nobody appoints to,
 * so its organization's reader still finds it), and each seat that was filled.
 */
function cardOf(organizationPath: string, seats: readonly HireSeat[]): Pick<HireData, 'awaiting' | 'appointed'> {
  return {
    awaiting: [...new Set(seats.filter((s) => s.state === 'waiting').map((s) => s.authorityKey))],
    appointed: [...new Set(seats.filter((s) => s.state === 'appointed').map((s) => seatKey(organizationPath, s.position)))],
  };
}

/** File `hire` again at its number (inside its organization's turn). */
async function saveHire(hire: KeptHire): Promise<void> {
  Object.assign(hire.data, cardOf(hire.organization, hire.data.seats));
  await DocumentApi.fileKept(HIRE_KIND, hire.organization, hire.data as unknown as Record<string, unknown>, {
    n: hire.data.n,
  });
  waitingMoved();
}

/** Whoever has their list open reads what waits on them again; what each may see is asked there. */
function waitingMoved(): void {
  SubscriptionApi.poke(SUBSCRIPTION_SOURCES.notifications, null);
}

/**
 * File a new hire under `organizationPath` (inside its turn): the next
 * number there, from the one sequencer, with its readers set in the same
 * filing (before it is written) — private to the
 * applicant and the organization's appointing authority (D7: a kept
 * record's readers are its keeper's). Answers the number.
 */
async function fileHire(organizationPath: string, data: Omit<HireData, 'n' | 'awaiting' | 'appointed'>): Promise<number> {
  const filed = await DocumentApi.fileKept(
    HIRE_KIND,
    organizationPath,
    { ...data, ...cardOf(organizationPath, data.seats) } as unknown as Record<string, unknown>,
    { n: 'next', readers: { mode: 'private', allow: data.applicant } },
  );
  waitingMoved();
  return filed.n ?? 0;
}

/**
 * ⭐ Where a seat stands, in the applicant's words: *waiting*,
 * *appointed*, *withdrawn*, or *declined* — with the employer's note in
 * quotes when one was written.
 */
function stateWords(seat: HireSeat): string {
  if (seat.state === 'declined' && seat.note) return `declined — "${seat.note}"`;
  return seat.state;
}

/** The guild's own ad, by title — the first of its membership seat's ads that lists the seat back. */
async function guildAdTitle(guild: OrganizationStuff): Promise<string | null> {
  const seat = guild.membershipSeat();
  if (!seat) return null;
  for (const path of seat.ads) {
    const read = await agreedJobs(path).catch(() => null);
    if (read?.jobs.some((j) => j.organizationPath === guild.getOrganizationPath() && j.position.key === seat.key)) {
      return read.ad.title;
    }
  }
  return null;
}

/**
 * ⭐ How a seat that is not hired on the spot is applied for (W2): the
 * titles of the ads that list it back (reviewed), or the guild it hires
 * from (members). `null` for on the spot.
 */
async function viaOf(
  organization: OrganizationStuff,
  position: Position,
  mode: HiringMode | null,
): Promise<OpeningVia | null> {
  if (mode === 'members' && position.requires?.member) {
    const guild = await organizationAt(position.requires.member);
    const name =
      guild !== null && MixinApi.isOrganization(guild)
        ? guild.label()
        : position.requires.member;
    return { kind: 'guild', guild: name };
  }
  if (mode !== 'reviewed') return null;
  const titles: string[] = [];
  for (const path of position.ads) {
    const read = await agreedJobs(path).catch(() => null);
    if (read?.jobs.some((j) => j.organizationPath === organization.getOrganizationPath() && j.position.key === position.key)) {
      titles.push(read.ad.title);
    }
  }
  return { kind: 'ads', ads: titles };
}

/**
 * The refusal a seat's `requires` turns a person away with: membership of a
 * guild in the transcript's words (`hiring-not-member`), gigs or a band with
 * what the seat asks and what the person has (`hiring-requires`).
 */
function requirementRefusalOf(
  r: RequirementRefusal,
  who: string,
  position: string,
  organization: string,
): AnyActRefusal {
  switch (r.kind) {
    case 'member':
      return { ok: false, reason: 'hiring-not-member', facts: { who, position, organization, guild: r.guild } };
    case 'gigs':
      return {
        ok: false,
        reason: 'hiring-requires',
        facts: {
          who,
          position,
          organization,
          asks: `asks for ${GrammarApi.inWords(r.wanted)} completed ${r.wanted === 1 ? 'gig' : 'gigs'}`,
          held: `you have ${GrammarApi.inWords(r.held)}`,
        },
      };
    case 'band':
      return {
        ok: false,
        reason: 'hiring-requires',
        facts: {
          who,
          position,
          organization,
          asks: `asks for a ${r.wanted} hand at ${r.discipline}`,
          held: `you are a ${r.held} hand`,
        },
      };
  }
}

/** One agreed job of an ad, as a reader sees it. */
function listingJob(job: AdJob): AdListingJob {
  return {
    organizationPath: job.organizationPath,
    organizationLabel: job.organization.label(),
    position: job.position,
    reviewer: job.organization.reviewerWords(),
  };
}

/** *"A"*, *"A" or "B"*, *"A", "B" or "C"*. */
function orList(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]!}`;
}

/** A job's noun — what the seat is called. */
function nounOf(position: Position): string {
  return position.noun ?? position.key;
}

/**
 * ⭐ Several jobs in words, grouped by employer: *hand and porter at the
 * testbed chandlery*, *runner at the chandlery and hand at the tannery*.
 * With `at: false` a single employer's jobs are the nouns alone.
 */
function jobsInWords(jobs: readonly { noun: string; organizationLabel: string }[], at = true): string {
  const byOrg = new Map<string, string[]>();
  for (const j of jobs) byOrg.set(j.organizationLabel, [...(byOrg.get(j.organizationLabel) ?? []), j.noun]);
  if (!at && byOrg.size === 1) return GrammarApi.joinList([...byOrg.values()][0]!);
  return GrammarApi.joinList([...byOrg].map(([label, nouns]) => `${GrammarApi.joinList(nouns)} at ${label}`));
}

/**
 * Proprietor authority — the organization's appointing authority, with
 * the Prime Minister's seat as the **executive override** (content-packs
 * wave 3, D2d: "the PM may do all of it anywhere" — the accountable
 * person, checked as an OFFICE).
 *
 * ⚠ The override rides *on top of* an authority and is never one in its
 * own right — which is why there is no `author` `PrincipalRef` kind. For
 * an `entity` authority this is byte-identical to the shipped
 * `proprietorPath` check. ⚠ And it does not reach an organization headed by
 * an elected seat (a house of the legislature, floor W6).
 */
async function isProprietorOfImpl(
  subject: Stuff,
  organization: OrganizationStuff,
): Promise<boolean> {
  const authority = organization.getAppointingAuthority();
  if (await holdsAuthorityImpl(subject, authority)) {
    return true;
  }
  // ⭐ An organization an ELECTED seat heads is its house's, not the
  // executive's (floor D25, P23): the Prime Minister appoints no Speaker,
  // so the override does not reach the Capital House's namespace — its pen
  // follows the seat and nothing else. So too a LEGISLATIVE seat (the
  // Sergeant at Arms, seated by the Speakers — standing plan R-G1): the
  // Prime Minister holds it only while there are no Speakers, by the
  // vacancy walk above, never by this override.
  if (authority?.kind === 'office') {
    const office = await CompactApi.office(authority.office);
    if (office?.isElected() === true || office?.getBranch() === 'legislative') return false;
  }
  // ⭐ D150: an organization a body's own seat heads is that body's, as one
  // an elected office heads is its house's — while vacant its caretaker
  // acts (the charter), never the executive's override.
  if (authority?.kind === 'body-seat') return false;
  return standsInForAny(subject);
}

/**
 * The executive's override, asked in one place: may this person stand in for
 * an organization's own authority? Which organizations it reaches is
 * {@link isProprietorOfImpl}'s to say; {@link businessesConcerning} only asks
 * whether every house is worth asking about.
 */
async function standsInForAny(subject: Stuff): Promise<boolean> {
  return CompactApi.holdsOffice(subject, 'prime-minister');
}

/**
 * ⭐ **The one holder-resolution path**: every position at `organization`
 * mapped to the actors holding it, read off that organization's roster.
 *
 * Two sources, unioned: live non-terminal `Employment` records (runtime
 * hires) and the authored roster (what makes a never-ticked, lazily
 * stood-up organization's holder provable). **An explicit exit suppresses
 * the roster entry** — an exit is never resurrected, the same rule
 * `holdsSeat` implements.
 *
 * Everything that asks *who holds what here* reads this — `holdersOf` and
 * the publishing entitlement both — deliberately, so there is exactly one
 * exit-handling path rather than a second one drifting away from it.
 *
 * Holders are enumerated viewer-blind: the question is about the chart,
 * not about who can see whom.
 *
 * ⚠⚠ **A seat that names its roll is not here** (paths W3c — one list): its
 * holders are the group's members, an async read — `EmploymentApi.rollOf`
 * per seat, `Organization.seatsOf` per person. No record is written for
 * one, and a key that names one is never counted from the records.
 */
function holdersByPositionImpl(
  organization: OrganizationStuff,
): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const organizationPath = organization.getOrganizationPath();
  if (!organizationPath) return out;
  const rolls = new Set(organization.getPositions().filter((p) => p.roll !== undefined).map((p) => p.key));
  const add = (positionKey: string, who: string): void => {
    if (rolls.has(positionKey)) return;
    const bucket = out.get(positionKey);
    if (bucket) bucket.add(who);
    else out.set(positionKey, new Set([who]));
  };

  const exited = new Set<string>();
  for (const holder of employeesOfImpl(organizationPath)) {
    const who = holder.getIdentityPath() ?? '';
    if (!who) continue;
    const record = holder.getEmployment(organizationPath);
    if (!record) continue;
    if (TERMINAL.includes(record.status)) exited.add(who);
    else add(record.positionKey, who);
  }

  for (const assignment of organization.getRosterAssignments()) {
    if (!assignment.assignee || exited.has(assignment.assignee)) continue;
    add(assignment.positionKey, assignment.assignee);
  }
  return out;
}

/**
 * ⭐ The seats `actor` holds at `organization` (`Organization.seatsOf`): their
 * active record's position and every roster assignment naming them — and,
 * read off the group alone, each seat that names its roll when they are on
 * it (paths W3c: one list; no record is kept for such a seat).
 */
async function seatsOfImpl(organization: OrganizationStuff, actor: Stuff & Employed): Promise<readonly Position[]> {
  const here = organization.getOrganizationPath();
  const who = actor.getIdentityPath() ?? '';
  const keys = new Set<string>();
  const record = actor.getEmployment(here);
  if (record && !TERMINAL.includes(record.status)) {
    keys.add(record.positionKey);
    for (const a of organization.getRosterAssignments()) {
      if (a.assignee === who) keys.add(a.positionKey);
    }
  }
  const out: Position[] = [];
  for (const position of organization.getPositions()) {
    if (position.roll === undefined) {
      if (keys.has(position.key)) out.push(position);
    } else if (who !== '' && keepsRoll(organization, position.roll) && (await GroupApi.isMember(who, position.roll))) {
      out.push(position);
    }
  }
  return out;
}

/**
 * Every actor holding `positionKey` at `organization` — the uniform
 * *who-holds-P-in-O?* read, identical for a ministry, a shop and a
 * publisher. Durable templatePaths, in no guaranteed order.
 */
function holdersOfImpl(
  organization: OrganizationStuff,
  positionKey: string,
): string[] {
  return [...(holdersByPositionImpl(organization).get(positionKey) ?? [])];
}

/**
 * ⭐ May `principal` publish as `publisher`? Exactly *does the principal
 * hold a non-exited position at this organization whose key is in
 * `publishingPositions`* — with an **empty list meaning any position**.
 *
 * ⚠ **It never consults the appointing authority.** Appointment and
 * exercise are different powers: whoever may fill the press office's
 * positions has, by that alone, no power to publish through it. A
 * committee member holding no publishing position is **refused** — the
 * explicit negative this function exists to make true, and the one a
 * reviewer is most likely to "fix" by re-adding an `||`.
 *
 * Fails closed: an organization that does not publish, one with no
 * resolvable path, and a principal with no durable identity are all no.
 */
function mayPublishAsImpl(
  principal: Stuff | null,
  publisher: OrganizationStuff,
): boolean {
  if (principal === null) return false;
  if (!MixinApi.isPublisher(publisher)) return false;
  // ⭐ Fail closed on an empty feed (blood build D14). Every Business now
  // composes PublisherMixin, but a house that authors no `feedPath` keeps
  // no masthead and publishes nothing — so composing it on the forty
  // shipped businesses that author none changes nothing.
  if (publisher.getFeedPath().length === 0) return false;
  const who = principal.getIdentityPath();
  if (who === null || who.length === 0) return false;
  const allowed = publisher.getPublishingPositions();
  for (const [positionKey, holders] of holdersByPositionImpl(publisher)) {
    if (allowed.length > 0 && !allowed.includes(positionKey)) continue;
    if (holders.has(who)) return true;
  }
  return false;
}

/**
 * Does `principal` hold any non-exited position at `organization`? The
 * positionless twin of `mayPublishAsImpl`, over the same single
 * holder-resolution scan. Fails closed on a principal with no durable
 * identity.
 */
function holdsPositionImpl(
  principal: Stuff | null,
  organization: OrganizationStuff,
): boolean {
  if (principal === null) return false;
  const who = principal.getIdentityPath() ?? principal.getTemplatePath();
  if (!who) return false;
  for (const holders of holdersByPositionImpl(organization).values()) {
    if (holders.has(who)) return true;
  }
  return false;
}

/**
 * The organization chain above `organization`, nearest parent first — a
 * department inside a ministry, a desk inside a paper.
 *
 * ⚠ **A parent cycle is refused, not looped on** (a self-parenting
 * organization included): the walk throws rather than returning a
 * truncated chain, because a chart that eats its own tail is an authoring
 * error and a quiet partial answer hides it. A parent path that resolves
 * to nothing — or to something that is not an organization — simply ends
 * the chain: that is a gap, not a contradiction.
 */
async function organizationChainOfImpl(
  organization: OrganizationStuff,
): Promise<OrganizationStuff[]> {
  const out: OrganizationStuff[] = [];
  const seen = new Set<string>([organization.getOrganizationPath()]);
  let current: OrganizationStuff = organization;
  for (;;) {
    const parentPath = current.getParentOrganizationPath();
    if (!parentPath) return out;
    if (seen.has(parentPath)) {
      throw new Error(
        `EmploymentLogic.organizationChainOf: parent cycle at ` +
          `'${parentPath}'`,
      );
    }
    seen.add(parentPath);
    // ⭐ A relation resolved at the act (the scan sweep): the parent
    // organization stands up when somebody asks — it is not booted.
    const parent =
      await StuffApi.singleton(parentPath).catch(() => null);
    if (!parent || !MixinApi.isOrganization(parent)) return out;
    out.push(parent);
    current = parent;
  }
}

/**
 * ⭐ An organization's ADDRESS — its path, or its folder's when its row is
 * the folder's `organization` row (a firm's `/corpo/<firm>/organization`
 * is addressed `/corpo/<firm>`; paths W6b, D24). The word a person types
 * for an organization is a trailing part of its address.
 */
function organizationAddress(path: string): string {
  return path.endsWith('/organization') && path.length > '/organization'.length
    ? path.slice(0, -'/organization'.length)
    : path;
}

/**
 * ⭐ The word an organization is named by beside `among` (paths W6b, D24):
 * the shortest trailing part of its address that names it alone among
 * theirs (`GrammarApi.shortestSuffix`) — `goodkin` for
 * `/corpo/goodkin/organization`, `press` for the Compact's press office.
 * A list passes the organizations it lists, which hold every one `at` can
 * then choose among; {@link organizationPathAmong} takes it back.
 */
function organizationWordImpl(path: string, among: readonly string[] = []): string {
  return GrammarApi.shortestSuffix(organizationAddress(path), [path, ...among].map(organizationAddress));
}

/**
 * One of `paths` named by a trailing part of its path OR of its address
 * (`goodkin`, `goodkin/organization`, the whole path) — `GrammarApi
 * .pathAmong` both ways, the path first (paths W6b, D24).
 */
function organizationPathAmong(typed: string, paths: readonly string[]): NameAnswer<string> {
  const byPath = GrammarApi.pathAmong(typed, paths);
  if (byPath.kind !== 'none') return byPath;
  const addresses = paths.map(organizationAddress);
  const named = GrammarApi.pathAmong(typed, addresses);
  if (named.kind === 'none') return { kind: 'none', offered: [...paths] };
  const back = (address: string): string => paths[addresses.indexOf(address)]!;
  if (named.kind === 'one') return { kind: 'one', one: back(named.one) };
  const tie = named.tie.map(back);
  return { kind: 'tie', tie, titles: tie };
}

/** The words an organization answers to: what it calls itself, and its row key. */
function namesOf(org: OrganizationStuff): string[] {
  const key = organizationAddress(org.getIdentityPath() ?? '').split('/').pop() ?? '';
  return [org.label(), key, key.replace(/-/g, ' ')].filter((k) => k !== '').map((k) => k.toLowerCase());
}

/** The key a typed word finds a name under: its first letters, three at most. */
function wordKey(word: string): string {
  return `w:${word.toLowerCase().slice(0, 3)}`;
}

/** The key a trailing part of a path finds it under: its last segment. */
function partKey(path: string): string {
  return `p:${path.toLowerCase().split('/').filter((s) => s.trim() !== '').pop()?.trim() ?? ''}`;
}

/**
 * Every key a player's words could name `org` by: the first one, two and
 * three letters of each word it answers to and of their plurals (the
 * naming rule takes a plural, and a word half typed), and the last segment
 * of its path and of its address.
 */
function nameKeysOf(org: OrganizationStuff): string[] {
  const keys = new Set<string>();
  for (const word of namesOf(org).flatMap((n) => n.split(/\s+/))) {
    for (const form of [word, GrammarApi.pluralWord(word), word.replace(/fe?$/, 'ves')]) {
      for (let n = 1; n <= 3; n++) keys.add(wordKey(form.slice(0, n)));
    }
  }
  const path = org.getIdentityPath() ?? '';
  if (path !== '') {
    keys.add(partKey(path));
    keys.add(partKey(organizationAddress(path)));
  }
  return [...keys];
}

/**
 * A live organization by label or path — the *whose record?* read behind
 * `chronicle` and `competence`, and the one place that enumerates the
 * organization population.
 *
 * ⚠ Viewer-blind on purpose: an organization is an `Idea`, not a thing
 * standing in a room, so an anchored seed would find none of them — and a
 * body of people is not something a viewer's fog hides.
 *
 * ⭐ Only the organizations a word could name are read ({@link nameKeysOf}):
 * the last word typed is always a word of the name (an article or an ordinal
 * leads), so its first letters are the key.
 */
function findOrganizationImpl(asked: string): Stuff | null {
  // ⭐ By the one rule (naming overhaul D-C5 rule 6): a body of people is
  // named by what it calls itself and its row key; a tie keeps the first
  // by identity path (the stable order), never a substring.
  if (asked.trim() === '') return null;
  const byPart = asked.includes('/') && !asked.trim().startsWith('/');
  const key = byPart ? partKey(asked) : wordKey(asked.trim().replace(/["']/g, '').split(/\s+/).pop() ?? '');
  const candidates = [...TrackedApi.members(EmploymentLogic.ORGANIZATIONS, key)]
    .filter((s): s is OrganizationStuff => MixinApi.isOrganization(s))
    .sort((a, b) => (a.getIdentityPath() ?? '').localeCompare(b.getIdentityPath() ?? ''));
  // ⭐ A trailing part of a path (`goodkin/organization`, `executive/organization/press`)
  // names by the path rule, both ways (D24); a single word is a key or a name.
  if (byPart) {
    const paths = candidates.map((org) => org.getIdentityPath() ?? '').filter((p) => p !== '');
    const named = organizationPathAmong(asked.trim(), paths);
    const path = named.kind === 'one' ? named.one : named.kind === 'tie' ? named.tie[0]! : null;
    return path === null ? null : (candidates.find((org) => org.getIdentityPath() === path) ?? null);
  }
  const answer = GrammarApi.nameAmong(
    asked,
    candidates.map((org) => {
      return { value: org, keywords: namesOf(org), title: org.label() };
    }),
  );
  return answer.kind === 'one' ? answer.one : answer.kind === 'tie' ? answer.tie[0]! : null;
}

/**
 * ⭐ **Who works at `organizationPath`** — the roster's read, resolved to live
 * actors. The set holds durable identity paths, so resolution is one
 * O(1) trie hit each and an actor who is not loaded simply drops out. Population is **exactly** what the former registry walk
 * produced: live, registered, `Employed`.
 *
 * Deliberately not exported and deliberately not on the mixin: the
 * question *who works here* has one owner, and the free functions below
 * are inside it.
 */
function employeesOfImpl(organizationPath: string): EmployedActor[] {
  if (!organizationPath) return [];
  const out: EmployedActor[] = [];
  for (const key of workersUnder(organizationPath)) {
    const actor = StuffApi.findByTemplatePath(key);
    if (actor && MixinApi.isEmployed(actor)) out.push(actor as EmployedActor);
  }
  return out;
}

/** The standing organizations whose roster names the person at `identityPath`, oldest first. */
function rosteringOf(identityPath: string): Stuff[] {
  return identityPath === '' ? [] : [...TrackedApi.members(EmploymentLogic.ORGANIZATIONS, `hand:${identityPath}`)];
}

/** The businesses under one of `EmploymentLogic.BUSINESSES`' keys, oldest first. */
function businessesUnder(key: string): BusinessStuff[] {
  return [...TrackedApi.members(EmploymentLogic.BUSINESSES, key)].filter((s): s is BusinessStuff => MixinApi.isBusiness(s));
}

/** The first business under a key. ⭐ A miss is an answer, never a rescan. */
function businessUnder(what: 'loc' | 'prop', path: string): BusinessStuff | null {
  return path ? (businessesUnder(`${what}:${path}`)[0] ?? null) : null;
}

/**
 * ⭐ The businesses `actor` could buy for: where they hold a record, where
 * the roster names them, whose own they are, and those an office, a seat or
 * a committee heads (asked one by one: an authority is not a key a person
 * carries). The Prime Minister may stand in for any of them, so all are theirs
 * to be asked about.
 */
async function businessesConcerning(actor: Stuff, who: string): Promise<BusinessStuff[]> {
  if (await standsInForAny(actor)) return businessesUnder('');
  const own: BusinessStuff[] = [];
  if (MixinApi.isEmployed(actor)) {
    for (const record of actor.getEmployments()) {
      const house = holderBody(record.organizationPath);
      if (house && MixinApi.isBusiness(house)) own.push(house as BusinessStuff);
    }
  }
  return [...new Set([...own, ...rosteringOf(who).filter((o): o is BusinessStuff => MixinApi.isBusiness(o)), ...businessesUnder(`prop:${who}`), ...businessesUnder('headed')])];
}

/**
 * Stand up the houses attached to `path` in the location graph's record —
 * derived from each house's own `operatingLocations`, so nothing is
 * written twice and nothing searched (the scan sweep). Awaited: a caller
 * here is about to read the house.
 */
async function housesAttachedTo(path: string): Promise<void> {
  if (!path) return;
  for (const p of await NavigationApi.attachedTo(path, 'house')) {
    try {
      await StuffApi.singleton(p);
    } catch (err) {
      console.warn(`EmploymentLogic: house '${p}', attached to '${path}', did not stand up:`, err);
    }
  }
}

/**
 * ⭐ **An organization reads and writes only the rolls kept under its own path** —
 * the guild at `/guild/moderators` its `/guild/moderators/members`. A
 * seat's `roll:` is a path typed on a row; the group anywhere else has its
 * own holder, who was not asked. Compared as a normalized path.
 */
function keepsRoll(organization: OrganizationStuff, roll: string): boolean {
  const own = organization.getOrganizationPath().replace(/\/+$/, '');
  if (own === '' || roll.split('/').some((s) => s === '.' || s === '..')) return false;
  return roll.replace(/\/{2,}/g, '/').startsWith(`${own}/`);
}

/** Tell the row's author that its seat names a group it does not keep. */
function reportForeignRoll(organization: OrganizationStuff, positionKey: string, roll: string): void {
  void DiagnosticApi.record({
    path: organization.getOrganizationPath(),
    severity: 'error',
    channel: 'employment',
    message: `the seat '${positionKey}' names the roll '${roll}', which is not under this organization's own path; nobody was admitted`,
  }).catch((err: unknown) => console.warn('EmploymentLogic: recording a foreign roll failed:', err));
}

/**
 * Hire `actor` into `business`'s `positionKey`. Returns the record and the
 * lines the seat's issuers asked to tell the holder (told by `appoint`,
 * after the admission notice), or null.
 */
async function hireImpl(
  organization: OrganizationStuff,
  actor: Stuff,
  positionKey: string,
): Promise<{ record: Employment | null; issued: Mml[] } | null> {
  if (!MixinApi.isEmployed(actor)) return null;
  // ⭐⭐ One list (paths W3c, owner ruling 1+2): a seat that names its roll
  // keeps NO record of its own — admission puts the person on the group,
  // and the group is who holds the seat everywhere it is read. A group's
  // members are players (requirements § Who carries it), so nobody else
  // is admitted to one.
  const roll = organization.getPosition(positionKey)?.roll;
  if (roll !== undefined) {
    if (!keepsRoll(organization, roll)) {
      reportForeignRoll(organization, positionKey, roll);
      return null;
    }
    const member = actor.getIdentityPath() ?? '';
    if (!PlayerApi.isAvatarIdentityPath(member)) return null;
    await GroupApi.ensureMember(roll, member, 'member');
    return { record: null, issued: await issueOnJoiningImpl(organization, actor, positionKey) };
  }
  const record = organization.hire(
    actor as EmployedActor,
    positionKey,
    WorldClockApi.getNow().rawValue(),
  );
  if (!record) return null;
  await issueHouseCardImpl(organization, actor, positionKey);
  const issued = await issueOnJoiningImpl(organization, actor, positionKey);
  await startWorkForHiredNpcImpl(organization, actor, positionKey);
  // ⭐ A seat with a moderation grant lights the line menu's Moderate
  // item now, not at the next sign-in (moderation-go-live W9).
  if (MixinApi.isCitizen(actor)) await actor.refreshModerates();
  return { record, issued };
}

/**
 * ⭐ **Ask the seat's issuers to hand the new holder what they issue**
 * (alpha-places W11) — each path in the seat's `issuedBy`, stood up on
 * use and asked through the `SeatIssuerMixin` protocol. Once per hire;
 * never on the roster tick (`ensureRostered`), which re-asserts a standing
 * state rather than marking a joining.
 *
 * ⚠ The hire is ALREADY recorded when this runs, and an issue is a
 * hand-over that comes with the seat, not a condition of holding it — so
 * an issuer that is missing, is not an issuer, or throws is a content
 * error told to whoever holds title over the seat's organization, and the
 * remaining issuers are still asked. Unwinding a recorded hire because a
 * ticket could not be printed would be the worse failure.
 *
 * Answers the lines the issuers asked to tell the holder, in `issuedBy`
 * order (G-W11a: *A TPA ticket to Saxonberg comes with your membership.*).
 */
async function issueOnJoiningImpl(
  organization: OrganizationStuff,
  actor: Stuff,
  positionKey: string,
): Promise<Mml[]> {
  const lines: Mml[] = [];
  const position = organization.getPosition(positionKey);
  if (!position || position.issuedBy.length === 0) return lines;
  const orgPath = organization.getOrganizationPath();
  // Told to whoever holds title over the organization — a content error on its path.
  const problem = (message: string): RuntimeDiagnostic => ({
    path: orgPath,
    channel: 'content-error',
    severity: 'error',
    message: `seat '${positionKey}' issuedBy: ${message}`,
  });
  const unrecorded = (err: unknown): void => console.warn('EmploymentLogic: issuedBy diagnostic not recorded:', err);
  for (const path of position.issuedBy) {
    let issuer: Stuff;
    try {
      issuer = await StuffApi.singleton<Stuff>(path);
    } catch (err) {
      void DiagnosticApi.record(
        problem(`'${path}' did not stand up, so it issued nothing: ${err instanceof Error ? err.message : String(err)}`),
      ).catch(unrecorded);
      continue;
    }
    if (!MixinApi.isSeatIssuer(issuer)) {
      void DiagnosticApi.record(
        problem(`'${path}' is not a seat issuer (it composes no SeatIssuerMixin), so it issued nothing`),
      ).catch(unrecorded);
      continue;
    }
    try {
      const line = await issuer.issueOnJoining(actor, organization, positionKey);
      if (line !== null) lines.push(line);
    } catch (err) {
      void DiagnosticApi.record(
        problem(`'${path}' failed to issue on a hire: ${err instanceof Error ? err.message : String(err)}`),
      ).catch(unrecorded);
    }
  }
  return lines;
}

/**
 * ⭐⭐⭐ **A hand taken on at a house that starts its hires** — the exact
 * sibling of {@link issueHouseCardImpl} below, and for the same reason:
 * *do for an NPC what a player does for themselves.*
 *
 * ⚠⚠ Gated on the HOUSE's own `startsShiftOnHire` (default `false`; a `Company`'s is `true`), and
 * the long version of why is on that field. The short version: an NPC an
 * employer takes on ad hoc is a **third population** the shipped model
 * has no driver for — the tick governs authored `rosterSlots`, `clock
 * on` governs a seat somebody applied for, and this hand reaches
 * neither, so it held a job and never worked a shift. Closing that
 * globally broke a shipped contract twice over (see the field), so the
 * house declares it: a bore crew starts at the beam, a press office's
 * appointee does not.
 *
 * ⭐ A **player** is never started here however the house is authored.
 * Clocking on is their act.
 *
 * ⚠ Every early return SAYS SO. The version of this logic that lived in
 * a trade pack failed silently for three drive runs — the hands stayed
 * where they were, the work never happened, and nothing pointed at it.
 */
async function startWorkForHiredNpcImpl(
  organization: OrganizationStuff,
  actor: Stuff,
  positionKey: string,
): Promise<void> {
  if (!organization.getStartsShiftOnHire()) return;
  if (PlayerApi.isAvatarStuff(actor)) return;
  if (!MixinApi.isEmployed(actor)) return;
  const path = organization.getOrganizationPath();

  const now = WorldClockApi.getNow().rawValue();
  organization.ensureRostered(actor as EmployedActor, positionKey, now);
  organization.beginShift(actor as EmployedActor, now);

  // ⚠ `operatingLocations` is the BUSINESS's; a chart with no premises
  // has nowhere to send anybody, and the shift simply accrues where the
  // hand stands.
  const target = MixinApi.isBusiness(organization)
    ? (organization.getOperatingLocations()[0] ?? '')
    : '';
  if (target === '') return;
  if (!MixinApi.isMobile(actor) || !MixinApi.isContainable(actor)) {
    console.warn(
      `EmploymentLogic: ${actor.getTemplatePath() ?? '?'} is not ` +
        `mobile/containable — a hand who cannot be moved cannot be put ` +
        `to work at ${target}`,
    );
    return;
  }
  try {
    const where = await StuffApi.singletonOrClone(target);
    if (!MixinApi.isContainer(where)) {
      console.warn(
        `EmploymentLogic: ${path} operates '${target}', which is not a ` +
          `container — a hand cannot be sent to a place that is not there`,
      );
      return;
    }
    const current = actor.getContainer();
    if (current && current.stuffId === where.stuffId) return;
    actor.teleport(where, { errand: true });
  } catch (err) {
    console.error(
      `EmploymentLogic: could not send a hand to '${target}'`,
      err,
    );
  }
}

/**
 * The house card — the NPC shape of the purchasing conferral (libations
 * 3d). A **player** in a `purchases` position links the operating account
 * into the implant they already carry (`wallet use house`); an NPC runs no
 * default loadout and has no implant, so a `purchases` holder that is not
 * an Avatar is dealt a `PaymentCard` linked to the business's operating
 * account at hire — the same credential kind, the same `buy`/`consign`
 * path, a different holder class. Idempotent: a card already linked to
 * that account is left alone. A house with no bank and on ground nobody
 * holds has no account to link — nothing is issued. ⭐ One deal at a time to one hand: the
 * roster's tick and the hire ask together, and each found no card on it yet.
 */
async function issueHouseCardImpl(
  organization: OrganizationStuff,
  actor: Stuff,
  positionKey: string,
): Promise<void> {
  if (!MixinApi.isBusiness(organization)) return;
  const position = organization.getPosition(positionKey);
  if (!position?.purchases) return;
  if (PlayerApi.isAvatarStuff(actor) || !MixinApi.isContainer(actor)) return;
  let account: string;
  try {
    account = await operatingAccountOfImpl(organization as BusinessStuff);
  } catch (err) {
    // A purchasing NPC with no operating account cannot trade as the
    // house — say so; a silent return left every hand cardless.
    console.warn(
      `EmploymentLogic: no house card for ${actor.getTemplatePath()} — ` +
        `${organization.getTemplatePath()} has no operating account: ${String(err)}`,
    );
    return;
  }
  // In the hires' own queue, in the hand's turn and not the house's, which a hire holds already.
  await DocumentApi.keptTurns(HIRE_KIND).run(`card:${actor.stuffId}`, () => dealHouseCard(organization, actor, account));
}

/** One card to one hand, unless they have it. ⚠ The clone and the move, and nothing that hires: it holds the hand's turn. */
async function dealHouseCard(organization: OrganizationStuff, actor: Stuff, account: string): Promise<void> {
  // ⚠ The account was found across an await: a hand who died in it is a
  // corpse now, and a destroyed body answers every question with nothing;
  // one who left the seat in it is dealt nothing (#392).
  if (actor.isDestroyed() || !MixinApi.isContainer(actor)) return;
  const now = MixinApi.isEmployed(actor) ? actor.getEmployment(organization.getOrganizationPath()) : undefined;
  if (now && TERMINAL.includes(now.status)) return;
  // Anywhere on the body — a card in a worn bag is still the card it was
  // dealt (a direct-contents read reissued one every roster tick).
  for (const held of actor.getCarriedContents()) {
    if (!MixinApi.isCredentialWallet(held)) continue;
    if (held.getCredential('payment')?.hasAccount(account)) return;
  }
  await BankingApi.issueCard(account, UNCAPPED_HOUSE_CARD, actor);
  console.info(
    `EmploymentLogic: house card dealt to ${actor.getTemplatePath()} for ${organization.getTemplatePath()}`,
  );
}

/** The house card's spend cap: the position's authority is the seat's, not a number. */
const UNCAPPED_HOUSE_CARD = UNCAPPED;

/** Fire / quit / vacate — settle the shift they are on, then flip the
 * record's status (history is preserved). The
 * mutation is the business's own transition when its Idea is standing;
 * lazy standup means a record can outlive the live instance, so the
 * engine's janitorial arm covers the direct write. */
async function endEmploymentImpl(
  actor: Stuff,
  organizationPath: string,
  status: 'fired' | 'quit' | 'vacated',
): Promise<void> {
  if (!MixinApi.isEmployed(actor)) return;
  const organization =
    // A relation resolved at the act (the scan sweep): not booted.
    await StuffApi.singleton(organizationPath).catch(() => null);
  // ⭐⭐ One list (paths W3c): leaving takes you off every roll a seat here
  // names — the one place a member is kept. Such a seat has no record, so
  // with no record here there is nothing else to end.
  let leftRoll = false;
  const who = actor.getIdentityPath() ?? '';
  if (organization && MixinApi.isOrganization(organization) && who !== '') {
    for (const position of organization.getPositions()) {
      if (position.roll === undefined || !keepsRoll(organization, position.roll)) continue;
      if (await GroupApi.dropMember(position.roll, who)) leftRoll = true;
    }
  }
  // …nor has a job that has already ended (a second ending of the same one).
  const record = (actor as EmployedActor).getEmployment(organizationPath);
  if (record === undefined || TERMINAL.includes(record.status)) {
    if (leftRoll) await stampEndedImpl(actor, organizationPath);
    return;
  }
  // ⭐⭐ The hours stood are paid before the record ends (sweep-2 D206; owner:
  // "yes pay them for the hours"): this house's shift alone, by the settle a
  // sign-out uses, which a second ending or a death at the same moment joins.
  // A house that cannot pay owes it on its book. A settle that FAILS leaves
  // them on shift and employed, as a failed `clock off` does.
  const midShift = record.isOnShift();
  const leftAt = WorldClockApi.getNow().rawValue();
  let wage: WagePayment | null = null;
  if (midShift) {
    try {
      [wage] = await Promise.all([(actor as EmployedActor).leaveShift(organizationPath, true), lastActOf(actor)]);
    } catch (err) {
      const now = actor.isDestroyed() ? undefined : (actor as EmployedActor).getEmployment(organizationPath);
      if (now && !TERMINAL.includes(now.status) && organization && MixinApi.isOrganization(organization)) {
        organization.beginShift(actor as EmployedActor, record.onShiftSince ?? leftAt);
      }
      throw err;
    }
  }
  const house = organization && MixinApi.isBusiness(organization) ? organization : null;
  const refused = house !== null && wage !== null && !wage.ok && wage.reason === 'insufficient-funds';
  const player = PlayerApi.isAvatarStuff(actor);
  // ⭐ A wage still held for them from a shift they were not there to be paid for
  // goes with them: they will not clock on here again to collect it.
  if (player && house !== null && !midShift) {
    const kept = BankingApi.wageHeld(organizationPath, who).minor;
    const hands = MixinApi.isContainer(actor) ? actor : null;
    const paid = await settleHeldWage({ business: house, workerKey: who, since: leftAt }, kept, hands);
    if (paid?.ok) MessageApi.scene(actor).topic('act.deed').toSelf(Mml.text(wageLineImpl(settledAs(paid)))).send();
  }
  // An unpaid hand has their say while they still work here (and may walk
  // off with it, which is their own quit: the check below finds it).
  if (refused && !player) await reportRefusedWage(house, who, leftAt);
  // Someone else's ending of the same job got here first, or the body went.
  if (actor.isDestroyed()) return;
  const standing = (actor as EmployedActor).getEmployment(organizationPath);
  if (!standing || TERMINAL.includes(standing.status)) return;
  if (organization && MixinApi.hasMixin(organization, Mixins.Organization)) {
    (organization as OrganizationStuff).endEmployment(
      actor as EmployedActor,
      status,
    );
  } else {
    (actor as EmployedActor)._setEmploymentStatus(organizationPath, status);
  }
  if (player && house !== null) {
    if (refused) await reportRefusedWage(house, who, leftAt);
    else if (wage?.ok && wage.paidMinor > 0) {
      MessageApi.scene(actor)
        .topic('act.deed')
        .toSelf(Mml.compose`You clock off at ${house.label()}. ${wageLineImpl(settledAs(wage))}`)
        .send();
    }
  }
  // Leaving the position takes the house account out of the wallet: the
  // link was the position's, never the holder's. Best-effort — a business
  // with no operating account (or an actor with no credential) has nothing
  // to unlink. The proprietor keeps standing authority (a cover never
  // links, so a cover's end never unlinks).
  if (organization && MixinApi.isBusiness(organization)) {
    const account = await BankingApi.standingAccountOf(organization.getAccountPath());
    if (account) BankingApi.unlinkAccount(actor, account);
  }
  // ⭐ Only a seat a person's decision fills has rows to stamp; one filled
  // on the spot has none (and reads nothing).
  const positionKey = (actor as EmployedActor).getEmployment(organizationPath)?.positionKey ?? '';
  const onTheSpot =
    organization !== null &&
    MixinApi.isOrganization(organization) &&
    organization.hiringModeOf(positionKey) === 'on-the-spot';
  if (!onTheSpot) await stampEndedImpl(actor, organizationPath);
  // ⭐ And they go, as at the end of any shift (#392): a hand who quit, was
  // dismissed or was vacated is off shift for good, so the roster will not
  // move them again but to wherever their own hours call them. A player's
  // body stays where they stand, as ever.
  await goOffShift(actor);
}

/** What a settled wage did, as `clock on`, `clock off` and an ending say it. */
function settledAs(wage: WagePayment | null): { paidInCoinMinor?: number; settledMinor?: number } {
  if (!wage?.ok || wage.paidMinor <= 0) return {};
  return wage.inCoin ? { paidInCoinMinor: wage.paidMinor } : { settledMinor: wage.paidMinor };
}

/** What a settled wage did, in words; empty when nothing settled. */
function wageLineImpl(wage: { paidInCoinMinor?: number; settledMinor?: number }): string {
  if (wage.paidInCoinMinor !== undefined) {
    return `Your wage, ${Money.of(wage.paidInCoinMinor, BankingApi.compactCurrency()).renderSign()}, is paid to you in coin.`;
  }
  return wage.settledMinor !== undefined ? 'The wage settles to your account — `bank` reads it.' : '';
}

/**
 * ⭐ A hand's last act of a shift, where they stand (`endsShift` — Tolla
 * takes the First Cut lamp down before she leaves the bar). ⚠ One that
 * throws is reported and stops nothing: the pay and the move off still run,
 * or the hand would stand at the station until a restart.
 */
async function lastActOf(actor: Stuff): Promise<void> {
  try {
    if (MixinApi.isEmployed(actor)) await actor.endsShift();
  } catch (err) {
    CommandApi.reportFailure(err);
  }
}

/** A hand's shift is over and they go. One on shift somewhere else stays at it. */
async function goOffShift(actor: Stuff): Promise<void> {
  if (MixinApi.isEmployed(actor) && actor.isOnShift()) return;
  try {
    await placeOffShift(actor);
  } catch (err) {
    CommandApi.reportFailure(err);
  }
}

/**
 * ⭐ The one exit funnel stamps `endedAt` on the person's appointed rows at
 * the organization (hiring D7) — quit, fired or vacated — so the durable
 * roster stops counting them. Only a player has rows.
 */
async function stampEndedImpl(actor: Stuff, organizationPath: string): Promise<void> {
  const who = actor.getIdentityPath() ?? '';
  if (!PlayerApi.isAvatarIdentityPath(who)) return;
  const at = WorldClockApi.getNow().rawValue();
  await inHireTurns([organizationPath], async () => {
    for (const hire of await hiresFiledUnder('applicant', who)) {
      if (hire.organization !== organizationPath) continue;
      let ended = false;
      for (const seat of hire.data.seats) {
        if (seat.state !== 'appointed' || (seat.endedAt !== null && seat.endedAt !== undefined)) continue;
        seat.endedAt = at;
        ended = true;
      }
      if (ended) await saveHire(hire);
    }
  });
}

/**
 * ⭐ The CLOSED sign (economic bootstrap D16): a house is closed when every
 * principal who could run it — the entity authority if a member, every
 * member holding a position — is absent past the short clock, and no NPC
 * holds a position. An NPC-run house never closes (D23); a house nobody
 * runs at all (no entity member, no holders) is not "closed", it is
 * unstaffed, which the roster already says. Written onto the business so
 * the counters' sync `closed` and the account's freeze can read it.
 */
async function closedSignImpl(business: BusinessStuff): Promise<boolean> {
  // First the VACANCIES (D16): a member holding a position here who has
  // been away past the short clock is vacated — the one holder read the
  // roster tick, the chart and a customer's approach all come through.
  await vacateAbsentHoldersImpl(business);
  const members = new Set<string>();
  let npcRuns = false;
  const authority = business.getAppointingAuthority();
  if (authority?.kind === 'entity' && authority.path) {
    if (PlayerApi.isAvatarIdentityPath(authority.path)) members.add(authority.path);
    else npcRuns = true;
  }
  for (const holders of holdersByPositionImpl(business).values()) {
    for (const who of holders) {
      if (PlayerApi.isAvatarIdentityPath(who)) members.add(who);
      else npcRuns = true;
    }
  }
  let closed = false;
  if (!npcRuns && members.size > 0) {
    const clock = daysDial(AppSettingKeys.estateDormantAfterDays, 30);
    closed = true;
    for (const who of members) {
      if ((await PlayerApi.absentForDays(who)) < clock) {
        closed = false;
        break;
      }
    }
  }
  if (business.isClosed() !== closed) business.setClosed(closed);
  // The roster pass is one of the estate's touches (D16): every member
  // who runs this house has their clock read here, and past the long one
  // the estate passes. Fire-and-forget; the sign is already written.
  for (const who of members) {
    void PlayerApi.touchEstate(who).catch((err) =>
      console.warn(`EmploymentLogic: the estate touch failed for ${who}: ${String(err)}`),
    );
  }
  return closed;
}

/**
 * ⭐ Vacate every member holder of `business` who is away past
 * `employment.absenceVacatesAfterDays` (D16). A holder whose avatar is
 * not resident holds nothing the roster can see anyway (the record lives
 * on the avatar); a lingering one — linkdead, its clock running — is the
 * case this reads. NPC holders are never absent (D23). Returns the keys
 * vacated.
 */
async function vacateAbsentHoldersImpl(business: BusinessStuff): Promise<string[]> {
  const clock = daysDial(AppSettingKeys.employmentAbsenceVacatesAfterDays, 14);
  const out: string[] = [];
  for (const holders of holdersByPositionImpl(business).values()) {
    for (const who of holders) {
      if (!PlayerApi.isAvatarIdentityPath(who) || out.includes(who)) continue;
      const away = await PlayerApi.absentForDays(who);
      if (away < clock) continue;
      const live = StuffApi.findByTemplatePath(who);
      if (!live) continue;
      const vacated = await vacateImpl(live, away);
      if (vacated.length > 0) out.push(who);
    }
  }
  return out;
}

/** A numeric Schedule row in days, or the floor when unwarmed / unseeded. */
function daysDial(key: string, floor: number): number {
  try {
    const raw = AppApi.setting(key);
    if (!raw) return floor;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : floor;
  } catch {
    return floor;
  }
}

/**
 * ⭐ Vacate every seat `actor` holds (economic bootstrap D16) — but a
 * membership seat (hiring D14): each other non-exited record → `vacated`, a terminal exit the roster never
 * resurrects, and the house account out of the wallet — the same path a
 * quit takes, with nobody choosing it. Returns the organizations vacated.
 *
 * ⭐ With `awayDays`, for an absence: each house sends its holder word of it
 * (Estate Act 0.3), whoever's look at the roster it was that found them gone.
 */
async function vacateImpl(actor: Stuff, awayDays: number | null): Promise<string[]> {
  if (!MixinApi.isEmployed(actor)) return [];
  const out: string[] = [];
  for (const record of (actor as EmployedActor).getEmployments()) {
    if (TERMINAL.includes(record.status)) continue;
    // ⭐ A membership seat is not a shift (hiring D14, G4): being away
    // never ends it. The seat's own `membership` is the whole test, read
    // off the organization loaded at the act; one that fails to load is
    // treated as staff and vacates, as before.
    const organization = await organizationAt(record.organizationPath);
    if (
      organization !== null &&
      MixinApi.isOrganization(organization) &&
      organization.getPosition(record.positionKey)?.membership === true
    ) {
      continue;
    }
    await endEmploymentImpl(actor, record.organizationPath, 'vacated');
    out.push(record.organizationPath);
    if (awayDays === null) continue;
    const house = organization !== null && MixinApi.isOrganization(organization) ? organization.label() : record.organizationPath;
    await SocialApi.message(actor.getIdentityPath() ?? '', {
      who: house,
      reason: 'estate-seat-vacated',
      facts: { days: GrammarApi.inWords(Math.floor(awayDays)), house },
    });
  }
  return out;
}

/**
 * ⭐ Every Business `actor` **buys for**: each one where the actor holds a
 * non-exited position authored `purchases: true`, plus the one whose
 * proprietor the actor is (the proprietor buys for their own house by
 * default). The one read behind `wallet use house`, the house-stamping
 * `buy`, `consign`-as-the-business and the `house` app's gate.
 *
 * ⚠ Authority is the **position's**: a holder of the house tablet who
 * holds no position here is not in this list, whatever they carry.
 */
async function buysForImpl(actor: Stuff): Promise<BusinessStuff[]> {
  const who = actor.getIdentityPath() ?? actor.getTemplatePath();
  if (!who) return [];
  // ⭐ Only the businesses that could be theirs, each asked by its own roster
  // and the actor's own record: `buysFor` runs on every `consign` /
  // `buy`-as-the-house and every keeper beat.
  const businesses = await businessesConcerning(actor, who);
  const out: BusinessStuff[] = [];
  const employed = MixinApi.isEmployed(actor) ? (actor as EmployedActor) : null;
  for (const business of businesses) {
    const path = business.getOrganizationPath();
    const record = employed?.getEmployment(path);
    const exited = record ? TERMINAL.includes(record.status) : false;
    const keys = new Set<string>();
    if (record && !exited) keys.add(record.positionKey);
    if (!exited) {
      for (const a of business.getRosterAssignments()) {
        if (a.assignee === who) keys.add(a.positionKey);
      }
    }
    let buys = false;
    for (const key of keys) {
      if (business.getPosition(key)?.purchases) {
        buys = true;
        break;
      }
    }
    if (!buys && (await isProprietorOfImpl(actor, business))) buys = true;
    if (buys) out.push(business);
  }
  return out;
}

/** One line of the live stock sheet — a par line against what is on hand. */
/**
 * ⭐ One job an ad is for, AGREED (hiring D8): the ad names it and its
 * seat names the ad back. The organization is the live one, loaded at the
 * act.
 */
export interface AdJob {
  organizationPath: string;
  organization: OrganizationStuff;
  position: Position;
}

/** One agreed job of an ad, as a reader sees it (W2). */
export interface AdListingJob {
  organizationPath: string;
  organizationLabel: string;
  position: Position;
  /** Who reviews it (G17). */
  reviewer: ReviewerWords;
}

/**
 * ⭐ One ad on a reader's board (W2): its number there (a position in a
 * listing computed at the act — D9, never remembered), the ad, who posted
 * it, and the jobs it is for.
 */
export interface AdListing {
  n: number;
  path: string;
  ad: Ad;
  posterLabel: string;
  jobs: readonly AdListingJob[];
}

/** What can be applied to from where a reader stands (`boardAt`). */
export interface HiringBoard {
  ads: readonly AdListing[];
  /**
   * Every opening advertised here, and every seat that hires from an
   * out-of-fiction guild. A reviewed seat's opening names its ads
   * ({@link Opening.isThroughAd}).
   */
  openings: readonly Opening[];
}

/**
 * ⭐ An ad an applicant may go ahead with (`considerAd`): the jobs ticked —
 * or, when none was ticked and the ad has several, every job, with
 * `choose` set (the applicant is asked which) — and the questions the
 * ticked jobs ask, each once.
 */
export interface AdConsidered {
  ok: true;
  path: string;
  title: string;
  jobs: readonly AdListingJob[];
  /** Each job as a which-jobs question offers it — its noun, or *noun at employer* where two share one. */
  choices: readonly string[];
  choose: boolean;
  questions: readonly Question[];
}

/** A filed application (`fileApplication`). */
export interface ApplicationFiled {
  ok: true;
  /**
   * One application per organization the filing reached (paths D7): its
   * number there — the organization's own — the organization by name, and
   * who reads it.
   */
  filed: readonly { n: number; organizationLabel: string; reviewer: ReviewerWords }[];
}

/** One of your applications (`applicationsMine`). */
export interface ApplicationLine {
  n: number;
  adTitle: string;
  jobs: readonly { noun: string; organizationLabel: string; state: string }[];
}

/**
 * ⭐ One application waiting on jobs the reader appoints for (`house
 * applications`, hiring W3): only the reader's jobs on it, never another
 * employer's.
 */
export interface WaitingApplication {
  n: number;
  /** The organization's path the number is its own at (paths D7). */
  organization: string;
  /**
   * The organization's word — the leaf `at` takes — when the list spans
   * more than one organization, else `null` (paths ruling 4 after Stage 1:
   * ` 4. Bob — member — waiting — moderators`).
   */
  at: string | null;
  applicantName: string;
  adTitle: string;
  jobs: readonly { noun: string; organizationLabel: string }[];
  /** *4 minutes ago*, on the game clock. */
  ago: string;
}

/**
 * ⭐ One application as the reader may read it (`house application <#>`):
 * the reader's jobs on it and where each stands, the shared answers and
 * the reader's jobs' supplements — never another employer's job or
 * supplement (D1: the rows are the privacy).
 */
export interface ApplicationRead {
  ok: true;
  n: number;
  applicantName: string;
  adTitle: string;
  ago: string;
  jobs: readonly { noun: string; organizationLabel: string; state: string }[];
  answers: readonly AnsweredQuestion[];
}

/** What a decline decided (`decline`). */
export interface Declined {
  ok: true;
  applicantName: string;
  jobs: readonly { noun: string; organizationLabel: string }[];
}

/** One member on a guild's roster (`rosterOf`, hiring D7). */
export interface RosterMember {
  /** What they were called when appointed — or, for a live holder with no record, now. */
  name: string;
  /** *today* · *yesterday* · a date, on the game calendar; `null` when nothing records it. */
  since: string | null;
  /** Every choose-any-of answer they gave, joined (G10); `null` for a direct appointment. */
  wants: string | null;
}

/** One authored seat on the chart and who holds it (`rosterOf`, the shipped chart). */
export interface RosterSeat {
  key: string;
  holders: readonly { who: string; shift: 'on shift' | 'off shift' | 'away' }[];
}

/**
 * ⭐ An organization's roster as the reader may read it (`rosterOf`):
 * for a guild, its members from the durable record (an absent member is
 * still one); and the chart of every other seat, as shipped.
 */
export interface RosterView {
  ok: true;
  organizationLabel: string;
  /** A Business whose keeper is away past the short clock. */
  closed: boolean;
  /** The membership seat's noun and its members; `null` when the organization has no membership seat. */
  members: { noun: string; people: readonly RosterMember[] } | null;
  /** Every other seat. */
  chart: readonly RosterSeat[];
}

/** What a withdrawal took back (`withdraw`). */
export interface Withdrawn {
  ok: true;
  withdrawn: readonly { n: number; adTitle: string; jobs: readonly { noun: string; organizationLabel: string }[] }[];
}

export interface StockSheetLine {
  line: ParLine;
  /** On hand, in the line's unit, over what the viewer perceives. */
  onHand: number;
  /** `max(0, level − onHand)`. */
  shortfall: number;
}

/** A glass row (or any good) that names its par category directly. */
interface Categorized {
  getCategory?(): string;
}

/**
 * Every good the viewer can perceive from where they stand, descending
 * into open containers (a bottle in a rack, a lime in a crate) but never
 * into a sealed one (a bottle in a closed cupboard is not on the sheet).
 * The viewer's own inventory counts — what you carry is on hand.
 */
function perceivedGoods(viewer: Stuff): Stuff[] {
  const out: Stuff[] = [];
  const seen = new Set<string>();
  const walk = (container: Stuff): void => {
    if (!MixinApi.isContainer(container)) return;
    for (const item of container.getContents()) {
      if (seen.has(item.stuffId)) continue;
      seen.add(item.stuffId);
      if (item !== viewer && !PerceptionApi.perceives(viewer, item)) continue;
      out.push(item);
      const closed = MixinApi.isSealable(item) && !item.isOpen();
      // ⭐ A cold box is shut to KEEP, not to hide (storage-and-ice D21):
      // its contents are the house's cold stock, so the sheet reads into
      // it. A shut larder or cupboard stays invisible.
      if (!closed || MixinApi.isCoolbox(item)) walk(item);
    }
  };
  walk(viewer);
  if (MixinApi.isContainable(viewer)) {
    const here = viewer.getContainer();
    if (here) walk(here);
  }
  return out;
}

/**
 * Whether `item` counts against a par category (see {@link ParLine}).
 *
 * ⚠ One line, delegating: the rule lives on {@link CategoryMeasure} so
 * the sheet, the keeper's exemplar scan and a `supply` contract all read
 * the SAME answer. They used to each have their own, and two of the
 * three were wrong in different ways.
 */
function matchesCategory(item: Stuff, category: string): boolean {
  return CategoryMeasure.names(item, category);
}

/**
 * The perceived goods that count against a par `category` — the same
 * matcher the sheet sums, handed back as items so a buyer at a counter
 * can name what to `buy` (a bottle whose interior carries the tag, a
 * crate of the fruit, a glass that names the category).
 */
function goodsForImpl(viewer: Stuff, category: string): Stuff[] {
  return perceivedGoods(viewer).filter((item) =>
    CategoryMeasure.counts(item, category),
  );
}

/**
 * The live stock sheet for `viewer` at `business` — each par line against
 * the on-hand total over the goods the **viewer perceives** (liters over
 * bulk holders whose interior material carries the category tag, kg over
 * the same by density, count over discrete goods whose material carries
 * it or that name it). One function, two consumers: `house stock` and the
 * keeper's `restocks` brain — so the NPC reads exactly the sheet a player
 * would.
 */
function stockSheetForImpl(
  viewer: Stuff,
  business: BusinessStuff,
): StockSheetLine[] {
  const goods = perceivedGoods(viewer).map((item) => new CategoryMeasure(item));
  const sheet: StockSheetLine[] = business.getParLines().map((line) => {
    let onHand = 0;
    for (const item of goods) {
      onHand += item.towards(line.category, line.unit);
    }
    onHand = Math.round(onHand * 1000) / 1000;
    return { line, onHand, shortfall: Math.max(0, line.level - onHand) };
  });
  // ⭐ Plus the SUPPLIED lines of every counter the house operates
  // (economic bootstrap D14): a `stockLines` entry `from: { supplier }` is a
  // par line the shelf carries itself — its category the good's template,
  // its level the par, counted over the counter rather than the viewer's
  // eye. One sheet, whichever place the policy was authored.
  const seen = new Set(sheet.map((s) => s.line.category));
  for (const path of business.getOperatingLocations()) {
    // ⚠ By SHAPE, not `instanceof`: `Stock` composes `PricedOffer`, which
    // reaches this logic — a value import here is an evaluation cycle.
    const live = StuffApi.findByTemplatePath(path) as (Stuff & Partial<Stock>) | null;
    if (!live || typeof live.getStockLines !== 'function' || typeof live.onHand !== 'function' || typeof live.sourceOf !== 'function') continue;
    for (const line of live.getStockLines()) {
      const src = live.sourceOf(line);
      if (src.kind !== 'supplier' || seen.has(line.itemTemplatePath)) continue;
      seen.add(line.itemTemplatePath);
      const par = ParLine.fromData({
        category: line.itemTemplatePath,
        level: line.par,
        unit: 'count',
        supplier: src.business,
      });
      const onHand = live.onHand(line.itemTemplatePath);
      sheet.push({ line: par, onHand, shortfall: Math.max(0, line.par - onHand) });
    }
  }
  return sheet;
}

/**
 * Begin a proprietor's cover: upsert a **transient, on-shift** Employment
 * against the business's (first) position — reusing the whole on-shift→
 * confer path, so the covering proprietor gains the Position's capability
 * (a `fulfills` seat, for the bar). Unpaid by construction: the wage settlement
 * skips a proprietor-held Employment, and the roster tick never governs the
 * proprietor (they hold no roster slot), so the cover is never resurrected
 * or paid. Idempotent-ish: a re-begin just refreshes the record.
 */
function beginCoverImpl(
  self: Stuff,
  business: OrganizationStuff,
): Employment | null {
  if (!MixinApi.isEmployed(self)) return null;
  return business.beginCover(
    self as EmployedActor,
    WorldClockApi.getNow().rawValue(),
  );
}

/**
 * ⭐⭐ **Presence is a consequence of employment state** — so the move
 * belongs to the thing that owns the state.
 *
 * On an off→on transition the assignee is put at their station (the
 * seat's `station`, else the house's first operating location). Off
 * shift, a hand whose presence says `out` leaves the narrative
 * (a null container — `placeOffShift`, persistence-model D15) unless a
 * visit window calls them somewhere; any other house moves nobody off.
 *
 * ⚠ This replaced the `shifts` brain, which polled `shiftState()` every
 * 30 s on eleven rows to notice an HOURLY flip — 22 timer fires a minute
 * to catch up with something that changes at most once per game hour. The
 * flip itself is the event; a poll in front of it was only ever latency.
 *
 * ⚠⚠⚠ **A SHIFT DESTINATION IS A PLACE**, and this function used to take
 * whatever the first operating location happened to be and
 * `singletonOrClone` it.
 *
 * `operatingLocations` is a list of *where a house trades*, and the
 * general store's first entry is its **COUNTER** — deliberately, because
 * a house that listed only the room was unfindable as a supplier. So on
 * every off→on flip this cloned a second general-store counter at the
 * same template path and then teleported the shopkeeper **inside the
 * till**, a `Stock` being a Container. From then on every
 * `findByTemplatePath` of that path threw `expected singleton, found N`,
 * which is what `BuyController` does on every purchase: the realm's main
 * shop answered *"Something went wrong"* to `buy torch` on a fresh boot.
 * The reachability sweep's drive found the count at **three** — this,
 * plus two consignment brains with the same `?? singletonOrClone`
 * fallback.
 *
 * Two changes, and the first is the one that matters: a station must
 * resolve to a **Location**, so a fixture in the list is skipped rather
 * than stood in; and the lookup for an operating location is **live
 * only**, because a room that is not standing is not a place to send
 * somebody. ⭐ Off shift there is no destination at all (persistence-model
 * D15): a hand of a house whose hands go `out` leaves the narrative —
 * null, never a room meaning "nowhere" — unless a visit of its own calls
 * it somewhere ({@link placeOffShift}).
 */
async function moveForShift(
  business: BusinessStuff,
  assignment: RosterAssignment,
  actor: Stuff,
  onShift: boolean,
): Promise<string | null> {
  if (!MixinApi.isMobile(actor) || !MixinApi.isContainable(actor)) return null;
  if (!onShift) return placeOffShift(actor);

  /**
   * On shift: the seat's own station if it names one, else the first
   * operating location **that is not a FIXTURE**. ⚠ Live only — see the
   * header.
   *
   * ⭐ `!isThing()` is the discriminator rather than `isPlace()`, and
   * the branch taxonomy is why: what has to be excluded here is a piece
   * of furniture — the general store's `Stock` counter is a `Thing` that
   * happens to be a `Container`, so a Container test alone put the
   * shopkeeper inside the till. A place to stand is a Location (or, in a
   * test, an Idea standing in for one); it is never Matter. Asking
   * `isPlace()` would also have been true of the real world and false
   * of every stand-in, which is a gate that only fails for the people
   * writing tests.
   */
  const candidates = [
    ...(assignment.station ? [assignment.station] : []),
    ...business.getOperatingLocations(),
  ];
  let targetPath = '';
  let place: Stuff | null = null;
  for (const path of candidates) {
    let found: Stuff | null = null;
    try {
      found = StuffApi.findByTemplatePath(path) ?? null;
    } catch {
      // ⚠ `findByTemplatePath` THROWS on a duplicated path. A house whose
      // station is ambiguous is not a reason to abandon the shift move —
      // try the next candidate, and let the gate that cares about
      // duplicates be the one that complains.
      continue;
    }
    if (found && !found.isThing() && MixinApi.isContainer(found)) {
      targetPath = path;
      place = found;
      break;
    }
  }
  if (!place) return null;
  try {
    const dest = place;
    const current = actor.getContainer();
    if (current && current.stuffId === dest.stuffId) return targetPath;
    actor.teleport(dest as Stuff & Container, { errand: true });
    return targetPath;
  } catch (err) {
    console.error(
      `EmploymentLogic: shift move to '${targetPath}' failed`,
      err,
    );
  }
  return null;
}

/**
 * ⭐⭐ **Off shift, a hand of an `out` house is where its own hours call it,
 * or out of the narrative** (persistence-model D15). Asked of the hand's
 * brains (`Behaved.calledToAt` — a `frequents` window open): called
 * somewhere, it enters there through the place's door, by the same
 * entrance a shift uses; called nowhere, it leaves — `null`, never a room
 * meaning "nowhere". A house that says nothing moves nobody. Returns where
 * it put the hand ('' for out of the narrative), or `null` when it moved
 * nobody.
 */
async function placeOffShift(actor: Stuff): Promise<string | null> {
  // ⭐ The HAND says where it goes off shift (cast-in-winter D17): an NPC by
  // its presence, everyone else stays where the shift left them.
  if (!MixinApi.isMobile(actor) || !MixinApi.isContainable(actor)) return null;
  const answer = MixinApi.isEmployed(actor) ? actor.offShiftPlacement() : { kind: 'stays' as const };
  if (answer.kind === 'stays') return null;
  const nowS = WorldClockApi.getNow().rawValue();
  const called = MixinApi.isBehaved(actor) ? actor.calledToAt(nowS) : null;
  const here = actor.getContainer();
  if (called) {
    if (here?.getTemplatePath() === called) return called;
    const dest = await StuffApi.singleton<Stuff>(called).catch((err: unknown) => {
      console.warn(`EmploymentLogic: '${called}' did not stand up for a visit:`, err);
      return null;
    });
    if (!dest || !MixinApi.isContainer(dest) || dest.isThing()) return null;
    actor.teleport(dest as Stuff & Container, { errand: true });
    return called;
  }
  if (answer.kind === 'home') {
    if (here?.getTemplatePath() === answer.path) return answer.path;
    const home = await StuffApi.singleton<Stuff>(answer.path).catch((err: unknown) => {
      console.warn(`EmploymentLogic: home '${answer.path}' did not stand up:`, err);
      return null;
    });
    if (!home || !MixinApi.isContainer(home) || home.isThing()) return null;
    actor.teleport(home as Stuff & Container, { errand: true });
    return answer.path;
  }
  if (here === null) return '';
  // ⭐ The house's pieces back on the peg first (cast-in-winter D14).
  if (MixinApi.isEmployed(actor)) await actor.leavingShift();
  // Somebody else saw them out meanwhile: they leave once, and it is said once.
  if (actor.getContainer() !== here) return null;
  // ⭐ Out of the narrative: the errand's departure line (*Tolla leaves.*),
  // then null — there is no arrival to say.
  LocomotionApi.announceDeparture(new Move({ mover: actor, from: here, to: null, errand: true }));
  ContainmentApi.move(actor as Stuff & Containable, null);
  return '';
}

/**
 * ⭐ The proprietor covers their own house when nobody rostered is
 * tending it, and stands down when somebody is.
 *
 * ⚠ The old `covers` brain asked *is another on-shift maker in MY room*,
 * which made cover a question about where the proprietor happened to be
 * standing. This asks it of the HOUSE: is any rostered holder on shift,
 * anywhere this house operates, in a seat that serves what the covered one
 * does. A proprietor in the back office no longer concludes the bar is
 * unattended; ⭐ and a cook in the kitchen is nobody behind the bar.
 *
 * What is covered is the house's first fulfilling seat, the one `beginCover`
 * steps into: a house's other trades (its kitchen) go without.
 */
async function reconcileCover(
  business: BusinessStuff,
  nowRaw: number,
): Promise<void> {
  const businessPath = business.getOrganizationPath();
  if (!businessPath) return;
  // Does this house even have a seat worth covering?
  const fulfillingSeats = business
    .getPositions()
    .filter((p) => (p.fulfills ?? []).length > 0);
  if (!fulfillingSeats.length) return;

  const proprietorKey = business.getProprietor();
  if (!proprietorKey) return;
  const proprietor = StuffApi.findByTemplatePath(proprietorKey);
  if (!proprietor || !MixinApi.isEmployed(proprietor)) return;
  // ⭐ A proprietor rostered on a FULFILLING seat of this house is the
  // roster's: their employment is a shift, not a cover. The storage-and-ice
  // drive found it — the ice company's keeper is also its proprietor, and
  // every pass that found the house hand on shift erased her, so nobody was
  // ever keeping the book. ⭐⭐ Narrowed by culture-language D8d: a
  // proprietor rostered only on a seat that serves nothing (Dave in the
  // office) still covers the rail, and `beginCover` keeps his own record
  // while he does — `endCover` gives it back.
  const ownSlots = business.getRoster().getAssignments().filter((a) => a.assignee === proprietorKey);
  if (ownSlots.some((a) => fulfillingSeats.some((p) => p.key === a.positionKey))) return;

  // Whoever serves what that seat does: a cook is no answer to a drink.
  const covered = fulfillingSeats[0]!;
  const answering = fulfillingSeats.filter((p) => p.fulfills.some((d) => covered.fulfills.includes(d)));
  let rosteredOnShift = false;
  for (const assignment of business.getRoster().getAssignments()) {
    if (!answering.some((p) => p.key === assignment.positionKey)) {
      continue;
    }
    if (assignment.assignee === proprietorKey) continue;
    const who = StuffApi.findByTemplatePath(assignment.assignee);
    if (!who || !MixinApi.isEmployed(who)) continue;
    if (who.getEmployment(businessPath)?.status === 'on-shift') {
      rosteredOnShift = true;
      break;
    }
  }

  // Covering = on shift in a seat that serves (his own seat here serves
  // nothing, or he holds none).
  const own = proprietor.getEmployment(businessPath);
  const covering =
    own?.status === 'on-shift' && fulfillingSeats.some((p) => p.key === own.positionKey);
  if (!rosteredOnShift && !covering) {
    business.beginCover(proprietor as EmployedActor, nowRaw);
    // A cover is a shift: stand where the work is.
    await moveForShift(
      business,
      {
        positionKey: covered.key,
        assignee: proprietorKey,
        schedule: [],
      },
      proprietor,
      true,
    );
  } else if (rosteredOnShift && covering) {
    const restored = business.endCover(proprietor as EmployedActor);
    // ⭐ His own seat back: to its station on shift, out of the story off it.
    const slot = restored ? ownSlots.find((a) => a.positionKey === restored.positionKey) : undefined;
    if (restored && slot) await moveForShift(business, slot, proprietor, restored.status === 'on-shift');
  }
}

/**
 * The present on-shift server for a tip — a present, **active** maker in
 * `patron`'s location, other than the patron (the `CraftingLogic.resolveMaker`
 * scan, one cardinality across: whoever is tending now). The EFT tip routes
 * to this actor's account; `collect` gates on being this actor.
 */
function tipRecipientForImpl(patron: Stuff): Stuff | null {
  if (!MixinApi.isContainable(patron)) return null;
  const loc = patron.getContainer();
  if (!loc || !MixinApi.isContainer(loc)) return null;
  for (const c of loc.getContents()) {
    if (c !== patron && MixinApi.isEmployed(c) && c.isFulfilling()) return c;
  }
  return null;
}

/**
 * ⭐ Venue accounts known to have ledger rows (db-performance H2). Having
 * had a row is monotonic — a ledger is append-only — so once an account
 * is seen with one, the opening-advance check never reads its ledger
 * again; it was two finds on every paid act. Module state: a reload or a
 * restart starts empty and reads once per account.
 */
const hasLedgerRows = new Set<string>();

/**
 * ⭐ Operating accounts whose opening advance was asked and REFUSED for a
 * passing reason (the treasury short) — still owed (#337). The first ask
 * comes at boot, before any member is active, so the perpetual has bought
 * nothing and the treasury holds nothing; a sale's ledger row then closed
 * the history-less window for good, and Dave's Bar ran its whole life on
 * its till. A refused advance is asked again at the next touch until it
 * lands or is final. Module state, like {@link hasLedgerRows}.
 */
const advanceOwed = new Set<string>();

/**
 * The one resolution seam for a Business's operating account. A COMPANY
 * authors `banksAt` — where a business banks is a fact about the business (a
 * term of its arrangement), never a call-site default. ⭐ A house that
 * authors none pays from, and is paid into, the **coffers of the ground its
 * path lies on** (alpha-money D2). On ground nobody holds there are none:
 * refused loudly (the no-operator-to-collect-the-fare precedent).
 */
async function operatingAccountOfImpl(
  business: BusinessStuff,
): Promise<string> {
  const banksAt = business.getBanksAt();
  if (!banksAt) {
    const coffers = await BankingApi.coffersOf(business.getAccountPath());
    if (coffers !== null) return coffers.accountId;
    throw new Error(
      `EmploymentLogic.operatingAccountOf: ${business.getTemplatePath()} ` +
        `authors no banksAt and stands on ground nobody holds — there is no ` +
        `account to pay it from`,
    );
  }
  // ⭐ A business opens on NOTHING (economic bootstrap D9). Its capital is
  // the TREASURY'S STANDING ADVANCE — a 0% loan the contract face funds on
  // a history-less account, secured by that account, repaid as a share of
  // inflows like any loan, filed under the business's papers. Uniform for
  // NPC and player businesses; the ledger says who got what. Never an
  // authored number minted here.
  const account = await BankingApi.ensureVenueAccount(
    business.getAccountPath(),
    banksAt,
    '',
    BankingApi.compactCurrency(),
  );
  // ⭐ The house's own ledger, asked inside a customer's or a worker's
  // command (privacy-holes W4): the world's read, and only "has it any
  // rows" leaves the closure.
  if (
    !hasLedgerRows.has(account) &&
    (await AccessApi.asWorld('payroll', async () => (await BankingApi.entriesFor(account)).length > 0))
  ) {
    hasLedgerRows.add(account);
  }
  if (!hasLedgerRows.has(account) || advanceOwed.has(account)) {
    const advanced = await ContractApi.openingAdvance(business.getAccountPath());
    if (!advanced.ok && advanced.reason === 'treasury-short') {
      if (!advanceOwed.has(account)) {
        console.warn(
          `EmploymentLogic: ${business.getTemplatePath()} opened with no advance — ` +
            `${advanced.reason} ${advanced.detail} (asked again at the next touch)`,
        );
      }
      advanceOwed.add(account);
    } else {
      advanceOwed.delete(account);
      if (!advanced.ok && advanced.reason !== 'already-advanced' && advanced.reason !== 'no-facility') {
        console.warn(
          `EmploymentLogic: ${business.getTemplatePath()} opened with no advance — ` +
            `${advanced.reason} ${advanced.detail}`,
        );
      }
    }
  }
  return account;
}

export type WagePayment =
  | {
      ok: true;
      paidMinor: number;
      drewMinor: number;
      discharged: string[];
      /** ⭐ Paid into the worker's hands in coin (no account to bank it — Q2). */
      inCoin: boolean;
    }
  | { ok: false; reason: 'insufficient-funds' | 'no-account'; detail: string };

/**
 * ⭐ **The one way a house pays a wage** (economic bootstrap D18) — the
 * roster tick and `house payroll` both come here. Arrears first: what the
 * house already owes this worker is added to the wage. If the house is
 * short, it draws on a WORKING-CAPITAL line at its own bank — rung 2 of
 * the ladder, granted only where the house's ledger has earned it — and
 * then pays. If no line, the wage is NOT posted: the house records the
 * arrear (the worker is the creditor BY NAME), the proprietor is told why
 * if resident, and the next settlement pays it first. No account goes
 * negative without a creditor. When a wage lands, the worker's open
 * Arrival Note discharges, and they are told if resident.
 */
async function payHouseWageImpl(
  business: BusinessStuff,
  workerKey: string,
  amountMinor: number,
  category: PnlCategoryArg = 'wages',
  memo = 'wage',
  opts: WageOptions = {},
): Promise<WagePayment> {
  const account = await operatingAccountOfImpl(business);
  // ⭐⭐ A worker with no account is paid in COIN into their hands
  // (money-sweep Q2) — when they are there to take it. One who is not is
  // OWED it (PG6): the wage goes on the book as an arrear, paid in coin at
  // their next `clock on` or `clock off`. Never dropped, never "settled".
  const payee = await BankingApi.receivingAccountOf(workerKey, business.getAccountPath());
  const banked = payee !== null;
  const coinTo = banked ? null : (opts.coinTo ?? null);
  if (!banked && coinTo === null) {
    if (amountMinor > 0) {
      business.addPayrollArrear({ workerKey, amountMinor, at: WorldClockApi.getNow().rawValue() });
    }
    return { ok: false, reason: 'no-account', detail: workerKey };
  }
  // ⭐ The arrears are CLAIMED before the wage moves (money-sweep D3): taken
  // off the book synchronously, so a second settlement for this worker
  // running meanwhile cannot pay them again; put back as they were when
  // this payment does not land. `house payroll` claims only as much as it
  // pays (Q3): the rest stays owed.
  const claimed = business.getPayrollArrears().filter((a) => a.workerKey === workerKey);
  const owedTotal = claimed.reduce((sum, a) => sum + a.amountMinor, 0);
  const arrearsOwed = business.settlePayrollArrears(
    workerKey,
    opts.arrearsUpTo === undefined ? owedTotal : Math.min(owedTotal, opts.arrearsUpTo),
  );
  let restored = false;
  const restoreArrears = (): void => {
    if (restored) return;
    restored = true;
    if (arrearsOwed === owedTotal) {
      for (const a of claimed) business.addPayrollArrear(a);
    } else if (arrearsOwed > 0) {
      const oldest = Math.min(...claimed.map((a) => a.at));
      business.addPayrollArrear({ workerKey, amountMinor: arrearsOwed, at: oldest });
    }
  };
  try {
    // Paid out of coffers and into the same ones, it clears with nothing in them.
    const comesBack = payee === account;
    return await payClaimedWage(business, account, workerKey, amountMinor, arrearsOwed, restoreArrears, category, memo, coinTo, comesBack);
  } catch (err) {
    restoreArrears();
    throw err;
  }
}

/** How {@link payHouseWageImpl} may pay — set by the caller that knows. */
interface WageOptions {
  /**
   * The worker's own body, present to take a wage in coin when they have no
   * account (Q2). Absent: an unbanked worker is owed it (PG6).
   */
  coinTo?: (Stuff & Container) | null;
  /** Claim at most this much of the worker's arrears (`house payroll`, Q3). */
  arrearsUpTo?: number;
}

/**
 * ⭐⭐ `house payroll` (money-sweep Q3): the house pays only someone on its
 * roster or somebody it still owes, and only up to what it owes them — the
 * wages on its book in arrears. Paying more than is owed is a bonus, and a bonus is for whoever
 * appointed the payer, not the payer's own say-so. Only whoever keeps the
 * house pays from it. Refusals THROW, worded by their rows: `not-keeper`,
 * `payroll-not-on-roster`, `payroll-over-owed`.
 */
async function payrollImpl(
  business: BusinessStuff,
  worker: Stuff,
  amountMinor: number,
): Promise<WagePayment> {
  // ⭐ Whoever pays from the house keeps it — its staff or its proprietor
  // (P5: the house decides, not the verb that asked). A member's seat reads
  // the books and writes nothing.
  const payer: unknown = ExecutionContextApi.getActor();
  const keeps =
    payer instanceof Stuff &&
    (business.employsAsStaff(payer) || (await business.hasProprietor(payer)));
  if (!keeps) throw new Refusal('not-keeper', { window: business });
  const workerKey = worker.getIdentityPath() ?? '';
  const name = worker.getPresentation();
  const owed = business.arrearsOwedTo(workerKey)?.amountMinor ?? 0;
  const onRoster =
    business.employs(worker) ||
    business.getRosterAssignments().some((a) => a.assignee === workerKey);
  if (!onRoster && owed <= 0) throw new Refusal('payroll-not-on-roster', { worker: name });
  if (amountMinor > owed) {
    throw new Refusal('payroll-over-owed', {
      worker: name,
      owed: Money.of(owed, BankingApi.compactCurrency()).renderSignFixed(),
    });
  }
  return payHouseWageImpl(business, workerKey, 0, 'wages', 'wage', {
    arrearsUpTo: amountMinor,
    coinTo: MixinApi.isContainer(worker) ? worker : null,
  });
}

/** {@link payHouseWageImpl}'s money half — the arrears already claimed off the book. */
async function payClaimedWage(
  business: BusinessStuff,
  account: string,
  workerKey: string,
  amountMinor: number,
  arrearsOwed: number,
  restoreArrears: () => void,
  category: PnlCategoryArg,
  memo: string,
  coinTo: (Stuff & Container) | null,
  comesBack: boolean,
): Promise<WagePayment> {
  const due = amountMinor + arrearsOwed;
  const currency = BankingApi.compactCurrency();
  if (due <= 0) return { ok: true, paidMinor: 0, drewMinor: 0, discharged: [], inCoin: coinTo !== null };
  let drewMinor = 0;
  let held = BankingApi.balanceOf(account).minor;
  if (!comesBack && held < due) {
    const shortfall = due - held;
    const counter = BankingApi.branchOf(business.getBanksAt());
    if (counter) {
      const drawn = await ContractApi.issueLoan({
        borrower: business,
        counter,
        principalMinor: shortfall,
        rung: 2,
      });
      if (drawn.ok) {
        drewMinor = drawn.advanced;
        held = BankingApi.balanceOf(account).minor;
      } else {
        restoreArrears();
        await refuseWage(business, workerKey, amountMinor, held, due, drawn.detail);
        return { ok: false, reason: 'insufficient-funds', detail: drawn.detail };
      }
    }
    if (held < due) {
      restoreArrears();
      await refuseWage(business, workerKey, amountMinor, held, due, 'no bank to draw on');
      return { ok: false, reason: 'insufficient-funds', detail: 'no bank to draw on' };
    }
  }
  if (coinTo !== null) {
    // The wage in coin, whole or nothing (D4): the house's account to the
    // worker's hands in one conversion.
    await BankingApi.disburse(account, coinTo, Money.of(due, currency), category === 'piecework' ? 'piecework' : 'wages');
  } else {
    await BankingApi.payWage(account, workerKey, Money.of(due, currency), category, memo, business.getAccountPath());
  }
  const discharged = await wageLanded(workerKey, due);
  return { ok: true, paidMinor: due, drewMinor, discharged, inCoin: coinTo !== null };
}

/** ⭐ A wage has landed on a worker, on whichever path: their Arrival Note, if one is open, discharges. */
async function wageLanded(workerKey: string, due: number): Promise<string[]> {
  // ⭐ A wage in coin is a wage that landed (Treasury Credit Act 3.1:
  // "forgiven when the character's first wage lands") — the Note discharges
  // on either path (money-sweep W9; W5 had skipped it for coin).
  const currency = BankingApi.compactCurrency();
  const discharged = await ContractApi.onWageLanded(workerKey);
  if (discharged.length > 0) {
    const worker = StuffApi.findByTemplatePath(workerKey);
    if (worker && PlayerApi.isAvatarStuff(worker)) {
      MessageApi.scene(worker)
        .topic('act.deed')
        .toSelf(
          Mml.compose`Your first wage has landed — ${Money.of(due, currency).render()} — and with it your Arrival Note is discharged. The balance is yours; nothing is owed.`,
        )
        .send();
    }
  }
  return discharged;
}

/** What a line calls a worker, in the world or not. */
async function workerName(workerKey: string): Promise<string> {
  const live = StuffApi.findByTemplatePath(workerKey);
  if (live) return live.getPresentation();
  const stored = PlayerApi.isAvatarIdentityPath(workerKey)
    ? await PlayerApi.storedNameOf(workerKey.slice(AVATAR_IDENTITY_PREFIX.length))
    : null;
  return stored ?? 'a worker';
}

/** Record an unpaid wage as an arrear and tell whoever runs the house. */
async function refuseWage(
  business: BusinessStuff,
  workerKey: string,
  amountMinor: number,
  heldMinor: number,
  dueMinor: number,
  why: string,
): Promise<void> {
  // The arrear is the NEW wage only — what was already owed stays owed.
  // (`house payroll` pays arrears alone — a new wage of 0, which is no
  // arrear: the book read "Iffy: 0 zorkmids" in the W8 drive.)
  if (amountMinor > 0) {
    business.addPayrollArrear({ workerKey, amountMinor, at: WorldClockApi.getNow().rawValue() });
  }
  const currency = BankingApi.compactCurrency();
  const who = await workerName(workerKey);
  const owed = Money.of(dueMinor, currency).render();
  const proprietorKey = business.getProprietor();
  const present = proprietorKey ? liveBodyOf(proprietorKey) : null;
  if (present !== null) {
    MessageApi.scene(present)
      .topic('act.deed')
      .toSelf(
        Mml.compose`Payroll refused: the house holds ${Money.of(heldMinor, currency).render()} and owes ${who} ${owed}; no working-capital line — ${why}. The wage stands on the book until the house can pay it.`,
      )
      .send();
    return;
  }
  // ⭐ A message to a proprietor who is away (Commerce Act 2.2), and to whoever
  // runs a house that has no single one (owner, 2026-12-28): the holders of its
  // appointing authority, whose the money and the staff are to manage, or the
  // owners tied for the most of it when nobody controls it. Of a NEW wage
  // only: asked again about what is owed already, nothing has happened.
  if (amountMinor <= 0) return;
  const house = business.label();
  for (const keeper of await whoAnswersFor(business.getAppointingAuthority())) {
    await SocialApi.message(keeper, { who: house, reason: 'payroll-unpaid-notice', facts: { house, who, owed } });
  }
}

/** What `gameHours` of a time seat's work is worth, in minor units: exact to the hundredth (D14). */
function wageFor(position: Position, gameHours: number): number {
  return Math.round(BankingApi.money(position.wageRate).minor * gameHours);
}

/**
 * ⭐⭐ Is this shift's wage set aside before it is worked (alpha-money D9)? A
 * player's is, by the hour, at a house paid from its ground's coffers. Not
 * anybody else's: what they are paid comes straight back. Nor a company's, which
 * owes what it cannot pay and may borrow for it, as ever.
 */
function setsWageAside(business: BusinessStuff, position: Position | undefined, workerKey: string): position is Position {
  return (
    position !== undefined &&
    !business.getBanksAt() &&
    PlayerApi.isAvatarIdentityPath(workerKey) &&
    workerKey !== business.getProprietor() &&
    position.basis() === 'time' &&
    position.wageRate > 0
  );
}

/** What one shift is, to what is set aside for it. */
interface ShiftWorked {
  business: BusinessStuff;
  workerKey: string;
  position: Position;
  /** When it began, game seconds. */
  since: number;
}

/**
 * The ground's coffers set the shift's next hour aside, if they can, and if
 * `stands` says it is still worked. `ahead: 0` asks for what is worked already.
 */
async function setNextHourAside(
  { business, workerKey, position, since }: ShiftWorked,
  nowRaw: number,
  stands: () => boolean,
  ahead: 0 | 1 = 1,
): Promise<WageSetAside> {
  const coffers = await BankingApi.coffersOf(business.getAccountPath());
  // Ground nobody holds has none, and gives nobody work.
  const house = business.getOrganizationPath();
  if (coffers === null) return { covered: false, heldMinor: BankingApi.wageHeld(house, workerKey).minor };
  const hours = Math.max(0, nowRaw - since) / ONE_GAME_HOUR_S;
  return BankingApi.setWageAside({
    house,
    worker: workerKey,
    fromAccountId: coffers.accountId,
    since,
    earnedMinor: wageFor(position, hours),
    throughMinor: wageFor(position, hours + ahead),
    stands,
  });
}

/** When what is held for a shift runs out, game seconds: every minute before it is the worker's to work. */
function heldUntil(position: Position, since: number, heldMinor: number): number {
  return since + (heldMinor / wageFor(position, 1)) * ONE_GAME_HOUR_S;
}

/**
 * Pay a shift out of what was set aside for it, and send the rest back.
 * @nothing none was: the shift was settled already, or earned nothing.
 */
async function settleHeldWage(shift: Omit<ShiftWorked, 'position'>, earnedMinor: number, coinTo: (Stuff & Container) | null): Promise<WagePayment | null> {
  const { business, workerKey, since } = shift;
  const house = business.getOrganizationPath();
  if (BankingApi.wageHeld(house, workerKey).minor <= 0) return null;
  const paid = await BankingApi.payHeldWage({
    house,
    worker: workerKey,
    restToAccountId: await operatingAccountOfImpl(business),
    since,
    earnedMinor,
    coinTo,
  });
  if (paid.keptMinor > 0) {
    console.info(`EmploymentLogic: ${workerKey} has no account and was not there to be paid in coin — the wage is held for them, and paid as they next clock on at ${house}`);
    return { ok: false, reason: 'no-account', detail: workerKey };
  }
  if (paid.paidMinor <= 0) return null;
  const discharged = await wageLanded(workerKey, paid.paidMinor);
  return { ok: true, paidMinor: paid.paidMinor, drewMinor: 0, discharged, inCoin: paid.inCoin };
}

/** Can this house pay a player an hour in this seat? Only coffers are asked: a company pays as it always has. */
async function canPayAnHour(business: BusinessStuff, position: Position): Promise<boolean> {
  if (business.getBanksAt() || position.basis() !== 'time' || position.wageRate <= 0) return true;
  const coffers = await BankingApi.coffersOf(business.getAccountPath());
  return coffers !== null && BankingApi.balanceOf(coffers.accountId).minor >= wageFor(position, 1);
}

/**
 * Settle the wage for a completed shift — the shift-end (on→off transition)
 * is the pay milestone: a **lump of `rate × shift-hours`, once, at the
 * boundary** (not a continuous sweep). `employment` carries the
 * `onShiftSince` stamp (captured before the caller clears it) and
 * `offTimeRaw` is the shift-end instant, so an early clock-out just pays the
 * partial. Skips the proprietor's own cover Employment (unpaid by
 * construction — no self-wage). Reads the game clock only via the passed
 * `offTimeRaw`, so a paused world (frozen clock) accrues nothing.
 *
 * The employer account keys on the **Business path** (not the venue), so
 * order income and shift wages settle on one account.
 */
async function settleShiftWageImpl(
  business: BusinessStuff,
  employeeKey: string,
  employment: Employment,
  offTimeRaw: number,
  opts: { tell?: boolean; coinTo?: (Stuff & Container) | null } = {},
): Promise<WagePayment | null> {
  const onSince = employment.onShiftSince;
  if (onSince == null) return null; // never actually on shift
  if (!employeeKey) return null;
  // Unpaid cover: the proprietor tending their own bar draws no wage.
  if (employeeKey === business.getProprietor()) return null;

  const position = business.getPosition(employment.positionKey);
  if (!position || position.wageRate <= 0) return null;
  // A non-time basis accrues no shift wage (piecework pays per attributed
  // settlement, share-of-flow at the revenue split). With no authored
  // non-time Position, behavior is byte-identical to before.
  if (position.basis() !== 'time') return null;

  const gameHours = (offTimeRaw - onSince) / ONE_GAME_HOUR_S;
  if (setsWageAside(business, position, employeeKey)) {
    const shift = { business, workerKey: employeeKey, since: onSince };
    return settleHeldWage(shift, Math.max(0, wageFor(position, gameHours)), opts.coinTo ?? null);
  }
  if (gameHours <= 0) return null;
  // The authored wage is whole zorkmids an hour; the accrual is exact to the
  // hundredth (money's unit, D14).
  const amount = wageFor(position, gameHours);
  if (amount <= 0) return null;

  // A worker who is not a player (the terminal clerk, the bar cast) is paid
  // into the coffers of the ground they work on (alpha-money D6); a player who
  // hasn't opened an account is paid in coin when present (`coinTo`, Q2), else
  // is owed it on the book (PG6) — never silently signed up.
  // The one way a house pays (D18): arrears first, a working-capital draw
  // where earned, else a refusal on the book.
  const paid = await payHouseWageImpl(business, employeeKey, amount, 'wages', 'wage', { coinTo: opts.coinTo ?? null });
  // ⭐ A refused wage is a FACT the payroll reports; what to do about it is
  // the worker's decision (sugar D10) — a person is told, a hand past what
  // they will stand walks off. Both shift ends (the roster tick and
  // `clock off`) come through here.
  // ⚠ A settle at LEAVING tells nobody: the worker is being unloaded or has
  // gone, and loading them back to hear it would undo the leaving. The
  // arrear stands on the book either way.
  if (!paid.ok && paid.reason === 'insufficient-funds' && opts.tell !== false) {
    await reportRefusedWage(business, employeeKey, offTimeRaw);
  }
  if (!paid.ok && paid.reason === 'no-account') {
    console.info(
      `EmploymentLogic: ${employeeKey} has no account and was not there to be paid in coin — ` +
        `the wage stands on ${business.getTemplatePath() ?? '?'}'s book, paid at their next clock on or off`,
    );
  }
  return paid;
}

/**
 * A wage the house could not pay, put to the worker whose wage it is: a
 * person is told what stands owed, a hand past what they will stand walks
 * off ({@link Employed.onWageRefused}).
 */
async function reportRefusedWage(business: BusinessStuff, employeeKey: string, atRaw: number): Promise<void> {
  const owed = business.arrearsOwedTo(employeeKey);
  // ⭐ LOADED on use, not looked up: a hand on a holding nobody is
  // standing in is not resident, and a resident-only read skipped their
  // decision forever — the island estate ran 2170 zorkmids into arrears
  // with every hand still on shift (sugar drive 7). A player is only
  // told while they are here; an offline body is never loaded for it.
  let worker: Stuff | null | undefined;
  if (PlayerApi.isAvatarIdentityPath(employeeKey)) {
    worker = StuffApi.findByTemplatePath(employeeKey);
  } else {
    worker = await StuffApi.singleton(employeeKey).catch(() => null);
  }
  if (owed && worker && MixinApi.isEmployed(worker)) {
    await worker.onWageRefused(business, owed.amountMinor, owed.oldestAtS, atRaw);
  }
}

/**
 * Pay a per-settlement (piece-rate) employee for `units` attributed
 * settlements: `units × rate` as a `wage`-kind posting, category
 * `piecework` (labor income — the wage-vs-draw tax wedge stays a *kind*
 * distinction; the P&L line is the piece-rate's own). Verifies the
 * participant relationship first: a stored, non-terminal Employment at
 * this business whose Position basis is `per-settlement`.
 */
async function settlePieceworkImpl(
  business: BusinessStuff,
  employeeKey: string,
  units: number,
): Promise<void> {
  if (!Number.isInteger(units) || units <= 0) {
    throw new Error('EmploymentLogic.settlePiecework: units must be positive');
  }
  const businessPath = business.getOrganizationPath();
  const actor = StuffApi.findByTemplatePath(employeeKey);
  if (!actor || !MixinApi.isEmployed(actor)) {
    throw new Error('EmploymentLogic.settlePiecework: no such employee');
  }
  const employment = (actor as EmployedActor).getEmployment(businessPath);
  if (!employment || TERMINAL.includes(employment.status)) {
    throw new Error(
      'EmploymentLogic.settlePiecework: no live employment at this business',
    );
  }
  const position = business.getPosition(employment.positionKey);
  if (!position || position.basis() !== 'per-settlement') {
    throw new Error(
      'EmploymentLogic.settlePiecework: the position is not piece-rate',
    );
  }
  // The authored piece rate is whole zorkmids (D14).
  const rate = BankingApi.money(position.compensation?.rate ?? 0).minor;
  const amount = units * rate;
  if (amount <= 0) return;
  const account = await operatingAccountOfImpl(business);
  if ((await BankingApi.receivingAccountOf(employeeKey, business.getAccountPath())) === null) {
    throw new Error(
      'EmploymentLogic.settlePiecework: the employee has no account to be ' +
        'paid into (players open their own at a branch)',
    );
  }
  await BankingApi.payWage(
    account,
    employeeKey,
    Money.of(amount, BankingApi.compactCurrency()),
    'piecework',
    'piecework',
    business.getAccountPath(),
  );
}

/**
 * The share-of-flow splits for a revenue moment at `business`: one
 * remittance split per non-terminal Employment whose Position basis is
 * `share-of-flow` (`floor(share × amount)`, category `commission`, to the
 * holder's primary account), capped so Σ splits < amount. Empty for all
 * shipped content (no authored Position carries the basis) — the
 * consignment-split trick, now nameable on an employment arrangement.
 * Holders come off the business's own employee roster, viewer-blind — the
 * AUTHORED roster cannot serve as the index (share-of-flow needs no roster
 * slot), which is why the employment logic keeps a roster of its own.
 */
async function flowSplitsForImpl(
  business: BusinessStuff,
  amountMinor: number,
): Promise<RemittanceSplit[]> {
  if (amountMinor <= 0) return [];
  const businessPath = business.getOrganizationPath();
  const holders = employeesOfImpl(businessPath);
  const splits: RemittanceSplit[] = [];
  let total = 0;
  for (const holder of holders) {
    const employment = holder.getEmployment(businessPath);
    if (!employment || TERMINAL.includes(employment.status)) continue;
    const position = business.getPosition(employment.positionKey);
    if (!position || position.basis() !== 'share-of-flow') continue;
    const share = position.compensation?.share ?? 0;
    const cut = Math.floor(amountMinor * share);
    if (cut <= 0) continue;
    if (total + cut >= amountMinor) break; // Σ splits stays below the flow
    const holderKey = holder.getIdentityPath() ?? '';
    if (!holderKey) continue;
    // A holder who is not a player is paid into their ground's coffers; a
    // player with no account is skipped (never silently signed up — the
    // split simply doesn't fire until they open one).
    const account = await BankingApi.receivingAccountOf(holderKey, business.getAccountPath());
    if (!account) continue;
    splits.push({
      accountId: account,
      amount: Money.of(cut, BankingApi.compactCurrency()),
      category: 'commission',
    });
    total += cut;
  }
  return splits;
}

/**
 * EmploymentLogic — the hot-reloadable logic singleton behind
 * {@link EmploymentApi}.
 *
 * Lives at `/platform/idea/api/employment` (a stateless `Stuff` singleton, no backing
 * `Template`); `EmploymentApi`'s statics forward here via
 * `StuffApi.singletonSync`. The Business index + all mutation logic live in
 * module-private functions (the `CorpoLogic` / `CraftingLogic` precedent),
 * so there are no intra-singleton `this.x()` calls to trip the gate. Each
 * public method carries the `FromModule` gate.
 *
 * @internal
 */
@Unshadowable
export class EmploymentLogic extends ApiLogic {
  /**
   * Has `who` an application waiting at `organizationPath` — a hire under
   * it with a seat still waiting? Asked by the organization of itself
   * ({@link OrganizationAskingOfItself}), read through the kept transport.
   */
  @CallSecurity(OrganizationAskingOfItself)
  public async awaitsApplicationAt(organizationPath: string, who: string): Promise<boolean> {
    return (await hiresFiledUnder('applicant', who)).some(
      (h) => h.organization === organizationPath && (h.data.awaiting ?? []).some((key) => key !== ''),
    );
  }

  /**
   * ⭐ **The businesses standing** (sweep-2 K8), kept current by the houses
   * themselves: `''` all of them, `loc:<path>` by what they operate,
   * `prop:<path>` by the person or house that owns them, and `headed` those an
   * office, a seat, a committee or their owners' table heads. A house reports itself
   * when it stands up, goes, or is pointed somewhere else.
   */
  static readonly BUSINESSES: TrackedDeclaration<Stuff> = {
    name: 'employment.businesses',
    storage: 'index',
    feed: {
      kind: 'derived',
      from: Mixins.Business,
      reads: [
        'BusinessMixin.operatingLocations',
        'OrganizationMixin.appointingAuthority',
        'OrganizationMixin.proprietorPath',
      ],
      keysOf: (house) => {
        if (!MixinApi.isBusiness(house)) return [];
        const keys = ['', ...house.getOperatingLocations().map((l) => `loc:${l}`)];
        const proprietor = house.getProprietor();
        if (proprietor) keys.push(`prop:${proprietor}`);
        else if (house.getAppointingAuthority() !== null) keys.push('headed');
        return keys;
      },
    },
    lifetime: 'live',
    rebuild: () => StuffApi.findByMixin(Mixins.Business).map((member) => ({ member })),
    readers: EmploymentLogicOnly,
  };

  /**
   * ⭐ **The organizations standing, by what they are called** — each under
   * the first letters of every word it answers to and the last segment of
   * its path, so a name somebody typed reads the few it could mean
   * ({@link nameKeysOf}) — and under each person its roster names
   * (`hand:<path>`), who may hold a seat with no record of their own. Kept current by
   * the organization: its name, its roster, its arrival, its going.
   */
  static readonly ORGANIZATIONS: TrackedDeclaration<Stuff> = {
    name: 'employment.organizations',
    storage: 'index',
    feed: {
      kind: 'derived',
      from: Mixins.Organization,
      reads: ['OrganizationMixin.name', 'OrganizationMixin.rosterSlots'],
      keysOf: (org) =>
        MixinApi.isOrganization(org) ? [...nameKeysOf(org), ...org.getRosterAssignments().map((a) => `hand:${a.assignee}`)] : [],
    },
    lifetime: 'live',
    rebuild: () => StuffApi.findByMixin(Mixins.Organization).map((member) => ({ member })),
    readers: EmploymentLogicOnly,
  };

  /**
   * ⭐⭐ **Who works where** (sweep-2 K9) — identities by the organization
   * they hold a record at (`<organization>`), terminal records included (an
   * exit has to be *visible* to suppress the authored roster entry; see
   * `holdersByPositionImpl`), and by the seat they hold now
   * (`<organization>#<position>`).
   *
   * Kept current by the worker: every write of their records reports them. ⚠ A
   * RELATION: somebody who is not loaded has not left. Their entry stands
   * when they unload (D6), if they have a record to come back from; one with
   * none leaves, and is back when their place stands them up again. ⚠ Until the
   * next restart: the rebuild walks who is loaded, so somebody unloaded when it
   * ran is listed once they load. The nightly wipe takes the records, and every
   * unloaded entry with them (D213).
   */
  static readonly ROSTER: TrackedDeclaration<Stuff | string> = {
    name: 'employment.roster',
    storage: 'index',
    feed: {
      kind: 'derived',
      from: Mixins.Employed,
      reads: ['EmployedMixin._employments'],
      keysOf: (worker) => {
        if (!MixinApi.isEmployed(worker)) return [];
        return worker
          .getEmployments()
          .flatMap((r) =>
            TERMINAL.includes(r.status) ? [r.organizationPath] : [r.organizationPath, seatKey(r.organizationPath, r.positionKey)],
          );
      },
    },
    lifetime: 'relation',
    rebuild: () => StuffApi.findByMixin(Mixins.Employed).map((member) => ({ member })),
    readers: EmploymentLogicOnly,
  };

  /** See {@link EmploymentApi.employeesOf}. */
  @CallSecurity(EmploymentApiCallers)
  public employeesOf(organizationPath: string): readonly string[] {
    return organizationPath ? workersUnder(organizationPath) : [];
  }

  /** See {@link EmploymentApi.rosteredBy}. */
  @CallSecurity(EmploymentApiCallers)
  public rosteredBy(identityPath: string): readonly Stuff[] {
    return rosteringOf(identityPath);
  }

  /** See {@link EmploymentApi.couldHold}. */
  @CallSecurity(EmploymentApiCallers)
  public async couldHold(ref: PrincipalRef | null): Promise<readonly string[]> {
    return authorityCandidates(ref);
  }

  /** See {@link EmploymentApi.findOrganization}. */
  @CallSecurity(EmploymentApiCallers)
  public findOrganization(asked: string): Stuff | null {
    return findOrganizationImpl(asked);
  }

  /**
   * See {@link EmploymentApi.resolveOrganization}.
   * @nothing no organization answers the words — the caller refuses with its own reason
   */
  @CallSecurity(EmploymentApiCallers)
  public async resolveOrganization(asked: string): Promise<Stuff | null> {
    const named = asked.trim();
    if (named === '') return null;
    // ⭐ A path is followed at the act (load on use); a name resolves among
    // the live organizations by the one naming rule.
    return named.startsWith('/') ? organizationAt(named) : EmploymentApi.findOrganization(named);
  }

  /** See {@link EmploymentApi.organizationNamed}. */
  @CallSecurity(EmploymentApiCallers)
  public organizationNamed(text: string, paths: readonly string[]): NameAnswer<string> {
    return GrammarApi.nameAmong(
      text,
      [...new Set(paths)].map((path) => {
        const body = StuffApi.findByTemplatePath(path);
        const label = body ? (MixinApi.isOrganization(body) ? body.label() : body.getPresentation()) : (path.split('/').pop() ?? path);
        const key = organizationAddress(path).split('/').pop() ?? '';
        return { value: path, keywords: [label, key, key.replace(/-/g, ' ')].filter((k) => k !== '').map((k) => k.toLowerCase()), title: label };
      }),
    );
  }

  /** See {@link EmploymentApi.workingBand}. */
  @CallSecurity(EmploymentApiCallers)
  public async workingBand(person: Stuff, discipline: string): Promise<CompetenceBandName> {
    if (!MixinApi.isAdvancing(person)) return CompetenceBand.FLOOR;
    // ⭐ A band that decides work, read as the world: what leaves is the band
    // the order or the hiring decision runs on, never the transcript.
    return AccessApi.asWorld('work', () => person.competenceBandFor(discipline));
  }

  /** The recurring game-time tick handle (runtime-only; re-armed on reload). */
  private rosterHandle: ClockHandle | null = null;

  /**
   * The roster maintenance pass (ungated private — the gated public
   * `tickRoster` and the schedule callback both delegate here, so no
   * intra-singleton gated `this.x()` call trips the gate). Enumerates every
   * Business, evaluates each roster assignment against the game clock, and
   * maintains the assignee's stored `Employment.status`:
   *
   *   - **lazy-materialize** a record from the assignment (the roster is the
   *     single source of truth — the seeds carry no employment block);
   *   - **off→on**: stamp `onShiftSince = now`;
   *   - **on→off**: settle the shift wage off the captured record *before*
   *     clearing `onShiftSince`, then flip to off-shift.
   *
   * A `quit` / `fired` record is left alone (an explicit exit is never
   * resurrected by the seed roster).
   */
  private runTick(): void {
    const now = WorldClockApi.getNow();
    const date = DefaultCalendar.singleton().decompose(now);
    const nowRaw = now.rawValue();
    for (const business of businessesUnder('')) {
      this.tickBusiness(business, date, nowRaw);
      this.standUpHouse(business);
      this.setHoursAside(business, nowRaw);
      // The closed sign — an async read of the snapshot clocks, written
      // back onto the house for the sync reads (counters, the book).
      void closedSignImpl(business).catch((err) =>
        console.error('EmploymentLogic: the closed-sign pass failed', err),
      );
    }
  }

  /**
   * ⭐ One business's roster pass — the body `runTick` runs for each, split
   * out so a **single venue** can be brought current without walking the
   * realm.
   *
   * ⚠⚠ **Why it had to be splittable.** The roster is resolved against the
   * assignees that are LIVE at the moment of the pass, and cast NPCs are
   * spawned lazily by residency when a player arrives — so at boot the pass
   * skips them (`… is not live`) and nothing re-runs it when they appear.
   * The result, found by driving the Hearthworks cookhouse: the cook stands
   * at his own hearth with **no employment record at all**, so nothing
   * marks `fulfills`, and `order` answers *"There's no one on hand to
   * make that"* — until the next scheduled tick, a whole game-hour later.
   *
   * `ensureOperatorAt` was already written to prevent exactly this ("a cold
   * venue's first customer must find the roster already on shift") but it
   * returned EARLY when the business was already live, so the one venue that
   * needed the pass never got it. It calls this now.
   */
  /**
   * Where each round (assignee + seat) was last moved to while on shift —
   * so a station change mid-shift moves them, and an unchanged one does
   * not. A cache: empty after a restart, which re-moves once.
   */
  private shiftStations = new Map<string, { slot: number; at: string }>();
  /** Off-shift rounds parked since this process started (the restart re-park). */
  private parkedOff = new Set<string>();

  /**
   * ⭐ A house that is lent an opening advance opens its account at its first
   * roster pass (front-page D31): the read that asks for the advance, and so
   * posts the house's opening orders — at boot, with nobody inside, rather
   * than at whatever first touches the account. Once a stand-up, by the
   * house's own word ({@link BusinessTrade.takeOpeningAsk}); the
   * advance's own once-test makes every later stand-up (a restart) a no-op,
   * and a treasury that cannot lend it yet is asked again at the next touch.
   */
  private standUpHouse(business: BusinessStuff): void {
    const path = business.getOrganizationPath();
    if (!path || !business.takeOpeningAsk()) return;
    void operatingAccountOfImpl(business).catch((err) =>
      console.error(`EmploymentLogic: ${path} could not open its account at its stand-up`, err),
    );
  }

  /**
   * ⭐⭐ The next hour of every player on shift here is set aside before they work
   * it (alpha-money D9). On the hour and not in {@link tickBusiness}, which an
   * order or a look also runs.
   */
  private setHoursAside(business: BusinessStuff, nowRaw: number): void {
    if (business.getBanksAt()) return;
    for (const worker of employeesOfImpl(business.getOrganizationPath())) {
      void this.carryShiftOn(worker, business, nowRaw).catch((err: unknown) => CommandApi.reportFailure(err));
    }
  }

  /**
   * ⭐⭐ Set `worker`'s next hour aside, and where the coffers cannot, say when their
   * shift ends. An hour already held is theirs to work: they are left to it, and
   * asked again ONCE, at the moment it is used up. Money put in by then, or by the
   * next tick, carries them on; else the shift ends there, paid for what it held.
   */
  private async carryShiftOn(worker: EmployedActor, business: BusinessStuff, nowRaw: number): Promise<void> {
    // A body nobody is in is not working: whoever comes back to it, or puts it
    // away, ends the shift it was left on.
    if (worker.isDestroyed() || !PlayerApi.isAvatarStuff(worker) || !worker.hasLiveSession()) return;
    const house = business.getOrganizationPath();
    const employment = worker.getEmployment(house);
    const workerKey = worker.getIdentityPath() ?? '';
    const position = employment && business.getPosition(employment.positionKey);
    if (!employment?.isOnShift() || employment.onShiftSince === null || !setsWageAside(business, position, workerKey)) return;
    const since = employment.onShiftSince;
    const stands = (): boolean => !worker.isDestroyed() && worker.getEmployment(house)?.onShiftSince === since;
    const { covered, heldMinor } = await setNextHourAside({ business, workerKey, position, since }, nowRaw, stands);
    if (covered || !stands()) return;
    const until = heldUntil(position, since, heldMinor);
    // Under a second is the clock's own rounding, and no time to work in.
    if (until - nowRaw >= 1) {
      // One wake, and the worker holds it: it goes with them. ⚠ No world keeps one
      // across a stop, so whoever comes back to their shift arranges it again.
      const tag = `last-hour:${house}`;
      WorldClockApi.cancelByTag(tag, worker);
      WorldClockApi.at(
        Quantity.of(until, 's'),
        () => void this.heldRanOut(worker, business, since).catch((err: unknown) => CommandApi.reportFailure(err)),
        { host: worker, tag, system: 'roster' },
      );
      return;
    }
    await this.endShiftPaid(worker, business, employment, nowRaw);
    const said = await CommandApi.wordReason('shift-ended-unfunded', {});
    if (said !== null) MessageApi.scene(worker).topic('act.deed').toSelf(said.line).send();
  }

  /**
   * The moment what was held for the shift begun at `since` was to be used up.
   * Clocked off since, on another shift, or carried on by a pass: nothing to do.
   */
  private async heldRanOut(worker: EmployedActor, business: BusinessStuff, since: number): Promise<void> {
    const house = business.getOrganizationPath();
    const employment = worker.isDestroyed() ? undefined : worker.getEmployment(house);
    if (employment?.onShiftSince !== since) return;
    const position = business.getPosition(employment.positionKey);
    const held = BankingApi.wageHeld(house, worker.getIdentityPath() ?? '').minor;
    const now = WorldClockApi.getNow().rawValue();
    if (position && heldUntil(position, since, held) - now < 1) await this.carryShiftOn(worker, business, now);
  }

  /**
   * ⭐⭐ End `worker`'s shift and pay it. CLAIMED before the wage moves
   * (money-sweep D3): ended with no await since the caller found it standing,
   * then settled off the captured record, which still carries `onShiftSince`.
   * One shift, one wage. Judged at its end (sanitation D21).
   */
  private async endShiftPaid(worker: EmployedActor, business: BusinessStuff, employment: Employment, nowRaw: number): Promise<WagePayment | null> {
    business.endShift(worker);
    let wage: WagePayment | null;
    try {
      // ⭐ The worker's own hands, for a wage in coin (Q2, PG6).
      const coinTo = MixinApi.isContainer(worker) ? worker : null;
      wage = await settleShiftWageImpl(business, worker.getIdentityPath() ?? '', employment, nowRaw, { coinTo });
    } catch (err) {
      // The wage did not move: the shift stands as it was (the hours
      // stood are real — a defect must not swallow them).
      business.beginShift(worker, employment.onShiftSince ?? nowRaw);
      throw err;
    }
    // One beat, read off the places its seat keeps. A failed reading never undoes a shift.
    await worker
      .judgeShift(employment.organizationPath, employment.positionKey)
      .catch((err: unknown) => console.error('EmploymentLogic: the shift was not judged', err));
    return wage;
  }

  /** Rounds whose hand is being fetched to a stop — one load at a time. */
  private fetching = new Set<string>();

  private tickBusiness(
    business: BusinessStuff,
    date: ReturnType<InstanceType<typeof DefaultCalendar>['decompose']>,
    nowRaw: number,
  ): void {
    const businessPath = business.getOrganizationPath();
    if (!businessPath) return;
    // A closed house runs no shifts (D16): the sign is a state, not an
    // absence — the roster stands, nobody is put on it.
    if (business.isClosed()) return;
    const roster = business.getRoster();
    // ⭐ The house's local season rides the clock (storage-and-ice D20):
    // read only by a season-bound window, so every other roster is as it was.
    const clock = { ...date, season: this.seasonOf(business, nowRaw) };
    // ⭐⭐ A ROUND is roster slots (repair D13): one assignee holding one
    // seat on several slots is ONE shift — on at the first slot that says
    // so, off at the last — and the station follows the hour. Evaluated
    // per assignee, never per slot: two slots evaluated apart had a later
    // slot's off-turn end the shift an earlier slot had just begun.
    const rounds = new Map<string, RosterAssignment[]>();
    for (const assignment of roster.getAssignments()) {
      const key = `${assignment.assignee}\u0000${assignment.positionKey}`;
      const slots = rounds.get(key);
      if (slots) slots.push(assignment);
      else rounds.set(key, [assignment]);
    }
    // ⭐ One person, one record per house (culture-language W8): a hand who
    // holds two seats here — Bev tends the Friday swing and keeps the
    // weekend's stock — is on shift while ANY of her slots is, so the round
    // of a seat whose slot is not on leaves her alone. And a record in a seat
    // she is not rostered for is the proprietor's cover (`reconcileCover`
    // owns it), never a round's.
    const onNow = new Set<string>();
    const rosteredSeats = new Map<string, Set<string>>();
    for (const a of roster.getAssignments()) {
      if (roster.evaluate(a, clock) === 'on-shift') onNow.add(a.assignee);
      const seats = rosteredSeats.get(a.assignee) ?? new Set<string>();
      seats.add(a.positionKey);
      rosteredSeats.set(a.assignee, seats);
    }
    for (const [roundKey, slots] of rounds) {
      const assignment = slots[0]!;
      const actor = StuffApi.findByTemplatePath(assignment.assignee);
      if (!actor) {
        // ⭐ A hand who is not resident is fetched only when the stop the
        // clock has him at IS — somebody is there to see him (found by the
        // potash drive: the ash-man was evicted from home, so his round
        // ran with nobody on it). Load on use, from the observer's side:
        // never a load for a stop nobody stands in.
        const due = slots.find((a) => roster.evaluate(a, clock) === 'on-shift');
        if (due?.station && StuffApi.findByTemplatePath(due.station) && !this.fetching.has(roundKey)) {
          this.fetching.add(roundKey);
          const station = due.station;
          // ⚠ The station may still be standing up — staging its `cast:`,
          // which may be this very hand. Wait for it to be established (the
          // singleton door), then take him through the same door — it returns
          // the one its cast brought, if it did: a fetch beside the cast line
          // stood a SECOND of him (#313).
          void StuffApi.singleton<Stuff>(station)
            .then(() => StuffApi.singleton<Stuff>(assignment.assignee))
            .then(() => this.tickBusiness(business, date, nowRaw))
            .catch((err) => console.warn(`EmploymentLogic: could not fetch ${assignment.assignee} to ${due.station}:`, err))
            .finally(() => this.fetching.delete(roundKey));
          continue;
        }
      }
      if (!actor || !MixinApi.isEmployed(actor)) {
        console.warn(
          `EmploymentLogic: roster ${businessPath}/${assignment.positionKey} — ` +
            `assignee ${assignment.assignee} ${actor ? 'is not Employed' : 'is not live'}`,
        );
        continue;
      }
      const employed = actor as EmployedActor;

      const emp = business.ensureRostered(
        employed,
        assignment.positionKey,
        nowRaw,
      );
      // ⭐ An exit is an exit (#392): a hand who quit or was dismissed is
      // dealt nothing and put on no shift. They are off shift for good, so
      // where they are is their own hours' to say, like any hand's off shift
      // — a visit still brings them in, and a restart that stood them up in
      // the room takes them out of it again.
      if (TERMINAL.includes(emp.status)) {
        if (!employed.isOnShift() && employed.offShiftPlacement().kind !== 'stays') {
          void placeOffShift(actor).catch((err) =>
            console.error('EmploymentLogic: placing a hand who has gone failed', err),
          );
        }
        continue;
      }
      // A roster-materialized purchasing NPC is dealt its house card
      // (3d). Idempotent on the inventory — a restored hand carries the
      // card it was dealt (an unstamped good rides its holder's record)
      // — so this is a no-op on every tick but the first. Fire-and-
      // forget like the wage settle below.
      void issueHouseCardImpl(
        business,
        actor,
        assignment.positionKey,
      ).catch((err) =>
        console.error('EmploymentLogic: house card issue failed', err),
      );
      if (!rosteredSeats.get(assignment.assignee)?.has(emp.positionKey)) continue;

      // The slot the clock is in now — the first in file order (the
      // overlap is refused by `lint:openings`). `Roster.evaluate` per slot
      // stays the ONE on-test (repair P4: a season-aware clock rides it).
      const onSlot = slots.find((a) => roster.evaluate(a, clock) === 'on-shift') ?? null;
      // Another of her seats has her now: that round moves her.
      if (!onSlot && onNow.has(assignment.assignee)) continue;
      const slotIndex = onSlot ? slots.indexOf(onSlot) : -1;
      const desired = onSlot ? 'on-shift' : 'off-shift';
      const currentlyOn = emp.status === 'on-shift';
      const moveTo = (slot: RosterAssignment): void => {
        void moveForShift(business, slot, actor, true).then((landed) => {
          // ⭐ Remember the slot and WHERE it landed — a stop that is not
          // standing falls back to the house's room, and is taken on a
          // later pass once it stands.
          if (landed) this.shiftStations.set(roundKey, { slot: slotIndex, at: landed });
        });
      };
      const was = this.shiftStations.get(roundKey);
      const stray =
        !!onSlot &&
        (!was || was.slot !== slotIndex || (!!onSlot.station && was.at !== onSlot.station));
      if (onSlot && !currentlyOn) {
        this.parkedOff.delete(roundKey);
        business.beginShift(employed, nowRaw);
        if (MixinApi.isEmployed(actor)) {
          actor.beginsShift();
          // ⭐ The shift's tally (sanitation D17): a seat that keeps places.
          void actor.openShiftTally(business.getOrganizationPath()).catch((err) =>
            console.error('EmploymentLogic: the shift tally did not open', err),
          );
        }
        moveTo(onSlot);
      } else if (onSlot && currentlyOn && stray) {
        // ⭐ Mid-shift, the hour moved the round to its next stop. A
        // restart re-moves once (the map starts empty).
        moveTo(onSlot);
        business.showShiftStatus(employed);
      } else if (
        desired === 'off-shift' &&
        !currentlyOn &&
        MixinApi.isEmployed(actor) &&
        actor.offShiftPlacement().kind !== 'stays'
      ) {
        // ⭐ Every tick (persistence-model D15): a visit window that opened
        // this hour brings the regular in; one that closed takes them out.
        this.parkedOff.add(roundKey);
        void placeOffShift(actor).catch((err) =>
          console.error('EmploymentLogic: placing an off-shift hand failed', err),
        );
      } else if (desired === 'off-shift' && !currentlyOn && !this.parkedOff.has(roundKey)) {
        // ⭐ The off-shift twin of the restart re-move: a hand already off
        // shift is parked once per process. Without it a restart left the
        // whole cast where the room's `cast:` spawned them — five people
        // around a bar one of them was working (owner, 2026-11-01).
        this.parkedOff.add(roundKey);
        void moveForShift(business, assignment, actor, false);
      } else if (desired === 'off-shift' && currentlyOn) {
        this.shiftStations.delete(roundKey);
        this.parkedOff.add(roundKey);
        // ⭐ Claimed, then paid (money-sweep D3): the shift ends first —
        // synchronously, so a `clock off` awaiting elsewhere finds it
        // settled — and the wage settles off the captured record (it still
        // carries `onShiftSince`) at this tick's instant.
        business.endShift(employed);
        void settleShiftWageImpl(
          business,
          assignment.assignee,
          emp,
          nowRaw,
        ).catch((err) =>
          console.error('EmploymentLogic: shift-wage settle failed', err),
        );
        // ⭐ The shift ends in order: it is judged (sanitation D21, as a
        // clock off is — a failed reading never holds the shift), then its
        // last act where it stands (culture-language W8: Tolla takes the
        // First Cut lamp down before she leaves the bar), then the move off.
        const judged = MixinApi.isEmployed(actor)
          ? actor
              .judgeShift(business.getOrganizationPath(), emp.positionKey)
              .catch((err: unknown) => console.error('EmploymentLogic: the shift was not judged', err))
          : Promise.resolve();
        void judged
          .then(() => lastActOf(actor))
          .then(() => goOffShift(actor))
          .catch((err: unknown) => CommandApi.reportFailure(err));
      }
    }
    // ⭐ Cover is evaluated here rather than on a brain's own 30 s poll,
    // which means it is evaluated at the moment of an `order` too —
    // `ensureOperatorAt` calls this very method. The proprietor steps
    // behind an empty bar WHEN SOMEBODY ORDERS, which is what the old
    // presence-gating was approximating.
    void reconcileCover(business, nowRaw);
  }

  /** Self-register the recurring game-time roster tick (idempotent). */
  @CallSecurity(EmploymentBootCallers)
  public installRosterSchedule(): void {
    if (this.rosterHandle) return;
    this.rosterHandle = WorldClockApi.every(
      Quantity.of(ONE_GAME_HOUR_S, 's'),
      () => {
        try {
          this.runTick();
        } catch (err) {
          console.error('EmploymentLogic: roster tick failed', err);
        }
      },
      // The pass is a function of the hour it runs in; a backlog of
      // missed hours is one pass at the latest. It relocates staff: the
      // system acting (call-security pass D3), never a person.
      { coalesce: true, system: 'roster' },
    );
  }

  /** See {@link EmploymentApi.isProprietorOf}. */
  @CallSecurity(OrgArg1Callers)
  public async isProprietorOf(
    subject: Stuff,
    organization: OrganizationStuff,
  ): Promise<boolean> {
    return isProprietorOfImpl(subject, organization);
  }

  /** See {@link EmploymentApi.holdsAuthority}. */
  @CallSecurity(EmploymentApiCallers)
  public holdsAuthority(
    principal: Stuff | null,
    ref: PrincipalRef | null,
  ): Promise<boolean> {
    return holdsAuthorityImpl(principal, ref);
  }

  /** See {@link EmploymentApi.organizationChainOf}. */
  @CallSecurity(OrgCallers)
  public organizationChainOf(
    organization: OrganizationStuff,
  ): Promise<OrganizationStuff[]> {
    return organizationChainOfImpl(organization);
  }

  /** See {@link EmploymentApi.mayPublishAs}. */
  @CallSecurity(OrgArg1Callers)
  public mayPublishAs(
    principal: Stuff | null,
    publisher: OrganizationStuff,
  ): boolean {
    return mayPublishAsImpl(principal, publisher);
  }

  /** See {@link EmploymentApi.holdsPosition}. */
  @CallSecurity(OrgArg1Callers)
  public holdsPosition(
    principal: Stuff | null,
    organization: OrganizationStuff,
  ): boolean {
    return holdsPositionImpl(principal, organization);
  }

  /** See {@link Organization.employsAsStaff} (bodies D149): a seat held that is not a membership seat. */
  @CallSecurity(OrgArg1Callers)
  public holdsStaffPosition(
    principal: Stuff | null,
    organization: OrganizationStuff,
  ): boolean {
    if (principal === null) return false;
    const who = principal.getIdentityPath() ?? principal.getTemplatePath();
    if (!who) return false;
    for (const [key, holders] of holdersByPositionImpl(organization)) {
      if (holders.has(who) && organization.getPosition(key)?.membership !== true) return true;
    }
    return false;
  }

  /** See {@link Organization.seatsOf}. */
  @CallSecurity(OrgCallers)
  public async seatsOf(
    organization: OrganizationStuff,
    actor: Stuff & Employed,
  ): Promise<readonly Position[]> {
    return seatsOfImpl(organization, actor);
  }

  /**
   * See {@link Organization.hasAbsentHolder}: a roster slot for the seat is
   * on at the house's clock (its season included, as the tick reads it) and
   * its assignee — standing or not — is not on shift there.
   */
  @CallSecurity(OrgCallers)
  public hasAbsentHolder(organization: OrganizationStuff, positionKey: string): boolean {
    const here = organization.getOrganizationPath();
    const now = WorldClockApi.getNow();
    const date = DefaultCalendar.singleton().decompose(now);
    const clock = MixinApi.isBusiness(organization)
      ? { ...date, season: this.seasonOf(organization, now.rawValue()) }
      : date;
    const roster = organization.getRoster();
    for (const a of roster.getAssignments()) {
      if (a.positionKey !== positionKey || roster.evaluate(a, clock) !== 'on-shift') continue;
      const holder = StuffApi.findByTemplatePath(a.assignee);
      if (!holder || !MixinApi.isEmployed(holder) || !holder.isOnShiftFor(here)) return true;
    }
    return false;
  }

  /** See {@link EmploymentApi.holdersOf}. */
  @CallSecurity(OrgCallers)
  public holdersOf(
    organization: OrganizationStuff,
    positionKey: string,
  ): string[] {
    return holdersOfImpl(organization, positionKey);
  }

  /**
   * ⭐ The org face's `appoint` (hiring W3): the seat's `requires` asked
   * first, then the hire, then the record — the person's waiting
   * application for that job closed as appointed, or a direct appointment
   * written at a reviewed or guild-hired seat (D1) — and the appointee
   * sent word when someone else appointed them (D5).
   *
   * ⚠ Synchronous up to the hire when the seat requires nothing: callers
   * that do not await (a roster, a test) still see the hire land.
   */
  @CallSecurity(OrgCallers)
  public async appoint(
    organization: OrganizationStuff,
    actor: Stuff,
    positionKey: string,
  ): Promise<AppointVerdict> {
    const position = organization.getPosition(positionKey);
    const noun = position ? nounOf(position) : positionKey;
    const organizationLabel = organization.label();
    const name = personName(actor);
    if (position?.requires) {
      const lacks = await organization.requirementRefusal(actor, positionKey);
      if (lacks !== null) return requirementRefusalOf(lacks, name, noun, organizationLabel);
    }
    const hired = await hireImpl(organization, actor, positionKey);
    if (hired === null) return { ok: false, reason: 'hiring-appoint-failed', facts: {} };
    const membership = position?.membership === true;
    // The hire document is the record of how they came in (paths D7); the
    // roll itself was written by the hire above.
    const closed = await this.recordAppointment(organization, actor, positionKey);
    const identity = actor.getIdentityPath() ?? '';
    // ⭐ A message when someone else appointed them, whatever the seat (D5):
    // the transcript's constable line has no application behind it.
    if (actingIdentity() !== identity) {
      await SocialApi.message(identity, {
        who: organizationLabel,
        reason: membership ? 'hiring-admitted-notice' : 'hiring-appointed-notice',
        facts: membership
          ? { organization: organizationLabel }
          : { position: noun, organization: organizationLabel, ...negotiatedFact(position) },
      });
    }
    // What the seat's issuers handed over, told AFTER the admission notice
    // (G-W11a) — to the holder's live body; an absent holder finds it in
    // hand, so their body is captured now with the paper in it (a resident
    // but unconnected body would otherwise keep it only until a restart).
    const body = hired.issued.length > 0 ? liveBodyOf(identity) : null;
    if (body !== null) for (const line of hired.issued) MessageApi.scene(body).topic('session.notice').toSelf(line).send();
    if (hired.issued.length > 0 && body === null && MixinApi.isPersistable(actor) && actor.shouldPersist()) {
      await PersistableApi.capture(actor, PlayerApi.isAvatarIdentityPath(identity) ? identity : undefined);
    }
    return { ok: true, employment: hired.record, name, noun, organizationLabel, membership, closed };
  }

  /**
   * The hiring record of an appointment (D1, D5): a player's waiting rows
   * for the job → `appointed`; none, at a reviewed or guild-hired seat → a
   * direct appointment's row (`ad: null`, born `appointed`). ⚠ Only a player
   * has rows: an NPC neither applies nor is ever absent from a roster.
   */
  private async recordAppointment(
    organization: OrganizationStuff,
    actor: Stuff,
    positionKey: string,
  ): Promise<number[]> {
    const who = actor.getIdentityPath() ?? '';
    if (!PlayerApi.isAvatarIdentityPath(who)) return [];
    const by = actingIdentity();
    // ⭐ A seat filled on the spot keeps no hiring record: nothing is
    // applied for there and nobody decides — so nothing is read or written.
    const mode = organization.hiringModeOf(positionKey);
    if (mode !== 'reviewed' && mode !== 'members') return [];
    const organizationPath = organization.getOrganizationPath();
    const at = WorldClockApi.getNow().rawValue();
    return inHireTurns([organizationPath], async () => {
      const closed: number[] = [];
      for (const hire of await hiresFiledUnder('applicant', who)) {
        if (hire.organization !== organizationPath) continue;
        const waiting = hire.data.seats.filter((s) => s.position === positionKey && s.state === 'waiting');
        if (waiting.length === 0) continue;
        for (const seat of waiting) {
          seat.state = 'appointed';
          seat.decidedAt = at;
          seat.decidedBy = by || null;
        }
        await saveHire(hire);
        closed.push(hire.data.n);
      }
      if (closed.length > 0) return closed;
      // ⭐ A direct appointment files a hire too (D1, paths D7): every seat a
      // person's decision filled has a durable record an absent holder
      // appears in — born appointed, no ad.
      const authority = organization.getAppointingAuthority();
      await fileHire(organizationPath, {
        adTitle: '',
        applicant: who,
        applicantName: personName(actor),
        filedAt: at,
        answers: [],
        seats: [
          {
            position: positionKey,
            authority,
            authorityKey: authorityKeyOf(authority),
            state: 'appointed',
            decidedAt: at,
            decidedBy: by || null,
            note: null,
            endedAt: null,
            supplement: [],
          },
        ],
      });
      return [];
    });
  }

  /** See {@link EmploymentApi.fire}. */
  @CallSecurity(OrgCallers)
  public fire(organization: OrganizationStuff, actor: Stuff): Promise<void> {
    return endEmploymentImpl(
      actor,
      organization.getOrganizationPath(),
      'fired',
    );
  }

  /** See {@link EmploymentApi.quit}. */
  @CallSecurity(EmployedCallers)
  public quit(actor: Stuff, organizationPath: string): Promise<void> {
    return endEmploymentImpl(actor, organizationPath, 'quit');
  }

  /**
   * See {@link Employed.getMemberships}: each group `actor` is on whose
   * nearest organization above it names it as a seat's roll (paths W3c).
   * Only a path a row stands at and whose class is an organization is
   * stood up — a group in a home is passed over without loading anything.
   */
  @CallSecurity(EmployedCallers)
  public async membershipsOf(actor: Stuff): Promise<readonly SeatRef[]> {
    const who = actor.getIdentityPath() ?? '';
    if (!PlayerApi.isAvatarIdentityPath(who)) return [];
    const out: SeatRef[] = [];
    for (const group of await GroupApi.groupsOf([who])) {
      if (!group.members.includes(who)) continue;
      for (let at = group.path.slice(0, group.path.lastIndexOf('/')); at.length > 1; at = at.slice(0, at.lastIndexOf('/'))) {
        if ((await Template.findByPath(at)) === null) continue;
        if (!MixinApi.hasMixin(await StuffApi.classForRef(at), Mixins.Organization)) continue;
        const organization = await organizationAt(at);
        if (organization !== null && MixinApi.isOrganization(organization)) {
          const seat = organization.getPositions().find((p) => p.roll === group.path);
          // (Always a roll of the organization's own: it is found by climbing FROM the group.)
          if (seat !== undefined) out.push({ organization: organization.getOrganizationPath(), position: seat.key });
        }
        break;
      }
    }
    return out;
  }

  /**
   * ⭐⭐ **`clock on` / `clock off`** (trades-and-labor D15) — the wage
   * mechanism for a seat somebody APPLIED for.
   *
   * `beginShift` runs from exactly one place, the roster tick, over
   * authored `rosterSlots`. A player who applies holds a seat with no
   * roster entry, so without this they would hold a job that never starts
   * a shift, never pays and never grants anything.
   *
   * The two ways out were: write the applicant a roster slot with the
   * seat's authored hours — paid for the window, present or not, which is
   * the AFK wage lens 6 names as a failure (*a wage for existing*) — or an
   * explicit act. Lens 6 and lens 3 choose the act, and it is a recorded
   * lean, not new scope: `livelihood-slate` §5.4, *"[LEAN] Shift model —
   * voluntary clock-in, employer-bounded; rigid schedules are hostile to
   * real humans."*
   *
   * ⚠ **A rostered NPC is untouched** — the tick still governs it. This
   * governs only a holder the tick has no assignment for, and the two
   * cannot fight: the tick iterates assignments, and an applicant has
   * none.
   */
  private async clockImpl(
    actor: Stuff,
    organizationPath: string,
    direction: 'on' | 'off',
  ): Promise<ClockResult> {
    if (!MixinApi.isEmployed(actor)) {
      return { ok: false, reason: 'not-employed-here' };
    }
    const held = actor
      .getActiveEmployments()
      .filter((e) => !organizationPath || e.organizationPath === organizationPath);
    if (held.length === 0) return { ok: false, reason: 'not-employed-here' };

    // ⭐ Where you stand decides which job, when you hold more than one:
    // the house has to operate this room (or a fixture in it) either way,
    // so the room disambiguates for free.
    const room = MixinApi.isContainable(actor) ? actor.getContainer() : null;
    const operatingHere = new Set<string>();
    for (const business of this.operatorsAtImpl(room)) {
      const key = business.getOrganizationPath();
      if (key) operatingHere.add(key);
    }
    const onPremises = held.filter((e) => operatingHere.has(e.organizationPath));
    // ⭐ A place the SEAT keeps is where that seat works (sanitation D111):
    // the lounge's cleaner clocks off in the restroom the seat keeps, which
    // no house operates. For that seat only — a bartender of the same house
    // still clocks at the bar. Loaded off the holder's own records.
    const roomPath = room?.getTemplatePath() ?? '';
    for (const e of roomPath ? held : []) {
      if (onPremises.includes(e)) continue;
      const house = await StuffApi.singleton(e.organizationPath).catch(() => null);
      if (house && MixinApi.isOrganization(house) && (house.getPosition(e.positionKey)?.keeps ?? []).includes(roomPath)) {
        onPremises.push(e);
      }
    }
    // ⭐ A house with no premises clocks on anywhere (hiring D11): it has
    // no room to stand in, so every room is as good as any — but only when
    // no house you work for operates THIS room. Standing at the bar, the
    // bar is the job; a premises-less seat would otherwise make every
    // workplace ambiguous. `clock on at <house>` narrows `held` to that
    // house, so it reaches a premises-less one from anywhere. Loaded off
    // the actor's own records (load on use); two premises-less candidates
    // still refuse `ambiguous-house`.
    for (const e of onPremises.length > 0 ? [] : held) {
      const house = await StuffApi.singleton(e.organizationPath).catch(() => null);
      if (house && MixinApi.isBusiness(house) && house.getOperatingLocations().length === 0) {
        onPremises.push(e);
      }
    }
    if (onPremises.length === 0) {
      return {
        ok: false,
        reason: 'not-on-premises',
        houses: held.map((e) => e.organizationPath),
      };
    }
    if (onPremises.length > 1) {
      return {
        ok: false,
        reason: 'ambiguous-house',
        houses: onPremises.map((e) => e.organizationPath),
      };
    }
    const employment = onPremises[0]!;
    const business =
      await StuffApi.singleton(employment.organizationPath).catch(() => null);
    if (!business || !MixinApi.isBusiness(business)) {
      return { ok: false, reason: 'not-employed-here' };
    }
    const onShift = employment.status === 'on-shift';
    const nowRaw = WorldClockApi.getNow().rawValue();
    const key = actor.getIdentityPath() ?? '';
    // ⭐ The worker's own hands, for a wage in coin (Q2, PG6).
    const coinTo = MixinApi.isContainer(actor) ? actor : null;
    let wage: WagePayment | null = null;
    if (direction === 'on') {
      if (onShift) return { ok: false, reason: 'already-on-shift' };
      const position = business.getPosition(employment.positionKey);
      const held = setsWageAside(business, position, key);
      if (held) {
        const shift = { business, workerKey: key, position, since: nowRaw };
        // A wage they were not there for is theirs before another is held beside it.
        wage = await settleHeldWage(shift, BankingApi.wageHeld(employment.organizationPath, key).minor, coinTo);
        const idle = (): boolean => {
          const now = actor.isDestroyed() ? undefined : actor.getEmployment(employment.organizationPath);
          return now !== undefined && now.positionKey === employment.positionKey && !now.isOnShift() && !TERMINAL.includes(now.status);
        };
        const { covered } = await setNextHourAside(shift, nowRaw, idle);
        if (!idle()) {
          // Another `clock on` has the hour; whoever lost the job meanwhile gives it back.
          const on = !actor.isDestroyed() && actor.getEmployment(employment.organizationPath)?.isOnShift() === true;
          if (!on) await settleHeldWage(shift, 0, null);
          return { ok: false, reason: on ? 'already-on-shift' : 'not-employed-here' };
        }
        if (!covered) {
          if (wage?.ok) MessageApi.scene(actor).topic('act.deed').toSelf(Mml.text(wageLineImpl(settledAs(wage)))).send();
          throw new Refusal('shift-unfunded');
        }
      }
      business.beginShift(actor as EmployedActor, nowRaw);
      // ⭐ Kept at once, as the money is: a world that stops before the next save
      // would forget the shift and go on holding its wage.
      if (held && PlayerApi.isAvatarStuff(actor)) await actor.save().catch((err: unknown) => CommandApi.reportFailure(err));
      // ⭐ The shift's tally (sanitation D17): a seat that keeps places.
      await (actor as EmployedActor).openShiftTally(employment.organizationPath);
      // ⭐ An unbanked worker owed a wage they were not there for is paid
      // it in coin as they clock on (PG6). A banked one's arrears are paid
      // at the next settlement, as always.
      if ((business.arrearsOwedTo(key)?.amountMinor ?? 0) > 0 && (await BankingApi.receivingAccountOf(key, business.getAccountPath())) === null) {
        wage = await payHouseWageImpl(business, key, 0, 'wages', 'wage', { coinTo });
      }
    } else {
      if (!onShift) return { ok: false, reason: 'not-on-shift' };
      // ⭐ An hour the clock jumped over was worked, and is set aside now if the
      // hourly pass has not got to it: they are here to say so.
      const position = business.getPosition(employment.positionKey);
      const since = employment.onShiftSince;
      if (since !== null && setsWageAside(business, position, key)) {
        const worked = wageFor(position, (nowRaw - since) / ONE_GAME_HOUR_S);
        const held = BankingApi.wageHeld(employment.organizationPath, key).minor;
        const stands = (): boolean => !actor.isDestroyed() && actor.getEmployment(employment.organizationPath)?.onShiftSince === since;
        if (held > 0 && held < worked) await setNextHourAside({ business, workerKey: key, position, since }, nowRaw, stands, 0);
      }
      // The record was read before the awaits above, so the roster tick may
      // have ended — and paid — this shift since.
      if (!(actor as EmployedActor).isOnShiftFor(employment.organizationPath)) {
        throw new Refusal('shift-already-settled');
      }
      wage = await this.endShiftPaid(actor as EmployedActor, business, employment, nowRaw);
    }
    return {
      ok: true,
      organizationPath: employment.organizationPath,
      positionKey: employment.positionKey,
      ...settledAs(wage),
    };
  }


  /** See {@link Employed.clockOn}. */
  @CallSecurity(EmployedCallers)
  public clockOn(actor: Stuff, organizationPath: string): Promise<ClockResult> {
    return this.clockImpl(actor, organizationPath, 'on');
  }

  /** See {@link Employed.clockOff}. */
  @CallSecurity(EmployedCallers)
  public clockOff(actor: Stuff, organizationPath: string): Promise<ClockResult> {
    return this.clockImpl(actor, organizationPath, 'off');
  }

  /**
   * See {@link Employed.leaveShift}. The shift ends NOW and settles to now —
   * the instant is read before anything awaits, so a body being unloaded is
   * paid to the moment it left. The record on a body that is gone is not
   * touched (an unsaved hand's record goes with it). `there`: the worker can
   * take a wage in coin. Nobody is told here: a body leaving the world is not
   * loaded back to hear it, and an ending has its own words. Throws when the
   * wage could not settle; the shift has ended all the same.
   */
  @CallSecurity(EmployedCallers)
  public async leaveShift(actor: Stuff, organizationPath: string, there: boolean): Promise<WagePayment | null> {
    if (!MixinApi.isEmployed(actor)) return null;
    const key = actor.getIdentityPath() ?? '';
    const nowRaw = WorldClockApi.getNow().rawValue();
    const employment = actor.getEmployment(organizationPath);
    if (!employment?.isOnShift()) return null;
    const business = await StuffApi.singleton(organizationPath).catch(() => null);
    if (!business || !MixinApi.isBusiness(business)) return null;
    // ⭐ Claimed, then paid (money-sweep D3): a shift the roster tick or a
    // `clock off` ended while this awaited is theirs, already paid. The
    // shift ends whether or not the wage could settle: a shift left open
    // is exactly what a later `clock off` paid the whole absence for.
    if (!actor.isDestroyed()) {
      // The shift's own state, re-read after the await (a state check, not
      // a permission: `isOnShiftFor` is the staff-claim predicate).
      if (!actor.getEmployment(organizationPath)?.isOnShift()) return null;
      business.endShift(actor as EmployedActor);
    }
    try {
      return await settleShiftWageImpl(business, key, employment, nowRaw, {
        tell: false,
        coinTo: there && !actor.isDestroyed() && MixinApi.isContainer(actor) ? actor : null,
      });
    } catch (err) {
      console.warn(`EmploymentLogic: the leaving wage for ${key} did not settle: ${String(err instanceof Error ? err.message : err)}`);
      throw err;
    }
  }

  /**
   * See {@link Employed.resumeShifts}. A shift still covered by what was set aside
   * goes on. One that is not ended when that ran out, and is paid it: nobody worked
   * the hours they were away, and nothing was set aside for them.
   */
  @CallSecurity(EmployedCallers)
  public async resumeShift(actor: Stuff, organizationPath: string): Promise<string | null> {
    if (!MixinApi.isEmployed(actor)) return null;
    const business = await StuffApi.singleton(organizationPath).catch(() => null);
    const employment = actor.getEmployment(organizationPath);
    if (!business || !MixinApi.isBusiness(business) || !employment?.isOnShift() || employment.onShiftSince === null) return null;
    const workerKey = actor.getIdentityPath() ?? '';
    const position = business.getPosition(employment.positionKey);
    if (!setsWageAside(business, position, workerKey)) return null;
    const nowRaw = WorldClockApi.getNow().rawValue();
    const held = BankingApi.wageHeld(organizationPath, workerKey).minor;
    if (held > 0 && held >= wageFor(position, (nowRaw - employment.onShiftSince) / ONE_GAME_HOUR_S)) {
      // The wake that would end it went with the world that stopped.
      await this.carryShiftOn(actor as EmployedActor, business, nowRaw);
      return null;
    }
    const wage = await this.endShiftPaid(actor as EmployedActor, business, employment, nowRaw);
    return `You clock off at ${business.label()}. ${wageLineImpl(settledAs(wage))}`.trim();
  }

  /** See {@link EmploymentApi.buysFor}. */
  @CallSecurity(EmployedCallers)
  public buysFor(actor: Stuff): Promise<BusinessStuff[]> {
    return buysForImpl(actor);
  }

  /** See {@link EmploymentApi.stockSheetFor}. */
  @CallSecurity(OrgArg1Callers)
  public stockSheetFor(
    viewer: Stuff,
    business: BusinessStuff,
  ): StockSheetLine[] {
    return stockSheetForImpl(viewer, business);
  }

  /** See {@link EmploymentApi.goodsFor}. */
  @CallSecurity(EmploymentApiCallers)
  public goodsFor(viewer: Stuff, category: string): Stuff[] {
    return goodsForImpl(viewer, category);
  }

  /** See {@link EmploymentApi.beginCover}. */
  @CallSecurity(EmployedCallers)
  public beginCover(
    self: Stuff,
    business: OrganizationStuff,
  ): Employment | null {
    return beginCoverImpl(self, business);
  }

  /** See {@link EmploymentApi.tipRecipientFor}. */
  @CallSecurity(EmploymentApiCallers)
  public tipRecipientFor(patron: Stuff): Stuff | null {
    return tipRecipientForImpl(patron);
  }

  /** See {@link EmploymentApi.businessAt}. */
  @CallSecurity(EmploymentApiCallers)
  public businessAt(locationPath: string): BusinessStuff | null {
    return businessUnder('loc', locationPath);
  }

  /** See {@link EmploymentApi.operatorsAt}. */
  @CallSecurity(EmploymentApiCallers)
  public operatorsAt(here: Stuff | null): BusinessStuff[] {
    return this.operatorsAtImpl(here);
  }

  /** See {@link EmploymentApi.noticesAt}. */
  @CallSecurity(EmploymentApiCallers)
  public async noticesAt(here: Stuff | null): Promise<Opening[]> {
    return this.noticesAtImpl(here);
  }

  /** The help-wanted sign's read, shared with `boardAt` (ungated private). */
  private async noticesAtImpl(here: Stuff | null): Promise<Opening[]> {
    // ⭐ The room's house stood up when somebody ARRIVED — it is attached
    // to the room in the location graph's record, derived from the house's
    // own `operatingLocations` (the scan sweep); a look awaits that load.
    // Then the one-house pass on each live house, so an opening nobody's
    // roster has been run against does not advertise every seat — the
    // engine's own tick run early, idempotent (user ruling, 2026-10-14).
    if (here) await housesAttachedTo(here.getIdentityPath() ?? here.getTemplatePath() ?? '');
    const out: Opening[] = [];
    for (const business of this.operatorsAtImpl(here)) {
      await this.bringHouseCurrent(business);
      // ⚠ A closed house is not hiring. `isClosed()` is a Business fact,
      // read here where Business is known — the chart's `openings()` has
      // no business asking it.
      if (business.isClosed()) continue;
      for (const opening of business.openings()) {
        // ⭐ A seat that is not hired on the spot says how it is applied
        // for (W2) — its ad, or its guild. An on-the-spot card is unchanged.
        const via = await viaOf(business, opening.position, business.hiringModeOf(opening.position.key));
        const paid = await canPayAnHour(business, opening.position);
        out.push(
          via === null && paid
            ? opening
            : new Opening(opening.organizationPath, opening.position, opening.open, opening.houseLabel, via, paid),
        );
      }
    }
    return out;
  }

  /** See {@link EmploymentApi.jobsOf}. */
  @CallSecurity(EmploymentApiCallers)
  public async jobsOf(adPath: string): Promise<readonly AdJob[] | null> {
    return (await agreedJobs(adPath))?.jobs ?? null;
  }

  /**
   * The ad's agreed jobs (`jobsOf`) and who posted it, numbered nowhere —
   * the read `job ad` and `considerAd` share.
   */
  private async listingOf(adPath: string): Promise<Omit<AdListing, 'n'> | null> {
    const read = await agreedJobs(adPath);
    if (read === null) return null;
    const poster = await organizationAt(read.ad.postedBy);
    const posterLabel =
      poster !== null && MixinApi.isOrganization(poster) ? poster.label() : read.ad.postedBy;
    return { path: adPath, ad: read.ad, posterLabel, jobs: read.jobs.map(listingJob) };
  }

  /**
   * The org face of `apply` (W2): where a seat that is not filled on the
   * spot is applied for instead — its ads, or its guild and the guild's
   * ad — as the refusal its reason row words.
   */
  @CallSecurity(OrgCallers)
  public async throughVerdict(
    organization: OrganizationStuff,
    positionKey: string,
    mode: Exclude<HiringMode, 'on-the-spot'>,
  ): Promise<ThroughVerdict> {
    const position = organization.getPosition(positionKey)!;
    const facts = { position: nounOf(position), organization: organization.label() };
    const via = await viaOf(organization, position, mode);
    if (via?.kind === 'guild' && position.requires?.member) {
      const guild = await organizationAt(position.requires.member);
      const ad = guild !== null && MixinApi.isOrganization(guild) ? await guildAdTitle(guild) : null;
      return {
        ok: false,
        kind: 'members',
        reason: 'hiring-through-guild',
        facts: { ...facts, guild: via.guild, ...(ad !== null ? { ad } : {}), ...negotiatedFact(position) },
      };
    }
    const ads = via?.kind === 'ads' ? via.ads : [];
    return {
      ok: false,
      kind: 'reviewed',
      reason: 'hiring-through-ad',
      facts: {
        ...facts,
        ...(ads.length > 0 ? { ads: orList(ads.map((t) => `"${t}"`)) } : {}),
      },
    };
  }

  /** See {@link EmploymentApi.boardAt}. */
  @CallSecurity(EmploymentApiCallers)
  public async boardAt(here: Stuff | null): Promise<HiringBoard> {
    return this.boardAtImpl(here);
  }

  private async boardAtImpl(here: Stuff | null): Promise<HiringBoard> {
    const hereOpenings = await this.noticesAtImpl(here);
    // ⭐ In the fiction, by reference from where you stand (D8): the houses
    // here → their seats' `ads`.
    const paths = new Set<string>();
    for (const house of this.operatorsAtImpl(here)) {
      if (house.isClosed()) continue;
      for (const position of house.getPositions()) for (const ad of position.ads) paths.add(ad);
    }
    // ⚠ From anywhere: there is no place to hang a reference on, so this is
    // the document store's own find over the key the kind declares (D8's
    // recorded P7 note) — asked at the act, never cached.
    const anywhere = new Set<string>();
    for (const doc of await DocumentApi.findByKey('ad', 'realm', { eq: 'ooc' })) {
      if (doc.getKind() === 'ad') anywhere.add(doc.getPath());
    }
    const listings: Omit<AdListing, 'n'>[] = [];
    const guilds = new Map<string, OrganizationStuff>();
    for (const path of new Set([...paths, ...anywhere])) {
      const listing = await this.listingOf(path).catch(() => null);
      if (listing === null) continue;
      if (anywhere.has(path) && !paths.has(path)) {
        // ⭐ `realm: ooc` is honored only when the poster says the same.
        const poster = await organizationAt(listing.ad.postedBy);
        if (poster === null || !MixinApi.isPublisher(poster) || poster.getRealm() !== 'ooc') continue;
        if (MixinApi.isOrganization(poster) && poster.membershipSeat()) {
          guilds.set(poster.getOrganizationPath(), poster);
        }
      }
      // G14: open while one of its agreed jobs has an opening.
      const open = listing.jobs.some((j) => {
        const organization = StuffApi.findByIdentityPath<Stuff>(j.organizationPath).find((o) => !o.isDestroyed());
        return organization !== undefined && MixinApi.isOrganization(organization) && seatOpen(organization, j.position);
      });
      if (open) listings.push(listing);
    }
    listings.sort((a, b) => a.ad.title.localeCompare(b.ad.title) || a.ad.postedBy.localeCompare(b.ad.postedBy));
    const ads = listings.map((l, i) => ({ ...l, n: i + 1 }));

    // The openings: every one advertised here (a reviewed seat's says which
    // ad it is applied through), and every seat that hires from an
    // out-of-fiction guild, where both rows agree.
    const openings: Opening[] = [...hereOpenings];
    const seen = new Set(openings.map((o) => `${o.organizationPath}#${o.position.key}`));
    for (const guild of guilds.values()) {
      const guildPath = guild.getOrganizationPath();
      const guildName = guild.label();
      for (const ref of guild.hiringEmployers()) {
        const key = `${ref.organization}#${ref.position}`;
        if (seen.has(key)) continue;
        const employer = await organizationAt(ref.organization);
        if (employer === null || !MixinApi.isOrganization(employer)) continue;
        const seat = employer.getPosition(ref.position);
        if (!seat || seat.requires?.member !== guildPath) continue;
        const open = employer.openingsFor(seat.key);
        if (open <= 0) continue;
        seen.add(key);
        openings.push(
          new Opening(
            ref.organization,
            seat,
            open,
            employer.label(),
            { kind: 'guild', guild: guildName },
            !MixinApi.isBusiness(employer) || (await canPayAnHour(employer, seat)),
          ),
        );
      }
    }
    return { ads, openings };
  }

  /** See {@link EmploymentApi.adNamed}. */
  @CallSecurity(EmploymentApiCallers)
  public async adNamed(
    here: Stuff | null,
    text: string,
    how: { reading?: boolean } = {},
  ): Promise<NameAnswer<AdListing>> {
    const { ads } = await this.boardAtImpl(here);
    const typed = text.trim();
    if (typed.startsWith('/')) {
      // ⭐ G15 — a document path (the front page's link): the board's own
      // listing when it is here; off the board, read from anywhere only
      // when reading (applying still needs the ad on your board).
      const onBoard = ads.find((a) => a.path === typed);
      if (onBoard) return { kind: 'one', one: onBoard };
      const listing = how.reading ? await this.listingOf(typed).catch(() => null) : null;
      if (listing === null || listing.jobs.length === 0) {
        return { kind: 'none', offered: ads.map((a) => a.ad.title) };
      }
      // Not on this board, so it has no number here (`job ad` prints none).
      return { kind: 'one', one: { ...listing, n: 0 } };
    }
    if (/^\d+$/.test(typed)) {
      const hit = ads.find((a) => a.n === Number(typed));
      return hit ? { kind: 'one', one: hit } : { kind: 'none', offered: ads.map((a) => a.ad.title) };
    }
    // ⭐ A title, never a reserved word (the owner): two ads may share one,
    // and are told apart by who posted them.
    return GrammarApi.nameAmong(
      typed,
      ads.map((a) => ({
        value: a,
        keywords: [a.ad.title.toLowerCase()],
        title: `${String(a.n)}  ${a.ad.title} — by ${a.posterLabel}`,
      })),
    );
  }

  /** See {@link EmploymentApi.considerAd}. */
  @CallSecurity(EmploymentApiCallers)
  public async considerAd(adPath: string, ticked: readonly string[]): Promise<AdConsidered | AnyActRefusal> {
    return this.considerFor(requireApplicant('considerAd'), adPath, ticked);
  }

  /** The gate at tick: already applied · no such job · held · no opening · `requires`. */
  private async considerFor(
    applicant: Stuff,
    adPath: string,
    ticked: readonly string[],
  ): Promise<AdConsidered | AnyActRefusal> {
    const listing = await this.listingOf(adPath);
    if (listing === null || listing.jobs.length === 0) {
      return { ok: false, reason: 'hiring-no-such-ad', facts: { what: adPath } };
    }
    const title = listing.ad.title;
    const who = applicant.getIdentityPath() ?? '';
    if (!MixinApi.isEmployed(applicant) || who === '') {
      return { ok: false, reason: 'hiring-not-employable', facts: {} };
    }
    // ⭐ One application per ad at a time.
    const waiting = (await hiresFiledUnder('applicant', who)).some(
      (h) => h.data.ad === adPath && h.data.seats.some((seat) => seat.state === 'waiting'),
    );
    if (waiting) return { ok: false, reason: 'hiring-already-applied', facts: { ad: title } };

    const labels = this.jobChoices(listing.jobs);
    let chosen: AdListingJob[];
    if (ticked.length === 0) {
      chosen = [...listing.jobs];
    } else {
      chosen = [];
      for (const word of ticked) {
        const named = GrammarApi.nameAmong(
          word,
          listing.jobs.map((j, i) => ({
            value: j,
            keywords: [j.position.key, j.position.key.replace(/-/g, ' '), nounOf(j.position), labels[i]!].map((k) =>
              k.toLowerCase(),
            ),
            title: labels[i]!,
          })),
        );
        if (named.kind !== 'one') {
          return {
            ok: false,
            reason: 'hiring-no-such-job',
            facts: { what: word, ad: title, jobs: GrammarApi.joinList(labels) },
          };
        }
        if (!chosen.includes(named.one)) chosen.push(named.one);
      }
    }
    const choose = ticked.length === 0 && chosen.length > 1;
    if (!choose) {
      for (const job of chosen) {
        const refusal = await this.jobRefusal(applicant, who, job);
        if (refusal !== null) return refusal;
      }
    }
    return {
      ok: true,
      path: adPath,
      title,
      jobs: chosen,
      choices: this.jobChoices(chosen),
      choose,
      questions: choose ? [] : listing.ad.questionsFor(chosen.map((j) => j.position)),
    };
  }

  /**
   * ⭐ The choices a which-jobs question offers: each job's noun, or *noun
   * at employer* where two jobs share a noun.
   */
  private jobChoices(jobs: readonly AdListingJob[]): string[] {
    return jobs.map((j) => {
      const noun = nounOf(j.position);
      const twin = jobs.some((o) => o !== j && nounOf(o.position) === noun);
      return twin ? `${noun} at ${j.organizationLabel}` : noun;
    });
  }

  /**
   * Why `applicant` may not tick `job` — held, no opening, `requires`.
   *
   * @nothing the applicant may tick it — no refusal to give.
   */
  private async jobRefusal(applicant: Stuff, who: string, job: AdListingJob): Promise<AnyActRefusal | null> {
    const organization = await organizationAt(job.organizationPath);
    if (organization === null || !MixinApi.isOrganization(organization)) {
      return { ok: false, reason: 'hiring-no-such-ad', facts: { what: job.organizationPath } };
    }
    const position = nounOf(job.position);
    const where = job.organizationLabel;
    // A seat that names its roll is held by being on the group (paths W3c).
    const held =
      job.position.roll === undefined
        ? organization.holdersOf(job.position.key).includes(who)
        : MixinApi.isEmployed(applicant) && (await organization.seatsOf(applicant)).some((p) => p.key === job.position.key);
    if (held) {
      return { ok: false, reason: 'hiring-already-held', facts: { position, organization: where } };
    }
    if (!seatOpen(organization, job.position)) {
      return { ok: false, reason: 'hiring-no-opening', facts: { position, organization: where } };
    }
    const lacks = await organization.requirementRefusal(applicant, job.position.key);
    if (lacks !== null) return requirementRefusalOf(lacks, 'You', position, where);
    return null;
  }

  /** See {@link EmploymentApi.fileApplication}. */
  @CallSecurity(EmploymentApiCallers)
  public async fileApplication(filing: {
    ad: string;
    jobs: readonly string[];
    answers: readonly string[];
  }): Promise<ApplicationFiled | AnyActRefusal> {
    const applicant = requireApplicant('fileApplication');
    // ⭐ #195 (paths D7): the re-check and the write share every employing
    // organization's turn, so two filings at one moment — two connections,
    // one ad — cannot both pass the one-waiting-per-ad check.
    const listing = await this.listingOf(filing.ad);
    const organizations = (listing?.jobs ?? []).map((j) => j.organizationPath);
    const filed = await inHireTurns(organizations, () => this.fileWithin(applicant, filing));
    if (!filed.ok) return filed;
    await this.tellAuthorities(applicant, filed.hires, filed.adTitle);
    return { ok: true, filed: filed.applications };
  }

  /** The filing itself, inside the organizations' turns: re-asked, checked, one hire per organization. */
  private async fileWithin(
    applicant: Stuff,
    filing: { ad: string; jobs: readonly string[]; answers: readonly string[] },
  ): Promise<
    | { ok: true; hires: KeptHire[]; adTitle: string; applications: ApplicationFiled['filed'] }
    | AnyActRefusal
  > {
    // ⭐ Re-asked at filing: the questions took time, and the seat may have
    // filled, or the applicant applied from another body meanwhile.
    const considered = await this.considerFor(applicant, filing.ad, filing.jobs);
    if (!considered.ok) return considered;
    if (considered.choose) {
      throw new Error('EmploymentApi.fileApplication: an application names the jobs it is for');
    }
    const listing = (await this.listingOf(filing.ad))!;
    const checked = listing.ad.validate(
      filing.answers,
      considered.jobs.map((j) => j.position),
    );
    if (!checked.ok) {
      return {
        ok: false,
        reason: `hiring-answer-${checked.answer.kind}`,
        facts: {
          question: checked.question.ask,
          ...(checked.answer.kind === 'not-a-choice'
            ? { words: GrammarApi.joinList(checked.answer.words), choices: checked.question.choices.join(', ') }
            : {}),
        },
      };
    }
    // The shared questions' answers go on the hire once; a job's own
    // supplements on that job's seat only (a question asked once answers
    // every ticked job that asks it).
    const shared = new Set(listing.ad.questions.map((q) => q.ask));
    const answers = checked.answers.filter((a) => shared.has(a.ask));
    const who = applicant.getIdentityPath() ?? '';
    const name = personName(applicant);
    const at = WorldClockApi.getNow().rawValue();
    // ⭐ One hire per organization, each numbered by its own (paths D7).
    const byOrganization = new Map<string, AdListingJob[]>();
    for (const job of considered.jobs) {
      byOrganization.set(job.organizationPath, [...(byOrganization.get(job.organizationPath) ?? []), job]);
    }
    const hires: KeptHire[] = [];
    const applications: { n: number; organizationLabel: string; reviewer: ReviewerWords }[] = [];
    for (const [organizationPath, jobs] of byOrganization) {
      const organization = await organizationAt(organizationPath);
      const authority =
        organization !== null && MixinApi.isOrganization(organization) ? organization.getAppointingAuthority() : null;
      const data: Omit<HireData, 'n' | 'awaiting' | 'appointed'> = {
        ad: filing.ad,
        adTitle: considered.title,
        applicant: who,
        applicantName: name,
        filedAt: at,
        answers,
        seats: jobs.map((job) => {
          const own = new Set(job.position.questions.map((q) => q.ask));
          return {
            position: job.position.key,
            authority,
            authorityKey: authorityKeyOf(authority),
            state: 'waiting' as const,
            decidedAt: null,
            decidedBy: null,
            note: null,
            endedAt: null,
            supplement: checked.answers.filter((a) => own.has(a.ask) && !shared.has(a.ask)),
          };
        }),
      };
      const n = await fileHire(organizationPath, data);
      hires.push({ path: `${organizationPath}/hires/${String(n)}`, organization: organizationPath, data: { ...data, n, ...cardOf(organizationPath, data.seats) } });
      applications.push({ n, organizationLabel: jobs[0]!.organizationLabel, reviewer: jobs[0]!.reviewer });
    }
    return { ok: true, hires, adTitle: considered.title, applications };
  }

  /**
   * ⭐ D5's live half: each hire's appointing authorities who are signed in
   * are told at once. Addressed to each holder: no event, no broadcast
   * (P17). What still waits is counted wherever it is asked
   * ({@link EmploymentLogic.waitingOn}).
   */
  private async tellAuthorities(applicant: Stuff, hires: readonly KeptHire[], adTitle: string): Promise<void> {
    for (const hire of hires) {
      const waiting = rowsOf([hire]).filter((row) => row.seat.authority !== null);
      const candidates = new Set<string>();
      for (const row of waiting) for (const who of await authorityCandidates(row.seat.authority)) candidates.add(who);
      for (const who of candidates) {
        const stuff = liveBodyOf(who);
        if (stuff === null || stuff === applicant) continue;
        const mine: HireRow[] = [];
        for (const row of waiting) {
          if (await holdsAuthorityImpl(stuff, row.seat.authority)) mine.push(row);
        }
        if (mine.length === 0) continue;
        const jobs: { noun: string; organizationLabel: string }[] = [];
        for (const row of mine) jobs.push(await this.jobWords(row));
        const worded = await CommandApi.wordReason('hiring-applied-notice', {
          who: hire.data.applicantName,
          ad: adTitle,
          jobs: jobsInWords(jobs, false),
          n: hire.data.n,
          // ⭐ The word `house application … at` takes (owner ruling 4): the
          // shortest trailing part of its address that names it (D24).
          at: organizationWordImpl(hire.organization),
        });
        if (worded !== null) MessageApi.scene(stuff).topic(worded.topic).toSelf(worded.line).send();
      }
    }
  }

  /** A seat's job in words, its employer loaded by path at the act. */
  private async jobWords(row: HireRow): Promise<{ noun: string; organizationLabel: string }> {
    const organization = await organizationAt(row.hire.organization);
    if (organization === null || !MixinApi.isOrganization(organization)) {
      return { noun: row.seat.position, organizationLabel: row.hire.organization };
    }
    const position = organization.getPosition(row.seat.position);
    return {
      noun: position ? nounOf(position) : row.seat.position,
      organizationLabel: organization.label(),
    };
  }

  /** See {@link EmploymentApi.applicationsMine}. */
  @CallSecurity(EmploymentApiCallers)
  public async applicationsMine(): Promise<readonly ApplicationLine[]> {
    const who = requireApplicant('applicationsMine').getIdentityPath() ?? '';
    // ⭐ Only the reader's own hires — the query is the privacy.
    const out: ApplicationLine[] = [];
    for (const hire of await hiresFiledUnder('applicant', who)) {
      if (hire.data.ad === undefined) continue; // a direct appointment is no application
      const jobs: { noun: string; organizationLabel: string; state: string }[] = [];
      for (const row of rowsOf([hire])) jobs.push({ ...(await this.jobWords(row)), state: stateWords(row.seat) });
      out.push({ n: hire.data.n, adTitle: hire.data.adTitle, jobs });
    }
    return out;
  }

  /** See {@link EmploymentApi.withdraw}. */
  @CallSecurity(EmploymentApiCallers)
  public async withdraw(which: { application?: string; position?: string }): Promise<Withdrawn | AnyActRefusal> {
    const applicant = requireApplicant('withdraw');
    const who = applicant.getIdentityPath() ?? '';
    const organizations = (await hiresFiledUnder('applicant', who)).map((h) => h.organization);
    return inHireTurns(organizations, () => this.withdrawWithin(who, organizations, which));
  }

  /**
   * The withdrawal itself, inside the turns of `held`, the applicant's
   * organizations (re-read there). ⚠ Only what is tracked under those: an
   * application filed elsewhere since the turns were taken is another
   * organization's to write, and a decline there may be landing now.
   */
  private async withdrawWithin(
    who: string,
    held: readonly string[],
    which: { application?: string; position?: string },
  ): Promise<Withdrawn | AnyActRefusal> {
    let rows = rowsOf(await hiresFiledUnder('applicant', who)).filter(
      (r) => held.includes(r.hire.organization) && r.hire.data.ad !== undefined && r.seat.state === 'waiting',
    );
    const asked = (which.application ?? '').trim();
    if (asked !== '') {
      if (/^\d+$/.test(asked)) {
        rows = rows.filter((r) => r.hire.data.n === Number(asked));
      } else {
        // An application named by its ad's title, among your own waiting
        // ones — one waiting application per ad, so an ad names one filing.
        const byAd = [...new Map(rows.map((r) => [r.hire.data.ad ?? '', r])).values()];
        const named = GrammarApi.nameAmong(
          asked,
          byAd.map((r) => ({ value: r.hire.data.ad ?? '', keywords: [r.hire.data.adTitle.toLowerCase()], title: r.hire.data.adTitle })),
        );
        if (named.kind === 'tie') {
          // ⭐ A tie refuses, numbered — never every tied application
          // withdrawn at once (the `job apply` tie's row and shape).
          const ads: string[] = [];
          for (const ad of named.tie) {
            for (const path of [...new Set(rows.filter((x) => x.hire.data.ad === ad).map((x) => x.hire.path))]) {
              const mine = rows.filter((x) => x.hire.path === path);
              const jobs: string[] = [];
              for (const r of mine) {
                const words = await this.jobWords(r);
                jobs.push(`${words.noun} at ${words.organizationLabel}`);
              }
              ads.push(`${String(mine[0]!.hire.data.n)}  ${mine[0]!.hire.data.adTitle} — ${jobs.join(', ')}`);
            }
          }
          return { ok: false, reason: 'hiring-ad-ambiguous', facts: { what: asked, ads: ads.join('; ') } };
        }
        rows = rows.filter((r) => named.kind === 'one' && r.hire.data.ad === named.one);
      }
    }
    const position = (which.position ?? '').trim();
    if (position !== '') {
      const kept: HireRow[] = [];
      for (const row of rows) {
        const words = await this.jobWords(row);
        const named = GrammarApi.nameAmong(position, [
          {
            value: row,
            keywords: [row.seat.position, row.seat.position.replace(/-/g, ' '), words.noun.toLowerCase()],
            title: words.noun,
          },
        ]);
        if (named.kind === 'one') kept.push(row);
      }
      rows = kept;
    }
    if (rows.length === 0) {
      const what = [asked, position].filter((w) => w !== '').join(' ');
      return { ok: false, reason: 'hiring-nothing-waiting', facts: what === '' ? {} : { what } };
    }
    // ⭐ The number is the organization's (paths D7): two of your
    // applications may share it — refused, each named, never both.
    const hires = [...new Set(rows.map((r) => r.hire.path))];
    if (/^\d+$/.test(asked) && hires.length > 1) {
      const applications: string[] = [];
      for (const path of hires) {
        const row = rows.find((r) => r.hire.path === path)!;
        applications.push(`${asked} at ${(await this.jobWords(row)).organizationLabel} (through ${row.hire.data.adTitle})`);
      }
      return { ok: false, reason: 'hiring-application-yours-ambiguous', facts: { n: asked, applications: applications.join('; ') } };
    }
    const at = WorldClockApi.getNow().rawValue();
    const withdrawn: { n: number; adTitle: string; jobs: { noun: string; organizationLabel: string }[] }[] = [];
    const touched = new Map<string, KeptHire>();
    for (const row of rows) {
      row.seat.state = 'withdrawn';
      row.seat.decidedAt = at;
      row.seat.decidedBy = who;
      touched.set(row.hire.path, row.hire);
      let entry = withdrawn.find((w) => w.n === row.hire.data.n && w.adTitle === row.hire.data.adTitle);
      if (!entry) {
        entry = { n: row.hire.data.n, adTitle: row.hire.data.adTitle, jobs: [] };
        withdrawn.push(entry);
      }
      entry.jobs.push(await this.jobWords(row));
    }
    for (const hire of touched.values()) await saveHire(hire);
    return { ok: true, withdrawn };
  }

  /* ─────────────────── the authority's side (W3) ─────────────────── */

  /**
   * ⭐⭐ **The gate, always live** (D4): of `rows`, the ones whose job the
   * `reader` appoints for NOW — `holdsAuthority(reader,
   * organization.getAppointingAuthority())` on each loaded organization,
   * asked once per organization. A seat's stored authority finds
   * candidates; it never admits one. A direct appointment (no ad) is no
   * application and is never read here.
   */
  private async rowsReaderAppoints(reader: Stuff, rows: readonly HireRow[]): Promise<HireRow[]> {
    const verdicts = new Map<string, boolean>();
    const out: HireRow[] = [];
    for (const row of rows) {
      if (row.hire.data.ad === undefined) continue;
      let allowed = verdicts.get(row.hire.organization);
      if (allowed === undefined) {
        const organization = await organizationAt(row.hire.organization);
        allowed =
          organization !== null &&
          MixinApi.isOrganization(organization) &&
          (await holdsAuthorityImpl(reader, organization.getAppointingAuthority()));
        verdicts.set(row.hire.organization, allowed);
      }
      if (allowed) out.push(row);
    }
    return out;
  }

  /**
   * The waiting seats `reader` appoints for — by organization (`at`), or
   * every authority they hold among the hires still awaiting one (D4: one
   * indexed read of the `awaiting` card, each distinct authority asked once).
   */
  private async waitingFor(reader: Stuff, organizationPath?: string): Promise<HireRow[]> {
    const at = organizationPath === undefined || organizationPath === '' ? null : organizationPath;
    // ⭐ One indexed read of the hires still waiting: everywhere, or at one organization.
    const waiting = (await DocumentApi.findKept(HIRE_KIND, 'awaiting', { min: '', ...(at === null ? {} : { prefix: `${at}/hires` }) }))
      .map(keptHireOf)
      .filter((h) => at === null || h.organization === at);
    let candidates = rowsOf(waiting).filter((r) => r.seat.state === 'waiting');
    // ⭐ By organization: a seat whose authority was re-authored since
    // filing is still reachable here. Everywhere: only what they hold.
    if (at !== null) {
      candidates.sort((a, b) => a.hire.data.n - b.hire.data.n);
    } else {
      const awaiting = candidates;
      const held = new Map<string, boolean>();
      candidates = [];
      for (const row of awaiting) {
        let holds = held.get(row.seat.authorityKey);
        if (holds === undefined) {
          holds = row.seat.authority !== null && (await holdsAuthorityImpl(reader, row.seat.authority));
          held.set(row.seat.authorityKey, holds);
        }
        if (holds) candidates.push(row);
      }
    }
    return this.rowsReaderAppoints(reader, candidates);
  }

  /** The rows grouped by their hire, in order: organization label, then number. */
  private async byHire(rows: readonly HireRow[]): Promise<HireRow[][]> {
    const groups = new Map<string, HireRow[]>();
    for (const row of rows) groups.set(row.hire.path, [...(groups.get(row.hire.path) ?? []), row]);
    return [...groups.values()].sort(
      (a, b) => a[0]!.hire.organization.localeCompare(b[0]!.hire.organization) || a[0]!.hire.data.n - b[0]!.hire.data.n,
    );
  }

  /** See {@link EmploymentApi.applicationsAwaiting}. */
  @CallSecurity(EmploymentApiCallers)
  public async applicationsAwaiting(organizationPath?: string): Promise<readonly WaitingApplication[]> {
    const reader = requireApplicant('applicationsAwaiting');
    const now = WorldClockApi.getNow().rawValue();
    const out: WaitingApplication[] = [];
    for (const mine of await this.byHire(await this.waitingFor(reader, organizationPath))) {
      const first = mine[0]!.hire;
      const jobs: { noun: string; organizationLabel: string }[] = [];
      for (const row of mine) jobs.push(await this.jobWords(row));
      out.push({
        n: first.data.n,
        organization: mine[0]!.hire.organization,
        at: null,
        applicantName: first.data.applicantName,
        adTitle: first.data.adTitle,
        jobs,
        ago: agoWords(first.data.filedAt, now),
      });
    }
    // Several organizations: each row says whose number it is.
    if (new Set(out.map((a) => a.organization)).size > 1) {
      const listed = out.map((a) => a.organization);
      for (const a of out) a.at = organizationWordImpl(a.organization, listed);
    }
    return out;
  }

  /**
   * The one hire application `asked` names that `reader` appoints for, and
   * its rows they appoint for (any state) — `at` naming the organization
   * when more than one keeps an application of that number (paths D7: the
   * number is the organization's). The word is a path, or found among those
   * organizations by a trailing part of the path (`GrammarApi.pathAmong`,
   * the floor's `--in` rule), else by name.
   */
  private async applicationRowsFor(
    reader: Stuff,
    asked: string,
    at?: string,
  ): Promise<{ ok: true; hire: KeptHire; rows: HireRow[] } | AnyActRefusal> {
    const typed = asked.trim();
    const notYours: AnyActRefusal = { ok: false, reason: 'hiring-not-yours', facts: { n: typed } };
    if (!/^\d+$/.test(typed)) return notYours;
    const all = (await DocumentApi.findKept(HIRE_KIND, 'n', { eq: Number(typed) })).map(keptHireOf);
    const mine = await this.rowsReaderAppoints(reader, rowsOf(all));
    // ⭐ None of the reader's: its existence is not theirs, whatever `at` says.
    if (mine.length === 0) return notYours;
    let organizations = [...new Set(mine.map((r) => r.hire.organization))].sort();
    const word = (at ?? '').trim();
    if (word !== '') {
      let named = organizationPathAmong(word, organizations);
      if (named.kind === 'none' && !word.startsWith('/')) named = EmploymentApi.organizationNamed(word, organizations);
      if (named.kind === 'none') return { ok: false, reason: 'hiring-no-such-house', facts: { what: word, n: typed } };
      organizations = named.kind === 'one' ? [named.one] : [...named.tie];
    }
    if (organizations.length > 1) {
      const houses: string[] = [];
      for (const path of organizations) houses.push((await this.jobWords(mine.find((r) => r.hire.organization === path)!)).organizationLabel);
      return { ok: false, reason: 'hiring-application-ambiguous', facts: { n: typed, houses: GrammarApi.joinList(houses) } };
    }
    const rows = mine.filter((r) => r.hire.organization === organizations[0]);
    return { ok: true, hire: rows[0]!.hire, rows };
  }

  /** See {@link EmploymentApi.applicationFor}. */
  @CallSecurity(EmploymentApiCallers)
  public async applicationFor(asked: string, at?: string): Promise<ApplicationRead | AnyActRefusal> {
    const reader = requireApplicant('applicationFor');
    // ⭐ An application with none of the reader's jobs on it reads exactly
    // as one that does not exist: its existence is not the reader's.
    const found = await this.applicationRowsFor(reader, asked, at);
    if (!found.ok) return found;
    const { hire, rows } = found;
    const jobs: { noun: string; organizationLabel: string; state: string }[] = [];
    const answers: AnsweredQuestion[] = [...hire.data.answers];
    const asks = new Set(answers.map((a) => a.ask));
    for (const row of rows) {
      jobs.push({ ...(await this.jobWords(row)), state: stateWords(row.seat) });
      for (const a of row.seat.supplement) {
        if (asks.has(a.ask)) continue;
        asks.add(a.ask);
        answers.push(a);
      }
    }
    return {
      ok: true,
      n: hire.data.n,
      applicantName: hire.data.applicantName,
      adTitle: hire.data.adTitle,
      ago: agoWords(hire.data.filedAt, WorldClockApi.getNow().rawValue()),
      jobs,
      answers,
    };
  }

  /** See {@link EmploymentApi.decline}. */
  @CallSecurity(EmploymentApiCallers)
  public async decline(
    asked: string,
    how: { position?: string; note?: string; at?: string },
  ): Promise<Declined | AnyActRefusal> {
    const reader = requireApplicant('decline');
    const found = await this.applicationRowsFor(reader, asked, how.at);
    if (!found.ok) return found;
    // The decision and its write share the organization's turn, the hire
    // re-read inside it (paths D7).
    return inHireTurns([found.hire.organization], async () => {
      const fresh = await hireAt(found.hire.path);
      if (fresh === null) return { ok: false, reason: 'hiring-not-yours', facts: { n: asked.trim() } };
      const keys = new Set(found.rows.map((r) => r.seat.position));
      return this.declineWithin(reader, asked, rowsOf([fresh]).filter((r) => keys.has(r.seat.position)), how);
    });
  }

  /** The decline itself, on the rows the reader appoints for, inside the organization's turn. */
  private async declineWithin(
    reader: Stuff,
    asked: string,
    rows: readonly HireRow[],
    how: { position?: string; note?: string },
  ): Promise<Declined | AnyActRefusal> {
    let chosen = [...rows];
    const position = (how.position ?? '').trim();
    if (position !== '') {
      chosen = [];
      const words: { noun: string; organizationLabel: string }[] = [];
      for (const row of rows) {
        const w = await this.jobWords(row);
        words.push(w);
        const named = GrammarApi.nameAmong(position, [
          { value: row, keywords: [row.seat.position, row.seat.position.replace(/-/g, ' '), w.noun.toLowerCase()], title: w.noun },
        ]);
        if (named.kind === 'one') chosen.push(row);
      }
      if (chosen.length === 0) {
        return {
          ok: false,
          reason: 'hiring-no-such-job',
          facts: { what: position, ad: rows[0]?.hire.data.adTitle ?? '', jobs: GrammarApi.joinList(words.map((w) => w.noun)) },
        };
      }
    }
    const waiting = chosen.filter((r) => r.seat.state === 'waiting');
    if (waiting.length === 0) {
      return {
        ok: false,
        reason: 'hiring-decided',
        facts: { n: asked.trim(), ...(position !== '' ? { what: position } : {}) },
      };
    }
    const hire = waiting[0]!.hire;
    const at = WorldClockApi.getNow().rawValue();
    const note = (how.note ?? '').trim();
    const by = reader.getIdentityPath() ?? '';
    const jobs: { noun: string; organizationLabel: string }[] = [];
    for (const row of waiting) jobs.push(await this.jobWords(row));
    for (const row of waiting) {
      row.seat.state = 'declined';
      row.seat.decidedAt = at;
      row.seat.decidedBy = by || null;
      row.seat.note = note !== '' ? note : null;
    }
    await saveHire(hire);
    await SocialApi.message(hire.data.applicant, {
      who: jobs[0]!.organizationLabel,
      reason: 'hiring-declined-notice',
      facts: { ad: hire.data.adTitle, jobs: jobsInWords(jobs), ...(note !== '' ? { note } : {}) },
    });
    return { ok: true, applicantName: hire.data.applicantName, jobs };
  }

  /**
   * See {@link EmploymentApi.waitingOn}. One count of the applications on
   * jobs this person appoints for, read off the hires at every asking.
   */
  @CallSecurity(EmploymentApiCallers)
  public async waitingOn(identity: string): Promise<WaitingOn[]> {
    const person = liveBodyOf(identity);
    if (person === null) return [];
    const count = new Set((await this.waitingFor(person)).map((r) => r.hire.path)).size;
    return count === 0 ? [] : [{ reason: 'hiring-waiting-notice', facts: { count }, runs: 'house applications' }];
  }

  /* ─────────────────── the roster (W4, D7) ─────────────────── */

  /**
   * ⭐ May `reader` read `organization`'s roster? Its keeper (the appointing
   * authority, by the shipped proprietor rule), anyone holding a seat there
   * (a member of a guild among them), or — for a guild — the appointing
   * authority of an employer its membership seat's `hiredBy` names AND
   * whose seat requires the guild back (D8's agreement; each employer
   * loaded by path at the act — at most the entries one seat authors).
   */
  private async mayReadRoster(reader: Stuff, organization: OrganizationStuff): Promise<boolean> {
    if (await isProprietorOfImpl(reader, organization)) return true;
    if (holdsPositionImpl(reader, organization)) return true;
    // A member of a guild — on its roll's group (paths W3c), no record.
    if (MixinApi.isEmployed(reader) && (await seatsOfImpl(organization, reader)).length > 0) return true;
    const guildPath = organization.getOrganizationPath();
    for (const h of organization.hiringEmployers()) {
      const employer = await organizationAt(h.organization);
      if (employer === null || !MixinApi.isOrganization(employer)) continue;
      if (employer.getPosition(h.position)?.requires?.member !== guildPath) continue;
      if (await holdsAuthorityImpl(reader, employer.getAppointingAuthority())) return true;
    }
    return false;
  }

  /** See {@link EmploymentApi.rosterOf}. */
  @CallSecurity(EmploymentApiCallers)
  public async rosterOf(asked: string): Promise<RosterView | AnyActRefusal> {
    const reader = requireApplicant('rosterOf');
    const named = asked.trim();
    const organization = await EmploymentApi.resolveOrganization(named);
    if (organization === null || !MixinApi.isOrganization(organization)) {
      return { ok: false, reason: 'no-such-name', facts: { what: named, noun: 'house', offered: '' } };
    }
    const org = organization as unknown as OrganizationStuff;
    const label = organization.label();
    if (!(await this.mayReadRoster(reader, org))) {
      return { ok: false, reason: 'hiring-roster-closed', facts: { organization: label } };
    }
    // The chart is read CURRENT: absent holders vacated, the sign written.
    let closed = false;
    if (MixinApi.isBusiness(organization)) {
      await closedSignImpl(organization as unknown as BusinessStuff);
      closed = organization.isClosed();
    }
    const seat = org.membershipSeat();
    const members = seat ? { noun: nounOf(seat), people: await this.membersOf(org, seat) } : null;
    const chart: RosterSeat[] = [];
    for (const position of org.getPositions()) {
      if (seat !== undefined && position.key === seat.key) continue;
      const holders: { who: string; shift: 'on shift' | 'off shift' | 'away' }[] = [];
      for (const key of org.holdersOf(position.key)) {
        const live = holderBody(key);
        holders.push({
          // A name, never a raw identity path (the transcript names people).
          who: live ? personName(live) : 'someone',
          shift: live && MixinApi.isEmployed(live) ? (live.isOnShift() ? 'on shift' : 'off shift') : 'away',
        });
      }
      chart.push({ key: position.key, holders });
    }
    return { ok: true, organizationLabel: label, closed, members, chart };
  }

  /**
   * ⭐⭐ See {@link EmploymentApi.rollOf} (bodies plan B7, D127): who holds
   * the seat on the durable record, as identity paths — exactly the people
   * {@link membersOf} lists, so the front page's count, `house roster` and
   * a body's roll agree. An organization that does not stand, or a seat it
   * does not have, holds nobody.
   */
  @CallSecurity(EmploymentApiCallers)
  public async rollOf(organizationPath: string, positionKey: string, atMs?: number): Promise<string[]> {
    const organization = await organizationAt(organizationPath);
    if (organization === null || !MixinApi.isOrganization(organization)) return [];
    if (organization.getPosition(positionKey) === undefined) return [];
    const held = await this.seatHolders(organization as unknown as OrganizationStuff, positionKey);
    const now = [...held.rows.map((r) => r.hire.data.applicant), ...held.live];
    if (atMs === undefined) return now;
    // ⭐ As of a real instant (#319; a seat is dated in game time, so each date
    // is asked for the real instant it fell at): whoever's record says they were in the seat
    // then, and today's holders but those whose record starts after it. A
    // holder with no record has no date, and is read as they are now.
    const then = new Set<string>();
    const later = new Set<string>();
    for (const row of rowsOf(await hiresFiledUnder('appointed', seatKey(organization.getOrganizationPath(), positionKey)))) {
      if (row.seat.position !== positionKey || row.seat.state !== 'appointed') continue;
      const who = row.hire.data.applicant;
      if (WorldClockApi.realAt(row.seat.decidedAt ?? 0) > atMs) later.add(who);
      else if (row.seat.endedAt !== null && row.seat.endedAt !== undefined && WorldClockApi.realAt(row.seat.endedAt) > atMs) then.add(who);
    }
    for (const who of now) if (!later.has(who)) then.add(who);
    return [...then];
  }

  /**
   * ⭐⭐ **A seat's holders — the one durable read** (D7): the appointed
   * rows at the seat that have not ended (an absent holder is still one —
   * `holdersOf` reads live bodies only), one per person, earliest first,
   * and the live holders who have no row (holders from before the record),
   * by identity path.
   */
  private async seatHolders(organization: OrganizationStuff, positionKey: string): Promise<{ rows: HireRow[]; live: string[] }> {
    const path = organization.getOrganizationPath();
    // ⭐⭐ One list (paths W3c): a seat that names its roll is held by the
    // group's members and nobody else — however they came on (the ad, or
    // `group add` by the pen). A member's hire, when there is one, is only
    // the record of how they came in: it says since when and what they
    // wanted, never whether they are on.
    const roll = organization.getPosition(positionKey)?.roll;
    if (roll !== undefined) {
      const members = keepsRoll(organization, roll) ? await GroupApi.rollOf(roll) : [];
      const latest = new Map<string, HireRow>();
      for (const row of rowsOf(await hiresFiledUnder('appointed', seatKey(path, positionKey)))) {
        if (row.seat.position !== positionKey || row.seat.state !== 'appointed') continue;
        const was = latest.get(row.hire.data.applicant);
        if (was === undefined || (row.seat.decidedAt ?? 0) >= (was.seat.decidedAt ?? 0)) latest.set(row.hire.data.applicant, row);
      }
      const rows: HireRow[] = [];
      const live: string[] = [];
      for (const key of new Set(members)) {
        const row = latest.get(key);
        if (row !== undefined) rows.push(row);
        else live.push(key);
      }
      return { rows, live };
    }
    const found = rowsOf(await hiresFiledUnder('appointed', seatKey(path, positionKey)))
      .filter((r) => r.seat.position === positionKey && r.seat.state === 'appointed' && (r.seat.endedAt ?? null) === null)
      .sort((a, b) => (a.seat.decidedAt ?? 0) - (b.seat.decidedAt ?? 0));
    const seen = new Set<string>();
    const rows: HireRow[] = [];
    for (const row of found) {
      if (seen.has(row.hire.data.applicant)) continue;
      seen.add(row.hire.data.applicant);
      rows.push(row);
    }
    const live = organization.holdersOf(positionKey).filter((key) => !seen.has(key));
    return { rows, live: [...new Set(live)] };
  }

  /**
   * ⭐⭐ **A guild's members** (D7) — the seat's durable holders
   * ({@link seatHolders}), each with since when and every choose-any-of
   * answer they gave (G10). The same read, counted, is the front page's
   * *members* (W6).
   */
  private async membersOf(organization: OrganizationStuff, seat: Position): Promise<RosterMember[]> {
    const held = await this.seatHolders(organization, seat.key);
    const now = WorldClockApi.getNow().rawValue();
    const out: RosterMember[] = [];
    for (const row of held.rows) {
      const wants: string[] = [];
      for (const a of [...row.hire.data.answers, ...row.seat.supplement]) {
        if (a.kind !== 'any-of') continue;
        for (const w of a.answer.split(',').map((x) => x.trim())) if (w !== '' && !wants.includes(w)) wants.push(w);
      }
      out.push({
        name: row.hire.data.applicantName,
        since: sinceWords(row.seat.decidedAt ?? row.hire.data.filedAt, now),
        wants: wants.length > 0 ? wants.join(', ') : null,
      });
    }
    for (const key of held.live) {
      const live = holderBody(key);
      // A member put on the roll by its pen has no hire: named from the record of players.
      const stored = live === null && PlayerApi.isAvatarIdentityPath(key)
        ? await PlayerApi.storedNameOf(key.slice(key.lastIndexOf('/') + 1))
        : null;
      out.push({ name: live ? personName(live) : (stored ?? 'someone'), since: null, wants: null });
    }
    return out;
  }

  /** See {@link EmploymentApi.frontHiring}. */
  @CallSecurity(EmploymentApiCallers)
  public async frontHiring(): Promise<FrontHiring | null> {
    // ⚠ D15 step 1 — *every open ad, wherever it is* is a listing of a
    // kind (the recorded P7 note): one indexed read, memoized by the route.
    // A malformed row is left off and logged — the page never 500s on one.
    const ads: { path: string; ad: Ad }[] = [];
    for (const doc of await DocumentApi.listOfKind('ad')) {
      if (doc.getKind() !== 'ad') continue;
      try {
        ads.push({ path: doc.getPath(), ad: new Ad(doc.getPath(), doc.getData()) });
      } catch (err) {
        // A malformed ad is a content error: its title holder is told, and
        // the page reads on without it (never a 500 on one row).
        void DiagnosticApi.record({
          path: doc.getPath(),
          channel: 'content-error',
          severity: 'error',
          message: `the ad is malformed and is left off the front page: ${err instanceof Error ? err.message : String(err)}`,
        }).catch(() => undefined);
      }
    }
    ads.sort((a, b) => a.ad.title.localeCompare(b.ad.title) || a.path.localeCompare(b.path));

    const guilds: FrontGuild[] = [];
    // G14: open while one of its agreed jobs has an opening (D8's jobs).
    const isOpen = async (path: string): Promise<boolean> => {
      const read = await agreedJobs(path).catch(() => null);
      return read !== null && read.jobs.some((j) => seatOpen(j.organization, j.position));
    };
    for (const { path, ad } of ads) {
      const poster = await organizationAt(ad.postedBy);
      const posterOrg = poster !== null && MixinApi.isOrganization(poster) ? poster : null;
      const seat = posterOrg?.membershipSeat();
      if (posterOrg && seat && seat.ads.includes(path)) {
        // D15 step 3: a guild box for the guild's own open ad.
        if (await isOpen(path)) guilds.push(await this.guildBox(posterOrg, seat, path));
      }
    }
    return guilds.length === 0 ? null : { guilds };
  }

  /** See {@link EmploymentApi.frontGigs}. */
  @CallSecurity(EmploymentApiCallers)
  public async frontGigs(limit: number): Promise<FrontPlayList<FrontPlayGig>> {
    // ⭐ Play's gigs (front-page D81 — *goods and gigs, any house*): every
    // live house's open PAID seats, read off the same `openings()` the
    // help-wanted sign derives (headcount − holders) — nothing stored,
    // nothing new. A seat hired from a guild is Make's (the Labor House
    // lists it), and a reviewed seat no ad names has no way in, so neither
    // is Play's. P36: the tracked houses (what the roster tick reads)
    // and their seats — never the world.
    const found: { gig: FrontPlayGig; figure: number }[] = [];
    for (const house of businessesUnder('')) {
      if (house.isClosed()) continue;
      for (const opening of house.openings()) {
        const seat = opening.position;
        // A seat the coffers cannot pay is not offered (alpha-money D9).
        if (!seat.isPaid() || !(await canPayAnHour(house, seat))) continue;
        const via = await viaOf(house, seat, house.hiringModeOf(seat.key));
        if (via?.kind === 'guild' || (via?.kind === 'ads' && via.ads.length === 0)) continue;
        const basis = seat.basis();
        // Highest pay first: the seat's own figure (a wage, a piece rate);
        // a rate agreed at hire or a share has none, so it sorts after.
        const figure = basis === 'time' ? seat.wageRate : basis === 'per-settlement' ? (seat.compensation?.rate ?? 0) : 0;
        found.push({
          gig: {
            words: GrammarApi.cap(nounOf(seat).replace(/-/g, ' ')),
            house: opening.houseLabel || house.label(),
            pay: seat.payPhrase(),
          },
          figure,
        });
      }
    }
    found.sort((a, b) => b.figure - a.figure || a.gig.house.localeCompare(b.gig.house) || a.gig.words.localeCompare(b.gig.words));
    return { rows: found.slice(0, Math.max(0, limit)).map((f) => f.gig), total: found.length };
  }

  /**
   * One guild box (D15 step 3): counts and authored words only. Members
   * and *filled* are D7's durable read, counted — a member signed out is
   * still one.
   */
  private async guildBox(guild: OrganizationStuff, seat: Position, adPath: string): Promise<FrontGuild> {
    const guildPath = guild.getOrganizationPath();
    const employers: FrontEmployer[] = [];
    for (const ref of guild.hiringEmployers()) {
      const employer = await organizationAt(ref.organization);
      if (employer === null || !MixinApi.isOrganization(employer)) continue;
      const hires = employer.getPosition(ref.position);
      // D8: an entry whose seat does not require the guild back is dropped.
      if (!hires || hires.requires?.member !== guildPath) continue;
      employers.push({
        name: employer.label(),
        seat: nounOf(hires),
        filled: (await this.membersOf(employer, hires)).length,
        ...(hires.headcount !== undefined ? { of: hires.headcount } : {}),
        ...(hires.summary ? { line: hires.summary } : {}),
        paid: hires.isPaid(),
      });
    }
    const description = guild.getDescription();
    return {
      name: guild.label(),
      ...(description !== '' ? { description } : {}),
      members: (await this.membersOf(guild, seat)).length,
      paid: seat.isPaid(),
      ad: adPath,
      employers,
    };
  }

  /**
   * ⭐ Every **live** business operating this room or a fixture standing
   * in it. The one candidate walk, with two consumers: the `house` verb's
   * seat resolution (`BankingControllerBase.resolveHouse`) and the
   * help-wanted sign (`noticesAt`).
   *
   * ⚠ **Live only.** Nothing here stands a house up; arriving did that —
   * the location graph attaches the house to the places its own
   * `operatingLocations` name (the scan sweep reversed the old rule that
   * an advertising house must be a `boot:` entry).
   */
  private operatorsAtImpl(here: Stuff | null): BusinessStuff[] {
    if (!here) return [];
    const out: BusinessStuff[] = [];
    const seen = new Set<string>();
    const candidates: string[] = [];
    const herePath = here.getTemplatePath();
    if (herePath) candidates.push(herePath);
    if (MixinApi.isContainer(here)) {
      for (const fixture of here.getContents()) {
        const path = fixture.getIdentityPath();
        if (path && !MixinApi.isHasInteractive(fixture)) candidates.push(path);
      }
    }
    for (const path of candidates) {
      const business = businessUnder('loc', path);
      if (!business) continue;
      const key = business.getOrganizationPath();
      if (key && seen.has(key)) continue;
      if (key) seen.add(key);
      out.push(business);
    }
    return out;
  }

  /** See {@link EmploymentApi.ensureOperatorAt}. */
  @CallSecurity(EmploymentApiCallers)
  public async ensureOperatorAt(
    locationPath: string,
  ): Promise<BusinessStuff | null> {
    return this.ensureOperatorAtInternal(locationPath);
  }

  /**
   * ⭐ The house that operates `locationPath` (a room, or a fixture), stood
   * up by FOLLOWING THE PLACE (the scan sweep, 2026-10-14) — never by a
   * scan of the template table:
   *
   *   1. live → the one-house pass, return it;
   *   2. the houses the location graph attaches to the path — or, for a
   *      live fixture, to the room it stands in — derived from each
   *      house's own `operatingLocations`: stand them up, look again;
   *   3. nobody operates here.
   *
   * Ungated, so a sibling logic method (`settleSale`) can run it without
   * tripping the `FromModule(EmploymentApi)` gate.
   */
  private async ensureOperatorAtInternal(
    locationPath: string,
  ): Promise<BusinessStuff | null> {
    let house = businessUnder('loc', locationPath);
    if (!house) {
      // The houses attached to the place in the location graph's record —
      // the path itself, or, for a fixture, the room it stands in.
      await housesAttachedTo(locationPath);
      const here =
        StuffApi.findByTemplatePath(locationPath) ??
        StuffApi.findByIdentityPath(locationPath)[0] ??
        null;
      const room = here && MixinApi.isContainable(here) ? here.getContainer() : null;
      const roomPath = room?.getIdentityPath() ?? room?.getTemplatePath() ?? '';
      if (roomPath) await housesAttachedTo(roomPath);
      house = businessUnder('loc', locationPath);
    }
    if (!house) return null;
    await this.bringHouseCurrent(house, true);
    return house;
  }

  /**
   * ⭐ **One house brought current** — the closed sign and the roster pass
   * `runTick` runs for every house, for this one only, so a house the
   * arrival just stood up has its cast rostered and its shift state right
   * before anybody reads it. Idempotent; nothing persisted (the ledger and
   * the clock are the record). A read (`look`) runs it at most once per
   * game hour per house; an act (`force`) always runs it.
   *
   * ⚠⚠ **An already-live business still needs the pass.** The roster
   * resolves against the assignees LIVE at the moment of the pass; a cast
   * NPC is spawned by residency only when a player walks in, so a pass at
   * boot skipped them, and nothing re-ran it once they existed — the cook
   * stood at his own hearth uncontracted for up to a whole game-hour.
   */
  private async bringHouseCurrent(
    house: BusinessStuff,
    force = false,
  ): Promise<void> {
    const now = WorldClockApi.getNow();
    const key = house.getOrganizationPath();
    const hour = Math.floor(now.rawValue() / 3600);
    if (!force && key && this.passedAt.get(key) === hour) return;
    if (key) this.passedAt.set(key, hour);
    await closedSignImpl(house);
    this.tickBusiness(
      house,
      DefaultCalendar.singleton().decompose(now),
      now.rawValue(),
    );
  }

  /** organizationPath → the game hour its last one-house pass ran in. */
  private passedAt = new Map<string, number>();

  /** organizationPath → its first operating location's latitude + sky (resolved off-band). */
  private skies = new Map<string, { latitudeDeg: number; profile: CelestialProfile }>();
  private skiesResolving = new Set<string>();

  /**
   * The house's local season at `nowRaw`, or `undefined` while its place
   * is still being read (a season-bound window is then off — a winter seat
   * never draws a wage on a guess).
   */
  private seasonOf(business: BusinessStuff, nowRaw: number): Season | undefined {
    const key = business.getOrganizationPath();
    if (!key) return undefined;
    const sky = this.skies.get(key);
    if (sky) return CelestialApi.seasonFor(sky.profile, nowRaw, sky.latitudeDeg);
    if (!this.skiesResolving.has(key)) {
      this.skiesResolving.add(key);
      void this.resolveSky(business, key).finally(() => this.skiesResolving.delete(key));
    }
    return undefined;
  }

  private async resolveSky(business: BusinessStuff, key: string): Promise<void> {
    const where = business.getOperatingLocations()[0];
    if (!where) return;
    try {
      // ⭐ Loaded on use, not looked up: a house whose ground nobody stands
      // on is not resident, and a residency read left its season unknown —
      // every season-bound seat off for good (the pre-merge audit).
      const place = await StuffApi.singleton<Stuff>(where);
      const site = await ZoneApi.climateSiteFor(place);
      const profile = await CelestialApi.profileFor(place);
      this.skies.set(key, { latitudeDeg: site.latitudeDeg, profile });
    } catch (err) {
      console.warn('EmploymentLogic: could not read the season of', key, err);
    }
  }

  /** See {@link EmploymentApi.businessOfProprietor}. */
  @CallSecurity(EmploymentApiCallers)
  public businessOfProprietor(subject: Stuff): BusinessStuff | null {
    // The IDENTITY path: every player shares one templatePath, and a
    // player's own stall names them by identity (D15).
    const path = subject.getIdentityPath();
    if (!path) return null;
    return businessUnder('prop', path);
  }

  /** See {@link EmploymentApi.tickRoster}. */
  @CallSecurity(EmploymentApiCallers)
  public tickRoster(): void {
    this.runTick();
  }

  /** See {@link EmploymentApi.shiftStateOf}. */
  @CallSecurity(EmployedCallers)
  public shiftStateOf(actor: Stuff): 'on-shift' | 'off-shift' {
    return MixinApi.isEmployed(actor) &&
      (actor as EmployedActor).isOnShift()
      ? 'on-shift'
      : 'off-shift';
  }

  /** See {@link EmploymentApi.operatingAccountOf}. */
  @CallSecurity(EmploymentApiCallers)
  public operatingAccountOf(business: BusinessStuff): Promise<string> {
    return operatingAccountOfImpl(business);
  }

  /** See {@link EmploymentApi.settlePiecework}. */
  @CallSecurity(EmploymentApiCallers)
  public settlePiecework(
    business: BusinessStuff,
    employeeKey: string,
    units = 1,
  ): Promise<void> {
    return settlePieceworkImpl(business, employeeKey, units);
  }

  /** See {@link EmploymentApi.flowSplitsFor}. */
  @CallSecurity(EmploymentApiCallers)
  public flowSplitsFor(
    business: BusinessStuff,
    amountMinor: number,
  ): Promise<RemittanceSplit[]> {
    return flowSplitsForImpl(business, amountMinor);
  }

  /** See {@link EmploymentApi.wageLine}. */
  @CallSecurity(EmploymentApiCallers)
  public wageLine(wage: { paidInCoinMinor?: number; settledMinor?: number }): string {
    return wageLineImpl(wage);
  }

  /** See {@link EmploymentApi.payHouseWage}. */
  @CallSecurity(EmploymentApiCallers)
  public payHouseWage(
    business: BusinessStuff,
    workerKey: string,
    amountMinor: number,
    category?: PnlCategoryArg,
    memo?: string,
  ): Promise<WagePayment> {
    return payHouseWageImpl(business, workerKey, amountMinor, category, memo);
  }

  /** See {@link EmploymentApi.payroll}. */
  @CallSecurity(EmploymentApiCallers)
  public payroll(business: BusinessStuff, worker: Stuff, amountMinor: number): Promise<WagePayment> {
    return payrollImpl(business, worker, amountMinor);
  }

  /** See {@link EmploymentApi.vacate}. */
  @CallSecurity(EmploymentApiCallers)
  public vacate(actor: Stuff, awayDays: number | null): Promise<string[]> {
    return vacateImpl(actor, awayDays);
  }

  /** See {@link EmploymentApi.bringCurrent}. */
  @CallSecurity(EmploymentApiCallers)
  public async bringCurrent(business: BusinessStuff): Promise<boolean> {
    return closedSignImpl(business);
  }

  /** See {@link EmploymentApi.settleShiftWage}. */
  @CallSecurity(EmploymentApiCallers)
  public settleShiftWage(
    business: BusinessStuff,
    employeeKey: string,
    employment: Employment,
  ): Promise<void> {
    return settleShiftWageImpl(
      business,
      employeeKey,
      employment,
      WorldClockApi.getNow().rawValue(),
    ).then(() => undefined);
  }

  /** See {@link EmploymentApi.settleSale}. */
  @CallSecurity(EmploymentApiCallers)
  public async settleSale(
    venuePath: string | null,
    amountMinor: number,
    taxableMinor: number,
    reason: string,
    extraSplits: RemittanceSplit[],
    good?: Stuff,
  ): Promise<{ tail: string; receipt: SettlementReceipt } | null> {
    if (!venuePath) return null;
    const business = await this.ensureOperatorAtInternal(venuePath);
    if (!business) return null; // no operator → served on the house
    let account: string;
    try {
      // Custody is the business's authored banksAt (never a default).
      account = await operatingAccountOfImpl(business);
    } catch {
      return null; // no authored bank → the venue can't take payment
    }
    const currency = BankingApi.compactCurrency();
    // The venue's own share-of-flow splits ride every revenue moment;
    // `extraSplits` (a consignment remainder) are appended. Empty for all
    // shipped content, so this is byte-identical today.
    const flow = await flowSplitsForImpl(business, amountMinor);
    const splits = [...flow, ...extraSplits];
    const charge: Charge = {
      amount: Money.of(amountMinor, currency),
      reason,
      presented: true,
      payeeAccountId: account,
      category: 'sales',
      splits: splits.length > 0 ? splits : undefined,
      ...(good ? { good } : {}),
      // ⭐ The tax rides the sale's own posting (money-sweep W4, #278): one
      // transaction id carries the sale and its tax leg, split to the
      // sale's covering locality where it keeps a treasury (energy D12).
      taxableMinor,
      taxAt: StuffApi.findByTemplatePath(venuePath) ?? null,
    };
    // ⭐ The settlement chooses the leg (money-sweep W4): the credential when
    // it would clear, else coin — once, before anything posts. A sale that
    // does not clear is refused (null) and has moved nothing; anything that
    // is not a refusal is a defect and propagates as it is.
    let receipt: SettlementReceipt;
    try {
      receipt = await BankingApi.settle(charge, { kind: 'any' });
    } catch (err) {
      if (err instanceof Refusal) return null;
      throw err;
    }
    const rendered = Money.of(amountMinor, currency).render();
    const tail = receipt.corpoKey
      ? `(${rendered}, ${receipt.corpoKey})`
      : `(${rendered})`;
    return { tail, receipt };
  }

}
