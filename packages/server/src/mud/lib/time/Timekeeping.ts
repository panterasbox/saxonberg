/**
 * TimekeepingMixin — the capability of *displaying* game-time. Anything
 * that can be looked at to read a clock face composes it: a pocket
 * watch, a clock tower, a wristwatch, a sundial.
 *
 * The surface is a single read contract — `currentReading(): Time | null`
 * (null = the face is unreadable right now, e.g. a shut hunter lid) — and
 * what a look at the face shows everybody else ({@link Timekeeping.glancedAt}).
 * The mixin deliberately grants **no verbs**: `wind` and `adjust` are the
 * *movement's* (`MechanicalMovementMixin`). The capability marks "reads time",
 * not "operates a mechanism"; an accurate timepiece is `Timekeeping` with no
 * movement, so it affords neither verb.
 *
 * The base implementation returns null; every real timepiece overrides
 * `currentReading()` with its own physics — a mechanical movement
 * (`MechanicalMovementMixin`) drifts off a mainspring `Reserve`; an
 * accurate movement would read `WorldClockApi` straight.
 */

import type { MixinConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { Time } from './Time';
import { MixinApi } from '../../api/mixin';
import { MessageApi } from '../../api/message';
import { GrammarApi } from '../../api/grammar';
import { Mml } from '../../api/mml';

/**
 * Public shape added by TimekeepingMixin. A null reading means "no legible
 * time right now".
 */
export interface Timekeeping {
  currentReading(): Time | null;
  /**
   * ⭐ `reader` has just looked at it. On their own wrist that is a thing
   * other people see; the time it showed is not.
   */
  glancedAt(reader: Stuff): void;
}

export function TimekeepingMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class TimekeepingMixin extends Base implements Timekeeping {
    static _mixinName = 'TimekeepingMixin';

    /**
     * Default: no legible reading. Real timepieces override this with
     * their own read physics.
     */
    currentReading(): Time | null {
      return null;
    }

    glancedAt(reader: Stuff): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isSlottable(self) || !MixinApi.isWearable(self) || self.sideWorn() === null) return;
      if (self.getOccupiedHost()?.stuffId !== reader.stuffId) return;
      MessageApi.scene(reader)
        .topic('act.deed')
        .toPeers(Mml.compose`${Mml.actor(reader).capitalized()} glances at ${GrammarApi.possessive(reader)} ${self.sideWorn()!.part}.`)
        .send();
    }
  };
}
