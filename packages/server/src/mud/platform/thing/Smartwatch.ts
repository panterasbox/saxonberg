/**
 * Smartwatch — a screen on a wrist: it tells the time, shows its wearer's line,
 * and reads the body it is on.
 *
 * It runs on a **battery** (`BatteryMixin`), drawn down by whoever wears it and
 * filled on a charger. Dead, it is a bare wrist: a dark screen, no line, and an
 * instrument that reads nothing.
 *
 * It is a **line carrier** and an aether tuner on the phone's terms, but worn:
 * in a hand or a pocket it does neither. It reads (`vitals`) only the wrist it
 * is on, which is the reading's rule (`BodyReading`); a look at it, by anybody,
 * shows the hour and nothing else.
 */

import Good from '../../lib/stuff/Good';
import { AugmentMixin, type AugmentRefusal } from '../../lib/augmentation/Augment';
import { LineCarrierMixin, type CarrierRefusal, type LineAlert } from '../../lib/augmentation/LineCarrier';
import { BatteryMixin } from '../../lib/supply/Battery';
import { ReservedMixin } from '../../lib/reserve/Reserved';
import { ToolMixin } from '../../lib/craft/Tool';
import { WearableMixin } from '../../lib/slot/Wearable';
import { TimekeepingMixin } from '../../lib/time/Timekeeping';
import { DefaultCalendar } from '../../lib/time/DefaultCalendar';
import { Time } from '../../lib/time/Time';
import { MixinApi } from '../../api/mixin';
import { WorldClockApi } from '../../api/worldclock';
import type { Stuff } from '../../lib/stuff/Stuff';

const SmartwatchBase = WearableMixin(
  ToolMixin(TimekeepingMixin(BatteryMixin(ReservedMixin(LineCarrierMixin(AugmentMixin(Good)))))),
);

/** What it confers when nothing stops it. */
const CONFERS: readonly string[] = ['AetherMixin'];

export default class Smartwatch extends SmartwatchBase {
  constructor() {
    super();
    // A screen on the wrist: what arrives through it is read.
    this.setManifestsAs('read');
  }

  /** The game second its battery was last settled at: once a second is enough. */
  private _settledAtS = -1;

  override confers(): readonly string[] {
    return this.conferralRefusal() === null ? CONFERS : [];
  }

  override conferralRefusal(): AugmentRefusal | null {
    if (this.wearer() === null) return 'not-borne';
    return this.hasCharge() ? null : 'dead';
  }

  /** It shows the line exactly when it tunes its wearer. */
  override lineRefusalFor(_bearer: Stuff, _reader: Stuff | null): CarrierRefusal | null {
    return this.conferralRefusal();
  }

  /** What it has to say to its wearer is a tap nobody else notices. */
  override alertsFor(_bearer: Stuff): LineAlert {
    return 'felt';
  }

  /** The hour, exactly; nothing on a dark screen. */
  override currentReading(): Time | null {
    if (!this.hasCharge()) return null;
    const now = DefaultCalendar.singleton().decompose(WorldClockApi.getNow());
    return new Time(now.hour * 60 + now.minute);
  }

  /** What it looks like, and its screen. */
  override getLong(): string {
    const reading = this.currentReading();
    return `${super.getLong()} ${reading === null ? 'Its screen is dark.' : `Its screen shows ${reading.format()}.`}`;
  }

  /** Dead, it can do nothing, as a broken tool can. */
  override getCapabilities(): readonly string[] {
    return this.hasCharge() ? super.getCapabilities() : [];
  }

  override hasCapability(cap: string): boolean {
    return this.hasCharge() && super.hasCapability(cap);
  }

  /** Set on a charger or lifted off one: settle across where it was. */
  public override placementChanged(was: string, now: string): void {
    super.placementChanged(was, now);
    this.settleAfterMove(Math.floor(WorldClockApi.getNow().value));
  }

  /** Whoever has it on a wrist, or `null`. */
  private wearer(): Stuff | null {
    const host = this.getOccupiedHost();
    return host !== null && MixinApi.isAttired(host) && host.wears(this) ? host : null;
  }

  /** Is there charge in it now? Brings the battery up to now first, for whoever wears it. */
  private hasCharge(): boolean {
    const nowS = Math.floor(WorldClockApi.getNow().value);
    if (nowS !== this._settledAtS) {
      this._settledAtS = nowS;
      this.settleBattery(nowS, this.wearer()?.stuffId ?? null);
    }
    return !this.isDead(nowS);
  }
}
