/**
 * OfficeHolder — the sparse seat-persistence Document. One row exists
 * **only for a seated office**; the apparatus itself is the authored
 * `office` rows (`<body>/offices/<key>`), read by `OfficeCatalogue`. ⭐ A
 * row is keyed by the office's PATH (paths D10): two bodies' offices may
 * share a key, never a path. A seat a body keeps (a Speaker, the Guild
 * Master) has no row: its election's record holds it.
 *
 * The sparse contract: **absence of a row = the seat is vacant** (the
 * Prime Minister's alone is held by rule until an election certifies a
 * holder). A row appears on `assign` and is deleted on `vacate`.
 *
 * Mirrors `lib/social/Group.ts`'s Document shape, but with a single
 * scalar holder rather than parallel membership arrays. The registry
 * (`OfficeRegistry`) owns upsert/delete; this Document only carries the
 * `{path, holderId}` pair and the by-path convenience finder.
 */

import { Document } from '../persistence/Document';
import { Collections } from '../persistence/Collections';
import type { FieldMeta } from '../mixin';

/**
 * @internal only the office registry reads it — it is the governance
 * substrate's private collaborator, not author surface.
 */
export class OfficeHolder extends Document {
  static collectionName = Collections.OfficeHolders;
  static fieldMeta: FieldMeta = {
    path: { persistent: true },
    holderId: { persistent: true },
  };

  /**
   * The office row's path (`/compact/offices/prime-minister`,
   * `/guild/moderators/offices/clerk`). Unique at the collection level — at
   * most one handoff row per office.
   */
  path: string = '';

  /**
   * The explicit holder's Avatar playerId — a single holder (every v1
   * office is singular), not an array.
   */
  holderId: string = '';

  /**
   * Find the holder row for an office, or null when nobody is seated in
   * it (no row). Mirrors `AccountLink.of`.
   */
  public static async findByPath(
    path: string,
  ): Promise<OfficeHolder | null> {
    const results = await this.find<OfficeHolder>({ path });
    return results.length > 0 && results[0] ? results[0] : null;
  }
}
