/**
 * AttendedMixin — ⭐⭐ **is anybody watching this body?** (cast-in-winter D9).
 *
 * Fidelity follows attention: a body nobody is with holds no thermal wake
 * and, unless one of its brains runs unwatched, no beat — and it is brought
 * current by the same physics the moment somebody arrives. This is the one
 * place that question is asked and the one hook the arrival rings.
 *
 * Composed on `Creature`, inner of `ThermalRegulation` (its wake reads it
 * and its heat answers the arrival) and of `Behaved` (its beat does both).
 * A body's, not every thing's: a chair has nothing to bring current.
 */

import type { MixinConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import { MixinApi } from '../../api/mixin';
import { Mixins } from '../mixin';

export interface Attended {
  /** ⭐ Is a body with a live session in this body's place (a player watches itself)? */
  isWatched(): boolean;
  /** Is this body simulated even unwatched — its wake and beat kept running? */
  isAlwaysSimulated(): boolean;
  /** ⭐ Somebody watching just arrived: bring this body current. */
  comeIntoView(): void;
}

export function AttendedMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class AttendedMixin extends Base implements Attended {
    static _mixinName = 'AttendedMixin';

    public isWatched(): boolean {
      const self = this as unknown as Stuff;
      if (MixinApi.isHasInteractive(self) && self.hasLiveSession()) return true;
      if (!MixinApi.isContainable(self)) return false;
      const place = self.getEnclosingPlace();
      if (!place) return false;
      return place.getContents().some(
        (c) =>
          c.stuffId !== self.stuffId &&
          MixinApi.isSensor(c) &&
          !MixinApi.hasMixin(c, Mixins.Behaved) &&
          MixinApi.isHasInteractive(c) &&
          c.hasLiveSession(),
      );
    }

    /**
     * `false`: an unwatched body keeps no time of its own.
     *
     * @hook `NPC` answers `true` for a `live` presence; chain `super`.
     */
    public isAlwaysSimulated(): boolean {
      return false;
    }

    /**
     * A no-op terminal.
     *
     * @hook Each layer that simulates something while watched — the body's
     *   heat (reconcile, re-arm the wake), its beat (schedule it) —
     *   overrides and **chains `super.comeIntoView()`**.
     */
    public comeIntoView(): void {}
  };
}
