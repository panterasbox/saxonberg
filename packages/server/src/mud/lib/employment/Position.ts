/**
 * Position — a job's terms: what it pays and what it lets you do.
 *
 * A value object (the `Money` / `Charge` / `Credential` precedent): plain
 * data plus `serialize` / `fromData`, no `Stuff`, no identity. A Business
 * authors its `positions`; an `Employment` references one by `key`.
 *
 * ⭐ **What a seat GRANTS is data on the seat, never a marker mixin.**
 * `purchases` says the holder may spend the house's money; `fulfills`
 * says the holder is who an `order` here is served by. Both are the
 * position's, both are read off the shift, and neither composes anything
 * on anybody — an Avatar and an NPC answer identically. (Until the
 * trades-and-labor build this was a `confers: ['MakerMixin']` list that
 * folded a JOB into the AUGMENT walk; augment gating is for physical
 * implants and innate gifts, not for a means test, and the marker it
 * named was one no player could ever compose.)
 *
 * `wageRate` (and `compensation.rate`) is authored in **whole zorkmids per
 * game-hour** (per piece) — a posted wage; its readers convert once through
 * `BankingApi.money`, and the shift-end settlement multiplies the minor
 * rate by the shift's game-hour span.
 *
 * `reportsTo` is the chart's vertical edge — the key of the position this
 * one answers to *within the same organization*. "The Press Secretary
 * reports to the Communications Director" stops being prose and becomes
 * something a read can walk. Optional and with no existing consumer, so
 * every shipped Position is unchanged.
 */

import type { CompBasis, CompensationData } from './Compensation';
import { COMP_BASES } from './Compensation';
import { BankingApi } from '../../api/banking';
import { CompetenceBand } from '../advancement/CompetenceBand';
import type { LockType } from '../lock/Lock';
import type { BehaviorSpec } from '../behavior/brain';
import type { CostumeSpec } from '../stuff/Costumed';
import type { CompetenceBandName } from '../advancement/CompetenceBand';
import {
  GRANTABLE_ACTS,
  BAN_LEVELS,
  type GrantableAct,
  type BanLevel,
} from '../moderation/Sanction';
import { Question, type QuestionData } from './Question';

/**
 * ⛔ **The closed vocabulary of what a seat may ask of an applicant, and
 * it is closed on purpose.**
 *
 * A hiring criterion is a judgement about a PERSON, so lens 6's
 * governance limb applies: name the criterion, and name the appeal.
 * Each of these is something a player can go and DO — complete gigs,
 * practice a discipline, apply to join a guild (`member`, hiring D3) —
 * which is what makes the refusal honest rather than a wall. Nothing here can read species, lineage, trait, renown or
 * wealth, and `fromData` THROWS on an unknown key rather than silently
 * coercing it away, so a row cannot invent a third criterion quietly.
 */
export const POSITION_REQUIREMENT_KEYS = [
  'gigs',
  'discipline',
  'band',
  'member',
] as const;
export type PositionRequirementKey = (typeof POSITION_REQUIREMENT_KEYS)[number];

/** What a seat asks of an applicant. Every field optional; all must pass. */
export interface PositionRequirementData {
  /** Completed (settled) gigs the applicant must have to their name. */
  gigs?: number;
  /** A Discipline key the applicant must have competence in. */
  discipline?: string;
  /** The band `discipline` must be held at or above. Default: the floor. */
  band?: CompetenceBandName;
  /**
   * ⭐ An organization's path whose **membership** the applicant must hold
   * (hiring D3) — a non-exited seat marked `membership: true` there, read
   * off the person's own record. Something a player can go and do: apply
   * to join. *"A guild"* in the engine is exactly an organization with a
   * membership seat; nothing names one.
   */
  member?: string;
}

/**
 * ⭐ **How a seat is filled** (hiring D3, D6): `reviewed` — through an ad,
 * its appointing authority deciding; `on-the-spot` — `job apply` hires at
 * once if the seat would take you; `members` — no ad, its employer
 * appoints members of the guild `requires.member` names. Absent = the
 * default by authority (`OrganizationMixin.hiringModeOf`).
 */
export const HIRING_MODES = ['reviewed', 'on-the-spot', 'members'] as const;
export type HiringMode = (typeof HIRING_MODES)[number];

/** One job a guild's membership seat is hired from by (hiring G12). */
export interface SeatRef {
  /** The employer's organization path. */
  organization: string;
  /** The seat's key there. */
  position: string;
}

/** The stored / wire shape of a {@link Position}. */
export interface PositionData {
  /** Stable key an Employment references (e.g. `'bartender'`). */
  key: string;
  /** Human label for the role (e.g. `'tending bar'`). */
  label: string;
  /**
   * ⭐ **What ONE holder is called** — `'bartender'`, `'clerk'`,
   * `'baker'`. Optional; absent means the job contributes no handle.
   *
   * ⚠ It is a second word because `label` **cannot** supply it. Every
   * shipped label is a gerund or a phrase (*"tending bar"*, *"on the
   * road"*, *"sitting as Magistrate of Terminus"*), and there is no
   * honest gerund-to-noun transform — *"tending bar"* does not contain
   * *"bartender"*. The `key` is no better: it is an identifier, and
   * half of them are firm names (`vionne`, `hollis`, `goodkin`), so a
   * holder of `vionne` is not *"a vionne"*.
   *
   * So the requirements' *"drop an NPC into a bakery and they are a
   * baker — nobody typed that"* is very nearly true: **the bakery's
   * author typed it once**, on the position, and every holder of that
   * job gets it for free forever and loses it the day they are
   * dismissed. That is the staleness fix; a retyped description is what
   * leaves a sacked weaver reading *"a weaver"*.
   */
  noun?: string;
  /**
   * ⭐ **What the seat does, in a few words, as a public listing says it**
   * — *keeps the peace*, *keeps order on the floor* — read by the front
   * page's roles after the seat's noun (*Constable keeps the peace, for the
   * Constabulary*; front-page, the owner's ruling of 2026-12-24). A third
   * word beside `label` and `noun` because neither can say it: `label` is
   * the gerund the job lines read (*keeping the peace as a constable*) and
   * `noun` is what a holder is called. Optional; absent = the listing
   * names the seat and its employer only.
   */
  summary?: string;
  /** Wage in whole zorkmids per game-hour on shift (authored; readers convert). */
  wageRate: number;
  /**
   * ⭐ The **disciplines this seat serves an `order` in**: its holder,
   * while on shift and standing somewhere the organization operates, is
   * who an `order` for one of these is served by. The bartender pours,
   * the cook cooks, the smith forges.
   *
   * ⚠ **A list, not a flag, and the list is what makes it correct.** It
   * shipped as `fulfills: boolean` and that was under-powered in a way a
   * live venue exposes at once: the Hearthworks runs a smith and a cook
   * off ONE business whose `operatingLocations` names BOTH the smithy
   * and the cookhouse, so a boolean makes the smith a legal maker for a
   * stew. Only where the `shifts` brain happens to park her prevented
   * it — an accident of content, not a rule. Nothing downstream catches
   * it either: the recipe's discipline is *credited*, never *gated*, so
   * she would have cooked it and been credited with `cooking`.
   *
   * ⚠ Not derivable, which is why it is authored. `order` serves both a
   * customer at a bar and a production hand on a floor, and the outfits'
   * own rows are what say which hands do the work: the brewing,
   * crowsfoot and vintner hands fulfill; bottling, hollis, veshko, farm
   * and pantry's do not. No other field separates them —
   * `serverPositionKeys` is *who attends the counter*, a different
   * question, and `noun` / `wageRate` / `purchases` say nothing about it.
   *
   * ⭐ There is no "serves anything" form, and there does not need to
   * be: **every recipe in the realm authors a discipline** — 97 of 97,
   * thirteen packs, ten disciplines. A seat that fulfills anything would
   * be a seat with no trade, and nothing in the realm is that.
   *
   * Absent or empty = this seat serves no orders (what `confers: []`
   * used to say on forty of the forty-nine shipped seats).
   *
   * ⚠⚠ This says who **may** serve, never who **does** when several
   * qualify. Two cooks in one kitchen is an arbitration question — a
   * queue, or first-free — and it belongs to the crew substrate
   * (`docs/slates/builds/crew-slate.md`), not to this field.
   */
  fulfills?: readonly string[];
  /**
   * ⭐ **How many places this seat has.** Absent — the shipped default —
   * means the seat has as many places as the roster names hands for it
   * (sugar D10: a rostered hand who walks off leaves a vacancy), and no
   * opening at all when nobody is rostered either. A house with `headcount: 2` on a
   * seat one person holds is advertising one place, derived, so nothing
   * decrements and a `quit` reopens it by arithmetic.
   */
  headcount?: number;
  /**
   * What the seat asks of an applicant. See
   * {@link POSITION_REQUIREMENT_KEYS} — the vocabulary is closed, and
   * every criterion in it is something a player can go and do.
   */
  requires?: PositionRequirementData;
  /**
   * The compensation basis (additive; absent = the shipped time-wage —
   * `wageRate` behaves exactly as before). See {@link Compensation}.
   */
  compensation?: CompensationData;
  /**
   * The key of the position this one reports to, in the same
   * organization. Absent = reports to nobody (the top of the chart, or a
   * flat organization).
   */
  reportsTo?: string;
  /**
   * ⭐ A **purchasing** position: its holder may put the organization's
   * operating account into their own wallet (`wallet use house`) and buy
   * *as the business* — the purchase settles from that account and the
   * chattel is stamped to the organization. A data field, never a marker
   * mixin: authority is the position's. Absent = false.
   */
  purchases?: boolean;
  /**
   * ⭐ **The keys this seat carries** (water-supply D19) — the KEYWAYS a
   * holder is issued a key to when they `clock on`: the works keeper the
   * pump-house door's, the ditch rider the junior turnouts' padlocks'. A
   * keyway, not a lock's path: a door is an exit on a room's row, not a
   * thing anybody can load by path, and the keyway is the lock's identity
   * anyway. A key is physical: a holder who quits keeps what they were
   * handed, and recovering it is the institution's business. No permission
   * check anywhere reads the seat — the LOCK is the gate.
   */
  keys?: readonly SeatKey[];
  /**
   * ⭐ What the holder is doing, while on shift — their STATUS line
   * (`StatusMixin`): *"behind the bar"*, *"at the stove"*, *"at the
   * window"*. Set when the shift begins and cleared when it ends, so the
   * room's roll-call reads *"Jory, behind the bar"* for exactly as long as
   * it is true (owner, 2026-11-01: a status, not a special case for one
   * venue). Absent = the seat says nothing about its holder.
   */
  onShiftStatus?: string;
  /**
   * ⭐⭐ **The job's standing work** (agent-taxonomy D5) — the behaviors an
   * NPC holder runs BECAUSE they hold this seat, in the `behaviors:` shape
   * plus `while`: `shift` (the default) runs only while the holder is on
   * shift here, `held` while they hold the seat at all. Lent to the
   * holder by `NPC.reconcileSeats`; a person whose own row states the same
   * key (`as`, else the brain) does the job their own way. A player
   * holder is not driven by them. Absent = the seat asks for no work.
   */
  duties?: readonly DutySpec[];
  /**
   * ⭐ **The job's kit** — garments an NPC holder wears while holding the
   * seat, in the `costume:` shape. The house's, not the person's: titled
   * to the house when put on, taken off when the seat is left.
   */
  kit?: readonly CostumeSpec[];
  /**
   * ⭐ Who stands in for this seat's `while: shift` duties when nobody
   * holding it is on shift: `proprietor` — the house's own proprietor,
   * while THEY are on shift here (Dave's Bar: the head bartender's
   * inventory falls to Dave, and waits when he is off). Absent = nobody
   * covers the seat's duties. Declared per seat, never implied: covering
   * every seat by default would put every proprietor to every job.
   */
  coveredBy?: SeatCover;
  /**
   * ⭐ **How hard the seat works its holder** (cast-in-winter D3), as a
   * multiple of a body at rest ADDED to rest: `1` is a light trade (two
   * met), `2` heavy work (the hewer, the ice crew, the cane cutter — three
   * met). A body on shift here makes that much more heat. Absent = the
   * setting `employment.shiftEffort`.
   */
  effort?: number;
  /**
   * ⭐ **Where the seat's weather clothes hang** (cast-in-winter D14): the
   * row of the fitting the house's garments hang from (coat pegs), which a
   * holder cold on shift takes down and hangs back. Beside `kit` (the
   * seat's own clothes, worn while held). Absent = no pegs.
   */
  pegs?: string;
  /**
   * ⭐ **What this seat may do under moderation** — the acts (`delete`,
   * `mute`, `eject`, `ban`) and the ban levels (`character`, `account`,
   * `network`). The exception, as `purchases` is: absent on every seat but
   * the ones whose job it is. See {@link ModerationGrantData}.
   */
  moderates?: ModerationGrantData;
  /**
   * ⭐ **Held ex officio** — the organization's appointing authority holds
   * this chair by virtue of holding that authority, with nobody appointed
   * to it (the High Constable is the Constabulary's head chair). It is
   * stated on the row, never inferred: everywhere else *the appointing
   * authority appoints; the position acts*, and this field is the one
   * declared exception. Absent = false.
   */
  exOfficio?: boolean;
  /**
   * ⭐ **How this seat is filled** — see {@link HIRING_MODES}. Absent = the
   * default by authority: on the spot where nobody is a person (an NPC
   * proprietor, or nothing authored), reviewed where a person appoints.
   * ⚠ `members` without `requires.member` THROWS: a guild-hired seat must
   * name its guild.
   */
  hiring?: HiringMode;
  /**
   * The ads this seat appears on, by document path (`<pack root>/ads/<leaf>`)
   * — the employer's consent (D8). A job is on an ad only when the ad's
   * `jobs` names it back. Absent = on no ad.
   */
  ads?: readonly string[];
  /**
   * The seat's **supplement** questions, asked after an ad's shared ones
   * when this job is ticked. Absent = none.
   */
  questions?: readonly QuestionData[];
  /**
   * ⭐ A **membership** seat — holding it is being a member of this
   * organization, which another seat's `requires.member` may ask for. Not a
   * shift: it does not vacate on absence (D14), and with no `headcount` it
   * has no cap. Absent = false.
   */
  membership?: boolean;
  /**
   * The employers that hire from this guild (G12): `{organization,
   * position}` of each seat whose `requires.member` names this
   * organization back. Only on a `membership` seat — it THROWS anywhere
   * else. Absent = none.
   */
  hiredBy?: readonly SeatRef[];
  /**
   * ⭐ The issuers this seat asks to hand its holder something on hiring,
   * by path — each a `SeatIssuerMixin` (the Teleport Authority hands a
   * guild member the ticket the guild's agency grants). Asked once per
   * hire, never on the roster tick; a path that is not an issuer is a
   * content error and is skipped (the hire stands). Absent = none.
   */
  issuedBy?: readonly string[];
  /**
   * ⭐ The **roll** of a membership seat (paths D7): the path of the group
   * that IS the guild's membership — admission through the ad adds the new
   * member to it, and the guild's house counts it. Only on a `membership`
   * seat — it THROWS anywhere else. Absent = none (membership is the seat
   * alone).
   *
   * ⭐⭐ **The group is the only list** (paths W3c): such a seat keeps no
   * `Employment` record — who holds it is read off the group everywhere
   * (`seatsOf`, `rollOf`, the roster, the body's count), `group remove` or
   * quitting takes a member off it, and a person's memberships are found
   * from their groups by the nearest organization ABOVE the group's path —
   * so the group lies under its organization (`/guild/moderators/members`).
   */
  roll?: string;
  /**
   * ⭐ **The places this seat keeps** (sanitation D21, pattern 6), by
   * template path — what a shift in it is judged by at `clock off`: each
   * kept place's state against what its house rules expect (`Commons.upkeep`). The
   * job trope reads the upkeep, never the job contract. Absent = the seat
   * keeps nothing, and its shifts are judged on nothing.
   */
  keeps?: readonly string[];
}

/**
 * ⭐ What a seat lets its holder do under moderation (moderation-go-live
 * D5): the acts it grants and, for `ban`, the levels. Out of the fiction —
 * the grant is not shift-bound and runs on real time. Its REACH is not
 * here: it derives from the organization (the realm by setting, else the
 * extents the organization holds title over).
 */
export interface ModerationGrantData {
  acts: readonly GrantableAct[];
  levels: readonly BanLevel[];
}

/** When a seat's duty runs: on shift (the default) or whenever the seat is held. */
export const DUTY_WHILE = ['shift', 'held'] as const;
export type DutyWhile = (typeof DUTY_WHILE)[number];

/** One duty: a behavior spec, plus when it runs. */
export interface DutySpec extends BehaviorSpec {
  while?: DutyWhile;
}

/** Who may stand in for a seat's duties. */
export const SEAT_COVERS = ['proprietor'] as const;
export type SeatCover = (typeof SEAT_COVERS)[number];

/** One key a seat carries: the keyway it cuts and the lock technology it fits. */
export interface SeatKey {
  keyway: string;
  technology: LockType;
}

export class Position {
  private constructor(
    /** Stable key an Employment references. */
    public readonly key: string,
    /** Human label for the role. */
    public readonly label: string,
    /** Wage in whole zorkmids per game-hour on shift (authored; readers convert). */
    public readonly wageRate: number,
    /** The compensation term, or undefined (= the time default). */
    public readonly compensation?: CompensationData,
    /** The position this one reports to, or undefined. */
    public readonly reportsTo?: string,
    /** Whether the holder buys for the organization (default false). */
    public readonly purchases: boolean = false,
    /** The disciplines the holder serves an `order` in, on shift. */
    public readonly fulfills: readonly string[] = [],
    /** How many places the seat has, or undefined (= advertises none). */
    public readonly headcount?: number,
    /** What the seat asks of an applicant, or undefined (= nothing). */
    public readonly requires?: PositionRequirementData,
    /** What one holder is CALLED, or undefined. See {@link PositionData.noun}. */
    public readonly noun?: string,
    /** The keys a holder is issued at `clock on`. See {@link PositionData.keys}. */
    public readonly keys: readonly SeatKey[] = [],
    /** The holder's status line while on shift. See {@link PositionData.onShiftStatus}. */
    public readonly onShiftStatus?: string,
    /** The job's standing work. See {@link PositionData.duties}. */
    public readonly duties: readonly DutySpec[] = [],
    /** The job's kit. See {@link PositionData.kit}. */
    public readonly kit: readonly CostumeSpec[] = [],
    /** Who covers the seat's duties. See {@link PositionData.coveredBy}. */
    public readonly coveredBy?: SeatCover,
    /** How hard the seat works its holder, or undefined (= the setting). See {@link PositionData.effort}. */
    public readonly effort?: number,
    /** Where the seat's weather clothes hang, or undefined. See {@link PositionData.pegs}. */
    public readonly pegs?: string,
    /** The moderation grant, or undefined. See {@link PositionData.moderates}. */
    public readonly moderates?: ModerationGrantData,
    /** Held by the appointing authority itself. See {@link PositionData.exOfficio}. */
    public readonly exOfficio: boolean = false,
    /** How the seat is filled, or undefined (= the default by authority). See {@link PositionData.hiring}. */
    public readonly hiring?: HiringMode,
    /** The ads the seat appears on. See {@link PositionData.ads}. */
    public readonly ads: readonly string[] = [],
    /** The seat's supplement questions. See {@link PositionData.questions}. */
    public readonly questions: readonly Question[] = [],
    /** Is this a membership seat? See {@link PositionData.membership}. */
    public readonly membership: boolean = false,
    /** The employers that hire from this guild. See {@link PositionData.hiredBy}. */
    public readonly hiredBy: readonly SeatRef[] = [],
    /** Who hands the holder something on hiring. See {@link PositionData.issuedBy}. */
    public readonly issuedBy: readonly string[] = [],
    /** The group that is a membership seat's roll. See {@link PositionData.roll}. */
    public readonly roll?: string,
    /** The places the seat keeps. See {@link PositionData.keeps}. */
    public readonly keeps: readonly string[] = [],
    /** What the seat does, as a listing says it. See {@link PositionData.summary}. */
    public readonly summary?: string,
  ) {
    // ⭐ The cross-field rules of D3, here so both factories hold them.
    if (hiring === 'members' && !requires?.member) {
      throw new Error(
        `Position '${key}': \`hiring: members\` names no guild — ` +
          `add \`requires: { member: <organization path> }\``,
      );
    }
    if (roll !== undefined && (!membership || !roll.startsWith('/'))) {
      throw new Error(
        `Position '${key}': \`roll\` is the path of the group a membership ` +
          `seat's members are on, so it belongs on a \`membership: true\` seat`,
      );
    }
    if (hiredBy.length > 0 && !membership) {
      throw new Error(
        `Position '${key}': \`hiredBy\` is a guild's list of who hires its ` +
          `members, so it belongs on a \`membership: true\` seat`,
      );
    }
  }

  /** Build a Position from an already-typed descriptor. */
  public static of(data: PositionData): Position {
    return new Position(
      data.key,
      data.label,
      data.wageRate,
      data.compensation,
      data.reportsTo,
      data.purchases === true,
      Position.coerceFulfills(data.fulfills),
      Position.coerceHeadcount(data.headcount),
      Position.coerceRequires(data.requires),
      data.noun,
      Position.coerceKeys(data.keys),
      data.onShiftStatus,
      Position.coerceDuties(data.duties),
      Position.coerceKit(data.kit),
      Position.coerceCover(data.coveredBy),
      Position.coerceEffort(data.effort),
      typeof data.pegs === 'string' && data.pegs.trim() !== '' ? data.pegs.trim() : undefined,
      Position.coerceModerates(data.moderates),
      data.exOfficio === true,
      Position.coerceHiring(data.hiring),
      Position.coerceAds(data.ads),
      Position.coerceQuestions(data.questions),
      Position.coerceMembership(data.membership),
      Position.coerceHiredBy(data.hiredBy),
      Position.coerceIssuedBy(data.issuedBy),
      typeof data.roll === 'string' && data.roll.trim() !== '' ? data.roll.trim() : undefined,
      Position.coerceKeeps(data.keeps),
      typeof data.summary === 'string' && data.summary.trim() !== '' ? data.summary.trim() : undefined,
    );
  }

  /**
   * Coerce a loosely-typed (seed / hydrated) blob into a Position. An
   * absent `compensation` stays absent (never materialized to `{basis:
   * 'time'}`), so `serialize` round-trips legacy blobs byte-identically.
   */
  public static fromData(data: Partial<PositionData>): Position {
    return new Position(
      String(data.key ?? ''),
      String(data.label ?? ''),
      Number(data.wageRate ?? 0),
      data.compensation && typeof data.compensation === 'object'
        ? {
            basis: COMP_BASES.includes(data.compensation.basis as CompBasis)
              ? (data.compensation.basis as CompBasis)
              : 'time',
            ...(data.compensation.rate != null
              ? { rate: Number(data.compensation.rate) }
              : {}),
            ...(data.compensation.share != null
              ? { share: Number(data.compensation.share) }
              : {}),
          }
        : undefined,
      typeof data.reportsTo === 'string' && data.reportsTo.length > 0
        ? data.reportsTo
        : undefined,
      data.purchases === true,
      Position.coerceFulfills(data.fulfills),
      Position.coerceHeadcount(data.headcount),
      Position.coerceRequires(data.requires),
      typeof data.noun === 'string' && data.noun.length > 0
        ? data.noun
        : undefined,
      Position.coerceKeys(data.keys),
      typeof data.onShiftStatus === 'string' && data.onShiftStatus.trim().length > 0
        ? data.onShiftStatus.trim()
        : undefined,
      Position.coerceDuties(data.duties),
      Position.coerceKit(data.kit),
      Position.coerceCover(data.coveredBy),
      Position.coerceEffort(data.effort),
      typeof data.pegs === 'string' && data.pegs.trim() !== '' ? data.pegs.trim() : undefined,
      Position.coerceModerates(data.moderates),
      data.exOfficio === true,
      Position.coerceHiring(data.hiring),
      Position.coerceAds(data.ads),
      Position.coerceQuestions(data.questions),
      Position.coerceMembership(data.membership),
      Position.coerceHiredBy(data.hiredBy),
      Position.coerceIssuedBy(data.issuedBy),
      typeof data.roll === 'string' && data.roll.trim() !== '' ? data.roll.trim() : undefined,
      Position.coerceKeeps(data.keeps),
      typeof data.summary === 'string' && data.summary.trim() !== '' ? data.summary.trim() : undefined,
    );
  }

  /** How the seat is filled, coerced; an unknown word THROWS. */
  private static coerceHiring(value: unknown): HiringMode | undefined {
    if (value == null) return undefined;
    if (typeof value === 'string' && (HIRING_MODES as readonly string[]).includes(value)) {
      return value as HiringMode;
    }
    throw new Error(
      `Position.hiring: '${String(value)}' — a seat is filled ${HIRING_MODES.join(', ')}`,
    );
  }

  /** The ads a seat names, coerced; anything but a list of document paths THROWS. */
  private static coerceAds(value: unknown): readonly string[] {
    if (value == null) return [];
    if (!Array.isArray(value)) {
      throw new Error(`Position.ads: expected a list of ad paths, got ${typeof value}`);
    }
    return value.map((a, i) => {
      if (typeof a !== 'string' || !a.startsWith('/') || a.trim() !== a || a.length < 2) {
        throw new Error(`Position.ads[${i}]: expected an ad's document path, got ${JSON.stringify(a)}`);
      }
      return a;
    });
  }

  /** A seat's supplement questions, coerced; a malformed one THROWS. */
  private static coerceQuestions(value: unknown): readonly Question[] {
    if (value == null) return [];
    if (!Array.isArray(value)) {
      throw new Error(`Position.questions: expected a list of questions, got ${typeof value}`);
    }
    return value.map((q) => new Question(q));
  }

  /** The membership flag, coerced; anything but a boolean THROWS. */
  private static coerceMembership(value: unknown): boolean {
    if (value == null) return false;
    if (typeof value !== 'boolean') {
      throw new Error(`Position.membership: expected true or false, got ${JSON.stringify(value)}`);
    }
    return value;
  }

  /** A guild's employers, coerced; a malformed entry THROWS. */
  private static coerceHiredBy(value: unknown): readonly SeatRef[] {
    if (value == null) return [];
    if (!Array.isArray(value)) {
      throw new Error(`Position.hiredBy: expected a list of { organization, position }, got ${typeof value}`);
    }
    return value.map((e, i) => {
      const raw = (e ?? {}) as Record<string, unknown>;
      const extra = Object.keys(raw).filter((k) => k !== 'organization' && k !== 'position');
      if (
        typeof raw.organization !== 'string' ||
        !raw.organization.startsWith('/') ||
        typeof raw.position !== 'string' ||
        raw.position === '' ||
        extra.length > 0
      ) {
        throw new Error(
          `Position.hiredBy[${i}]: expected { organization: <path>, position: <key> }, got ${JSON.stringify(e)}`,
        );
      }
      return { organization: raw.organization, position: raw.position };
    });
  }

  /** The places a seat keeps, coerced; anything but a list of place paths THROWS. */
  private static coerceKeeps(value: unknown): readonly string[] {
    if (value == null) return [];
    if (!Array.isArray(value)) {
      throw new Error(`Position.keeps: expected a list of place paths, got ${typeof value}`);
    }
    return value.map((p, i) => {
      if (typeof p !== 'string' || !p.startsWith('/') || p.trim() !== p || p.length < 2) {
        throw new Error(`Position.keeps[${i}]: expected a place's template path, got ${JSON.stringify(p)}`);
      }
      return p;
    });
  }

  /** A seat's issuers, coerced; anything but a list of Stuff paths THROWS. */
  private static coerceIssuedBy(value: unknown): readonly string[] {
    if (value == null) return [];
    if (!Array.isArray(value)) {
      throw new Error(`Position.issuedBy: expected a list of issuer paths, got ${typeof value}`);
    }
    return value.map((p, i) => {
      if (typeof p !== 'string' || !p.startsWith('/') || p.trim() !== p || p.length < 2) {
        throw new Error(`Position.issuedBy[${i}]: expected an issuer's path, got ${JSON.stringify(p)}`);
      }
      return p;
    });
  }

  /**
   * A seat's moderation grant, coerced; an unknown act or level THROWS
   * (the `requires` precedent: a typo is not a seat that grants nothing,
   * and it is certainly not a seat that grants something else).
   */
  private static coerceModerates(value: unknown): ModerationGrantData | undefined {
    if (value == null) return undefined;
    if (typeof value !== 'object' || Array.isArray(value)) {
      throw new Error(`Position.moderates: expected { acts, levels }, got ${JSON.stringify(value)}`);
    }
    const raw = value as { acts?: unknown; levels?: unknown };
    const list = (v: unknown, what: string): string[] => {
      if (v == null) return [];
      if (!Array.isArray(v)) throw new Error(`Position.moderates.${what}: expected a list`);
      return v.map(String);
    };
    const acts = list(raw.acts, 'acts');
    for (const a of acts) {
      if (!(GRANTABLE_ACTS as readonly string[]).includes(a)) {
        throw new Error(
          `Position.moderates.acts: '${a}' is not a moderation act ` +
            `(expected one of ${GRANTABLE_ACTS.join(', ')})`,
        );
      }
    }
    const levels = list(raw.levels, 'levels');
    for (const l of levels) {
      if (!(BAN_LEVELS as readonly string[]).includes(l)) {
        throw new Error(
          `Position.moderates.levels: '${l}' is not a ban level ` +
            `(expected one of ${BAN_LEVELS.join(', ')})`,
        );
      }
    }
    if (acts.length === 0) {
      throw new Error('Position.moderates: a grant names no act');
    }
    return { acts: acts as GrantableAct[], levels: levels as BanLevel[] };
  }

  /**
   * A seat's duties, coerced; a malformed entry THROWS (the `keys`
   * precedent: a content typo is not a seat with no work).
   */
  private static coerceDuties(value: unknown): readonly DutySpec[] {
    if (value == null) return [];
    if (!Array.isArray(value)) {
      throw new Error(`Position.duties: expected a list of behavior specs, got ${typeof value}`);
    }
    return value.map((d, i) => {
      const raw = (d ?? {}) as Partial<DutySpec> & Record<string, unknown>;
      if (typeof raw.brain !== 'string' || raw.brain.length === 0) {
        throw new Error(`Position.duties[${i}]: names no brain`);
      }
      if (typeof raw.trigger !== 'string' || raw.trigger.length === 0) {
        throw new Error(`Position.duties[${i}] (${raw.brain}): names no trigger`);
      }
      if (raw.while !== undefined && !(DUTY_WHILE as readonly string[]).includes(raw.while)) {
        throw new Error(
          `Position.duties[${i}] (${raw.brain}): \`while: ${String(raw.while)}\` — ` +
            `a duty runs while on \`shift\` or while the seat is \`held\``,
        );
      }
      if (raw.config !== undefined && (typeof raw.config !== 'object' || Array.isArray(raw.config))) {
        throw new Error(`Position.duties[${i}] (${raw.brain}): config is not a map`);
      }
      return {
        brain: raw.brain,
        trigger: raw.trigger,
        ...(raw.config ? { config: raw.config as Record<string, unknown> } : {}),
        ...(typeof raw.as === 'string' && raw.as.length > 0 ? { as: raw.as } : {}),
        ...(raw.while ? { while: raw.while } : {}),
      };
    });
  }

  /** A seat's kit, coerced: a path, or `{ template, as? }`; anything else THROWS. */
  private static coerceKit(value: unknown): readonly CostumeSpec[] {
    if (value == null) return [];
    if (!Array.isArray(value)) {
      throw new Error(`Position.kit: expected a list of garment paths, got ${typeof value}`);
    }
    return value.map((k, i) => {
      if (typeof k === 'string' && k.length > 0) return k;
      if (k && typeof k === 'object' && !Array.isArray(k)) {
        const raw = k as { template?: unknown; as?: unknown };
        const extra = Object.keys(k).filter((key) => key !== 'template' && key !== 'as');
        if (typeof raw.template === 'string' && raw.template.length > 0 && extra.length === 0) {
          return typeof raw.as === 'string' ? { template: raw.template, as: raw.as } : { template: raw.template };
        }
      }
      throw new Error(`Position.kit[${i}]: expected a garment path or { template, as }, got ${JSON.stringify(k)}`);
    });
  }

  /** A seat's effort, coerced; anything but a finite number ≥ 0 THROWS. */
  private static coerceEffort(value: unknown): number | undefined {
    if (value == null) return undefined;
    const n = Number(value);
    if (typeof value === 'boolean' || !Number.isFinite(n) || n < 0) {
      throw new Error(`Position.effort: '${String(value)}' — a multiple of rest, 0 or more (1 light work, 2 heavy)`);
    }
    return n;
  }

  /** Who covers the seat's duties, coerced; an unknown word THROWS. */
  private static coerceCover(value: unknown): SeatCover | undefined {
    if (value == null) return undefined;
    if (typeof value === 'string' && (SEAT_COVERS as readonly string[]).includes(value)) {
      return value as SeatCover;
    }
    throw new Error(`Position.coveredBy: '${String(value)}' — a seat is covered by its \`proprietor\` or not at all`);
  }

  /** The keys a seat issues, coerced; a malformed entry THROWS (a content typo is not a seat with no key). */
  private static coerceKeys(value: unknown): readonly SeatKey[] {
    if (value == null) return [];
    if (!Array.isArray(value)) {
      throw new Error(`Position.keys: expected a list of { keyway, technology }, got ${typeof value}`);
    }
    return value.map((k) => {
      const raw = (k ?? {}) as Partial<SeatKey>;
      const keyway = String(raw.keyway ?? '').trim();
      // ⚠ The technology is carried as authored, as a door row's
      // `lockTechnology` is — not checked against the kernel's lock list
      // here (a second refusal site would close that vocabulary to packs;
      // `lint:closed-vocabularies`).
      const technology = String(raw.technology ?? 'pin-tumbler') as LockType;
      if (keyway === '') throw new Error('Position.keys: an entry names no keyway');
      return { keyway, technology };
    });
  }

  /**
   * The disciplines a seat serves, coerced. ⚠ **Throws on a bare
   * boolean** rather than reading it as anything: `fulfills: true` was
   * the shipped spelling for two commits, and silently reading it as
   * "serves nothing" would turn a bartender into scenery with no
   * complaint from anywhere.
   */
  private static coerceFulfills(value: unknown): readonly string[] {
    if (value == null) return [];
    if (typeof value === 'boolean') {
      throw new Error(
        `Position.fulfills: expected a list of disciplines, got the ` +
          `boolean '${String(value)}'. A seat names WHICH orders it ` +
          `serves — \`fulfills: [cooking]\` — because a venue can run ` +
          `two trades off one business.`,
      );
    }
    if (!Array.isArray(value)) {
      throw new Error(
        `Position.fulfills: expected a list of disciplines, got ${typeof value}`,
      );
    }
    return value.map(String).filter((d) => d.length > 0);
  }

  /** An integer ≥ 1, or undefined. Anything else is not a headcount. */
  private static coerceHeadcount(value: unknown): number | undefined {
    if (value == null) return undefined;
    const n = Number(value);
    return Number.isInteger(n) && n >= 1 ? n : undefined;
  }

  /**
   * ⛔ Coerce a `requires` blob, **throwing** on a key outside the closed
   * vocabulary or a band outside the ladder.
   *
   * ⚠ A throw, not a drop. Silently coercing an unknown criterion away
   * would turn a content typo — `requires: { renown: 3 }`, or
   * `band: 'skilled'` — into a seat that advertises a bar and then
   * enforces nothing, which is the worst of both: the sign lies and the
   * refusal never fires. `lint:openings` catches it before boot does.
   */
  private static coerceRequires(
    value: unknown,
  ): PositionRequirementData | undefined {
    if (value == null) return undefined;
    if (typeof value !== 'object') {
      throw new Error(
        `Position.requires: expected an object, got ${typeof value}`,
      );
    }
    const raw = value as Record<string, unknown>;
    for (const key of Object.keys(raw)) {
      if (!(POSITION_REQUIREMENT_KEYS as readonly string[]).includes(key)) {
        throw new Error(
          `Position.requires: '${key}' is not a hiring criterion ` +
            `(expected one of ${POSITION_REQUIREMENT_KEYS.join(', ')}). ` +
            `A seat may ask for work done, competence held or a membership ` +
            `applied for — never who somebody is.`,
        );
      }
    }
    const out: PositionRequirementData = {};
    if (raw.gigs != null) {
      const n = Number(raw.gigs);
      if (!Number.isInteger(n) || n < 0) {
        throw new Error(
          `Position.requires.gigs: expected a whole number, got '${String(raw.gigs)}'`,
        );
      }
      if (n > 0) out.gigs = n;
    }
    if (raw.discipline != null) {
      const d = String(raw.discipline).trim();
      if (d.length > 0) out.discipline = d;
    }
    if (raw.member != null) {
      if (typeof raw.member !== 'string' || !raw.member.startsWith('/') || raw.member.trim() !== raw.member) {
        throw new Error(
          `Position.requires.member: expected an organization's path, got ${JSON.stringify(raw.member)}`,
        );
      }
      out.member = raw.member;
    }
    if (raw.band != null) {
      if (!CompetenceBand.isBand(raw.band)) {
        throw new Error(
          `Position.requires.band: '${String(raw.band)}' is not a competence band`,
        );
      }
      out.band = raw.band;
    }
    if (out.band && !out.discipline) {
      throw new Error(
        `Position.requires.band: a band with no discipline asks nothing — ` +
          `name the discipline it is held in`,
      );
    }
    return Object.keys(out).length === 0 ? undefined : out;
  }

  /** The pay basis — absent `compensation` reads as the shipped time-wage. */
  public basis(): CompBasis {
    return this.compensation?.basis ?? 'time';
  }

  /**
   * ⭐ What the seat PAYS, in words, by its basis — *4 zorkmids a
   * game-hour*, *4 zorkmids a piece*, *a 10% share* — or `''` when it pays
   * nothing. The help-wanted sign and `clock on` both say it. ⚠ It read
   * `wageRate` alone before, so the cobbler's piece-rate seat advertised
   * *4 zorkmids a game-hour* for work paid by the pair (repair's walk).
   */
  public payPhrase(): string {
    const money = (units: number): string => BankingApi.money(units).render();
    switch (this.basis()) {
      case 'per-settlement': {
        const rate = this.compensation?.rate ?? 0;
        return rate > 0 ? `${money(rate)} a piece` : '';
      }
      case 'share-of-flow': {
        const share = this.compensation?.share ?? 0;
        return share > 0 ? `a ${String(Math.round(share * 100))}% share` : '';
      }
      // ⭐ Paid, at a rate agreed when you're hired (front-page D19) — the
      // owner's words, the same clause the ad and the notices carry.
      case 'negotiated':
        return "the rate is agreed when you're hired";
      default:
        return this.wageRate > 0 ? `${money(this.wageRate)} a game-hour` : '';
    }
  }

  /**
   * ⭐ Does the seat pay (front-page D19)? A wage, or any compensation term
   * at all — a rate agreed when you're hired is pay, though no figure is
   * authored. The front page says so and never shows how much.
   */
  public isPaid(): boolean {
    return this.wageRate > 0 || this.compensation !== undefined;
  }

  /** The plain-data round-trip form. */
  public serialize(): PositionData {
    return {
      key: this.key,
      label: this.label,
      wageRate: this.wageRate,
      ...(this.compensation ? { compensation: { ...this.compensation } } : {}),
      ...(this.reportsTo ? { reportsTo: this.reportsTo } : {}),
      ...(this.purchases ? { purchases: true } : {}),
      ...(this.fulfills.length > 0 ? { fulfills: [...this.fulfills] } : {}),
      ...(this.headcount != null ? { headcount: this.headcount } : {}),
      ...(this.requires ? { requires: { ...this.requires } } : {}),
      ...(this.noun ? { noun: this.noun } : {}),
      ...(this.keys.length > 0 ? { keys: this.keys.map((k) => ({ ...k })) } : {}),
      ...(this.onShiftStatus ? { onShiftStatus: this.onShiftStatus } : {}),
      ...(this.duties.length > 0
        ? { duties: this.duties.map((d) => ({ ...d, ...(d.config ? { config: { ...d.config } } : {}) })) }
        : {}),
      ...(this.kit.length > 0
        ? { kit: this.kit.map((k) => (typeof k === 'string' ? k : { ...k })) }
        : {}),
      ...(this.coveredBy ? { coveredBy: this.coveredBy } : {}),
      ...(this.effort !== undefined ? { effort: this.effort } : {}),
      ...(this.pegs ? { pegs: this.pegs } : {}),
      ...(this.moderates
        ? { moderates: { acts: [...this.moderates.acts], levels: [...this.moderates.levels] } }
        : {}),
      ...(this.exOfficio ? { exOfficio: true } : {}),
      ...(this.hiring ? { hiring: this.hiring } : {}),
      ...(this.ads.length > 0 ? { ads: [...this.ads] } : {}),
      ...(this.questions.length > 0 ? { questions: this.questions.map((q) => q.serialize()) } : {}),
      ...(this.membership ? { membership: true } : {}),
      ...(this.hiredBy.length > 0 ? { hiredBy: this.hiredBy.map((h) => ({ ...h })) } : {}),
      ...(this.issuedBy.length > 0 ? { issuedBy: [...this.issuedBy] } : {}),
      ...(this.roll !== undefined ? { roll: this.roll } : {}),
      ...(this.keeps.length > 0 ? { keeps: [...this.keeps] } : {}),
      ...(this.summary ? { summary: this.summary } : {}),
    };
  }
}
