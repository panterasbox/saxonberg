// PlayerLogic — the hot-reloadable logic singleton behind PlayerApi.
// (Doc comment lives on the class declaration below so @internal lands
// on the reflection TypeDoc emits, not on the module.)

import type { AccountAddressKind } from '../../../lib/moderation/AccountAddress';
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import Avatar from '../../../lib/character/Avatar';
import { User } from '../../../lib/identity/User';
import { AccountLink } from '../../../lib/identity/AccountLink';

/** The lazily-imported Avatar class's static surface this logic uses. */
interface AvatarClassRef {
  getTemplatePath(playerId: string): string;
  ROW_TEMPLATE_PATH: string;
}
import { StuffApi } from '../../../api/stuff';
import { AppApi } from '../../../api/app';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import { PersistedRecord } from '../../../lib/persistence/PersistedRecord';
import { AVATAR_IDENTITY_PREFIX, type EstateState } from '../../../lib/character/Estate';
import { BankingApi, Money } from '../../../api/banking';
import { ContractApi } from '../../../api/contract';
import { EmploymentApi } from '../../../api/employment';
import { ParcelApi } from '../../../api/parcel';
import { ZoneApi } from '../../../api/zone';
import { ContainmentApi } from '../../../api/containment';
import { MixinApi } from '../../../api/mixin';
import { PersistableApi } from '../../../api/persistable';
import { Mixins } from '../../../lib/mixin';
import type { HostPlacement } from '../../../lib/persistence/PersistenceSlice';
import { MessageApi } from '../../../api/message';
import { Mml } from '../../../api/mml';
import { GrammarApi } from '../../../api/grammar';
import type { ParcelOwner } from '../../../lib/parcel/ParcelRecord';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { Container } from '../../../lib/spatial/Container';
import type { Containable } from '../../../lib/spatial/Containable';
import { AccessApi } from '../../../api/access';
import { CompactApi } from '../../../api/compact';
import { FloorApi } from '../../../api/floor';
import { GroupApi } from '../../../api/group';
import { ConnectionApi } from '../../../api/connection';
import { SecurityApi } from '../../../api/security';
import { TrackedApi, type TrackedDeclaration } from '../../../api/tracked';
import { PersistApi } from '../../../api/persist';
import { Collections } from '../../../lib/persistence/Collections';
import { Refusal } from '../../../lib/errors';
import { PlayerApi } from '../../../api/player';

/** The state's own organization — where an estate passes with nobody to pass it to. */
const TREASURY_PATH = '/compact/executive/organization/treasury';
const ESTATE_TOPIC = 'act.deed';

/**
 * The slice `lib/character/Avatar`'s own `fieldMeta` captures under — a class
 * slice is keyed by the declaring class's name (see the record in
 * `holder_snapshots`).
 */
const AVATAR_SLICE = 'Avatar';

/**
 * ⭐ A body as its last record tells it, with nothing stood up (#303) — what
 * the character-select roster reads for a character who is not resident.
 */
export interface StoredRosterBody {
  playerId: string;
  /** `Named.getFullName()`'s layout, off the record. */
  fullName: string;
  /** The species row, or `null` for none recorded. */
  speciesPath: string | null;
  shortDescription: string;
  /** Epoch ms of the last logout; `undefined` = never played. */
  lastSeen: number | undefined;
  /** Where the record says the body stands. */
  place: HostPlacement | null;
}

/** What one estate touch did — the caller's record, never a gauge. */
export interface EstateTouch {
  state: EstateState;
  /** The seats vacated on a return past the short clock (organization paths). */
  vacated: string[];
  /** Unclaimed property paid back on a return (minor units). */
  reclaimedMinor: number;
  /** The balance that passed on an escheat run by this touch (minor units). */
  escheatedMinor: number;
}

/**
 * What closing accounts did (front-page D15) — counts and skips only, the
 * caller's record; never who, and never why.
 */
export interface AccountsClosed {
  /** Accounts closed (each with its links). */
  accounts: number;
  /** Characters whose bodies, rows and balances went. */
  characters: number;
  /** Things the bodies carried, destructed with them. */
  things: number;
  /** Group seats (committee rolls) dropped. */
  seats: number;
  /** Compact seats left vacant. */
  offices: number;
  /** Business appointments vacated. */
  appointments: number;
  /** Bank accounts whose balance was retired to the reserve. */
  balances: number;
  /** What was retired (minor units). */
  sunkMinor: number;
  /** Titles passed up the tree. */
  titles: number;
  /** Per-player rows deleted. */
  documents: number;
  /** What could not be done, in words for the operator's log. */
  skipped: string[];
}

/** Per-player rows, by the key each is filed under — what closing an account deletes. */
const PER_PLAYER_ROWS: ReadonlyArray<{ collection: string; key: string }> = [
  { collection: Collections.HolderSnapshots, key: 'owner' },
  { collection: Collections.PlayerFrames, key: 'owner' },
  { collection: Collections.Transcripts, key: 'owner' },
  { collection: Collections.Beliefs, key: 'viewerId' },
  { collection: Collections.DispositionEvents, key: 'owner' },
];

/** The address rows an account's own sign-ins wrote. A ban's rows are the ban's, and stay with it. */
const SIGN_IN_ADDRESS_KINDS: readonly AccountAddressKind[] = ['signup', 'signin'];

const DAY_MS = 86_400_000;

/**
 * The wall clock the estate reads run against — one module-private seam,
 * so a test can stub absence without waiting a month.
 */
/**
 * ⚠ The same layout as `Named.fullName`, off a record:
 * `[honorific] [name] [surname][, nameSuffix]`.
 */
function fullNameLayout(honorific: unknown, name: unknown, surname: unknown, nameSuffix: unknown): string {
  const head = [honorific, name, surname].filter((p) => typeof p === 'string' && p !== '').join(' ').trim();
  const suffix = typeof nameSuffix === 'string' ? nameSuffix : '';
  return !suffix ? head : !head ? suffix : `${head}, ${suffix}`;
}

function nowMs(): number {
  return Date.now();
}

/** Is `identityPath` a player Avatar's — the one kind an estate read applies to (D23)? */
function isAvatarIdentityPath(identityPath: string | null | undefined): boolean {
  return typeof identityPath === 'string' && identityPath.startsWith(AVATAR_IDENTITY_PREFIX);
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

/** Who may read this logic's trackers: this logic, whose Api answers everybody else. */
const PlayerLogicReads = SecurityPolicies.FromModule('/platform/idea/api/PlayerLogic#PlayerLogic');

/** The key of the online whose record has not been written since they came in. */
const UNRECORDED = 'unrecorded';

/** The slot-holding bodies under one of `PlayerLogic.BODIES`' keys. */
function bodiesUnder(key: string): Avatar[] {
  return [...TrackedApi.members(PlayerLogic.BODIES, key)] as Avatar[];
}

/** The body holding `playerId`'s slot, if one is in the world. */
function bodyOf(playerId: string): Avatar | undefined {
  return playerId === '' ? undefined : bodiesUnder(`p:${playerId}`)[0];
}

const PlayerApiCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/api/player#PlayerApi'),
  SecurityPolicies.SelfOnly
);

/**
 * PlayerLogic — the hot-reloadable logic singleton behind
 * {@link PlayerApi}.
 *
 * Lives at `/platform/idea/api/player` (a stateless-by-construction `Stuff`
 * singleton, no backing `Template`); `PlayerApi`'s public statics
 * forward here via `StuffApi.singletonSync`. Any module that grabs this
 * singleton and calls a method other than through the Api gets
 * `SecurityError`.
 *
 * ⭐ Whose body is whose, and who is online, are TRACKED
 * (`docs/subsystems/tracked-collections.md`): two declarations
 * below, fed by the bodies' own changes, their storage off this singleton —
 * so `dest` on it loses nobody, and no read here walks the players.
 *
 * Guts-variant gate (`AnyOf(FromModule, SelfOnly)`): `loadAvatarsForUser`
 * makes an intra-singleton `this.findAvatarByPlayerId(...)` self-call, so
 * `SelfOnly` is needed alongside the `FromModule` half the facade
 * supplies.
 *
 * The gate is applied **per public method**, not at the class level —
 * see {@link MaterialLogic} for why.
 *
 * @internal
 */
@Unshadowable
export class PlayerLogic extends ApiLogic {
  /**
   * ⭐ **Character → live body** (sweep-2 K1): every body holding its
   * player's registry slot, under `''`, `p:<playerId>` and `u:<userId>` (all
   * of an account's bodies). Kept current by the slot itself — `registerAvatar` and
   * `unregisterAvatar` swap it at a create, a death, a return and a destruct
   * — so a reload of this logic loses nobody.
   */
  static readonly BODIES: TrackedDeclaration<Stuff> = {
    name: 'player.body',
    storage: 'index',
    feed: {
      kind: 'derived',
      from: Mixins.Player,
      reads: ['Avatar.slotHeld', 'Avatar.playerId', 'Avatar.user'],
      keysOf: (body) => {
        if (!(body instanceof Avatar) || !body.holdsSlot()) return [];
        const userId = body.getUser()?._id;
        return ['', `p:${body.getPlayerId()}`, ...(userId ? [`u:${userId}`] : [])];
      },
    },
    lifetime: 'live',
    rebuild: () => StuffApi.findByMixin(Mixins.Player).map((member) => ({ member })),
    readers: PlayerLogicReads,
  };

  /**
   * ⭐⭐ **Who is online** (sweep-2 K2) — the one answer: every slot-holding
   * body with a live connection, under `''`, `name:<lower case name>` and,
   * until its record is written this session, {@link UNRECORDED}. A
   * linkdead body is not online; a parked one is while its player is on the
   * line in the circle. Kept current by what changes it: a connection taken or
   * dropped, the slot swapped, the body parked or unparked, its player going
   * on or off the line in a circle (`Avatar.noticePlayerElsewhere`), a rename,
   * its first save.
   */
  static readonly ONLINE: TrackedDeclaration<Stuff> = {
    name: 'player.online',
    storage: 'index',
    feed: {
      kind: 'derived',
      from: Mixins.Player,
      reads: ['HasInteractiveMixin.interactives', 'Avatar.parked', 'Avatar.slotHeld', 'Avatar.recorded', 'NamedMixin.name'],
      keysOf: (body) =>
        body instanceof Avatar && body.holdsSlot() && body.isConnected()
          ? ['', `name:${(body.getName() ?? '').toLowerCase()}`, ...(body.isRecorded() ? [] : [UNRECORDED])]
          : [],
    },
    lifetime: 'live',
    rebuild: () => StuffApi.findByMixin(Mixins.Player).map((member) => ({ member })),
    readers: PlayerLogicReads,
  };

  /**
   * Per-playerId in-flight avatar clones. Multiplexing means a user
   * can open several connections at once (and a dev React StrictMode
   * remount opens two in the same tick) — the Avatar must be cloned
   * exactly once and shared. An entry exists only while a clone is in
   * progress; concurrent connects await it instead of starting a
   * duplicate clone.
   */
  private inFlightClones: Map<string, Promise<Avatar>> = new Map();

  /** See {@link PlayerApi.isAvatarStuff}. */
  @CallSecurity(PlayerApiCallers)
  public isAvatarStuff(stuff: Stuff): stuff is Avatar {
    /*
     * ⭐⭐ `instanceof` the ABSTRACT family root — the question is
     * *is this somebody's body*, and that is a question about TYPE.
     *
     * ⚠⚠ This was a `templatePath` PREFIX TEST until 2026-10-01, and
     * it was wrong in both directions, measurably:
     *
     *   - a `ShadeAvatar`'s row is `/platform/agent/ShadeAvatar`, which
     *     does not start with `/platform/agent/Avatar/` — so **a dead
     *     player was not a person** to the ~90 callers of this
     *     predicate. `wallet`, `chat`, `forum`, `office` and
     *     `contacts` carry no `requiresEmbodied` gate, so this was the
     *     only thing deciding, and it refused every shade silently;
     *   - a `SandboxAvatar` only passed because `SandboxApi` RESTAMPED
     *     the vessel's lineage to `/platform/agent/Avatar/<pid>/wire`
     *     purely to satisfy the string — a fake stamp whose comment
     *     recorded that players lost their own powers inside their own
     *     circle, "found live". That restamp is gone with this change.
     *
     * It is the same mistake `Stuff.getPlayerId`'s docstring warns
     * about at length: **keying a PERSON question on LINEAGE.** That
     * one cost a shared bank account and a dead labour market.
     */
    return stuff instanceof Avatar;
  }

  /** See {@link PlayerApi.registerAvatar}. */
  @CallSecurity(PlayerApiCallers)
  public registerAvatar(avatar: Avatar): void {
    if (!avatar.getPlayerId()) {
      console.warn('PlayerApi.registerAvatar(): Avatar has no playerId');
      return;
    }

    if (TrackedApi.countOf(PlayerLogic.BODIES, `p:${avatar.getPlayerId()}`) > 0) {
      console.warn(
        `PlayerApi.registerAvatar(): Avatar already registered for playerId ${avatar.getPlayerId()}`
      );
      return;
    }

    avatar.setSlotHeld(true);
  }

  /** See {@link PlayerApi.unregisterAvatar}. */
  @CallSecurity(PlayerApiCallers)
  public unregisterAvatar(avatar: Avatar): void {
    // Only the body HOLDING the slot gives it up — and each body knows
    // whether it does. A playerId no longer implies a unique body: a circle
    // body reports the REAL playerId (the identity thread) while the parked
    // body of record keeps the slot, so a vessel reaped on exit evicts
    // nobody. (Giving it up by id alone once vanished the player's real body
    // from `who`, and the next connection materialized a SECOND one.)
    avatar.setSlotHeld(false);
  }

  /** See {@link PlayerApi.findAvatarByPlayerId}. */
  @CallSecurity(PlayerApiCallers)
  public findAvatarByPlayerId(playerId: string): Avatar | undefined {
    return bodyOf(playerId);
  }

  /** See {@link PlayerApi.getAllAvatars}. */
  @CallSecurity(PlayerApiCallers)
  public getAllAvatars(): Avatar[] {
    return bodiesUnder('');
  }

  /** See {@link PlayerApi.findAvatarByName}. */
  @CallSecurity(PlayerApiCallers)
  public findAvatarByName(name: string): Avatar | undefined {
    // ⭐ By the one rule (naming overhaul D-C5 rule 6): a loaded avatar's
    // name or presentation. A shared name is ambiguous — no avatar (the
    // caller asks for `@<id>`).
    const answer = GrammarApi.nameAmong(
      name,
      bodiesUnder('').map((a) => ({
        value: a,
        keywords: [SecurityApi.projectAcross(a, undefined, () => a.getName()) ?? '', a.getPresentation()].filter((k) => k !== '').map((k) => k.toLowerCase()),
        title: a.getPresentation(),
      })),
    );
    return answer.kind === 'one' ? answer.one : undefined;
  }

  /** See {@link PlayerApi.findAvatarByUserId}. */
  @CallSecurity(PlayerApiCallers)
  public findAvatarByUserId(userId: string): Avatar | undefined {
    // The one stood up last: an account's bodies sit in the order they came.
    return bodiesUnder(`u:${userId}`).at(-1);
  }

  /** See {@link PlayerApi.avatarsOfUser}. */
  @CallSecurity(PlayerApiCallers)
  public avatarsOfUser(userId: string): Avatar[] {
    return bodiesUnder(`u:${userId}`);
  }

  /**
   * See {@link PlayerApi.activeMemberCount}: every avatar whose snapshot was
   * written inside the short clock (economic bootstrap D16), and the online
   * whose snapshot is older or not yet written. Two counts over
   * `holder_snapshots`' own indexes: nothing is fetched. ⭐ Only somebody
   * online who has not saved this session can be the second (a session's
   * saves are minutes apart, the clock is days), so only they are asked about.
   */
  @CallSecurity(PlayerApiCallers)
  public async activeMemberCount(): Promise<number> {
    const unwritten = [...TrackedApi.members(PlayerLogic.ONLINE, UNRECORDED)]
      .map((a) => a.getIdentityPath())
      .filter((k): k is string => k !== null);
    const writtenAt = { $gt: nowMs() - daysDial(AppSettingKeys.estateDormantAfterDays, 30) * DAY_MS };
    try {
      const recent = await PersistApi.count(Collections.HolderSnapshots, {
        writtenAt,
        scope: { $gte: AVATAR_IDENTITY_PREFIX, $lt: `${AVATAR_IDENTITY_PREFIX.slice(0, -1)}0` },
      });
      const counted = await PersistApi.count(Collections.HolderSnapshots, { scope: { $in: unwritten }, writtenAt });
      return recent + (unwritten.length - counted);
    } catch {
      // @quiet persistence offline (a unit fixture): the online set is the count.
      return TrackedApi.countOf(PlayerLogic.ONLINE);
    }
  }

  /** See {@link PlayerApi.isAvatarIdentityPath}. */
  @CallSecurity(PlayerApiCallers)
  public isAvatarIdentityPath(identityPath: string | null | undefined): boolean {
    return isAvatarIdentityPath(identityPath);
  }

  /** See {@link PlayerApi.accountOfLogin}. Google first, then Twitch; the first account found. */
  @CallSecurity(PlayerApiCallers)
  public async accountOfLogin(login: { twitch?: string | null; google?: string | null }): Promise<User | null> {
    // A Google sign-in by its verified email, then a Twitch one by its login
    // — each through the link that holds it (account links D31).
    const links = [
      ...(login.google?.trim() ? await AccountLink.byEmail(login.google, 'google') : []),
      ...(login.twitch?.trim() ? await AccountLink.byHandle('twitch', login.twitch) : []),
    ];
    for (const link of links) {
      const user = link.userId ? await User.findById<User>(link.userId) : null;
      if (user) return user;
    }
    return null;
  }

  /** See {@link PlayerApi.nameInFullOf}. */
  @CallSecurity(PlayerApiCallers)
  public async nameInFullOf(playerId: string): Promise<string | null> {
    const live = this.findAvatarByPlayerId(playerId);
    if (live) return SecurityApi.projectAcross(live, undefined, () => live.getNameInFull()) || null;
    const view = await PersistableApi.storedViewOf(`${AVATAR_IDENTITY_PREFIX}${playerId}`, [
      [Mixins.Named, 'name'],
      [Mixins.Named, 'surname'],
    ]);
    if (!view) return null;
    const words = view.fields.filter((v): v is string => typeof v === 'string' && v !== '');
    return words.join(' ') || null;
  }

  /** See {@link PlayerApi.storedNameOf}. */
  @CallSecurity(PlayerApiCallers)
  public async storedNameOf(playerId: string): Promise<string | null> {
    const name = await PersistableApi.storedField(`${AVATAR_IDENTITY_PREFIX}${playerId}`, Mixins.Named, 'name');
    return typeof name === 'string' && name ? name : null;
  }

  /**
   * See {@link PlayerApi.absentForDays}: 0 for a connected avatar or a
   * never-played one; else real days since the snapshot's `writtenAt`. An
   * NPC (a non-Avatar identity) is never absent (D23).
   */
  @CallSecurity(PlayerApiCallers)
  public async absentForDays(identityPath: string): Promise<number> {
    if (!isAvatarIdentityPath(identityPath)) return 0;
    // Resident and connected → present. A resident stand-in that is not
    // an Avatar at all (a test fixture at an avatar path) is simply here.
    const live = StuffApi.findByTemplatePath(identityPath);
    if (live && !live.isDestroyed()) {
      const connected = (live as { isConnected?: () => boolean }).isConnected;
      if (typeof connected !== 'function' || connected.call(live)) return 0;
    }
    let writtenAt = 0;
    try {
      const rows = await PersistedRecord.findByScope(identityPath);
      for (const row of rows) writtenAt = Math.max(writtenAt, row.getWrittenAt());
    } catch {
      return 0;
    }
    if (writtenAt <= 0) return 0;
    return Math.max(0, (nowMs() - writtenAt) / DAY_MS);
  }

  /** See {@link PlayerApi.estateStateOf}. */
  @CallSecurity(PlayerApiCallers)
  public async estateStateOf(identityPath: string): Promise<EstateState> {
    if (!isAvatarIdentityPath(identityPath)) return 'active';
    const days = await this.absentForDays(identityPath);
    if (days >= daysDial(AppSettingKeys.estateEscheatAfterDays, 180)) return 'escheated';
    if (days >= daysDial(AppSettingKeys.estateDormantAfterDays, 30)) return 'dormant';
    return 'active';
  }

  /**
   * See {@link PlayerApi.touchEstate}. The one entry every estate act runs
   * through: at a return (`returning`), the reclaim or the vacancy; at
   * any other touch — a credit landing, a roster pass — the escheat when
   * the long clock has run and the estate has not yet passed.
   */
  @CallSecurity(PlayerApiCallers)
  public async touchEstate(
    identityPath: string,
    opts: { returning?: boolean } = {},
  ): Promise<EstateTouch> {
    const none: EstateTouch = { state: 'active', vacated: [], reclaimedMinor: 0, escheatedMinor: 0 };
    if (!isAvatarIdentityPath(identityPath)) return none;
    if (opts.returning) {
      const avatar = this.liveAvatarAt(identityPath);
      if (!avatar) return none;
      // The absence BEFORE this login: the row's clock, not the connected
      // read (which is 0 the moment they are back).
      const away = await this.rowAbsenceDays(identityPath);
      if (avatar.getEscheatedAt() > 0) {
        const paid = await ContractApi.reclaimUnclaimed(identityPath);
        avatar.setEscheatedAt(0);
        MessageApi.scene(avatar)
          .topic(ESTATE_TOPIC)
          .toSelf(
            paid > 0
              ? Mml.compose`You were away long enough for your estate to pass to the Compact. The Treasury pays you ${Money.of(paid, BankingApi.compactCurrency()).render()} — held unclaimed, reclaimed on your return.`
              : Mml.compose`You were away long enough for your estate to pass to the Compact; what it held has gone where you directed.`,
          )
          .send();
        return { state: 'escheated', vacated: [], reclaimedMinor: paid, escheatedMinor: 0 };
      }
      const clock = daysDial(AppSettingKeys.employmentAbsenceVacatesAfterDays, 14);
      if (away >= clock) {
        const vacated = await EmploymentApi.vacate(avatar);
        if (vacated.length > 0) {
          const names = vacated.map((p) => {
            const org = StuffApi.findByTemplatePath(p);
            if (!org) return p;
            return MixinApi.isOrganization(org) ? org.label() : org.getPresentation();
          });
          MessageApi.scene(avatar)
            .topic(ESTATE_TOPIC)
            .toSelf(Mml.compose`While you were away (${GrammarApi.inWords(Math.floor(away))} days) your seat at ${names.join(', ')} was vacated — the chart could not wait.`)
            .send();
        }
        return { state: away >= daysDial(AppSettingKeys.estateDormantAfterDays, 30) ? 'dormant' : 'active', vacated, reclaimedMinor: 0, escheatedMinor: 0 };
      }
      return none;
    }
    const state = await this.estateStateOf(identityPath);
    if (state !== 'escheated') return { ...none, state };
    const escheated = await this.escheat(identityPath);
    return { state, vacated: [], reclaimedMinor: 0, escheatedMinor: escheated };
  }

  /**
   * See {@link PlayerApi.escheat} — D17 in order: liens repossess, the
   * note is recovered, titles pass up the tree (or to the beneficiary),
   * use-grants are revoked, a house kept is retired and its account
   * passes, the balance passes and an UNCLAIMED row is written (or the
   * beneficiary is paid), the avatar is stamped. Idempotent: a stamped
   * avatar is left alone. Returns the balance that passed.
   */
  @CallSecurity(PlayerApiCallers)
  public async escheat(identityPath: string): Promise<number> {
    if (!isAvatarIdentityPath(identityPath)) return 0;
    const already = this.liveAvatarAt(identityPath);
    const avatar = already ?? (await this.standUpForEstate(identityPath));
    if (!avatar) return 0;
    let passed = 0;
    try {
      if (avatar.getEscheatedAt() > 0) return 0;
      const currency = BankingApi.compactCurrency();
      // (1) The liens: every loan reconciled, a default revealed repossesses.
      await ContractApi.reconcileLoans(null).catch(() => undefined);
      // (2) The note, recovered from the balance that secured it.
      await ContractApi.recoverNote(identityPath);
      // The heir: a named beneficiary who is themselves active; else the state.
      const named = avatar.getBeneficiary();
      const heir = named && (await this.estateStateOf(named)) === 'active' ? named : '';
      const heirPrimary = heir ? await BankingApi.primaryAccountIdOf(heir) : null;
      // (3) Titles: up to the parent parcel's owner, or across to the heir.
      await this.passTitles(new Set([identityPath]), heir);
      // (4) Use-grants: the dorm, a let unit — back to the institution.
      await this.returnUnitsOf(identityPath);
      // (5) A house they are the entity of: its counters retired, goods to
      // the room's own shelf, its account passing like their own.
      const house = EmploymentApi.businessOfProprietor(avatar);
      if (house) {
        for (const path of house.getOperatingLocations()) {
          const counter = StuffApi.findByTemplatePath(path);
          if (!counter || !MixinApi.isContainer(counter) || !MixinApi.isContainable(counter)) continue;
          const room = counter.getContainer();
          const shelf = room && MixinApi.isContainer(room)
            ? room.getContents().find((c) => c !== counter && MixinApi.isConsignmentShelf(c) && MixinApi.isContainer(c))
            : undefined;
          if (shelf) {
            for (const good of [...counter.getContents()]) {
              ContainmentApi.move(good as unknown as Stuff & Containable, shelf as unknown as Stuff & Container);
            }
          }
          // Written down empty before it goes, so a return does not
          // materialize the shelf the estate already passed.
          if (MixinApi.isPersistable(counter)) await PersistableApi.capture(counter, identityPath).catch(() => undefined);
          await StuffApi.destruct(counter);
        }
        house.setOperatingLocations([]);
        const houseAccount = await BankingApi.primaryAccountIdOf(house.getAccountPath());
        const houseHeld = houseAccount ? BankingApi.balanceOf(houseAccount).minor : 0;
        if (houseAccount && houseHeld > 0) {
          await BankingApi.escheat(houseAccount, Money.of(houseHeld, currency), 'escheat', `escheat: ${house.label()}`);
          passed += houseHeld;
        }
      }
      // (6) The balance: to the treasury, and either straight on to the heir
      // or held as unclaimed property — a claim the state cannot refuse.
      const primary = await BankingApi.primaryAccountIdOf(identityPath);
      // ⭐ The estate reads the absent member's balance (privacy-holes W4),
      // inside whoever's command found them escheatable: only the figure leaves.
      const balance = primary ? AccessApi.asWorld('estate', () => BankingApi.balanceOf(primary).minor) : 0;
      if (primary && balance > 0) {
        await BankingApi.escheat(primary, Money.of(balance, currency), 'escheat', 'escheat: the estate passed');
        passed += balance;
      }
      if (passed > 0) {
        if (heir && heirPrimary) {
          await BankingApi.reclaim(heirPrimary, Money.of(passed, currency), `passed: ${identityPath}'s estate, to their beneficiary`);
        } else {
          await ContractApi.writeUnclaimed(identityPath, passed);
        }
      }
      // (7) Stamped, and written down.
      avatar.setEscheatedAt(nowMs());
      await avatar.save();
    } finally {
      if (!already && !avatar.isDestroyed()) {
        await StuffApi.destruct(avatar);
      }
    }
    return passed;
  }

  /** The units `identityPath` holds the use of — a dorm room, a let — back to whoever lets them. */
  private async returnUnitsOf(identityPath: string): Promise<void> {
    for (const unit of await ParcelApi.heldUnitsOf(identityPath)) {
      const extent = unit.getExtent();
      await ParcelApi.revokeUse(extent, identityPath).catch(() => false);
      const zone = await ZoneApi.resolveEnclosingZoneForPath(extent).catch(() => null);
      if (zone) await zone.onUseGrantRevoked(extent, identityPath).catch(() => undefined);
    }
  }

  /** The live, registered avatar at `identityPath`, or null. */
  private liveAvatarAt(identityPath: string): Avatar | null {
    const live = StuffApi.findByTemplatePath(identityPath);
    return live && this.isAvatarStuff(live) && !live.isDestroyed() ? live : null;
  }

  /** Days since the snapshot row was written — the row alone, connected or not. */
  private async rowAbsenceDays(identityPath: string): Promise<number> {
    let writtenAt = 0;
    try {
      for (const row of await PersistedRecord.findByScope(identityPath)) {
        writtenAt = Math.max(writtenAt, row.getWrittenAt());
      }
    } catch {
      return 0;
    }
    return writtenAt > 0 ? Math.max(0, (nowMs() - writtenAt) / DAY_MS) : 0;
  }

  /**
   * Stand an ABSENT member's avatar up for the estate's act — the login
   * path's clone (the shared seed, the identity minted, the snapshot
   * restored at `onCreate`) with no connection behind it. The caller
   * destructs it when the act is done.
   */
  private async standUpForEstate(identityPath: string): Promise<Avatar | null> {
    const playerId = identityPath.slice(AVATAR_IDENTITY_PREFIX.length);
    if (!playerId) return null;
    const { default: AvatarClass } = await import('../../agent/PrimaryAvatar');
    try {
      return await StuffApi.clone<Avatar>(
        (AvatarClass as unknown as AvatarClassRef).ROW_TEMPLATE_PATH,
        { playerId },
        // identity-keyed-by: own-record — an avatar's whole
        // identity-keyed ledger set (bank_ledger, chronicle, transcript,
        // grants, its holder_snapshots owner) names this path, and it is
        // re-derivable from the playerId. The CONTINUITY family's
        // namespace, asserted at the mint by `identityNamespace`.
        { asIdentityPath: identityPath },
      );
    } catch (err) {
      console.warn(`PlayerLogic.escheat: could not stand ${identityPath} up — ${String(err)}`);
      return null;
    }
  }

  /**
   * ⭐ The titles `holders` hold pass on (economic bootstrap D17, front-page
   * D15): across to `heir` when there is one, else up the tree to the
   * parent parcel's owner — or the treasury when the parent is theirs too
   * or there is none. Returns how many passed.
   */
  private async passTitles(holders: ReadonlySet<string>, heir = ''): Promise<number> {
    if (holders.size === 0) return 0;
    const held: string[] = [];
    for (const templatePath of holders) held.push(...(await ParcelApi.extentsOwnedBy({ kind: 'player', templatePath })));
    let passed = 0;
    for (const extent of held) {
      let to: ParcelOwner = heir ? { kind: 'player', templatePath: heir } : { kind: 'organization', templatePath: TREASURY_PATH };
      if (!heir) {
        const record = await ParcelApi.coveringParcelOf(extent);
        const parent = record?.getParentParcel() ?? null;
        const above = parent ? await ParcelApi.coveringParcelOf(parent) : null;
        const owner = above?.getOwner() ?? null;
        if (owner && !(owner.kind === 'player' && holders.has(owner.templatePath))) to = owner;
      }
      if ((await ParcelApi.transfer(extent, to).catch(() => null)) !== null) passed++;
    }
    return passed;
  }

  /**
   * See {@link PlayerApi.closeAccounts} — the test purge's own sequence,
   * moved here whole (front-page D15), in PHASES and never per character
   * (one wire run leaves ~300 of them): sessions closed · Compact seats ·
   * group seats · titles · bodies and what they carry (and their business
   * seats and balances) · one quiet wait · keyed deletes of the per-player
   * rows, the account and its links. The append-only ledgers are never
   * touched: a balance is retired to the reserve by a new line, so the
   * money stays balanced. `memo` is that line's memo — the fact of
   * closing, never why.
   */
  @CallSecurity(PlayerApiCallers)
  public async closeAccounts(userIds: readonly string[], memo: string): Promise<AccountsClosed> {
    const report: AccountsClosed = {
      accounts: 0, characters: 0, things: 0, seats: 0, offices: 0, appointments: 0,
      balances: 0, sunkMinor: 0, titles: 0, documents: 0, skipped: [],
    };
    const ids = [...new Set(userIds.filter((id) => id.length > 0 && !id.startsWith(User.ANONYMOUS_PREFIX)))];
    if (ids.length === 0) return report;
    const users: User[] = [];
    for (const id of ids) {
      const user = await User.findById<User>(id);
      if (user) users.push(user);
    }
    const all = users.flatMap((u) => u.playerIds.map((pid) => ({ user: u, pid, key: `${AVATAR_IDENTITY_PREFIX}${pid}` })));
    const keys = new Set(all.map((i) => i.key));

    // ⭐ A connected body is disconnected first, never skipped (D15): its
    // sessions close (no notice — the asker was answered), then it goes
    // with the rest.
    for (const id of ids) await ConnectionApi.endSessions(id, null);

    // Offices: the seats its characters held go vacant (a seat held by rule
    // has no row, so the write leaves it alone).
    report.offices += await CompactApi.vacateSeatsOf(all.map((i) => i.pid));
    // An elected seat is its body's own record: the house may elect again.
    report.offices += await FloorApi.vacateSeatsOf([...keys]);
    // Group member rows (committee seats), one query for every identity.
    if (keys.size > 0) {
      for (const group of await GroupApi.groupsOf([...keys])) {
        for (const key of group.members) {
          if (keys.has(key) && (await GroupApi.dropMember(group.path, key))) report.seats++;
        }
      }
    }
    // Titles, up the tree — one walk for every identity.
    report.titles += await this.passTitles(keys);
    // The bodies: loaded so each owner can act on them, then destructed.
    for (const { user, pid, key } of all) {
      // Through the Api, as any caller stands a body up (the registry is this singleton's).
      const body = PlayerApi.findAvatarByPlayerId(pid) ?? (await PlayerApi.loadAvatarForUser(user, pid));
      if (body && !body.isDestroyed()) {
        report.appointments += (await EmploymentApi.vacate(body)).length;
        if (MixinApi.isContainer(body)) {
          for (const thing of [...body.getContents()]) {
            if (thing.isDestroyed()) continue;
            await StuffApi.destruct(thing);
            report.things++;
          }
        }
        await StuffApi.destruct(body);
      }
      // What it let, and what it had posted: the stakes come back first, so
      // the balance retired below is all of it.
      await this.returnUnitsOf(key);
      await ContractApi.closePostingsOf(key, memo);
      await this.retireBalancesOf(key, memo, report);
      report.characters++;
    }
    // A body's onDestruct saves once more; let them land before the rows go.
    if (all.length > 0) await PersistApi.whenQuiet();
    if (keys.size > 0) {
      for (const r of PER_PLAYER_ROWS) report.documents += await PersistApi.deleteMany(r.collection, { [r.key]: { $in: [...keys] } });
    }
    for (const id of ids) {
      if (users.some((u) => String(u._id) === id)) await PersistApi.delete(Collections.Users, id);
      // Every outside account it linked goes with it.
      await PersistApi.deleteMany(Collections.AccountLinks, { userId: id });
      // Where it signed up and in from (a ban's own rows stay with the ban).
      report.documents += await PersistApi.deleteMany(Collections.AccountAddresses, { userId: id, kind: { $in: [...SIGN_IN_ADDRESS_KINDS] } });
      report.accounts++;
    }
    console.info(`PlayerLogic: closed ${report.accounts} account(s)`);
    if (report.skipped.length > 0) console.warn(`PlayerLogic: ${report.skipped.length} balance(s) of closed accounts would not retire`);
    return report;
  }

  /** Retire every balance an owner holds to the reserve (D10) — a new ledger line, never an edit. */
  private async retireBalancesOf(ownerKey: string, memo: string, report: AccountsClosed): Promise<void> {
    for (const accountId of await BankingApi.accountIdsOf(ownerKey)) {
      const minor = BankingApi.balanceOf(accountId).minor;
      if (minor <= 0) continue;
      try {
        await BankingApi.retire(accountId, Money.of(minor, BankingApi.balanceOf(accountId).currency), memo);
        report.balances++;
        report.sunkMinor += minor;
      } catch (err) {
        if (!(err instanceof Refusal)) throw err;
        report.skipped.push(`${accountId}: ${err.reason}`);
      }
    }
  }

  /** See {@link PlayerApi.connectedAvatars}. */
  @CallSecurity(PlayerApiCallers)
  public connectedAvatars(): Avatar[] {
    // In the order they came into the world, whoever's line dropped since.
    // Bodies of record all, so they answer from the field to a reader in a circle.
    const online = [...TrackedApi.members(PlayerLogic.ONLINE)] as Avatar[];
    return SecurityApi.projectAcross(null, undefined, () => online.sort((a, b) => a.getSlotSince() - b.getSlotSince()));
  }

  /** See {@link PlayerApi.onlineIn}. */
  @CallSecurity(PlayerApiCallers)
  public onlineIn(placeId: string): Avatar[] {
    return ConnectionApi.bodiesIn(placeId).filter((b) => TrackedApi.has(PlayerLogic.ONLINE, '', b)) as Avatar[];
  }

  /** See {@link PlayerApi.connectedCount}. */
  @CallSecurity(PlayerApiCallers)
  public connectedCount(): number {
    return TrackedApi.countOf(PlayerLogic.ONLINE);
  }

  /** See {@link PlayerApi.connectedAvatarAt}. */
  @CallSecurity(PlayerApiCallers)
  public connectedAvatarAt(identityPath: string): Avatar | null {
    if (!isAvatarIdentityPath(identityPath)) return null;
    const body = bodyOf(identityPath.slice(AVATAR_IDENTITY_PREFIX.length));
    return body !== undefined && TrackedApi.has(PlayerLogic.ONLINE, '', body as Stuff) ? body : null;
  }

  /** See {@link PlayerApi.isNameOnline}. */
  @CallSecurity(PlayerApiCallers)
  public isNameOnline(name: string): boolean {
    return TrackedApi.countOf(PlayerLogic.ONLINE, `name:${name.toLowerCase()}`) > 0;
  }

  /** See {@link PlayerApi.getAvatarCount}. */
  @CallSecurity(PlayerApiCallers)
  public getAvatarCount(): number {
    return TrackedApi.countOf(PlayerLogic.BODIES);
  }

  /** See {@link PlayerApi.loadAvatarsForUser}. */
  @CallSecurity(PlayerApiCallers)
  public async loadAvatarsForUser(user: User): Promise<Avatar[]> {
    const avatars: Avatar[] = [];
    for (const playerId of user.playerIds) {
      avatars.push(await this.loadAvatarOf(user, playerId));
    }
    return avatars;
  }

  /** See {@link PlayerApi.loadAvatarForUser}. */
  @CallSecurity(PlayerApiCallers)
  public async loadAvatarForUser(user: User, playerId: string): Promise<Avatar | null> {
    if (!user.playerIds.includes(playerId)) return null;
    return this.loadAvatarOf(user, playerId);
  }

  /** See {@link PlayerApi.storedRosterBodyOf}. */
  @CallSecurity(PlayerApiCallers)
  public async storedRosterBodyOf(playerId: string): Promise<StoredRosterBody | null> {
    const view = await PersistableApi.storedViewOf(`${AVATAR_IDENTITY_PREFIX}${playerId}`, [
      [Mixins.Named, 'honorific'],
      [Mixins.Named, 'name'],
      [Mixins.Named, 'surname'],
      [Mixins.Named, 'nameSuffix'],
      [Mixins.Organism, '_speciesPath'],
      [Mixins.Visible, 'shortDescription'],
      [AVATAR_SLICE, 'lastSeen'],
    ]);
    if (!view) return null;
    const [honorific, name, surname, nameSuffix, speciesPath, shortDescription, lastSeen] =
      view.fields.map((v) => (typeof v === 'string' || typeof v === 'number' ? v : undefined));
    const fullName = fullNameLayout(honorific, name, surname, nameSuffix);
    return {
      playerId,
      fullName,
      speciesPath: typeof speciesPath === 'string' && speciesPath !== '' ? speciesPath : null,
      shortDescription: typeof shortDescription === 'string' ? shortDescription : '',
      lastSeen: typeof lastSeen === 'number' && lastSeen > 0 ? lastSeen : undefined,
      place: view.place,
    };
  }

  /**
   * One owned body, live: the resident one claimed for this login, else
   * materialized from its record (concurrent logins share one clone).
   */
  private async loadAvatarOf(user: User, playerId: string): Promise<Avatar> {
    // Reuse if already in-world (multiplexing).
    const resident = this.findAvatarByPlayerId(playerId);
    if (resident) {
      // A body on its way out comes back: this login has it now (D30).
      resident.claimForLogin();
      return resident;
    }
    // Avatar lives in `obj/` (mudlib gameplay), which the `api/` layer
    // deliberately does not statically depend on — see
    // [architecture.md § Backend → mudlib import discipline] row 4.
    // Lazy-load to honor that discipline.
    const { default: AvatarClass } = await import('../../agent/PrimaryAvatar');
    // Concurrent connections for the same user (multiplexing, or a
    // dev StrictMode double-mount) can reach here before the first
    // clone has registered. Coordinate on a per-playerId in-flight
    // promise so the second connect awaits the first clone instead
    // of starting a duplicate — a duplicate hits StuffApi's "clone
    // already in flight" guard and tears down both connections.
    let pending = this.inFlightClones.get(playerId);
    if (!pending) {
      pending = this.materializeAvatar(
        AvatarClass as unknown as AvatarClassRef,
        user,
        playerId
      ).finally(() => this.inFlightClones.delete(playerId));
      this.inFlightClones.set(playerId, pending);
    }
    return pending;
  }

  /**
   * Materialize one avatar for a returning login. The character's
   * durable state is its persistence-spine snapshot; the identity path
   * (`/platform/agent/Avatar/<playerId>`) is MINTED on the identity
   * axis (D17 — no per-player `domain` row, ever): clone the SHARED
   * seed row with the identity via `asIdentityPath`;
   * `Avatar.onCreate` materializes the snapshot over the seed
   * defaults (a roster entry with no snapshot logs in on defaults and
   * the first capture creates one).
   */
  private async materializeAvatar(
    AvatarClass: AvatarClassRef,
    user: User,
    playerId: string
  ): Promise<Avatar> {
    const identityPath = AvatarClass.getTemplatePath(playerId);
    return StuffApi.clone<Avatar>(
      AvatarClass.ROW_TEMPLATE_PATH,
      { user, playerId },
      // identity-keyed-by: own-record — as above: the family identity
      // every ledger keys on, re-derivable from the playerId.
      { asIdentityPath: identityPath }
    );
  }

  /** See {@link PlayerApi.clearAll}. */
  @CallSecurity(PlayerApiCallers)
  public clearAll(): void {
    for (const body of bodiesUnder('')) body.setSlotHeld(false);
  }
}
