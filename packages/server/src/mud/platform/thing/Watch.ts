/**
 * Watch — a brass hunter-cased pocket watch that keeps game-time and
 * *drifts*, because nobody ever sets it right.
 *
 * A thin composition: `Sealable` (the hunter lid — shut → the dial is
 * hidden → `currentReading()` is null) and `MechanicalMovement` (the
 * windable, drifting clockwork — mainspring `Reserve`, set-point, and a
 * rate off its own beat, grade, warmth and wear, which is why it is also
 * `Crafted`, `Durable` and `Thermal`) over a `Good`.
 *
 * All the clockwork lives on `MechanicalMovementMixin`, the dial's line
 * included; Watch adds the lid: shut, there is no reading, and a look says so.
 *
 * `wind` and `adjust` are the movement's (`MechanicalMovementMixin`), so
 * this class names no verb of its own. An accurate/aether timepiece
 * composes plain `Timekeeping`.
 */

import Good from '../../lib/stuff/Good';
import { SealableMixin } from '../../lib/spatial/Sealable';
import { MechanicalMovementMixin } from '../../lib/time/MechanicalMovement';
import { ThermalMixin } from '../../lib/thermal/Thermal';
import { CraftedMixin } from '../../lib/craft/Crafted';
import { DurableMixin } from '../../lib/material/Durable';
import { Time } from '../../lib/time/Time';

const WatchBase = ThermalMixin(
  SealableMixin(MechanicalMovementMixin(DurableMixin(CraftedMixin(Good)))),
);

export default class Watch extends WatchBase {
  /**
   * The face reading. Lid shut → null (hidden dial). Otherwise defer to
   * the mechanical movement's drift reading.
   */
  override currentReading(): Time | null {
    if (!this.isOpen()) return null;
    return super.currentReading();
  }

  /** What it looks like: the dial through an open lid, or the lid. */
  override getLong(): string {
    return this.isOpen() ? super.getLong() : `${super.getLong()} The hunter lid is shut, hiding the dial.`;
  }
}
