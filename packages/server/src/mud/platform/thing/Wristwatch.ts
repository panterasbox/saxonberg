/**
 * Wristwatch — a mechanical watch strapped to a wrist: the pocket watch's
 * clockwork (`MechanicalMovement`) on something that is worn, with its dial
 * open to anybody who looks.
 *
 * Worn, it goes at the rate a warm, moving wrist gives it; what each of
 * those costs is the row's, through the escapement kind it extends.
 */

import Good from '../../lib/stuff/Good';
import { WearableMixin } from '../../lib/slot/Wearable';
import { MechanicalMovementMixin } from '../../lib/time/MechanicalMovement';
import { ThermalMixin } from '../../lib/thermal/Thermal';
import { CraftedMixin } from '../../lib/craft/Crafted';
import { DurableMixin } from '../../lib/material/Durable';

const WristwatchBase = WearableMixin(
  ThermalMixin(MechanicalMovementMixin(DurableMixin(CraftedMixin(Good)))),
);

export default class Wristwatch extends WristwatchBase {
  /** What it looks like, and what the dial reads. */
  override getLong(): string {
    const reading = this.currentReading();
    const base = super.getLong();
    return reading === null ? base : `${base} The dial reads ${reading.format()}.`;
  }
}
