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
 * All the clockwork lives on `MechanicalMovementMixin`; Watch adds the
 * two lid-aware overrides — `currentReading()` gates the movement
 * reading on the open lid, and `getLong()` renders the live dial (or the
 * shut case).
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

  /**
   * Dynamic long description — recomputed each look (`getMarkupLong`
   * calls `getLong` afresh). Lid shut → shows the closed case; open →
   * the static engraving prose plus the live reading.
   */
  override getLong(): string {
    const reading = this.currentReading();
    const base = super.getLong();
    if (reading === null) {
      return `${base} The hunter lid is shut, hiding the dial.`;
    }
    return `${base} The dial reads ${reading.format()}.`;
  }
}
