/**
 * Watch — a brass hunter-cased pocket watch that keeps its own time and
 * *drifts*, because nobody ever sets it right.
 *
 * A thin composition over a `Good`: it keeps its own time (`ClockDrifting`,
 * off its beat, grade, warmth and wear, which is why it is also `Crafted`,
 * `Durable` and `Thermal`), runs down until it is wound (`Windable`), and has
 * a hunter lid (`Sealable`). `adjust` and `wind` are those two mixins', and so
 * is the dial's line; Watch adds only the lid: shut, there is no reading, and
 * a look says so.
 */

import Good from '../../lib/stuff/Good';
import { SealableMixin } from '../../lib/spatial/Sealable';
import { ClockDriftingMixin } from '../../lib/time/ClockDrifting';
import { WindableMixin } from '../../lib/time/Windable';
import { ReservedMixin } from '../../lib/reserve/Reserved';
import { ThermalMixin } from '../../lib/thermal/Thermal';
import { CraftedMixin } from '../../lib/craft/Crafted';
import { DurableMixin } from '../../lib/material/Durable';
import { Time } from '../../lib/time/Time';

const WatchBase = WindableMixin(
  ThermalMixin(
    SealableMixin(
      ReservedMixin(
        DurableMixin(
          CraftedMixin(
            ClockDriftingMixin(Good),
          ),
        ),
      ),
    ),
  ),
);

export default class Watch extends WatchBase {
  /**
   * The face reading. Lid shut → null (hidden dial). Otherwise defer to
   * what the movement has made of the time.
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
