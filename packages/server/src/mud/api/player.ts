/**
 * PlayerApi - Static utility class for Player/Avatar operations
 *
 * Responsibilities:
 * - Track avatars by playerId for quick lookup
 * - Player-specific queries and statistics
 * - Identity predicates (`isAvatarStuff`) for the codebase's
 *   "is this stuff an Avatar?" question
 *
 * This is separate from StuffApi because it's domain-specific functionality.
 *
 * Thin, security-gated forwarding shell: the registry + clone-coordination
 * logic lives in the hot-reloadable {@link PlayerLogic} singleton at
 * `/platform/idea/api/player`, reached synchronously via `StuffApi.singletonSync`.
 * `dest /platform/idea/api/player` reloads it.
 */

import type Avatar from '../lib/character/Avatar';
import type { EstateState } from '../lib/character/Estate';
import type { User } from '../lib/identity/User';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import type { Stuff } from '../lib/stuff/Stuff';
import { PlayerLogic } from '../platform/idea/api/PlayerLogic';
import type { AccountsClosed, EstateTouch, StoredRosterBody } from '../platform/idea/api/PlayerLogic';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';

const LOGIC_PATH = '/platform/idea/api/player';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/PlayerLogic', import.meta.url)
);

/** Resolve the HMR-able PlayerLogic singleton (sync). */
function logic(): PlayerLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'PlayerLogic'
      ) as typeof PlayerLogic | null) ?? PlayerLogic)()
  );
}

/**
 * Static API for Player/Avatar management.
 */
export type { EstateState } from '../lib/character/Estate';
export { ESTATE_STATES } from '../lib/character/Estate';
export type { AccountsClosed, EstateTouch, StoredRosterBody } from '../platform/idea/api/PlayerLogic';

export class PlayerApi {
  /**
   * Type-guard: is this Stuff an Avatar?
   *
   * Identity is read off the template path prefix
   * (`Avatar.TEMPLATE_PATH_PREFIX === '/platform/agent/Avatar/'`) rather than
   * `instanceof Avatar`: a Stuff's template path is its durable
   * identity, in contrast to its backing class (which can change
   * across HMR cycles). The guard narrows to `Avatar` for callers
   * that go on to use the Avatar-specific surface
   * (`getPlayerId()`, `getUser()`, etc.).
   *
   * Note: callers who genuinely want TS compile-time typechecking
   * (e.g., "this method requires an Avatar receiver") may still
   * reach for `instanceof Avatar` — the two have distinct purposes
   * per the inline-comment guidance in the MR review.
   */
  public static isAvatarStuff(stuff: Stuff): stuff is Avatar {
    return logic().isAvatarStuff(stuff);
  }

  /**
   * Register an avatar by playerId.
   * Called automatically when Avatar is registered with StuffApi.
   *
   * @param avatar - The Avatar object to register
   */
  public static registerAvatar(avatar: Avatar): void {
    return logic().registerAvatar(avatar);
  }

  /**
   * Unregister an avatar by playerId.
   * Called automatically when Avatar is destroyed.
   *
   * @param avatar - The Avatar object to unregister
   */
  public static unregisterAvatar(avatar: Avatar): void {
    return logic().unregisterAvatar(avatar);
  }

  /**
   * Find an avatar by its player ID.
   *
   * @param playerId - The MongoDB _id of the player
   * @returns The avatar, or undefined if not found
   */
  public static findAvatarByPlayerId(playerId: string): Avatar | undefined {
    return logic().findAvatarByPlayerId(playerId);
  }

  /**
   * Every registered avatar.
   *
   * ⚠ **This is the BROADCAST roster** — the set every logged-in person
   * is in — and its size is bounded by concurrency, not by how much
   * world exists. Consuming all of it is legitimate when the operation
   * genuinely is *"tell everyone"* (a channel, a ticker, a presence
   * relay). It is NOT the way to find one person: narrowing it at the
   * call site with `.find` is a scan wearing a nice name, and the three
   * keyed reads below are what those callers want.
   */
  public static getAllAvatars(): Avatar[] {
    return logic().getAllAvatars();
  }

  /** One registered avatar by name or presentation, case-insensitive. */
  public static findAvatarByName(name: string): Avatar | undefined {
    return logic().findAvatarByName(name);
  }

  /** The registered avatar belonging to a user account, if one is live. */
  public static findAvatarByUserId(userId: string): Avatar | undefined {
    return logic().findAvatarByUserId(userId);
  }

  /**
   * ⭐ An account's live bodies — every one of its characters in the world
   * now (moderation's notices and the court's are told to each). Empty
   * when none of them is.
   */
  public static avatarsOfUser(userId: string): Avatar[] {
    return logic().avatarsOfUser(userId);
  }

  /**
   * ⭐ Who is online — the `who` roster's source: every player's body with a
   * live connection (a linkdead one is not; a body parked while its player
   * is in a circle is), in the order their bodies came into the world. A
   * tracked answer, never a walk of the players (`PlayerLogic.ONLINE`).
   */
  public static connectedAvatars(): Avatar[] {
    return logic().connectedAvatars();
  }

  /** Who is online in the place `placeId` — one bucket of the tracked answer. */
  @CallSecurity(SecurityPolicies.Public)
  public static onlineIn(placeId: string): Avatar[] {
    return logic().onlineIn(placeId);
  }

  /** How many are online. */
  @CallSecurity(SecurityPolicies.Public)
  public static connectedCount(): number {
    return logic().connectedCount();
  }

  /**
   * The online body of the person at `identityPath`, or null — for a line
   * told at once only to somebody there to read it. Who is online is public.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static connectedAvatarAt(identityPath: string): Avatar | null {
    return logic().connectedAvatarAt(identityPath);
  }

  /** Does somebody online go by `name` (case aside)? */
  @CallSecurity(SecurityPolicies.Public)
  public static isNameOnline(name: string): boolean {
    return logic().isNameOnline(name);
  }

  /**
   * ⭐ The **active member count** — the perpetual rule's denominator
   * (economic bootstrap D9/D16): every member who is connected now or whose
   * estate is `active` (last snapshot written within
   * `estate.dormantAfterDays`).
   */
  public static activeMemberCount(): Promise<number> {
    return logic().activeMemberCount();
  }

  /**
   * Real days `identityPath`'s member has been absent — 0 while connected,
   * 0 for a never-played character, and 0 for anything that is not a player
   * Avatar (an NPC is never absent, D23). The short clock every vacancy /
   * closure read compares against.
   */
  /** Is `identityPath` a player Avatar's — the one kind an estate read applies to (D23)? */
  public static isAvatarIdentityPath(identityPath: string | null | undefined): boolean {
    return logic().isAvatarIdentityPath(identityPath);
  }

  /**
   * ⭐ The name a character goes by IN FULL — given name and surname
   * (`Named.getNameInFull()`), from the body while it is here, else off its
   * last record; `null` for no record. What a byline, a member list or a
   * roster names a person by (forums W12: *"it should give full names"*).
   * Anyone's to ask: a person's name in full is what every byline shows.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static nameInFullOf(playerId: string): Promise<string | null> {
    return logic().nameInFullOf(playerId);
  }

  /**
   * The name a character goes by when they are not here, off their last record;
   * `null` for no record, or a record with no name. A signed-out body is gone
   * from the world (controllers-are-io D30), so a roster or a byline naming them
   * reads this, never their player id.
   */
  public static storedNameOf(playerId: string): Promise<string | null> {
    return logic().storedNameOf(playerId);
  }

  /**
   * ⭐ The account a linked login names — a Twitch login or a Google email,
   * either is enough (an account links its logins) — or null. The one
   * login → account read: the Prime Minister's seat by rule (the deploy
   * credential) and an `account` appointing authority (archive D52, D53).
   * Gated to those two: which account a handle belongs to is private.
   */
  @CallSecurity(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromModule('/platform/idea/registry/OfficeRegistry'),
      SecurityPolicies.FromModule('/platform/idea/api/EmploymentLogic#EmploymentLogic'),
    ),
  )
  public static accountOfLogin(login: { twitch?: string | null; google?: string | null }): Promise<User | null> {
    return logic().accountOfLogin(login);
  }

  public static absentForDays(identityPath: string): Promise<number> {
    return logic().absentForDays(identityPath);
  }

  /**
   * ⭐ The estate state (economic bootstrap D16): `active` (connected, or
   * seen inside `estate.dormantAfterDays`), `dormant` (absent past it — the
   * account frozen, seats vacant, shops closed, the house asleep),
   * `escheated` (absent past `estate.escheatAfterDays` — the estate passes
   * on the next touch). Derived from the snapshot's `writtenAt`; a
   * connected avatar is active whatever its row says.
   */
  public static estateStateOf(identityPath: string): Promise<EstateState> {
    return logic().estateStateOf(identityPath);
  }

  /**
   * ⭐ The ESTATE TOUCH (economic bootstrap D16/D17) — run at login
   * (`returning: true`: the reclaim of unclaimed property, or the vacancy
   * of seats held past the short clock), at every credit landing on a
   * member's primary account and at the roster pass (the escheat, when the
   * long clock has run and the estate has not yet passed). Fire-and-forget
   * safe: it never throws for a member it cannot read.
   */
  public static touchEstate(
    identityPath: string,
    opts: { returning?: boolean } = {},
  ): Promise<EstateTouch> {
    return logic().touchEstate(identityPath, opts);
  }

  /**
   * ⭐ ESCHEAT `identityPath`'s estate now (D17) — debts first, then situs
   * up the title tree; the balance held unclaimed, or passed to a named,
   * active beneficiary. Idempotent. Returns the balance that passed.
   */
  public static escheat(identityPath: string): Promise<number> {
    return logic().escheat(identityPath);
  }

  /**
   * ⭐ Close accounts (front-page D15): every character's body and what it
   * carries, its Compact and group seats, its business appointments, its
   * titles (up the tree) and its balances (retired to the reserve — a new
   * ledger line; no line is ever edited or deleted), then its per-player
   * rows, the account and its links. A connected one is disconnected
   * first. `memo` is the retirement's memo: the fact of closing, never why.
   * Two callers: the front door's under-13 answer (the network boundary,
   * on the session's own account) and the wire purge.
   */
  @CallSecurity(
    SecurityPolicies.AnyOf(
      SecurityPolicies.NetworkBoundary,
      SecurityPolicies.FromModule('/platform/idea/api/TestHarnessLogic#TestHarnessLogic'),
    ),
  )
  public static closeAccounts(userIds: readonly string[], memo: string): Promise<AccountsClosed> {
    return logic().closeAccounts(userIds, memo);
  }

  /**
   * Get count of active avatars.
   */
  public static getAvatarCount(): number {
    return logic().getAvatarCount();
  }

  /**
   * Load every Avatar this user owns into the runtime, returning the
   * full set. Reuses any Avatars already registered (multiplexing — a
   * second connection for the same user finds the existing Avatars,
   * doesn't re-clone). Otherwise clones from the user's avatar
   * templates and registers, then runs `onCreate`.
   *
   * Threads the user reference and playerId into the clone context so
   * each Avatar's `onCreate` sees its owning user synchronously.
   */
  public static async loadAvatarsForUser(user: User): Promise<Avatar[]> {
    return logic().loadAvatarsForUser(user);
  }

  /**
   * Load ONE of this user's bodies into the runtime — the resident one
   * (claimed for this login) or a fresh materialize from its record. `null`
   * when the user does not own `playerId`. The character-select pick and a
   * re-embody stand up only the body they need (#303).
   */
  public static async loadAvatarForUser(user: User, playerId: string): Promise<Avatar | null> {
    return logic().loadAvatarForUser(user, playerId);
  }

  /**
   * ⭐ A body as its last record tells it, with NOTHING stood up (#303): the
   * character-select roster's read for a character who is not resident.
   * `null` when the character has no record (never captured). Gated to the
   * sign-in screen, its one caller: a record is nobody else's to read.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/Login'))
  public static storedRosterBodyOf(playerId: string): Promise<StoredRosterBody | null> {
    return logic().storedRosterBodyOf(playerId);
  }

  /**
   * Clear all avatars (for testing).
   * WARNING: This will not properly clean up objects.
   * Only use for testing or shutdown.
   */
  public static clearAll(): void {
    return logic().clearAll();
  }
}

SecurityApi.decorateApiClass(PlayerApi);
