/**
 * Stall — ⭐ **a one-person enclosure with a latch** (sanitation N8, D12;
 * requirements pattern 3): the kernel `Booth` — one at a time, shut — and a
 * bolt you throw from inside. A dropped occupant stays put (sanitation D140):
 * an occupied stall is the premises' to deal with.
 *
 * The latch is the shipped lock (`LockableMixin`), so `lock stall` and
 * `unlock stall` are the shipped verbs. What makes it a LATCH, not a lock:
 *   - **it is thrown from inside** — `opensFor` is true only for whoever is
 *     in the stall, so nobody outside has a key that fits it;
 *   - **it holds only while somebody is in** — `isLocked` reads the bolt
 *     and the occupant together, so an empty stall is never locked (after a
 *     restart, or after the gate took a body out);
 *   - **stepping out draws it** — the last body out unlatches it, and reads
 *     the row's `unlatchedWords` (*You unlock the stall and step out.*).
 *
 * The TPA booth is the same enclosure with no latch (surface decision 16).
 * Placed by its room's `props:`; it is born with its toilet by its own
 * `props:` (`PropsMixin` — a vessel composes no props
 * half of its own, so the stall states it).
 */

import Booth from "@saxonberg/server/mud/platform/thing/Booth";
import { LockableMixin } from "@saxonberg/server/mud/lib/boundary/Lockable";
import { PropsMixin } from "@saxonberg/server/mud/lib/stuff/Props";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import type { Containable } from "@saxonberg/server/mud/lib/spatial/Containable";
import type { Container } from "@saxonberg/server/mud/lib/spatial/Container";
import type { MixinConstructor, FieldMeta } from "@saxonberg/server/mud/lib/mixin";
import type { Lockable } from "@saxonberg/server/mud/lib/boundary/Lockable";
import { MessageApi } from "@saxonberg/server/mud/api/message";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import { Mml } from "@saxonberg/server/mud/api/mml";

/** The cast restores the instance type the mixin factory loses (the `Coach` precedent). */
const StallBase = PropsMixin(
  LockableMixin(Booth as unknown as MixinConstructor<Stuff>) as unknown as MixinConstructor<Stuff & Container>,
) as unknown as new (
  ...args: unknown[]
) => Booth & Lockable;

export default class Stall extends StallBase {
  /** *That stall is occupied.* — every stall's. */
  public override occupiedReason: string | null = "/generic-objects/reasons/occupied-stall";

  /** What the occupant reads stepping out of a latched stall — the row's. */
  public unlatchedWords: string | null = null;

  static fieldMeta: FieldMeta = {
    unlatchedWords: { persistent: true, authorable: true },
  };

  public setUnlatchedWords(v: string | null): void {
    this.unlatchedWords = this.rowWords(v, "unlatchedWords");
  }

  /**
   * ⭐ Shut, a stall is still the room's for light and air: its partitions
   * stop short of the ceiling (the row says so). Its sound stays in — nobody
   * outside hears more than the door and the flush (sanitation W10).
   */
  public override passesShut(channel: "light" | "sound" | "smell"): boolean {
    return channel === "light" || channel === "smell";
  }

  /** ⭐ The latch holds only while somebody is in the stall. */
  public override isLocked(): boolean {
    return super.isLocked() && this.occupants().length > 0;
  }

  /** ⭐ The latch is thrown from inside: only whoever is in the stall reaches it. */
  public override opensFor(mover: Stuff): boolean {
    return MixinApi.isContainable(mover) && mover.getContainer() === (this as unknown as Stuff);
  }

  /**
   * ⭐ The last body out draws the latch, and reads the row's line — by the
   * way out or by the gate alike, so a stall is never left bolted empty.
   */
  public override onContainableRemoved(thing: Stuff & Containable, to?: Stuff | null): void {
    super.onContainableRemoved(thing, to);
    if (!thing.isAgent() || !super.isLocked() || this.occupants().length > 0) return;
    this.setLocked(false);
    if (this.unlatchedWords === null || !MixinApi.isSensor(thing)) return;
    MessageApi.scene(thing).topic("act.move").toSelf(Mml.text(this.unlatchedWords)).send();
  }
}
