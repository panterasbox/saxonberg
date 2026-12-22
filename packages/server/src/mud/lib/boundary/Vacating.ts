/**
 * VacatingMixin — ⭐ *a place that sees its occupant out* (sanitation N7,
 * D12): a one-person enclosure or a drop-in room that must never hold a
 * body nobody is in.
 *
 * A dropped connection leaves its body where it stands (`Avatar.onLinkdead`).
 * In a street that is right; in a stall it holds the stall, locked, for as
 * long as the drop lasts. So the body asks the place it stands in to
 * {@link Vacating.showOut} it, and the place decides how: a booth walks it out
 * by its own way `out` (the TPA booth's show-out, moved), a drop-in room by
 * its door. Nothing is moved by fiat: a body leaves by a way, and only a
 * way that refuses it (asleep, seated) falls back to the gate.
 *
 * ⭐ **A kernel protocol** (the `WasteSink` reason): the implementers (the
 * kernel's `Booth`, generic-objects' drop-in room) and the asker (the
 * avatar) share no pack ancestor. The default THROWS: a host that composes
 * it and does not say how it vacates would silently keep the body.
 *
 * ⚠ The verb is `showOut`, not `vacate`: a vessel already answers
 * `vacate(slot, occupant)` (`Slotted`, a seat's), and one object cannot
 * carry both (sanitation D57).
 *
 * IS: how an enclosure gives up an occupant. IS NOT: who may enter (that is
 * the place's `canEnter`), or a show-out's timing (the TPA booth's clocks).
 *
 * See [docs/subsystems/fasttravel.md] (the booth) and the sanitation plan.
 */

import type { MixinConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';

/** The public surface of a place that sees its occupant out. */
export interface Vacating {
  /**
   * ⭐ See `occupant` out, by its own feet where a way lets it. A no-op
   * when `occupant` is not inside.
   */
  showOut(occupant: Stuff): Promise<void>;
}

export function VacatingMixin<TBase extends MixinConstructor<Stuff>>(Base: TBase) {
  return class VacatingMixin extends Base implements Vacating {
    static _mixinName: string = 'VacatingMixin';

    /**
     * @hook Every vacating place says how it sees an occupant out. The
     * default throws: a place that kept the body would read as working.
     */
    public async showOut(_occupant: Stuff): Promise<void> {
      throw new Error(
        `Vacating '${(this as unknown as Stuff).getTemplatePath() ?? '?'}' does not say how it sees an occupant out`,
      );
    }
  };
}
