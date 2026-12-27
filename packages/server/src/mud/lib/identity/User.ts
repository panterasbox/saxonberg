/**
 * User - Persistent user account
 *
 * Auth-layer record. Owns one or more character slots via `playerIds`.
 * Lives in MongoDB `users` collection. The outside accounts behind it are
 * `AccountLink` rows that name it — the account holds none of them.
 *
 * User is a Document — plain persisted state, NOT a Stuff. It is not
 * registered with `StuffApi`, not proxy-wrapped, and has no lifecycle.
 * Construct with a plain `new User()`; persist with `save()`; load with
 * `User.findById` / `User.find`.
 */

import { Document } from '../persistence/Document';
import type { User as IUser } from '@saxonberg/types';
import type { FieldMeta } from '../mixin';
import { Collections } from '../persistence/Collections';
import { AVATAR_IDENTITY_PREFIX } from '../character/Estate';
import { TemplatePathPrefixes } from '../paths';
import type { AccountSubjects } from '../standing/AccountScoped';

/**
 * @internal only the backend auth layer reads it — this is login
 * machinery, never author surface.
 */
export class User extends Document implements IUser {
  static collectionName = Collections.Users;

  /**
   * Session-principal id prefix that marks an *anonymous* (guest) login
   * — a session with no persisted account behind it. The `/auth/guest`
   * route mints `anon:<nanoid>` principals; the connect path recognizes
   * the prefix and constructs an ephemeral, never-saved `User` instead
   * of a Mongo lookup. This is the **authentication axis** (authed vs
   * anonymous) — distinct from a character being a guest (`Avatar.isGuest`).
   */
  static readonly ANONYMOUS_PREFIX = 'anon:';

  /**
   * Persistent fields copied to/from the MongoDB document.
   */
  static fieldMeta: FieldMeta = {
    playerIds: { persistent: true },
    compactPlayerId: { persistent: true },
    over13: { persistent: true },
  };

  /**
   * Runtime-only marker: this is an anonymous (guest) session with no
   * persisted account. Never saved (not in `persistentFields`). Set on
   * the ephemeral `User` the connect path builds for an `anon:`
   * principal; `Login.enter` reads it to mint a throwaway guest avatar
   * instead of loading a roster.
   */
  anonymous: boolean = false;

  /**
   * ⭐ The guest identity of this anonymous session, derived from its
   * principal: `anon:<id>` → `/platform/agent/Avatar/guest-<id>`. The
   * principal is what the moderation record (`account:anon:<id>`) and the
   * sign-in address row name, so a guest's identity is re-derivable from
   * inputs that outlive the body, never a random key recorded nowhere —
   * and one session is one guest. The `guest-` leaf keeps it in the Avatar
   * family's namespace and tells it from a player's (a guest has no home).
   * Throws for a session that is not anonymous: only a guest's login
   * mints one (`Login.enterAsGuest`).
   */
  guestIdentityPath(): string {
    const principal = String(this._id ?? '');
    const id = principal.startsWith(User.ANONYMOUS_PREFIX)
      ? principal.slice(User.ANONYMOUS_PREFIX.length)
      : '';
    if (!this.anonymous || id === '') {
      throw new Error('User.guestIdentityPath: only an anonymous session has a guest identity');
    }
    return `${TemplatePathPrefixes.guestAvatar}${id}`;
  }

  /**
   * IDs of this user's character slots. Each corresponds to an Avatar
   * template at `/platform/agent/Avatar/<playerId>` in the `content` collection.
   *
   * This list is the authoritative "what does this user own" source.
   * Appended on character creation; removed on character deletion.
   */
  playerIds: string[] = [];

  /**
   * The character this account takes part in the Compact through, as the
   * player chose it with `player compact` (or `play <id> --compact`) — or
   * unset, which means the first character. Read it through
   * {@link compactCharacterId}, never directly: a stored id that is no longer one of `playerIds` is not an
   * answer (front-page-sources D1).
   */
  compactPlayerId?: string;

  /**
   * ⭐ The age mark (front-page D13): the person said they are 13 or
   * older. The ONLY thing kept about the age question — never the year or
   * the month, never an under-13 answer (that closes the account and
   * keeps nothing). Set before the account's first save on every door that
   * mints one; an account made before the question existed has none, and
   * is asked once before character select (D14).
   */
  over13: boolean = false;

  /** Has this account said it is 13 or older (front-page D13)? */
  public isOver13(): boolean {
    return this.over13 === true;
  }

  /** Mark the account 13 or older (front-page D13). Does not save. */
  public markOver13(): void {
    this.over13 = true;
  }

  /**
   * ⭐ The subject keys the account's standing roll-up reads: the account,
   * every character on it (durable identity paths, so a character that is
   * not loaded still counts) and its Compact character. `undefined` for an
   * account with no character. The roster asks it with no body stood up
   * (#303); `Avatar.getAccountSubjects` delegates here.
   */
  public accountSubjects(): AccountSubjects | undefined {
    const ids = this.playerIds ?? [];
    if (!ids.length) return undefined;
    const compact = this.compactCharacterId();
    return {
      subject: `account:${String(this._id ?? '')}`,
      members: ids.map((id) => `${AVATAR_IDENTITY_PREFIX}${id}`),
      ...(compact
        ? { compact: { subject: `${AVATAR_IDENTITY_PREFIX}${compact}`, playerId: compact } }
        : {}),
    };
  }

  /**
   * ⭐ The account's **Compact character** — the one character it takes
   * part in the Compact through: it shows the account's labor and capital
   * standing, casts the account's vote, and alone may hold a Compact
   * office. The chosen one while it is still on the account, else the
   * first character, else none. Derived on every read and never written
   * by one, so an account that never chose has its first character, and a
   * designation that went stale can never strand an account.
   */
  public compactCharacterId(): string | null {
    const chosen = this.compactPlayerId ?? '';
    if (chosen.length > 0 && this.playerIds.includes(chosen)) return chosen;
    return this.playerIds[0] ?? null;
  }

  /**
   * Make `playerId` the account's Compact character. Throws on an id the
   * account does not own — the act's own checks run first
   * (`CompactApi.designateCompactCharacter`), so reaching this with a
   * stranger's id is a programming error. Does not save.
   */
  public setCompactCharacter(playerId: string): void {
    if (!this.playerIds.includes(playerId)) {
      throw new Error(
        `User.setCompactCharacter: ${playerId} is not one of this account's characters`,
      );
    }
    this.compactPlayerId = playerId;
  }
}
