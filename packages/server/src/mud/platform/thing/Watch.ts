/**
 * Watch — a brass hunter-cased pocket watch that keeps game-time and
 * *drifts*, because nobody ever sets it right.
 *
 * A thin composition: `Sealable` (the hunter lid — shut → the dial is
 * hidden → `currentReading()` is null), `MechanicalMovement` (the
 * windable, drifting clockwork — mainspring `Reserve`, set-point, drift
 * `rate`; folds in `Timekeeping` + `Reserved`), and `Detailed` (the
 * engraving) over a `Good` (brass, via `Tangible`).
 *
 * All the clockwork lives on `MechanicalMovementMixin`; Watch adds the
 * two lid-aware overrides — `currentReading()` gates the movement
 * reading on the open lid, and `getLong()` renders the live dial (or the
 * shut case).
 *
 * ⭐ It confers NO verbs. `wind` and `adjust` are the terminus locality's
 * views, so the class that names them is the locality's
 * (`/world/terminus/city/university-avenue/thing/Watch`, a subclass of this
 * one — the `Whistle` shape); a kernel class names no pack's vocabulary.
 * A future accurate/aether timepiece composes plain `Timekeeping`.
 */

import Good from '../../lib/stuff/Good';
import { SealableMixin } from '../../lib/spatial/Sealable';
import { MechanicalMovementMixin } from '../../lib/time/MechanicalMovement';
import { Time } from '../../lib/time/Time';

const WatchBase = SealableMixin(
  MechanicalMovementMixin(Good),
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
