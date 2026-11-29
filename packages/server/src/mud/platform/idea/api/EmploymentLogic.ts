// EmploymentLogic — the hot-reloadable logic singleton behind EmploymentApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import { GrammarApi, type NameAnswer } from '../../../api/grammar';
import { NavigationApi } from '../../../api/navigation';
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import type { Stuff } from '../../../lib/stuff/Stuff';
import { CelestialApi } from '../../../api/celestial';
import { ZoneApi } from '../../../api/zone';
import type { CelestialProfile, Season } from '../../../lib/time/CelestialProfile';
import { StuffApi } from '../../../api/stuff';
import { MixinApi } from '../../../api/mixin';
import { Opening } from '../../../lib/employment/Opening';
import { CategoryMeasure } from '../../../lib/employment/CategoryMeasure';
import { MqlApi } from '../../../api/mql';
// ⭐ The own-Api self-import (the `PressLogic` precedent). A free
// function in this module has no dispatched frame of its own, so it
// re-enters through the face to acquire one — which is what lets the
// gated methods below name a caller at all.
import { EmploymentApi } from '../../../api/employment';
import { CompactApi } from '../../../api/compact';
import { GovernmentApi } from '../../../api/government';
import { PlayerApi } from '../../../api/player';
import { AppApi } from '../../../api/app';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import { PerceptionApi } from '../../../api/perception';
import { BankingApi, Money } from '../../../api/banking';
import type {
  RemittanceSplit,
  PnlCategory as PnlCategoryArg,
  Charge,
  SettlementReceipt,
} from '../../../api/banking';
import { WorldClockApi } from '../../../api/worldclock';
import { ContractApi } from '../../../api/contract';
import { MessageApi } from '../../../api/message';
import { Mml } from '../../../api/mml';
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
import { DocumentApi } from '../../../api/document';
import { DiagnosticApi } from '../../../api/diagnostics';
import { HouseNeeds, HOUSE_NEEDS_KIND, HOUSE_NEEDS_LEAF } from '../../../lib/employment/HouseNeeds';
import type { FrontNeedRow } from '@saxonberg/types';
import {
  Employment,
  EXITED_STATUSES,
  type EmploymentStatus,
} from '../../../lib/employment/Employment';
import { Currency } from "../../../lib/banking/Currency";
import { UNCAPPED } from '../../../lib/credential/Credential';

/** One game-hour in game-seconds — the roster tick cadence. */
const ONE_GAME_HOUR_S = 3_600;

/**
 * At most this many never-reported houses are stood up per roster tick to
 * file their first needs report (front-page-sources D25) — a stand-up runs
 * the house's roster pass, so the cost is spread, and paid once per house
 * per database.
 */
const HOUSE_FIRST_REPORTS_PER_TICK = 4;

/** How many of the largest reports of each kind the world's demand read ranks (D27). */
const TOP_NEEDS_READ = 8;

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
 * everyone, and each delegate already fails closed with no registry. The
 * founder passes `office` and `committee` only; see {@link PrincipalRef}
 * for why that column decides what a cold box can do at all.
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

/**
 * Proprietor authority — the organization's appointing authority, with
 * the Prime Minister's seat as the **operator override** (content-packs
 * wave 3, D2d: "the PM may do all of it anywhere" — the accountable
 * person, checked as an OFFICE, never the founder).
 *
 * ⚠ The override rides *on top of* an authority and is never one in its
 * own right — which is why there is no `author` `PrincipalRef` kind. For
 * an `entity` authority this is byte-identical to the shipped
 * `proprietorPath` check.
 */
async function isProprietorOfImpl(
  subject: Stuff,
  organization: OrganizationStuff,
): Promise<boolean> {
  if (await holdsAuthorityImpl(subject, organization.getAppointingAuthority())) {
    return true;
  }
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
 */
function holdersByPositionImpl(
  organization: OrganizationStuff,
): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const organizationPath = organization.getOrganizationPath();
  if (!organizationPath) return out;
  const add = (positionKey: string, who: string): void => {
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

/** Add `who` to `organizationPath`'s roster set, creating it if absent. */
function rememberEmployment(
  rosters: Map<string, Set<string>>,
  organizationPath: string,
  who: string,
): void {
  if (!organizationPath || !who) return;
  const bucket = rosters.get(organizationPath);
  if (bucket) bucket.add(who);
  else rosters.set(organizationPath, new Set([who]));
}

/**
 * Fill EVERY organization's roster set from one enumeration of the
 * `Employed` population, so a second organization's first read costs
 * nothing. An organization absent from the map afterwards genuinely has
 * nobody — which is why the caller flips `rostersFilled` rather than
 * treating an empty set as a miss.
 */
function fillRosters(rosters: Map<string, Set<string>>): void {
  const actors = StuffApi.findByMixin('EmployedMixin').filter(
    (x): x is EmployedActor => MixinApi.isEmployed(x),
  );
  for (const actor of actors) {
    const who = actor.getIdentityPath();
    if (!who) continue;
    for (const record of actor.getEmployments()) {
      rememberEmployment(rosters, record.organizationPath, who);
    }
  }
}


/** What a body of people calls itself. */
function organizationLabelImpl(body: Stuff): string {
  // ⭐ An organization that has a NAME reads by it. A business is a
  // publisher too, and a publisher's label falls back to its template
  // PATH: every business without a press label told a new hand "taken on
  // as labourer at /world/terminus/eternal/campus-farm/idea/farm-unit"
  // (field population's browser walk) — the university farm, Quist's farm
  // and the sawmill all have names.
  if (MixinApi.isOrganization(body) && body.getName().length > 0) {
    return body.getPresentation();
  }
  return MixinApi.isPublisher(body) ? body.getLabel() : body.getPresentation();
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
 * A whole-word match on the label wins outright; otherwise the first loose
 * match (label substring, or a path whose last atom is the needle) answers,
 * which is what keeps a half-typed keyword working.
 */
function findOrganizationImpl(asked: string): Stuff | null {
  // ⭐ By the one rule (naming overhaul D-C5 rule 6): a body of people is
  // named by what it calls itself and its row key; a tie keeps the first
  // by identity path (the stable order), never a substring.
  if (asked.trim() === '') return null;
  const candidates = [...StuffApi.findByMixin('OrganizationMixin')].sort((a, b) =>
    (a.getIdentityPath() ?? '').localeCompare(b.getIdentityPath() ?? ''),
  );
  const answer = GrammarApi.nameAmong(
    asked,
    candidates.map((org) => {
      const key = (org.getIdentityPath() ?? '').split('/').pop() ?? '';
      const label = organizationLabelImpl(org);
      return { value: org, keywords: [label, key, key.replace(/-/g, ' ')].filter((k) => k !== '').map((k) => k.toLowerCase()), title: label };
    }),
  );
  return answer.kind === 'one' ? answer.one : answer.kind === 'tie' ? answer.tie[0]! : null;
}

/**
 * ⭐ **Who works at `organizationPath`** — the memo read, resolved to live
 * actors. The set holds durable identity paths, so resolution is one
 * O(1) trie hit each and an actor that has since been destroyed simply
 * drops out. Population is **exactly** what the former registry walk
 * produced: live, registered, `Employed`.
 *
 * Deliberately not exported and deliberately not on the mixin: the
 * question *who works here* has one owner, and the free functions below
 * are inside it.
 */
function employeesOfImpl(organizationPath: string): EmployedActor[] {
  if (!organizationPath) return [];
  const out: EmployedActor[] = [];
  for (const key of EmploymentApi.employeesOf(organizationPath)) {
    const actor = StuffApi.findByTemplatePath(key);
    if (actor && MixinApi.isEmployed(actor)) out.push(actor as EmployedActor);
  }
  return out;
}

/**
 * Every live Business — an MQL system enumeration (null giver: the roster
 * tick and the purchasing read must see every business regardless of any
 * viewer's fog). The singleton caches this; the free functions read it
 * fresh.
 */
function allBusinessesImpl(): BusinessStuff[] {
  const matches = StuffApi.findByMixin('BusinessMixin');
  return matches.filter((s): s is BusinessStuff =>
    MixinApi.hasMixin(s, Mixins.Business),
  );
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

/** Hire `actor` into `business`'s `positionKey`. Returns the record, or null. */
async function hireImpl(
  organization: OrganizationStuff,
  actor: Stuff,
  positionKey: string,
): Promise<Employment | null> {
  if (!MixinApi.isEmployed(actor)) return null;
  const record = organization.hire(
    actor as EmployedActor,
    positionKey,
    WorldClockApi.getNow().rawValue(),
  );
  if (record) {
    await issueHouseCardImpl(organization, actor, positionKey);
    await startWorkForHiredNpcImpl(organization, actor, positionKey);
  }
  return record;
}

/**
 * ⭐⭐⭐ **A hand taken on at a house that starts its hires** — the exact
 * sibling of {@link issueHouseCardImpl} below, and for the same reason:
 * *do for an NPC what a player does for themselves.*
 *
 * ⚠⚠ Gated on the HOUSE's own `startsShiftOnHire`, default `false`, and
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
    actor.teleport(where);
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
 * that account is left alone. A business with no `banksAt` has no
 * account to link — nothing is issued.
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

/** Fire / quit — flip the record's status (history is preserved). The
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
  if (organization && MixinApi.hasMixin(organization, Mixins.Organization)) {
    (organization as OrganizationStuff).endEmployment(
      actor as EmployedActor,
      status,
    );
  } else {
    (actor as EmployedActor)._setEmploymentStatus(organizationPath, status);
  }
  // Leaving the position takes the house account out of the wallet: the
  // link was the position's, never the holder's. Best-effort — a business
  // with no operating account (or an actor with no credential) has nothing
  // to unlink. The proprietor keeps standing authority (a cover never
  // links, so a cover's end never unlinks).
  if (organization && MixinApi.isBusiness(organization)) {
    const account = await BankingApi.primaryAccountIdOf(
      organization.getAccountPath(),
    );
    if (account) BankingApi.unlinkAccount(actor, account);
  }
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
      if ((await PlayerApi.absentForDays(who)) < clock) continue;
      const live = StuffApi.findByTemplatePath(who);
      if (!live) continue;
      const vacated = await vacateImpl(live);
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
 * ⭐ Vacate every seat `actor` holds (economic bootstrap D16): each
 * non-exited record → `vacated`, a terminal exit the roster never
 * resurrects, and the house account out of the wallet — the same path a
 * quit takes, with nobody choosing it. Returns the organizations vacated.
 */
async function vacateImpl(actor: Stuff): Promise<string[]> {
  if (!MixinApi.isEmployed(actor)) return [];
  const out: string[] = [];
  for (const record of (actor as EmployedActor).getEmployments()) {
    if (TERMINAL.includes(record.status)) continue;
    await endEmploymentImpl(actor, record.organizationPath, 'vacated');
    out.push(record.organizationPath);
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
async function buysForImpl(
  actor: Stuff,
  businesses: readonly BusinessStuff[],
): Promise<BusinessStuff[]> {
  const who = actor.getIdentityPath() ?? actor.getTemplatePath();
  if (!who) return [];
  // The actor's own records + each business's roster — never the
  // world-wide holder scan (`holdersByPositionImpl`): `buysFor` runs on
  // every `consign`/`buy`-as-the-house and every keeper beat, and the
  // first live drive found it at 70% of a saturated CPU.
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
 * the on-hand total over the goods the **viewer perceives** (litres over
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
  const goods = perceivedGoods(viewer);
  const sheet: StockSheetLine[] = business.getParLines().map((line) => {
    let onHand = 0;
    for (const item of goods) {
      onHand += CategoryMeasure.contribution(item, line.category, line.unit);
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
 * shift, a house with `offShift: out` takes the hand out of the narrative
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
  if (!onShift) return placeOffShift(business, actor);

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
    actor.teleport(dest as Stuff & Container);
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
async function placeOffShift(business: BusinessStuff, actor: Stuff): Promise<string | null> {
  if (business.getOffShift() !== 'out') return null;
  if (!MixinApi.isMobile(actor) || !MixinApi.isContainable(actor)) return null;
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
    actor.teleport(dest as Stuff & Container);
    return called;
  }
  if (here === null) return '';
  // ⭐ Out of the narrative: the departure line, then null.
  MessageApi.scene(actor).topic('act.move').toPeers(Mml.compose`${Mml.actor(actor)} leaves.`).send();
  ContainmentApi.move(actor as Stuff & Containable, null);
  return '';
}

/**
 * ⭐ The proprietor covers their own house when nobody rostered is
 * tending it, and stands down when somebody is.
 *
 * ⚠ The old `covers` brain asked *is another on-shift maker in MY room*,
 * which made cover a question about where the proprietor happened to be
 * standing. This asks it of the HOUSE: is any rostered holder of a
 * `fulfills` seat on shift anywhere this house operates. A proprietor in
 * the back office no longer concludes the bar is unattended.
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
  // ⭐ A proprietor who holds a seat on this house's OWN roster is the
  // roster's: their employment is a shift, not a cover, and standing a
  // "cover" down deletes the house's employment outright (`endCover`). The
  // storage-and-ice drive found it — the ice company's keeper is also its
  // proprietor, and every pass that found the house hand on shift erased
  // her, so nobody was ever keeping the book.
  if (business.getRoster().getAssignments().some((a) => a.assignee === proprietorKey)) return;

  let rosteredOnShift = false;
  for (const assignment of business.getRoster().getAssignments()) {
    if (!fulfillingSeats.some((p) => p.key === assignment.positionKey)) {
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

  const covering =
    proprietor.getEmployment(businessPath)?.status === 'on-shift';
  if (!rosteredOnShift && !covering) {
    business.beginCover(proprietor as EmployedActor, nowRaw);
    // A cover is a shift: stand where the work is.
    await moveForShift(
      business,
      {
        positionKey: fulfillingSeats[0]!.key,
        assignee: proprietorKey,
        schedule: [],
      },
      proprietor,
      true,
    );
  } else if (rosteredOnShift && covering) {
    business.endCover(proprietor as EmployedActor);
  }
}

/** End a proprietor's cover: drop the transient cover Employment. */
function endCoverImpl(self: Stuff, business: OrganizationStuff): void {
  if (!MixinApi.isEmployed(self)) return;
  business.endCover(self as EmployedActor);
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
 * The one resolution seam for a Business's operating account: custody is
 * the business's **authored** `banksAt` — where a business banks is a fact
 * about the business (a term of its arrangement), never a call-site
 * default. A business that authors no `banksAt` cannot open an operating
 * account: an authoring error, refused loudly (the
 * no-operator-to-collect-the-fare precedent).
 */
async function operatingAccountOfImpl(
  business: BusinessStuff,
): Promise<string> {
  const banksAt = business.getBanksAt();
  if (!banksAt) {
    throw new Error(
      `EmploymentLogic.operatingAccountOf: ${business.getTemplatePath()} ` +
        `authors no banksAt — a business must name the bank that custodies ` +
        `its operating account`,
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
  if (!hasLedgerRows.has(account) && (await BankingApi.entriesFor(account)).length > 0) {
    hasLedgerRows.add(account);
  }
  if (!hasLedgerRows.has(account)) {
    const advanced = await ContractApi.openingAdvance(business.getAccountPath());
    if (!advanced.ok && advanced.reason !== 'already-advanced' && advanced.reason !== 'no-facility') {
      console.warn(
        `EmploymentLogic: ${business.getTemplatePath()} opened with no advance — ` +
          `${advanced.reason} ${advanced.detail}`,
      );
    }
  }
  return account;
}

export type WagePayment =
  | { ok: true; paidMinor: number; drewMinor: number; discharged: string[] }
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
): Promise<WagePayment> {
  const account = await operatingAccountOfImpl(business);
  if (!(await ensurePayableWorker(workerKey, business))) {
    return { ok: false, reason: 'no-account', detail: workerKey };
  }
  const arrearsOwed = business.arrearsOwedTo(workerKey)?.amountMinor ?? 0;
  const due = amountMinor + arrearsOwed;
  const currency = BankingApi.compactCurrency();
  let drewMinor = 0;
  let held = BankingApi.balanceOf(account).minor;
  if (held < due) {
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
        await refuseWage(business, workerKey, amountMinor, held, due, drawn.detail);
        return { ok: false, reason: 'insufficient-funds', detail: drawn.detail };
      }
    }
    if (held < due) {
      await refuseWage(business, workerKey, amountMinor, held, due, 'no bank to draw on');
      return { ok: false, reason: 'insufficient-funds', detail: 'no bank to draw on' };
    }
  }
  await BankingApi.payWage(account, workerKey, Money.of(due, currency), category, memo);
  if (arrearsOwed > 0) business.settlePayrollArrears(workerKey, arrearsOwed);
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
  return { ok: true, paidMinor: due, drewMinor, discharged };
}

/** Record an unpaid wage as an arrear and tell the proprietor, if resident. */
async function refuseWage(
  business: BusinessStuff,
  workerKey: string,
  amountMinor: number,
  heldMinor: number,
  dueMinor: number,
  why: string,
): Promise<void> {
  // The arrear is the NEW wage only — what was already owed stays owed.
  business.addPayrollArrear({ workerKey, amountMinor, at: WorldClockApi.getNow().rawValue() });
  const currency = BankingApi.compactCurrency();
  const worker = StuffApi.findByTemplatePath(workerKey);
  const who = worker?.getPresentation() ?? workerKey;
  const proprietorKey = business.getProprietor();
  const proprietor = proprietorKey ? StuffApi.findByTemplatePath(proprietorKey) : undefined;
  if (proprietor && PlayerApi.isAvatarStuff(proprietor)) {
    MessageApi.scene(proprietor)
      .topic('act.deed')
      .toSelf(
        Mml.compose`Payroll refused: the house holds ${Money.of(heldMinor, currency).render()} and owes ${who} ${Money.of(dueMinor, currency).render()}; no working-capital line — ${why}. The wage stands on the book until the house can pay it.`,
      )
      .send();
  }
}

/**
 * Ensure a worker can be paid into an account, **payer-derived**: an NPC
 * with no account gets one opened at the *employer's* bank (your first
 * account opens where your first money comes from — the business's
 * authored `banksAt`). A **player** is never silently signed up for a
 * bank: no primary account → not payable (false); they open their own at
 * a branch.
 */
async function ensurePayableWorker(
  employeeKey: string,
  business: BusinessStuff,
): Promise<boolean> {
  if ((await BankingApi.primaryAccountIdOf(employeeKey)) != null) return true;
  const live = StuffApi.findByTemplatePath(employeeKey);
  if (live && PlayerApi.isAvatarStuff(live)) return false;
  const banksAt = business.getBanksAt();
  if (!banksAt) return false;
  // A worker's first account opens in the PAYER's currency — which is how
  // company-scrip wages will eventually work. Nothing else here is scrip.
  // It opens on nothing: a worker EARNS.
  await BankingApi.ensureVenueAccount(
    employeeKey,
    banksAt,
    '',
    BankingApi.compactCurrency(),
  );
  return true;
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
  opts: { tell?: boolean } = {},
): Promise<void> {
  const onSince = employment.onShiftSince;
  if (onSince == null) return; // never actually on shift
  if (!employeeKey) return;
  // Unpaid cover: the proprietor tending their own bar draws no wage.
  if (employeeKey === business.getProprietor()) return;

  const position = business.getPosition(employment.positionKey);
  if (!position || position.wageRate <= 0) return;
  // A non-time basis accrues no shift wage (piecework pays per attributed
  // settlement, share-of-flow at the revenue split). With no authored
  // non-time Position, behavior is byte-identical to before.
  if (position.basis() !== 'time') return;

  const gameHours = (offTimeRaw - onSince) / ONE_GAME_HOUR_S;
  if (gameHours <= 0) return;
  const amount = Math.round(position.wageRate * gameHours);
  if (amount <= 0) return;

  // Payer-derived payability: an NPC worker (the terminal clerk, the bar
  // cast) gets an account opened at the employer's own bank; a player who
  // hasn't opened one forfeits until they do (never silently signed up).
  // The one way a house pays (D18): arrears first, a working-capital draw
  // where earned, else a refusal on the book.
  const paid = await payHouseWageImpl(business, employeeKey, amount);
  // ⭐ A refused wage is a FACT the payroll reports; what to do about it is
  // the worker's decision (sugar D10) — a person is told, a hand past what
  // they will stand walks off. Both shift ends (the roster tick and
  // `clock off`) come through here.
  // ⚠ A settle at LEAVING tells nobody: the worker is being unloaded or has
  // gone, and loading them back to hear it would undo the leaving. The
  // arrear stands on the book either way.
  if (!paid.ok && paid.reason === 'insufficient-funds' && opts.tell !== false) {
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
      await worker.onWageRefused(
        business,
        owed.amountMinor,
        owed.oldestAtS,
        offTimeRaw,
      );
    }
  }
  if (!paid.ok && paid.reason === 'no-account') {
    console.warn(
      `EmploymentLogic: ${employeeKey} has no account to be paid into ` +
        `(players open their own at a branch) — shift wage skipped`,
    );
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
  const rate = position.compensation?.rate ?? 0;
  const amount = units * rate;
  if (amount <= 0) return;
  const account = await operatingAccountOfImpl(business);
  if (!(await ensurePayableWorker(employeeKey, business))) {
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
    // Payer-derived: an NPC holder gets an account at the business's own
    // bank; a player with none is skipped (never silently signed up — the
    // split simply doesn't fire until they open an account).
    if (!(await ensurePayableWorker(holderKey, business))) continue;
    const account = await BankingApi.primaryAccountIdOf(holderKey);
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
   * The Business index (the scan sweep, 2026-10-14). Membership is
   * StuffApi's own `BusinessMixin` bucket — maintained on register and
   * destruct, the one audit point — and the two keyed maps below are
   * derived from it. ⭐ They are rebuilt only when the population CHANGES
   * (the bucket's membership moves, or a house re-points its premises —
   * `getOperatingRevision`), never on a
   * miss: most rooms have no house, so a miss is the ordinary answer and
   * re-enumerating on one made every `look` a scan.
   */
  private businessCache: BusinessStuff[] | null = null;
  private businessCacheSize = -1;
  private businessCacheRevision = -1;

  /**
   * `operatingLocation → Business` and `proprietorPath → Business`, built
   * from the same enumeration that fills `businessCache`. Keyed lookups
   * replace the `.find(predicate)` over the whole list that `findBusiness`
   * used to do — the shape `lint:whole-table` forbids at the call site.
   */
  private businessByLocation: Map<string, BusinessStuff> | null = null;
  private businessByProprietor: Map<string, BusinessStuff> | null = null;

  private allBusinesses(): BusinessStuff[] {
    const live = allBusinessesImpl();
    const cached = this.businessCache;
    const revision = live.reduce((n, b) => n + b.getOperatingRevision(), 0);
    if (
      cached &&
      live.length === this.businessCacheSize &&
      revision === this.businessCacheRevision &&
      live.every((b, i) => b === cached[i])
    ) {
      return cached;
    }
    this.businessCache = live;
    this.businessCacheSize = live.length;
    this.businessCacheRevision = revision;
    const byLocation = new Map<string, BusinessStuff>();
    const byProprietor = new Map<string, BusinessStuff>();
    for (const b of live) {
      for (const loc of b.getOperatingLocations()) {
        if (!byLocation.has(loc)) byLocation.set(loc, b);
      }
      const proprietor = b.getProprietor();
      if (proprietor && !byProprietor.has(proprietor)) {
        byProprietor.set(proprietor, b);
      }
    }
    this.businessByLocation = byLocation;
    this.businessByProprietor = byProprietor;
    return live;
  }

  /** A keyed business lookup. ⭐ A miss is an answer, never a rescan. */
  private businessByKey(
    which: 'location' | 'proprietor',
    key: string,
  ): BusinessStuff | null {
    if (!key) return null;
    this.allBusinesses();
    const map =
      which === 'location' ? this.businessByLocation : this.businessByProprietor;
    return map?.get(key) ?? null;
  }



  /**
   * ⭐⭐ **The employee roster memo** — `organizationPath → the durable
   * identities of everyone holding a record there`, terminal records
   * included (an exit has to be *visible* to suppress the authored roster
   * entry; see `holdersByPositionImpl`).
   *
   * **A memo, never a warm.** It is filled once, lazily, from a single
   * index-answerable enumeration of `EmployedMixin`, and maintained
   * thereafter by `noteEmployments` — which the `employments` setter on
   * `EmployedMixin` fires on every write. A logic reload starts empty and
   * re-derives; nothing at boot has to remember to fill it.
   *
   * **Additive, and safe when stale.** Nothing is ever removed: an entry
   * whose actor has quit, been destroyed or was never registered resolves
   * to no record and every reader skips it. That is what makes the
   * maintenance a one-way witness instead of a second lifecycle.
   */
  private employeeRosters = new Map<string, Set<string>>();
  private rostersFilled = false;

  /** See {@link EmploymentApi.employeesOf}. */
  @CallSecurity(EmploymentApiCallers)
  public employeesOf(organizationPath: string): readonly string[] {
    if (!organizationPath) return [];
    if (!this.rostersFilled) {
      // ⚠ The fill is a module-private FREE function called from here, not
      // a private method: a private method still dispatches through the
      // instance proxy and would push a frame of its OWN name, while the
      // registry-wide read is gated on the pair (this template,
      // `employeesOf`). See call-security.md § the calling function.
      fillRosters(this.employeeRosters);
      this.rostersFilled = true;
    }
    const bucket = this.employeeRosters.get(organizationPath);
    return bucket ? [...bucket] : [];
  }

  /** See {@link EmploymentApi.noteEmployments}. */
  @CallSecurity(EmployedCallers)
  public noteEmployments(actor: Stuff): void {
    // Before the fill there is nothing to maintain — the fill will see it.
    if (!this.rostersFilled) return;
    if (!MixinApi.isEmployed(actor)) return;
    const who = actor.getIdentityPath();
    if (!who) return;
    for (const record of (actor as EmployedActor).getEmployments()) {
      rememberEmployment(this.employeeRosters, record.organizationPath, who);
    }
  }

  /** See {@link EmploymentApi.findOrganization}. */
  @CallSecurity(EmploymentApiCallers)
  public findOrganization(asked: string): Stuff | null {
    return findOrganizationImpl(asked);
  }

  /** See {@link EmploymentApi.organizationNamed}. */
  @CallSecurity(EmploymentApiCallers)
  public organizationNamed(text: string, paths: readonly string[]): NameAnswer<string> {
    return GrammarApi.nameAmong(
      text,
      [...new Set(paths)].map((path) => {
        const body = StuffApi.findByTemplatePath(path);
        const label = body ? organizationLabelImpl(body) : (path.split('/').pop() ?? path);
        const key = path.split('/').pop() ?? '';
        return { value: path, keywords: [label, key, key.replace(/-/g, ' ')].filter((k) => k !== '').map((k) => k.toLowerCase()), title: label };
      }),
    );
  }

  /** See {@link EmploymentApi.organizationLabel}. */
  @CallSecurity(EmploymentApiCallers)
  public organizationLabel(body: Stuff): string {
    return organizationLabelImpl(body);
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
    for (const business of this.allBusinesses()) {
      this.tickBusiness(business, date, nowRaw);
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
          void StuffApi.singleton<Stuff>(assignment.assignee)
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
      {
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
      }
      if (TERMINAL.includes(emp.status)) continue;

      // The slot the clock is in now — the first in file order (the
      // overlap is refused by `lint:openings`). `Roster.evaluate` per slot
      // stays the ONE on-test (repair P4: a season-aware clock rides it).
      const onSlot = slots.find((a) => roster.evaluate(a, clock) === 'on-shift') ?? null;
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
        moveTo(onSlot);
      } else if (onSlot && currentlyOn && stray) {
        // ⭐ Mid-shift, the hour moved the round to its next stop. A
        // restart re-moves once (the map starts empty).
        moveTo(onSlot);
        business.showShiftStatus(employed);
      } else if (desired === 'off-shift' && !currentlyOn && business.getOffShift() === 'out') {
        // ⭐ Every tick (persistence-model D15): a visit window that opened
        // this hour brings the regular in; one that closed takes them out.
        this.parkedOff.add(roundKey);
        void placeOffShift(business, actor).catch((err) =>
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
        // Settle off the captured record (has `onShiftSince`) at this
        // tick's instant, before the synchronous clear below — no race.
        void settleShiftWageImpl(
          business,
          assignment.assignee,
          emp,
          nowRaw,
        ).catch((err) =>
          console.error('EmploymentLogic: shift-wage settle failed', err),
        );
        business.endShift(employed);
        void moveForShift(business, assignment, actor, false);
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
        // ⭐ Then every live house files what it needs, and a few houses
        // nobody has stood up file their first report (front-page-sources
        // D24–D25). Off the boot pass on purpose: the boot tick stands
        // nothing up.
        void this.needsPass().catch((err) =>
          console.error('EmploymentLogic: the house-needs pass failed', err),
        );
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

  /** See {@link EmploymentApi.holdersOf}. */
  @CallSecurity(OrgCallers)
  public holdersOf(
    organization: OrganizationStuff,
    positionKey: string,
  ): string[] {
    return holdersOfImpl(organization, positionKey);
  }

  /** See {@link EmploymentApi.hire}. */
  @CallSecurity(OrgCallers)
  public async hire(
    organization: OrganizationStuff,
    actor: Stuff,
    positionKey: string,
  ): Promise<Employment | null> {
    return hireImpl(organization, actor, positionKey);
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
    if (direction === 'on') {
      if (onShift) return { ok: false, reason: 'already-on-shift' };
      business.beginShift(actor as EmployedActor, nowRaw);
    } else {
      if (!onShift) return { ok: false, reason: 'not-on-shift' };
      // Settle off the captured record (it still carries `onShiftSince`)
      // before the clear — the roster tick's own off-transition, invoked
      // by the holder instead of by the clock.
      await settleShiftWageImpl(
        business,
        actor.getIdentityPath() ?? '',
        employment,
        nowRaw,
      );
      business.endShift(actor as EmployedActor);
    }
    return {
      ok: true,
      organizationPath: employment.organizationPath,
      positionKey: employment.positionKey,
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
   * See {@link Employed.leaveShifts}. Every shift the actor is on ends NOW
   * and settles to now — the instant is read before anything awaits, so a
   * body being unloaded is paid to the moment it left. The record on a body
   * that is gone is not touched (an unsaved hand's record goes with it).
   */
  @CallSecurity(EmployedCallers)
  public async leaveShifts(actor: Stuff): Promise<void> {
    if (!MixinApi.isEmployed(actor)) return;
    const key = actor.getIdentityPath() ?? '';
    const nowRaw = WorldClockApi.getNow().rawValue();
    const open = actor.getEmployments().filter((e) => e.status === 'on-shift');
    for (const employment of open) {
      const business = await StuffApi.singleton(employment.organizationPath).catch(() => null);
      if (!business || !MixinApi.isBusiness(business)) continue;
      // ⚠ The shift ends whether or not the wage could settle: a shift left
      // open is exactly what a later `clock off` paid the whole absence for.
      try {
        await settleShiftWageImpl(business, key, employment, nowRaw, { tell: false });
      } catch (err) {
        console.warn(`EmploymentLogic: the leaving wage for ${key} did not settle: ${String(err instanceof Error ? err.message : err)}`);
      }
      if (!actor.isDestroyed()) business.endShift(actor as EmployedActor);
    }
  }

  /** See {@link EmploymentApi.buysFor}. */
  @CallSecurity(EmployedCallers)
  public buysFor(actor: Stuff): Promise<BusinessStuff[]> {
    return buysForImpl(actor, this.allBusinesses());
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

  /** See {@link EmploymentApi.endCover}. */
  @CallSecurity(EmployedCallers)
  public endCover(self: Stuff, business: OrganizationStuff): void {
    endCoverImpl(self, business);
  }

  /** See {@link EmploymentApi.tipRecipientFor}. */
  @CallSecurity(EmploymentApiCallers)
  public tipRecipientFor(patron: Stuff): Stuff | null {
    return tipRecipientForImpl(patron);
  }

  /** See {@link EmploymentApi.businessAt}. */
  @CallSecurity(EmploymentApiCallers)
  public businessAt(locationPath: string): BusinessStuff | null {
    return this.businessByKey('location', locationPath);
  }

  /** See {@link EmploymentApi.operatorsAt}. */
  @CallSecurity(EmploymentApiCallers)
  public operatorsAt(here: Stuff | null): BusinessStuff[] {
    return this.operatorsAtImpl(here);
  }

  /** See {@link EmploymentApi.noticesAt}. */
  @CallSecurity(EmploymentApiCallers)
  public async noticesAt(here: Stuff | null): Promise<Opening[]> {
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
      out.push(...business.openings());
    }
    return out;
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
      const business = this.businessByKey('location', path);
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
    let house = this.businessByKey('location', locationPath);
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
      house = this.businessByKey('location', locationPath);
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

  /**
   * ⭐⭐ **The house-needs pass** (front-page-sources D21–D25): every live
   * house files its own report, written only when it differs from the
   * last one filed; then at most {@link HOUSE_FIRST_REPORTS_PER_TICK}
   * houses the location graph attaches somewhere and that have never
   * filed are stood up — by their own authored `operatingLocations`, the
   * `housesAttachedTo` act — and file their first. Runs in the roster
   * tick's system frame, so a report has no person as its author.
   *
   * ⚠ A derived projection (the `location_graph` contract): nothing reads
   * a report to decide anything, and a deleted one is filed again here.
   */
  private async needsPass(): Promise<void> {
    const live = new Set<string>();
    for (const house of this.allBusinesses()) {
      live.add(house.getTemplatePath() ?? '');
      await this.fileNeedsOf(house);
    }
    const attached = await NavigationApi.attachedWithin('', 'house');
    if (attached.length === 0) return;
    const reported = new Set(
      (await DocumentApi.listOfKind(HOUSE_NEEDS_KIND)).map((d) => d.getPath()),
    );
    let stood = 0;
    for (const path of attached) {
      if (stood >= HOUSE_FIRST_REPORTS_PER_TICK) break;
      if (reported.has(`${path}/${HOUSE_NEEDS_LEAF}`) || this.filingRefused.has(path)) continue;
      if (live.has(path)) continue; // live: filed above, or refused there
      stood++;
      try {
        const house = await StuffApi.singleton(path);
        if (!MixinApi.isBusiness(house)) {
          this.refuseFiling(path, 'is attached as a house but is not a Business');
          continue;
        }
        await this.bringHouseCurrent(house as BusinessStuff, true);
        if (await this.fileNeedsOf(house as BusinessStuff)) {
          console.info(`EmploymentLogic: stood up '${path}' to file its first needs report`);
        }
      } catch (err) {
        // @quiet not silent: refuseFiling says it once, as a content-error diagnostic.
        this.refuseFiling(path, `did not stand up for its first needs report: ${String(err)}`);
      }
    }
  }

  /**
   * One house files its report at `<house>/needs` when it differs from
   * the last one it filed (held here, re-read from the document after a
   * reload). True when the house's report now stands; a refused filing
   * (a house whose path is not its own branch, Risk 8) is logged and
   * answers false — it never throws out of the tick.
   */
  private async fileNeedsOf(house: BusinessStuff): Promise<boolean> {
    const own = house.getIdentityPath() ?? house.getTemplatePath() ?? '';
    if (!own) return false;
    const path = `${own}/${HOUSE_NEEDS_LEAF}`;
    try {
      let previous = this.filedNeeds.get(path) ?? null;
      if (previous === null) {
        const stored = await DocumentApi.read(path);
        previous = stored ? new HouseNeeds(stored.getData()) : null;
      }
      const next = await house.needs(previous, WorldClockApi.getNow().rawValue());
      if (!next.sameAs(previous)) {
        await DocumentApi.saveAsBusiness(house, path, HOUSE_NEEDS_KIND, { ...next.serialize() });
      }
      this.filedNeeds.set(path, next);
      return true;
    } catch (err) {
      // @quiet not silent: refuseFiling says it once, as a content-error diagnostic.
      this.refuseFiling(own, `could not file its needs report: ${String(err)}`);
      return false;
    }
  }

  /**
   * A house that cannot file is a content defect (D25a): said ONCE, as a
   * `content-error` diagnostic to whoever holds title over the row, and
   * the house is not stood up for a first report again until a reload —
   * so one bad row cannot spend the four-a-tick budget forever.
   */
  private refuseFiling(path: string, why: string): void {
    if (this.filingRefused.has(path)) return;
    this.filingRefused.add(path);
    console.warn(`EmploymentLogic: house '${path}' ${why}`);
    void DiagnosticApi.record({
      path,
      severity: 'warning',
      channel: 'content-error',
      message: `This house ${why} — the front page will not name its needs.`,
    }).catch((err) => console.error('EmploymentLogic: the filing diagnostic failed', err));
  }

  /** `<house>/needs` → the report last filed there (runtime; re-read after a reload). */
  private filedNeeds = new Map<string, HouseNeeds>();

  /** Houses that could not file — said once, never stood up again until a reload. */
  private filingRefused = new Set<string>();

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
    return this.businessByKey('proprietor', path);
  }

  /** See {@link EmploymentApi.tickRoster}. */
  @CallSecurity(EmploymentApiCallers)
  public tickRoster(): void {
    this.runTick();
  }

  /** See {@link EmploymentApi.fileNeeds}. */
  @CallSecurity(EmploymentApiCallers)
  public fileNeeds(): Promise<void> {
    return this.needsPass();
  }

  /** See {@link EmploymentApi.topNeeds}. */
  @CallSecurity(EmploymentApiCallers)
  public async topNeeds(): Promise<FrontNeedRow[]> {
    const out: FrontNeedRow[] = [];
    for (const [kind, key, what, since] of [
      ['hiring', 'hiringOpen', 'hiringWhat', 'hiringSinceS'],
      ['buying', 'buyingShort', 'buyingWhat', 'buyingSinceS'],
    ] as const) {
      const docs = await DocumentApi.findByKey(HOUSE_NEEDS_KIND, key, {
        min: 1,
        order: 'desc',
        limit: TOP_NEEDS_READ,
      });
      let best: HouseNeeds | null = null;
      for (const doc of docs) {
        const report = new HouseNeeds(doc.getData());
        if (report[key] <= 0 || report[what] === '') continue;
        if (report.label === '' || report.label.startsWith('/')) {
          console.warn(`EmploymentLogic: '${doc.getPath()}' names no place a stranger could read — skipped`);
          continue;
        }
        if (
          best === null ||
          report[key] > best[key] ||
          (report[key] === best[key] && report[since] > best[since])
        ) {
          best = report;
        }
      }
      if (best) out.push({ kind, what: best[what], where: best.label });
    }
    return out;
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

  /** See {@link EmploymentApi.vacate}. */
  @CallSecurity(EmploymentApiCallers)
  public vacate(actor: Stuff): Promise<string[]> {
    return vacateImpl(actor);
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
    );
  }

  /** See {@link EmploymentApi.settleSale}. */
  @CallSecurity(EmploymentApiCallers)
  public async settleSale(
    venuePath: string | null,
    amountMinor: number,
    taxableMinor: number,
    reason: string,
    extraSplits: RemittanceSplit[],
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
      // The tax remitted below comes out of what the house keeps (#128).
      taxableMinor,
    };
    // Credential first, then cash — a coin-holder pays with coin; the float
    // is the last resort (no funds → the venue floats it).
    let receipt: SettlementReceipt;
    try {
      receipt = await BankingApi.settle(charge, { kind: 'credential' });
    } catch {
      try {
        receipt = await BankingApi.settle(charge, { kind: 'cash' });
      } catch {
        return null;
      }
    }
    if (taxableMinor > 0) {
      // ⭐ Pass the venue fixture so the tax splits to the sale's covering
      // locality (energy build D12) — its budget fills from real trade.
      const venueFixture = StuffApi.findByTemplatePath(venuePath) ?? undefined;
      await BankingApi.remitDemoTax(
        account,
        Money.of(taxableMinor, currency),
        venueFixture,
      );
    }
    const rendered = Money.of(amountMinor, currency).render();
    const tail = receipt.corpoKey
      ? `(${rendered}, ${receipt.corpoKey})`
      : `(${rendered})`;
    return { tail, receipt };
  }

}
