/**
 * GroupProvider — the substrate that lets multiple sources of
 * "membership" share one read surface (`GroupApi`).
 *
 * A `GroupRef` is either an absolute PATH — a `group` document kept there
 * (paths D5), read and written by `GroupLogic`, the pen at the path its
 * owner — or a typed string `source:id`, whose first colon-prefix picks a
 * provider:
 *
 *   - `mql` — read-only, query-driven (`mql:species:khazadicus and online`).
 *   - `contacts` — model-B per-Avatar (`contacts:<ownerId>:<label>`).
 *   - `party` — a party's roster.
 *
 * Providers register themselves with `GroupRegistry` at boot. The
 * registry's `membersOf` etc. delegate to the matching provider's
 * `members(id)` after stripping the `source:` prefix.
 *
 * NOT for: arbitrary cross-cutting permission gates. Provider methods
 * speak in `Stuff` and `playerId`; they don't read or write actor
 * state directly — the caller (GroupApi) is the only public-facing
 * surface and Apis pass through `SecurityApi.decorateApiClass`.
 */

import type { Stuff } from '../stuff/Stuff';

/**
 * The coarse role vocabulary every provider projects into. A group kept at
 * a path answers `admin` or `member` — its owner is whoever holds the pen
 * at its path, never a role (paths D5); a party answers `owner` for its
 * captain.
 */
export type GroupRole = 'owner' | 'admin' | 'member';

/**
 * A group's path, or a `source:id` string with the source as the first
 * colon-delimited segment. Examples:
 *   - `'/guild/moderators/members'`
 *   - `'mql:species:khazadicus'`
 *   - `'contacts:<ownerPlayerId>:friend'`
 */
export type GroupRef = string;

/**
 * Listener handle returned by `onChange`. Calling `cancel()` removes
 * the listener.
 */
export interface GroupChangeHandle {
  cancel(): void;
}

export type GroupChangeListener = () => void;

/**
 * Provider contract. Concrete providers in `lib/social/providers/`.
 *
 * `members` is the canonical read; `roleOf` is the canonical role
 * projection. `isMember` and `onChange` are optional fast-path /
 * live-notification seams (defaults derive from `roleOf` and
 * no-op respectively).
 *
 * Role projection is **mandatory**. Every provider projects its
 * native concept into the coarse `'owner' | 'admin' | 'member'`
 * vocabulary as best it can — even when the underlying source has
 * no native role hierarchy (`mql`, `contacts`), the projection is
 * "everyone in the materialized set is `'member'`". Surfacing
 * `null` is the "not in the group at all" signal. Sources with
 * richer hierarchies (a future guild provider with leader / officer
 * / member) fold their native roles into the coarse vocabulary —
 * the contract is intentionally lossy.
 *
 * No provider is writable: a group kept at a path is written by
 * `GroupLogic` alone.
 */
export interface GroupProvider {
  /** First colon-prefix of the GroupRef this provider handles. */
  readonly source: string;
  /** Read members. May resolve asynchronously (e.g., live Avatar lookups). */
  members(id: string): Promise<Stuff[]>;
  /**
   * Project the source's native role for `playerId` in group `id`
   * into the coarse `GroupRole` vocabulary. `null` = not in the group.
   * Sources without a native role concept return `'member'` for any
   * matched entry.
   */
  roleOf(playerId: string, id: string): Promise<GroupRole | null>;
  isMember?(playerId: string, id: string): Promise<boolean>;
  onChange?(id: string, cb: GroupChangeListener): GroupChangeHandle;
}
