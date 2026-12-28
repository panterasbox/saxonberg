/**
 * Locker — ⭐ a kept container that holds goods for named people
 * (persistence-model N3): a rented locker, a coat check, a landlord's
 * storeroom. Custody, never title: a good checked in stays its owner's,
 * and its owner takes it back with `rack reclaim`.
 *
 * `PersistableMixin(HeldGoodsMixin(FixtureMixin(Holder)))` — the custody
 * base (`HeldGoodsMixin`) on a fixed holder, KEPT: what is in a locker is
 * as its holders left it after a restart, wherever the locker stands. A
 * locker in a plain room is keyed by its part name (D2), so the room can
 * restage while the locker's inside keeps. The house's check rack is a
 * locker that takes only weapons (`CheckRack`).
 *
 * `FixtureMixin` lets a locker declare `seatIn: <warren>` and follow an
 * elastic host; a locker in a fixed room leaves it unset.
 */

import Holder from '../../lib/stuff/Holder';
import { PersistableMixin } from '../../lib/persistence/Persistable';
import { FixtureMixin } from '../../lib/stuff/Fixture';
import { HeldGoodsMixin } from '../../lib/retail/HeldGoods';
import type { CommandContributions } from '../../api/command';
import type { FieldMeta } from '../../lib/mixin';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { Containable } from '../../lib/spatial/Containable';
import type { VetoResult } from '../../lib/errors';
import { MixinApi } from '../../api/mixin';

const LockerBase = PersistableMixin(HeldGoodsMixin(FixtureMixin(Holder)));

export default class Locker extends LockerBase {
  static fieldMeta: FieldMeta = {};

  /**
   * ⭐ Built in (sanitation W8): a locker holds goods for people, so nobody
   * walks off with the whole of it — every locker row said so, and the class
   * says it now (a rack, a storeroom, the lost-and-found box).
   */
  public override fixedInPlace = true;

  /**
   * ⭐⭐ **A good held FOR somebody leaves only with them** (sanitation W8
   * D94, narrowed by W9): the lost-and-found box, a coat or weapons check, a
   * landlord's storeroom. A plain `get <it> from <box>` by anyone but the one
   * it is held for (this locker's own book) or the one whose name is on it is
   * refused — the `not-yours` row, *That isn't yours.* The locker's own
   * hand-backs (`rack reclaim`) close the holding before the good moves, so
   * they never meet this; a good it holds for nobody is not asked, and a move
   * with no person at the far end is not a taking.
   *
   * ⚠ A LOCKER's, not `HeldGoodsMixin`'s: a consignment shelf composes the
   * same custody base under a sale, and taking a consigned good off a shelf
   * stays possible and recorded as theft (soft limits — code never
   * legislates culture). Holding something FOR somebody is what a locker is.
   */
  public canRemoveContainable(thing: Stuff & Containable, to?: Stuff | null): VetoResult {
    if (!MixinApi.isChattel(thing)) return { ok: true };
    const held = this.holdingFor(thing.getChattelId());
    if (held === null) return { ok: true };
    const taker = this.takerOf(to ?? null);
    if (taker === null) return { ok: true };
    // A piece still being made leaves with nobody, its owner included.
    const unfinished = this.releases(thing);
    if (unfinished !== null) return { ok: false, reason: unfinished.reason };
    const who = taker.getIdentityPath();
    if (who && who === held.consignorKey) return { ok: true };
    const owner = thing.stampedOwner();
    if (who && (owner?.kind === 'player' || owner?.kind === 'organization') && owner.templatePath === who) {
      return { ok: true };
    }
    return { ok: false, reason: 'not-yours' };
  }

  /** ⭐ Gone from here, it is held here no longer: the book follows the good. */
  public onContainableRemoved(thing: Stuff & Containable, to?: Stuff | null): void {
    const base = LockerBase.prototype as unknown as {
      onContainableRemoved?: (t: Stuff & Containable, to?: Stuff | null) => void;
    };
    base.onContainableRemoved?.call(this, thing, to);
    if (MixinApi.isChattel(thing) && thing.getChattelId()) this.removeHolding(thing.getChattelId());
  }

  /** The person at the far end of a move — `to` itself, or what holds it. */
  private takerOf(to: Stuff | null): Stuff | null {
    let cursor: Stuff | null = to;
    const seen = new Set<string>();
    while (cursor !== null && !seen.has(cursor.stuffId)) {
      if (cursor.isAgent()) return cursor;
      seen.add(cursor.stuffId);
      cursor = MixinApi.isContainable(cursor) ? (cursor.getContainer() as Stuff | null) : null;
    }
    return null;
  }

  /** Seat into the declared `seatIn` once registered; a no-op when unset. */
  async onCreate(): Promise<void> {
    await super.onCreate();
    await this.seatSelf();
  }

  static commandContributions: CommandContributions = {
    self: [],
    peers: ['platform/cmd/retail/rack.yaml'],
    environment: ['platform/cmd/retail/rack.yaml'],
  };
}
