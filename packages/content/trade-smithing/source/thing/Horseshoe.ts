/**
 * Horseshoe — ⭐ an iron sole nailed to a hoof.
 *
 * It takes the ground in the hoof's place (`Footing` reads it as the sole), and
 * hard ground works it off its nails: loose after half of
 * `footing.shoeSeatM`, thrown at the end of it, when it lies on the floor and
 * the hoof it left is bruised. Nailed on again it sits fast again.
 *
 * It claims no slot by name, because which slots a body has is its own: it goes
 * on whatever hoof is its kind (`goesOn`). So nobody `wear`s one; it is nailed
 * on, by a farrier (`order shoeing`) or by hand (`fit horseshoe to mare`).
 *
 * Studs are the row's `tread`; a shoe in two halves is a row that goes on a
 * `cloven-hoof`.
 */

import Good from '@saxonberg/server/mud/lib/stuff/Good';
import { DurableMixin } from '@saxonberg/server/mud/lib/material/Durable';
import { AssembledMixin } from '@saxonberg/server/mud/lib/craft/Assembled';
import { CraftedMixin } from '@saxonberg/server/mud/lib/craft/Crafted';
import { WearableMixin, type FitReading } from '@saxonberg/server/mud/lib/slot/Wearable';
import type { Slotted } from '@saxonberg/server/mud/lib/slot/Slotted';
import type { FieldMeta } from '@saxonberg/server/mud/lib/mixin';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import { AppSettingKeys } from '@saxonberg/server/mud/lib/config/AppSettings';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { AppApi } from '@saxonberg/server/mud/api/app';
import { Seeded } from '@saxonberg/server/mud/lib/Seeded';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';

/** How far a shoe hanging by its last nail shifts, a share of the hoof. */
const LOOSE_AT_LAST = 0.1;

function seatLifeM(): number {
  try {
    const n = Number.parseFloat(AppApi.setting(AppSettingKeys.footingShoeSeatM));
    return n > 0 ? n : 40000;
  } catch {
    // @quiet a world with no AppSettings singleton (a bare test) reads the seed.
    return 40000;
  }
}

// One piece: it wears, and a smith mends it as he would any iron.
const HorseshoeBase = WearableMixin(AssembledMixin(DurableMixin(CraftedMixin(Good))));

export default class Horseshoe extends HorseshoeBase {
  static fieldMeta: FieldMeta = {
    goesOn: { persistent: true, authorable: true },
    seat: { persistent: true, runtimeState: true },
  };

  /** The kind of hoof it is made for: the slot a hoof's body module names. */
  public goesOn = 'hoof';

  /** How fast it sits: `1` new-nailed, `0` off. */
  public seat = 1;

  public getSeat(): number {
    return this.seat;
  }
  public setSeat(value: number): void {
    if (!(value >= 0 && value <= 1)) throw new RangeError(`Horseshoe.setSeat: 0 to 1, got ${value}`);
    this.seat = value;
  }

  /** @hook A hoof of its own kind, on any body. */
  public override fitsSlot(_host: Stuff & Slotted, slot: string): boolean {
    return slot.split(':')[0] === this.goesOn;
  }

  /** Shod hot, it fits the hoof it is nailed to; what gives is the nails. */
  public override fitOn(wearer: Stuff): FitReading {
    const looseness = (1 - this.seat) * LOOSE_AT_LAST;
    return { ...super.fitOn(wearer), measurable: true, refused: false, wrongBody: false, tightness: 0, looseness, distance: looseness };
  }

  public override treadOn(wearer: Stuff, foot: string, roughM: number): void {
    super.treadOn(wearer, foot, roughM);
    if (!(roughM > 0)) return;
    // No two hooves take their nails alike: four shoes never go together.
    const holds = 0.75 + 0.5 * Seeded.unit(Seeded.ofString(wearer.getIdentityPath() ?? wearer.stuffId), Seeded.ofString(foot));
    this.seat = Math.max(0, this.seat - roughM / (seatLifeM() * holds));
    if (this.seat === 0) this.throwFrom(wearer, foot);
  }

  /** ⭐ It comes off underfoot: it lies on the floor, and the hoof it was on bruises. */
  private throwFrom(wearer: Stuff, foot: string): void {
    const place = MixinApi.isContainable(wearer) ? wearer.getContainer() : null;
    const slots = [...this.occupiedSlots().values()].flat();
    if (MixinApi.isSlotted(wearer)) wearer.vacateAll(this, slots);
    if (place !== null) ContainmentApi.move(this, place);
    if (!MixinApi.isFooting(wearer)) return;
    for (const slot of slots) wearer.shoeOff(slot, true);
    wearer.goLame(foot, 'You throw a shoe, and the hoof bruises.', 'throws a shoe');
  }

  /**
   * @hook Off the hoof there is nothing to be loose from, and a hand took it off unless it is thrown.
   * One let go of by a hand came off no hoof.
   */
  public onSlotReleased(host: Stuff & Slotted, slot: string): void {
    if (!this.fitsSlot(host, slot)) return;
    this.seat = 1;
    if (MixinApi.isFooting(host)) host.shoeOff(slot, false);
  }
}
