/**
 * Charger — a powered surface you set a device on (aether-devices D6): it
 * draws grid power from its premises' meter and holds a thing on it.
 *
 * `put phone on charger` is the shipped `put` with the `on` placement; a
 * battery resting on anything that answers the kernel `Powered` shape
 * charges from it and never knows what kind of supply it is (the lounge's
 * runs on a mana line — arcana's `ManaCharger`).
 *
 * ⭐ It supplies only while it sits in a place: carried — in a hand, in a
 * bag — or kept in anything else (a shop's stock, a crate), it answers 0 W,
 * is no load on any meter, and `look` says it is not plugged in. (A
 * charger for sale on the general store's counter was a meter line until
 * the power-utility drive.) Nobody is
 * billed for charging: metered billing is a deferred seam (energy.md), so
 * a charger works exactly while its supply is live.
 */

import Good from '@saxonberg/server/mud/lib/stuff/Good';
import { PlacingMixin } from '@saxonberg/server/mud/lib/spatial/Placing';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { Piecewise } from '@saxonberg/server/mud/lib/Trajectory';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { Containable } from '@saxonberg/server/mud/lib/spatial/Containable';
import type { MarkupAugmenter } from '@saxonberg/server/mud/api/mml';
import { GridPoweredMixin } from '../lib/GridPowered';

const ChargerBase = GridPoweredMixin(PlacingMixin(Good));

export default class Charger extends ChargerBase {
  static markupAugmenters: MarkupAugmenter[] = [chargerStateAugmenter];

  public override isPowered(): boolean {
    return this.isPluggedIn() && super.isPowered();
  }

  public override availablePowerW(): number {
    return this.isPluggedIn() ? super.availablePowerW() : 0;
  }

  public override poweredTrajectory(fromS: number, toS: number): Piecewise {
    if (this.isPluggedIn()) return super.poweredTrajectory(fromS, toS);
    const end = toS > fromS ? toS : fromS;
    return new Piecewise([{ fromS, toS: end, startValue: 0, target: 0, tau: 0 }]);
  }

  /**
   * @hook A charger wants power while a battery resting on it is not full —
   * and never while it is not plugged in.
   */
  public override wantsPower(): boolean {
    if (!this.isPluggedIn()) return false;
    let nowS: number;
    try {
      nowS = WorldClockApi.getNow().rawValue();
    } catch {
      // @quiet no clock yet: nothing has charged or drained.
      return false;
    }
    return this.getPlaced().some(
      (item) => MixinApi.isBattery(item) && item.chargeFraction(nowS) < 1,
    );
  }

  /** Something set on it or lifted off: what it draws may have changed. */
  public override placedChanged(item: Stuff & Containable): void {
    super.placedChanged(item);
    this.postDraw();
  }

  /** The line `look` adds: plugged in or not, and whether the supply is live. */
  public stateLine(): string {
    if (!this.isPluggedIn()) return 'It is not plugged in.';
    return this.isPowered() ? 'Its light glows: it has power.' : 'Its light is dark — no power reaches it.';
  }

  /**
   * @hook Plugged in only while it rests in a place — on its floor, or set
   * on something there. Carried, bagged or shelved, it is not.
   */
  public override isPluggedIn(): boolean {
    const up: Stuff | null = this.getContainer();
    return up !== null && up.isPlace();
  }
}

/** `look charger` — plugged in, and powered. */
function chargerStateAugmenter(text: string, host: Stuff, _viewer: Stuff): string {
  if (!(host instanceof Charger)) return text;
  const line = host.stateLine();
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}
