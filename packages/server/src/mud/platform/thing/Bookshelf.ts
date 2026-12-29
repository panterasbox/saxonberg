/**
 * Bookshelf — a holder that keeps its stock: the house's books, to be read
 * where they stand. Nothing about the books changes; what differs from any
 * shelf is that they stay on it.
 *
 * `PersistableMixin(StagedMixin(FixtureMixin(Holder)))` — its books are its
 * `props:`, laid out once and then KEPT: after a restart each is as its
 * readers left it, open where it lay. `seatIn: <warren>` lets it follow an
 * elastic host, as a `Locker` does; a shelf in a plain room leaves it unset.
 *
 * ⚠ Not a `Locker`: that holds goods FOR named people, who take them back.
 * A shelf's stock is held for whoever reads it, and leaves with nobody.
 */

import Holder from '../../lib/stuff/Holder';
import { PersistableMixin } from '../../lib/persistence/Persistable';
import { FixtureMixin } from '../../lib/stuff/Fixture';
import { StagedMixin } from '../../lib/stuff/Staged';
import type { FieldMeta } from '../../lib/mixin';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { Containable } from '../../lib/spatial/Containable';
import type { VetoResult } from '../../lib/errors';
import { MixinApi } from '../../api/mixin';

const BookshelfBase = PersistableMixin(StagedMixin(FixtureMixin(Holder)));

export default class Bookshelf extends BookshelfBase {
  static fieldMeta: FieldMeta = {};

  /** Built in: it stands where it was put. */
  public override fixedInPlace = true;

  /**
   * ⭐ Its stock stays on it. A thing with a person's own name on it is not
   * stock — somebody set their book down here — and leaves as it came.
   */
  public canRemoveContainable(thing: Stuff & Containable, to?: Stuff | null): VetoResult {
    if (to === null || to === undefined) return { ok: true };
    if (MixinApi.isChattel(thing) && thing.stampedOwner()?.kind === 'player') return { ok: true };
    return { ok: false, reason: 'belongs-on-shelf' };
  }

  /** Seat into the declared `seatIn` once registered; a no-op when unset. */
  async onCreate(): Promise<void> {
    await super.onCreate();
    await this.seatSelf();
  }
}
