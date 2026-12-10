/**
 * OfficeHolder — the sparse seat-persistence Document. One row exists
 * **only for a seated office**; the apparatus itself is the authored
 * `office` rows (`/compact/offices/<key>`), read by `OfficeCatalogue`.
 *
 * The sparse contract: **absence of a row = the seat is vacant** (the
 * Prime Minister's alone is held by rule until an election certifies a
 * holder). A row appears on `assign` and is deleted on `vacate`.
 *
 * Mirrors `lib/social/Group.ts`'s Document shape, but with a single
 * scalar holder rather than parallel membership arrays. The registry
 * (`OfficeRegistry`) owns upsert/delete; this Document only carries the
 * `{officeKey, holderId}` pair and the by-key convenience finder.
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
    officeKey: { persistent: true },
    holderId: { persistent: true },
  };

  /**
   * The join key to an `office` row's leaf (e.g. `'prime-minister'`).
   * Unique at the collection level — at most one handoff row per office.
   */
  officeKey: string = '';

  /**
   * The explicit holder's Avatar playerId — a single holder (every v1
   * office is singular), not an array.
   */
  holderId: string = '';

  /**
   * Find the holder row for an office, or null when nobody is seated in
   * it (no row). Mirrors `GoogleProfile.findByGoogleId`.
   */
  public static async findByOfficeKey(
    officeKey: string,
  ): Promise<OfficeHolder | null> {
    const results = await this.find<OfficeHolder>({ officeKey });
    return results.length > 0 && results[0] ? results[0] : null;
  }
}
