/**
 * EmployedMixin — an actor's employment relationships.
 *
 * Composed on `Character` (actor-agnostic: NPCs are the v1 consumer, but a
 * player Avatar is employable at this relationship layer for free — only
 * the *capability* grant waits on runtime mixin composition). A sparse
 * null-default persistent field — the `BeliefStore` / `Status` precedent —
 * so an unemployed Character carries nothing.
 *
 * **Pure storage + the derived conferral read.** The mixin holds the
 * `Employment` records (as plain data) and dumb CRUD over them. It flips no
 * shift state itself: the privileged mutators are written under a
 * **participant contract** — the organization party to the record (its
 * transition methods `hire`/`endEmployment`/`ensureRostered`/`beginShift`/
 * `endShift`/`beginCover`/`endCover` are the callers), with a narrow
 * janitorial arm for the employment engine.
 *
 * ⭐ `isFulfilling()` is the knowing→doing seam: *am I the on-duty hand
 * HERE?* It is what `order` routes on, and it is three conditions —
 * on shift, in a seat the house marked `fulfills`, standing somewhere
 * that house operates. Employer-bounded, which is the honest reading:
 * an on-shift bartender who walks into the smithy does not fulfil smithy
 * orders.
 *
 * ⚠ Until the trades-and-labor build this was `getConferredMixinNames()`
 * — a Position's `confers: ['MakerMixin']` list that the AUGMENT walk
 * folded in by structural soft-lookup, so a job went through the implant
 * mechanism. Augment gating is for physical implants and innate gifts;
 * a job is not one, and the marker it named was one no player could
 * compose, which made every position grant unreachable to a player.
 *
 * ## ⭐ And **who answers for you** — {@link Employed.institutionPath}
 *
 * The harm ledger names two persons (`killer` and `victim`); what it
 * lacked was their two **parties**. `institutionPath()` is that read: the
 * standing institution that fields this actor, whether or not anybody
 * gave an order on the day. `AccountabilityEvent.partyForOf` calls it and
 * six producers stamp the answer onto every harm row as
 * `killerFor` / `victimFor`.
 *
 * ⚠⚠ **It is NOT `directedBy`, and folding those two together would be a
 * lie the governance design is careful never to tell by accident:**
 *
 *   | | |
 *   |---|---|
 *   | `directedBy` | **episodic** — a captain's recorded directive began *this act* |
 *   | the institution | **standing** — this actor is fielded by X, order or no order |
 *
 * A guard acting for the watch was not *directed* by the watch on this
 * occasion. Conflating them would make every institutional act read as a
 * command.
 *
 * ⭐ **Two attributions or one — same field, different arity.** A `Cast`
 * member carries both, and both are real: Odile's bad ruling is Odile's
 * act *and* the Registry's failure, which is how offices work. A sentient
 * `Extra` has no identity of its own, so its institutional attribution is
 * the only one it has. A wolf has neither, and answers to nobody forever.
 *
 * ⚠ **Why it lives HERE rather than on a mixin of its own.** It shipped
 * as `AffiliatedMixin` and was folded in: a mixin whose composers are
 * exactly one class (`Character`) is the mixin-on-the-wrong-host tell,
 * and both of the read's tiers are authored-or-employment — tier 2 IS
 * `getActiveEmployment()`. The wider name would have been justified by
 * the parcel tier, and that is deferred (below). If a third tier over
 * ground title ever lands, or a non-employable host needs to be fielded
 * by somebody, splitting it back out is the honest move — and by then
 * there will be a second composer to justify it.
 */

import type { SeatKey, SeatRef } from './Position';
import { Lock } from '../lock/Lock';
import { type MixinConstructor, type FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import { CallSecurity, Final, Unshadowable } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';
import { StuffApi } from '../../api/stuff';
import { KeptApi } from '../../api/kept';
import { DocumentNotResidentError } from '../errors';
import { MixinApi } from '../../api/mixin';
import { EXITED_STATUSES, Employment, type EmploymentData, type EmploymentStatus } from './Employment';
import type { OrganizationStuff, BusinessStuff } from '../../api/employment';
// eslint-disable-next-line no-restricted-imports -- the F4 actor face: an employee's quitJob()/buysFor()/cover verbs forward into the employment logic singleton exactly as the api/employment facade does (the Combustible/Energized precedent)
import { EmploymentLogic, type WagePayment } from '../../platform/idea/api/EmploymentLogic';
import { TemplatePaths } from '../paths';
import { AppApi } from '../../api/app';
import { AppSettingKeys } from '../config/AppSettings';
import { BankingApi, Money } from '../../api/banking';
import { MessageApi } from '../../api/message';
import { Mml } from '../../api/mml';
import { PlayerApi } from '../../api/player';
import { NarrativeApi } from '../../api/narrative';
import { ExecutionContextApi } from '../../api/execution-context';
import { WorldClockApi } from '../../api/worldclock';
import { SOIL_BANDS, type SoilBand } from '../cleanliness/Soilable';
import { Commons } from '../cleanliness/Commons';

/** One game day in game seconds — the unit the unpaid stand is dialled in. */
const ONE_GAME_DAY_S = 86_400;
/** The stand when the dial is unseeded or unwarmed (sugar D10's grain). */
const UNPAID_STAND_FLOOR_DAYS = 3;

/**
 * A stored record as it may actually be on disk: pre-split rows carry
 * `businessPath` where current ones carry `organizationPath`. Every raw
 * read below goes through {@link recordKey} rather than either name, so
 * the two shapes coexist with no migration.
 */
type StoredEmployment = EmploymentData & { businessPath?: string };

/** The counterparty key of a stored record, whichever name it was written under. */
/**
 * ⭐⭐ Does a seat listing `serves` fulfil work in `discipline`?
 *
 * ⚠⚠ This was an exact `serves.includes(discipline)`, and the requirements
 * doc asserted the opposite — *"mixology already specializes bartending, so
 * seat eligibility is untouched"* — which was false against the shipped
 * code. The moment the cocktails moved to `mixology`, **every bartender
 * seat in the realm stopped fulfilling every cocktail**, because the seat
 * says `bartending` and the recipe said `mixology`.
 *
 * So the walk: a seat listing a discipline fulfils that discipline **and
 * every specialization of it**. A `bartending` seat covers mixology; ⭐ a
 * `mixology` seat does NOT cover bartending, because specialization runs
 * one way — the specialist is hired for the harder thing and the house
 * still has to say if it wants the easier one too.
 *
 * The catalogue is read duck-typed, the `Advancement.ts` pattern: `lib/`
 * does not import the platform class.
 */
function fulfils(serves: readonly string[], discipline: string): boolean {
  if (serves.includes(discipline)) return true;
  // Resident by construction: the one discipline-carrying caller (the
  // crafting maker/hand resolution, async) loads the dictionary first
  // (documents D11). A cold read is a defect and throws.
  const cat = StuffApi.findByTemplatePath(
    TemplatePaths.disciplineCatalogue,
  ) as unknown as {
    getSpecializes(key: string): readonly string[];
  } | null;
  if (!cat) {
    throw new DocumentNotResidentError('discipline', TemplatePaths.disciplineCatalogue);
  }
  // Walk UP from the recipe's discipline: does any ancestor appear on the
  // seat? Bounded by `seen` so a mis-authored cycle cannot hang a read
  // that happens on every order.
  const seen = new Set<string>([discipline]);
  const queue = [discipline];
  while (queue.length) {
    const key = queue.shift()!;
    for (const parent of cat.getSpecializes(key) ?? []) {
      if (seen.has(parent)) continue;
      if (serves.includes(parent)) return true;
      seen.add(parent);
      queue.push(parent);
    }
  }
  return false;
}

/** The unpaid stand in game days — the dial, or the floor when unseeded. */
function unpaidStandDays(): number {
  try {
    const raw = AppApi.setting(AppSettingKeys.employmentUnpaidStandGameDays);
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) && n >= 0 ? n : UNPAID_STAND_FLOOR_DAYS;
  } catch {
    return UNPAID_STAND_FLOOR_DAYS;
  }
}

function recordKey(record: StoredEmployment): string {
  return record.organizationPath ?? record.businessPath ?? '';
}

/**
 * The participant contract on an employment-record write: the caller is
 * **the organization party to the record** — an `OrganizationMixin`
 * composer whose own path is the record key being written
 * (`_upsertEmployment` carries it inside the record; the other two take it
 * as the first argument). An organization can never touch a record it
 * isn't party to. The employment engine keeps a narrow janitorial arm
 * (`FromTemplate('/platform/idea/api/employment')`) for records whose organization
 * Idea isn't standing (lazy standup means a `quit` can outlive its
 * organization's live instance).
 */
const ByEmployingOrganization = SecurityPolicies.AnyOf(
  // ⚠ By module, not the mixin marker (controllers-are-io D25): the key is
  // read off the caller's own `getIdentityPath`, so a class merely declaring
  // the marker could answer with a real employer's path.
  SecurityPolicies.AllOf(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromModule('/platform/idea/Business', { includeSubclasses: true }),
      SecurityPolicies.FromModule('/platform/idea/Organization', { includeSubclasses: true }),
    ),
    SecurityPolicies.Custom((caller, _target, method, args) => {
      // The IDENTITY path — the record key a minted organization (a
      // player's stall, D15) writes under; the template path for every
      // content row, since identity falls back to it.
      const path = (caller as Stuff).getIdentityPath() ?? '';
      if (!path) return false;
      const keyed =
        method === '_upsertEmployment'
          ? recordKey((args?.[0] ?? {}) as StoredEmployment)
          : (args?.[0] as string | undefined);
      return keyed === path;
    }, 'WritesItsOwnRecord'),
  ),
  SecurityPolicies.FromTemplate('/platform/idea/api/employment'),
);

/**
 * Public method surface (methods only). `employments` is public for the
 * applier but is not the contract surface.
 */
/**
 * What `clock on` / `clock off` did, or why it did not. ⭐ Every refusal
 * names a reason a player can act on — *you hold no job here*, *you are
 * already on*, *this house does not work out of this room*.
 */
export type ClockResult =
  | {
      ok: true;
      organizationPath: string;
      positionKey: string;
      /** ⭐ A wage paid into the worker's hands in coin — no account (Q2). */
      paidInCoinMinor?: number;
      /** A wage that landed in the worker's account. */
      settledMinor?: number;
    }
  | {
      ok: false;
      reason:
        | 'not-employed-here'
        | 'ambiguous-house'
        | 'not-on-premises'
        | 'already-on-shift'
        | 'not-on-shift';
      /** The houses in play, for the prose (an ambiguity names them). */
      houses?: readonly string[];
    };

export interface Employed {
  /** The authored institution override, or `null`. */
  getInstitution(): string | null;
  /** Set the authored override (an identity path-string). */
  setInstitution(value: string | null): void;
  /**
   * ⭐ **Who answers for this actor** — the standing party that fields
   * them: an authored `institution:`, else the employer, else `null`.
   *
   * The chain shape this codebase uses everywhere
   * (`LocomotionApi.defaultModeFor`, the biome outward walk, the address
   * longest-prefix):
   *
   *   1. an authored `institution:` — explicit wins;
   *   2. else **the employer** — the first still-active `Employment`'s
   *      `organizationPath`. ⭐ The identity build expected to have to
   *      *write* this reverse lookup (`organization → people` shipped;
   *      `person → organization` did not). It was already here.
   *   3. else `null`.
   *
   * ⚠⚠ **Resolved from the DECLARED affiliation, never the current
   * location.** A guard who walks into a tavern does not become the
   * tavern's. There is no containment read on this path at all, and that
   * is the one way to get this obviously wrong.
   *
   * ⚠ **Synchronous, and that is load-bearing.** Combat appends its
   * accountability rows in the *synchronous* prefix of the beat,
   * deliberately — the coup choreography reads the ledger in the same
   * turn as the killing blow.
   *
   * ## ⚠ Why there is no parcel tier (identity-ledgers D10)
   *
   * The plan's third tier was `ParcelApi.ownerOf(<declared home>)`.
   * Deferred, for three reasons that compound:
   *
   *   - **It is async**, and an await here would be a real behaviour
   *     change bought for a tier with no consumer;
   *   - **it has no consumer**: tier 3's only input is
   *     `Character.getDomicileAddress()`, authored on exactly ONE row in
   *     the shipped world (Odile) — who is employed, so tier 2 answers
   *     her first;
   *   - **two of the three owner kinds would be wrong anyway.** A
   *     parcel's owner may be a wizard `group` or a `player`; neither is
   *     an institution in the fiction, and attributing the watch's losses
   *     to the `lounge` wizard group is worse than attributing them to
   *     nobody.
   *
   * ⭐ The honest answer for someone with no employer and no authored
   * institution is *nobody fields you* — and `lint:identity` turns that
   * into a build error for a sentient `Extra`, so an **author** is told
   * rather than the engine guessing from ground title.
   */
  institutionPath(): string | null;

  // The actor face (F4) — forwards into EmploymentLogic.
  quitJob(organizationPath: string): Promise<void>;
  /**
   * ⭐ The seats this person holds by being on a roll (paths W3c — one
   * list): each organization seat that names a group they are on, read off
   * the groups alone. Such a seat keeps no `Employment` record, so it is
   * never among {@link getActiveEmployments}.
   */
  getMemberships(): Promise<readonly SeatRef[]>;
  /**
   * ⭐ The house could not pay this worker's wage (sugar D10). The payroll
   * reports the FACT — what stands owed and since when — and the worker
   * decides: a person is told; a hired NPC keeps working until the oldest
   * unpaid wage is older than `employment.unpaidStandGameDays`, then quits
   * and says so. Nobody works for nothing by accident.
   */
  onWageRefused(
    business: BusinessStuff,
    owedMinor: number,
    oldestAtS: number,
    nowS: number,
  ): Promise<void>;
  /**
   * ⭐ Start a shift at a house that employs you, where you stand. A
   * shift is something you CHOOSE to start: holding a job puts you on
   * the chart, not on the clock. Refuses with a reason.
   */
  /**
   * ⭐ Take the keys a seat carries (water-supply D19): a key to each keyway it
   * names, unless this person already holds one. Returns how many were handed
   * over. Nothing here is a permission check: the key opens the lock, and the
   * lock is the gate.
   */
  takeSeatKeys(keys: readonly SeatKey[]): Promise<number>;
  clockOn(organizationPath?: string): Promise<ClockResult>;
  /** End the shift and settle the wage out of the house's account. */
  clockOff(organizationPath?: string): Promise<ClockResult>;
  /**
   * ⭐ The body is leaving the world — its player's session ended, or an
   * unsaved hand is being unloaded. Every shift it is on ends now and is
   * paid to now: a shift is a body at work, and an absent body is not
   * working (the payroll gap — a player clocked on and logged out was paid
   * for the whole absence at `clock off`).
   */
  leaveShifts(): Promise<void>;
  /**
   * ⭐ The one shift, at the one house, ends now and is paid to now — what
   * {@link leaveShifts} does for each, and what a dismissal, a quit or a
   * vacated seat does before the job ends (sweep-2 D206). `there`: the
   * worker is present to take a wage in coin. Answers the wage it settled;
   * `null` when there was none, or when another ask is settling it.
   */
  leaveShift(organizationPath: string, there?: boolean): Promise<WagePayment | null>;
  /**
   * ⭐ What a wage DID, said to the worker (money-sweep Q2): paid in coin into
   * their hands, landed in their account, or nothing settled (empty) — never
   * "settles" when it didn't.
   */
  wageLine(wage: { paidInCoinMinor?: number; settledMinor?: number }): string;
  buysFor(): Promise<BusinessStuff[]>;
  beginCovering(business: OrganizationStuff): Employment | null;
  shiftState(): 'on-shift' | 'off-shift';
  /** All employment records as value objects. */
  getEmployments(): readonly Employment[];
  /** The record at `organizationPath`, or undefined. */
  getEmployment(organizationPath: string): Employment | undefined;
  /** On shift for this one organization (any shift elsewhere does not count). */
  isOnShiftFor(organizationPath: string): boolean;
  /**
   * ⭐ Where this hand is on shift now (sanitation D17): the locations every
   * house it is on shift for operates (template paths), `[]` off shift.
   * Read by the commons — whether a wash was the job, whether staff wash.
   */
  onShiftLocations(): string[];
  /**
   * ⭐ The places this hand KEEPS now (sanitation D21): every place a seat
   * it is on shift in `keeps` (template paths), `[]` off shift or in a seat
   * that keeps nothing. Whether a cleaning was the job.
   */
  keepsOnShift(): string[];
  /** Begin the shift's tally for the seat held at `organizationPath` (D17) — the employment engine, at the shift's start. */
  openShiftTally(organizationPath: string): Promise<void>;
  /** This hand cleaned in `placePath`, which read `band` before it (D17) — the dirt, as it is taken. */
  noteShiftCleaning(placePath: string, band: SoilBand): void;
  /** ⭐ Judge the shift just ended at `organizationPath` (D21) — the employment engine, at its end. */
  judgeShift(organizationPath: string, positionKey: string): Promise<void>;
  /** ⭐ Where this hand goes when its shift ends (cast-in-winter D17). */
  offShiftPlacement(): OffShiftPlacement;
  /** ⭐ A shift has just begun for this hand (cast-in-winter D17). */
  beginsShift(): void;
  /**
   * ⭐ This hand's shift has just ended and it has not been moved off yet
   * (culture-language W8) — its last act there.
   */
  endsShift(): Promise<void>;
  /** ⭐ The hand is about to leave the story at shift's end (cast-in-winter D14). */
  leavingShift(): Promise<void>;
  /** The first still-active (not quit/fired) employment, or undefined. */
  getActiveEmployment(): Employment | undefined;
  /**
   * Every still-active employment — *what does this actor hold, anywhere?*
   * The inverse of an organization's who-holds-P read, and identical for a
   * ministry, a shop and a publisher.
   */
  getActiveEmployments(): readonly Employment[];
  /** True iff any employment is currently on shift (sync hot-path read). */
  isOnShift(): boolean;
  /**
   * ⭐ Is this actor the on-duty hand HERE — one an `order` at this venue
   * could be served by? On shift, in a seat whose house marked it
   * `fulfills`, standing somewhere that house operates.
   *
   * With `discipline`, the seat must serve THAT discipline: a smith and
   * a cook share the Hearthworks' one business and both its rooms, so
   * *"is anybody on duty"* and *"is anybody on duty who COOKS"* are
   * different questions and only the second one routes a stew.
   *
   * ⚠ *Could be*, not *is*: several people may answer true. Choosing
   * between them is arbitration and belongs to the crew substrate.
   */
  isFulfilling(discipline?: string): boolean;
  /**
   * ⭐ **What the job calls its holder** — `'bartender'`, `'clerk'` —
   * from the first ACTIVE employment's Position, or `null`.
   *
   * The second rung of the handle chain, under the author's own word.
   * Active rather than on-shift, deliberately: a bartender walking home
   * is still a bartender. ⭐ And it FOLLOWS the job — the staleness fix,
   * because a description retyped onto the NPC leaves a dismissed
   * weaver reading *"a weaver"* forever.
   */
  getPositionNoun(): string | null;

  /** Participant-gated: set an existing record's status — written by the
   * organization party to the record. */
  _setEmploymentStatus(
    organizationPath: string,
    status: EmploymentStatus,
  ): void;
  /** Participant-gated: replace-or-append a full record — written by the
   * organization party to the record. */
  _upsertEmployment(record: EmploymentData): void;
  /** Participant-gated: drop the record at `organizationPath` — written by
   * the organization party to the record. */
  _removeEmployment(organizationPath: string): void;
}

/** The terminal (no-longer-working) statuses. */
const INACTIVE: readonly EmploymentStatus[] = EXITED_STATUSES;

/** The shift effort setting, its shipped value before the settings are warm. */
function Employed_shiftEffort(): number {
  try {
    const n = Number.parseFloat(AppApi.setting(AppSettingKeys.employmentShiftEffort) ?? '');
    return Number.isFinite(n) ? n : 1;
  } catch {
    // @quiet settings not warm yet (a unit world): the shipped value stands in
    return 1;
  }
}

/** One kept place as a shift has seen it (sanitation D17): the worst band, and whether this hand cleaned there. */
interface KeptSeen {
  worst: SoilBand;
  cleaned: boolean;
}

/** The employment engine — the one caller of the shift's start and end. */
const EmploymentEngine = SecurityPolicies.FromTemplate('/platform/idea/api/employment');

/** Where a hand goes off shift (cast-in-winter D17). */
export type OffShiftPlacement = { kind: 'stays' } | { kind: 'out' } | { kind: 'home'; path: string };

// mixin-order: outside AdvancementMixin -- onDestruct: this layer wraps the inner one's
export function EmployedMixin<TBase extends MixinConstructor<Stuff>>(Base: TBase) {
  class EmployedMixin extends Base implements Employed {
    static _mixinName = 'EmployedMixin';

    static fieldMeta: FieldMeta = {
      employments: { persistent: true, runtimeState: true },
      institution: { ref: 'identity:relation', persistent: true, authorable: true },
    };

    /**
     * Stored employment records (plain data). Sparse: `null` on an
     * unemployed Character (nothing written to the doc). Wrapped into
     * `Employment` value objects on read.
     *
     * ⭐ **An accessor pair, not a plain field.** Every write lands on the
     * setter — a hire (`_upsertEmployment`), an exit (`_removeEmployment`),
     * the applier's bracket-assign fallback, the persistence spine's
     * restore, and a test's direct assignment — and the setter is what
     * keeps the employment logic's per-organization roster true. Its
     * predecessor was the reason *who works here?* had to read every
     * object in the world twice on the wage path. CLAUDE.md §
     * per-field invariants belong on setters.
     */
    private _employments: StoredEmployment[] | null = null;

    public get employments(): StoredEmployment[] | null {
      return this._employments;
    }

    public set employments(value: StoredEmployment[] | null) {
      this._keepEmployments(value);
    }

    /**
     * The setter's body: the records, and the report that keeps the roster
     * (`EmploymentLogic.ROSTER`) with them. ⚠ **A method, not lines in the
     * setter**: only the worker reports itself, and an accessor is not a
     * dispatched frame — its call is attributed to whoever did the assigning
     * (a test, the applier) and refused.
     */
    @Final
    @Unshadowable
    public _keepEmployments(value: StoredEmployment[] | null): void {
      this._employments = value;
      KeptApi.touch(this as unknown as Stuff);
      this._noteEmploymentChange();
    }

    /**
     * @hook The worker's records changed — a hire, an exit, a restore.
     * Override to answer it, chaining `super._noteEmploymentChange()`.
     */
    public _noteEmploymentChange(): void {}

    /**
     * The authored institution — an **identity path-string**, not a live
     * ref. It has to survive a reclone, and holding a live `Business`
     * would keep that business resident for as long as any of its people
     * are standing; see `ref-shapes.md`.
     */
    public institution: string | null = null;

    public getInstitution(): string | null {
      return this.institution;
    }

    public setInstitution(value: string | null): void {
      if (value !== null && typeof value !== 'string') {
        throw new TypeError(
          'EmployedMixin.institution must be a path string or null',
        );
      }
      const trimmed = value?.trim() ?? '';
      this.institution = trimmed.length > 0 ? trimmed : null;
    }

    /** See {@link Employed.institutionPath}. */
    public institutionPath(): string | null {
      // 1 — explicit wins.
      if (this.institution) return this.institution;
      // 2 — the employer.
      const path = this.getActiveEmployment()?.organizationPath;
      if (path) return path;
      // 3 — nobody fields you, and the world should say so out loud.
      return null;
    }

    public getEmployments(): readonly Employment[] {
      return (this.employments ?? []).map((e) => Employment.fromData(e));
    }

    public getEmployment(organizationPath: string): Employment | undefined {
      const found = (this.employments ?? []).find(
        (e) => recordKey(e) === organizationPath,
      );
      return found ? Employment.fromData(found) : undefined;
    }

    public getActiveEmployment(): Employment | undefined {
      const found = (this.employments ?? []).find(
        (e) => !INACTIVE.includes(e.status),
      );
      return found ? Employment.fromData(found) : undefined;
    }

    public getActiveEmployments(): readonly Employment[] {
      return (this.employments ?? [])
        .filter((e) => !INACTIVE.includes(e.status))
        .map((e) => Employment.fromData(e));
    }

    public isOnShift(): boolean {
      return (this.employments ?? []).some((e) => e.status === 'on-shift');
    }

    /**
     * On shift for ONE organization — the read a store asks before it lets
     * staff act on the house's claim (storage-and-ice D6). `isOnShift()`
     * answers for any employment; a cook on shift at the cookhouse is not
     * on shift at the icehouse.
     */
    public isOnShiftFor(organizationPath: string): boolean {
      return this.getEmployment(organizationPath)?.isOnShift() ?? false;
    }

    public onShiftLocations(): string[] {
      const out = new Set<string>();
      for (const e of this.employments ?? []) {
        if (e.status !== 'on-shift') continue;
        const organization = StuffApi.findByTemplatePath(recordKey(e));
        if (!organization || !MixinApi.isBusiness(organization)) continue;
        for (const where of organization.getOperatingLocations()) out.add(where);
      }
      return [...out];
    }

    /**
     * ⭐ **The shift's tally** (sanitation D17, D21; decision 27) — per house
     * on shift, each kept place's worst band seen and whether this hand
     * cleaned in it. RUNTIME ONLY: not in `fieldMeta`, never saved. A
     * restart mid-shift loses it, and the shift is judged on what its places
     * read at clock off.
     */
    private shiftTallies = new Map<string, Map<string, KeptSeen>>();

    public keepsOnShift(): string[] {
      const out = new Set<string>();
      for (const e of this.employments ?? []) {
        if (e.status !== 'on-shift') continue;
        for (const path of this.keptAt(recordKey(e), e.positionKey)) out.add(path);
      }
      return [...out];
    }

    /** The places the seat `positionKey` at `organizationPath` keeps — `[]` when the house is not standing. */
    private keptAt(organizationPath: string, positionKey: string): readonly string[] {
      const organization = StuffApi.findByTemplatePath(organizationPath);
      if (!organization || !MixinApi.isOrganization(organization)) return [];
      return organization.getPosition(positionKey)?.keeps ?? [];
    }

    @CallSecurity(EmploymentEngine)
    public async openShiftTally(organizationPath: string): Promise<void> {
      this.shiftTallies.delete(organizationPath);
      const positionKey = this.getEmployment(organizationPath)?.positionKey;
      const kept = positionKey ? this.keptAt(organizationPath, positionKey) : [];
      if (kept.length === 0) return;
      // ⚠ Imported on use: the place sits above the body in the import graph.
      const { default: Location } = await import('../place/Location');
      const tally = new Map<string, KeptSeen>();
      for (const path of kept) {
        // What the hand finds as it starts: a place nobody has stood up is
        // as it was made. Read, never loaded (P7).
        const place = StuffApi.findByTemplatePath(path);
        const worst = place instanceof Location ? await new Commons(place).band() : 'clean';
        tally.set(path, { worst, cleaned: false });
      }
      this.shiftTallies.set(organizationPath, tally);
    }

    @CallSecurity(SecurityPolicies.FromMixin('SoilableMixin'))
    public noteShiftCleaning(placePath: string, band: SoilBand): void {
      for (const tally of this.shiftTallies.values()) {
        const seen = tally.get(placePath);
        if (!seen) continue;
        if (SOIL_BANDS.indexOf(band) > SOIL_BANDS.indexOf(seen.worst)) seen.worst = band;
        seen.cleaned = true;
      }
    }

    /**
     * ⭐⭐ **The shift is judged at its end** (sanitation D17, D21): each place
     * the seat keeps is read against what it expects. A place past its norm
     * now — or seen past it during the shift and never cleaned by this hand
     * — was let go (`soil`); otherwise the hand kept it (`tidy`). ONE beat,
     * `duty: shift`, the employer (the house's proprietor, else the house) in
     * the other role. A place that expects nothing is not judged; a seat
     * that keeps nothing raises nothing. Nothing is written but the beat.
     */
    @CallSecurity(EmploymentEngine)
    public async judgeShift(organizationPath: string, positionKey: string): Promise<void> {
      const tally = this.shiftTallies.get(organizationPath) ?? null;
      this.shiftTallies.delete(organizationPath);
      const self = this as unknown as Stuff;
      const me = self.getIdentityPath();
      const organization = StuffApi.findByTemplatePath(organizationPath);
      if (!me || !organization || !MixinApi.isOrganization(organization)) return;
      const kept = organization.getPosition(positionKey)?.keeps ?? [];
      if (kept.length === 0) return;
      const { default: Location } = await import('../place/Location');
      const rank = (b: SoilBand): number => SOIL_BANDS.indexOf(b);
      let letGo: { place: Stuff; where: string | null; norm: SoilBand; band: SoilBand } | null = null;
      let keptWell: { place: Stuff; where: string | null; norm: SoilBand } | null = null;
      for (const path of kept) {
        const place = StuffApi.findByTemplatePath(path);
        if (!(place instanceof Location)) continue;
        const commons = new Commons(place);
        const norm = await commons.upkeep();
        if (norm === null) continue;
        const now = await commons.band();
        const seen = tally?.get(path);
        const leftPast = seen !== undefined && !seen.cleaned && rank(seen.worst) > rank(norm);
        if (rank(now) > rank(norm) || leftPast) {
          const band = seen && rank(seen.worst) > rank(now) ? seen.worst : now;
          if (letGo === null || rank(band) > rank(letGo.band)) letGo = { place, where: place.premisesPath(), norm, band };
        } else if (keptWell === null) {
          keptWell = { place, where: place.premisesPath(), norm };
        }
      }
      const judged = letGo ?? keptWell;
      if (judged === null) return;
      const employer = organization.getProprietor() ?? organizationPath;
      const act = ExecutionContextApi.getCurrentAct();
      await NarrativeApi.occurred(
        Object.freeze({
          beat: letGo ? 'soil' : 'tidy',
          roles: Object.freeze<Record<string, string>>(
            letGo ? { soiler: me, affected: employer } : { tidier: me, for: employer },
          ),
          params: Object.freeze({
            duty: 'shift',
            norm: judged.norm,
            ...(letGo ? { band: letGo.band } : {}),
            place: judged.place.getPresentation(),
          }),
          witnesses: Object.freeze([] as string[]),
          actId: act?.actId ?? '',
          causeId: act?.causeId ?? null,
          at: WorldClockApi.getNow().rawValue(),
          where: judged.where,
          durable: false,
        }),
      );
    }

    public isFulfilling(discipline?: string): boolean {
      const store = this.employments ?? [];
      if (store.length === 0) return false;
      // Where the actor actually stands, plus the identity paths of
      // everything standing in it — a house names its shop floor, or the
      // counter on it, and either is "here" (the `resolveHouse` walk).
      const self = this as unknown as Stuff;
      const room = MixinApi.isContainable(self) ? self.getContainer() : null;
      const here = new Set<string>();
      if (room) {
        const roomPath = room.getTemplatePath();
        if (roomPath) here.add(roomPath);
        if (MixinApi.isContainer(room)) {
          for (const c of room.getContents()) {
            const p = c.getIdentityPath();
            if (p) here.add(p);
          }
        }
      }
      for (const e of store) {
        if (e.status !== 'on-shift') continue;
        const organization = StuffApi.findByTemplatePath(recordKey(e));
        if (!organization || !MixinApi.isOrganization(organization)) continue;
        const serves = organization.getPosition(e.positionKey)?.fulfills ?? [];
        if (serves.length === 0) continue;
        if (discipline !== undefined && !fulfils(serves, discipline)) continue;
        // ⚠ The "here" leg. A house with no operating locations at all
        // fulfils nowhere — which is what an organization that keeps no
        // premises honestly means.
        if (!MixinApi.isBusiness(organization)) continue;
        for (const where of organization.getOperatingLocations()) {
          if (here.has(where)) return true;
        }
      }
      return false;
    }

    /**
     * ⭐ **The work in a seat warms the body that does it** (cast-in-winter
     * D3) — over the regulation's `sustainedEffort` hook: while on shift,
     * the seat's `effort` (else `employment.shiftEffort`), as a multiple of
     * rest. A sustained post has no discrete acts to deposit heat, so this
     * is how a stoker in the cold keeps warmer than one who stands idle.
     * The larger of this and whatever the body below says.
     */
    /**
     * ⭐ Where this hand goes off shift (cast-in-winter D17): it `stays`
     * (the default — a player chooses for themselves, and an animal on a
     * roster is not sent anywhere), goes `out` of the story, or goes
     * `home` to a place.
     *
     * @hook `NPC` answers from its presence.
     */
    public offShiftPlacement(): OffShiftPlacement {
      return { kind: 'stays' };
    }

    /**
     * A shift has just begun for this hand — the roster tick, after the
     * record turns. No-op terminal.
     *
     * @hook `NPC` overrides it: a role gets a fresh body.
     */
    public beginsShift(): void {}

    /**
     * This hand's shift has just ended — the roster tick, after the record
     * turns and before the move off. No-op terminal.
     *
     * @hook `NPC` overrides it: each brain's last act of the shift
     *   (`Behaved.runShiftEnd`). The employment engine's alone to call.
     */
    @CallSecurity(EmploymentEngine)
    public async endsShift(): Promise<void> {}

    /**
     * The hand is about to leave the story at its shift's end — the house's
     * pieces go back on the peg (cast-in-winter D14). No-op terminal.
     *
     * @hook `NPC` hangs up what it borrowed; chain `super`.
     */
    public async leavingShift(): Promise<void> {}

    public sustainedEffort(): number {
      const sup = (Base.prototype as { sustainedEffort?: () => number }).sustainedEffort;
      let effort = typeof sup === 'function' ? sup.call(this) : 0;
      for (const e of this.employments ?? []) {
        if (e.status !== 'on-shift') continue;
        const organization = StuffApi.findByTemplatePath(recordKey(e));
        if (!organization || !MixinApi.isOrganization(organization)) continue;
        const seat = organization.getPosition(e.positionKey)?.effort;
        effort = Math.max(effort, seat ?? Employed_shiftEffort());
      }
      return effort;
    }

    /** See {@link Employed.getPositionNoun}. */
    public getPositionNoun(): string | null {
      // The same walk `isFulfilling` makes, taken once against the first
      // active record: employment → organization → position.
      const employment = this.getActiveEmployment();
      if (!employment) return null;
      const organization = StuffApi.findByTemplatePath(
        employment.organizationPath,
      );
      if (!organization || !MixinApi.isOrganization(organization)) return null;
      // ⚠ Null, not a guess, when the position has no noun: a firm-named
      // key (`vionne`, `hollis`) is an identifier and "a vionne" is not
      // a thing anybody is called. The chain falls to the species.
      return organization.getPosition(employment.positionKey)?.noun ?? null;
    }

    @CallSecurity(ByEmployingOrganization)
    @Final
    @Unshadowable
    public _setEmploymentStatus(
      organizationPath: string,
      status: EmploymentStatus,
    ): void {
      const store = this.employments;
      if (!store) return;
      const record = store.find((e) => recordKey(e) === organizationPath);
      if (!record) return;
      record.status = status;
      // Leaving a shift clears the running-shift stamp; the on-transition
      // stamp is set by the engine via `_upsertEmployment` (it owns the
      // clock).
      if (status !== 'on-shift') record.onShiftSince = null;
      // ⭐ An EXIT is written here in place, so the setter never hears it:
      // say so, or a dismissed NPC keeps its seat's duties and kit
      // (agent-taxonomy D6). A shift flip needs nothing — a duty's gate
      // reads the record.
      KeptApi.touch(this as unknown as Stuff);
      if (INACTIVE.includes(status)) this._noteEmploymentChange();
    }

    @CallSecurity(ByEmployingOrganization)
    @Final
    @Unshadowable
    public _upsertEmployment(record: EmploymentData): void {
      // Rebuild-and-assign rather than mutate in place: the assignment is
      // what fires the setter, and the setter is the roster's witness.
      const store = this._employments ? [...this._employments] : [];
      const idx = store.findIndex(
        (e) => recordKey(e) === record.organizationPath,
      );
      if (idx >= 0) store[idx] = record;
      else store.push(record);
      this.employments = store;
    }

    @CallSecurity(ByEmployingOrganization)
    @Final
    @Unshadowable
    public _removeEmployment(organizationPath: string): void {
      if (!this._employments) return;
      this.employments = this._employments.filter(
        (e) => recordKey(e) !== organizationPath,
      );
    }
    // ------- the actor face (F4) — forwards into EmploymentLogic -------

    /** Quit `organizationPath` (status → quit; unlinks the house account; off any roll there). */
    public quitJob(organizationPath: string): Promise<void> {
      return employedLogic().quit(this as unknown as Stuff, organizationPath);
    }

    /** See {@link Employed.getMemberships}. */
    public getMemberships(): Promise<readonly SeatRef[]> {
      return employedLogic().membershipsOf(this as unknown as Stuff);
    }

    /** See {@link Employed.onWageRefused}. */
    @CallSecurity(SecurityPolicies.FromTemplate('/platform/idea/api/employment'))
    public async onWageRefused(
      business: BusinessStuff,
      owedMinor: number,
      oldestAtS: number,
      nowS: number,
    ): Promise<void> {
      const self = this as unknown as Stuff;
      const owed = Money.of(owedMinor, BankingApi.compactCurrency()).render();
      const house = business.getPresentation();
      if (PlayerApi.isAvatarStuff(self)) {
        MessageApi.scene(self)
          .topic('act.deed')
          .toSelf(
            Mml.compose`${house} could not pay you; ${owed} stands on the book, owed to you by name, and is paid first when the house can.`,
          )
          .send();
        return;
      }
      const standDays = unpaidStandDays();
      const unpaidDays = (nowS - oldestAtS) / ONE_GAME_DAY_S;
      if (unpaidDays < standDays) return;
      const organizationPath = business.getOrganizationPath();
      const record = this.getEmployment(organizationPath);
      if (!record || EXITED_STATUSES.includes(record.status)) return;
      // Said where they stand, before the leaving takes them from it — an
      // offstage hand (no room) just leaves.
      if (MixinApi.isContainable(self)) {
        const days = Math.floor(unpaidDays);
        const said =
          days >= 2 ? `${days} days unpaid` : days === 1 ? 'A day unpaid' : 'Unpaid';
        MessageApi.scene(self)
          .topic('act.deed')
          .toPeers(
            Mml.compose`${Mml.actor(self)} sets down the work. "${said}, and ${owed} owed. I'm done here." ${Mml.actor(self)} walks off the job at ${house}.`,
          )
          .send();
      }
      await this.quitJob(organizationPath);
    }

    public async takeSeatKeys(keys: readonly SeatKey[]): Promise<number> {
      let handed = 0;
      for (const k of keys) {
        const lock = new Lock(k.keyway, k.technology);
        if (lock.opensFor(this as unknown as Stuff)) continue;
        await lock.issueKeyTo(this as unknown as Stuff);
        handed++;
      }
      return handed;
    }

    public clockOn(organizationPath?: string): Promise<ClockResult> {
      return employedLogic().clockOn(
        this as unknown as Stuff,
        organizationPath ?? '',
      );
    }

    public clockOff(organizationPath?: string): Promise<ClockResult> {
      return employedLogic().clockOff(
        this as unknown as Stuff,
        organizationPath ?? '',
      );
    }

    /** The settles under way, by house — see {@link leaveShift}. Runtime only. */
    private leaving = new Map<string, Promise<WagePayment | null>>();

    /**
     * ⭐ One leaving is one settle: a second ask while the first is still
     * finding the house JOINS it, and has no wage of its own to tell. A
     * played body destroyed with its line still up asks twice in one tick —
     * the drop, then the teardown — and both would pay, because a destroyed
     * hand's shift cannot be claimed; so would a dismissal and the sign-out
     * or death right after it.
     */
    public leaveShift(organizationPath: string, there = false): Promise<WagePayment | null> {
      const under = this.leaving.get(organizationPath);
      if (under) return under.then(() => null);
      const settle = employedLogic()
        .leaveShift(this as unknown as Stuff, organizationPath, there)
        .finally(() => {
          this.leaving.delete(organizationPath);
        });
      this.leaving.set(organizationPath, settle);
      return settle;
    }

    public async leaveShifts(): Promise<void> {
      const open = this.getEmployments().filter((e) => e.isOnShift());
      const houses = new Set([...this.leaving.keys(), ...open.map((e) => e.organizationPath)]);
      // A wage that did not settle was logged where it failed; the body goes.
      await Promise.all([...houses].map((path) => this.leaveShift(path).catch(() => null)));
    }

    /** See {@link Employed.wageLine}. */
    public wageLine(wage: { paidInCoinMinor?: number; settledMinor?: number }): string {
      if (wage.paidInCoinMinor !== undefined) {
        return `Your wage, ${Money.of(wage.paidInCoinMinor, BankingApi.compactCurrency()).renderSign()}, is paid to you in coin.`;
      }
      return wage.settledMinor !== undefined ? 'The wage settles to your account — `bank` reads it.' : '';
    }

    /**
     * ⭐ Unloaded on shift, a hand is paid to the moment it left (the
     * payroll gap: an unsaved hand evicted mid-shift took the shift's wage
     * with it). The hours nobody watched while it was unloaded are not paid
     * — a venue nobody visits makes no sales either.
     *
     * The guard reads `isOnShift()`, the host's own state: `shiftState()`
     * is the same question forwarded to the logic, which asks this
     * predicate back (`EmploymentLogic.shiftStateOf`).
     */
    public onDestruct(): void {
      if (this.isOnShift()) {
        void this.leaveShifts().catch((err) =>
          console.error('Employed: the leaving settle failed', err),
        );
      }
      super.onDestruct();
    }

    /** Every Business this actor buys for (position `purchases: true`). */
    public buysFor(): Promise<BusinessStuff[]> {
      return employedLogic().buysFor(this as unknown as Stuff);
    }

    /** Begin covering `business` (transient on-shift Employment). */
    public beginCovering(business: OrganizationStuff): Employment | null {
      return employedLogic().beginCover(this as unknown as Stuff, business);
    }

    /** On-shift/off-shift, roster-aware (the ticked read). */
    public shiftState(): 'on-shift' | 'off-shift' {
      return employedLogic().shiftStateOf(this as unknown as Stuff);
    }
  }

  return EmployedMixin;
}

/** Resolve the HMR-able EmploymentLogic singleton (the labor pipeline). */
function employedLogic(): EmploymentLogic {
  return StuffApi.singletonSync(
    '/platform/idea/api/employment',
    () => new EmploymentLogic(),
  );
}
