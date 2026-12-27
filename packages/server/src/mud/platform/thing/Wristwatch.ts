/**
 * Wristwatch — a mechanical watch strapped to a wrist: it keeps its
 * own time (`ClockDrifting`) and runs down until it is wound (`Windable`), as
 * the pocket watch does, with its dial open to anybody who looks.
 *
 * Worn, it goes at the rate a warm, moving wrist gives it; what each of
 * those costs is the row's, through the escapement kind it extends.
 */

import Good from '../../lib/stuff/Good';
import { WearableMixin } from '../../lib/slot/Wearable';
import { ClockDriftingMixin } from '../../lib/time/ClockDrifting';
import { WindableMixin } from '../../lib/time/Windable';
import { ReservedMixin } from '../../lib/reserve/Reserved';
import { ThermalMixin } from '../../lib/thermal/Thermal';
import { CraftedMixin } from '../../lib/craft/Crafted';
import { DurableMixin } from '../../lib/material/Durable';

const WristwatchBase = WindableMixin(
  WearableMixin(
    ThermalMixin(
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

export default class Wristwatch extends WristwatchBase {}
