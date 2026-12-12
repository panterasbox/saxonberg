/**
 * RingableMixin — ⭐ **a bell, a gong, a signal you strike** (river W16): it
 * remembers when it was last rung, so whoever listens for it — a ferryman
 * across the water, a tender above a diver — can answer it without
 * importing the mod that made the bell (the diving mod's signal bell).
 *
 * ⭐ It is STRUCK by the platform's `ring` — the one verb for tapping a thing
 * and listening (ceramics M5): how it sounds is the thing's own
 * `ringSound()`, and that it rang is remembered here. ⭐ A signal is
 * SOUNDED, not only struck (review R2-D4): a host composes `AudibleMixin`
 * too, and `ring` emits its sound from the bell itself, so the street
 * hears the bell and not the hand.
 */

import type { MixinConstructor } from '../mixin';
import type { CommandContributions } from '../../api/command';
import type { Stuff } from '../stuff/Stuff';
import { WorldClockApi } from '../../api/worldclock';

export interface Ringable {
  /** When it was last rung, game-seconds; `-Infinity` when never. */
  getLastRungAtS(): number;
  /** It was struck, now, by `by` — the platform `ring` tells it. */
  struck(by?: Stuff): void;
}

export function RingableMixin<TBase extends MixinConstructor<Stuff>>(Base: TBase) {
  return class RingableMixin extends Base implements Ringable {
    static _mixinName: string = 'RingableMixin';

    /**
     * ⭐ A bell is struck where it hangs — `ring` to anyone beside it (the
     * which audit: the room-wide `ring` moved here off `IntegrityMixin`,
     * which now gives it only to whoever holds the article).
     */
    static commandContributions: CommandContributions = {
      peers: ['platform/cmd/perception/ring.yaml'],
    };

    /** When it was last struck, game seconds (runtime: who rang is heard, not kept). */
    private _lastRungAtS = Number.NEGATIVE_INFINITY;

    /** @hook The signal's own memory. Default: when it was last struck. */
    public getLastRungAtS(): number {
      return this._lastRungAtS;
    }

    /**
     * @hook Struck now, by `by` (the hand on the rope; absent when nothing
     * struck it on purpose). Default: remember when (no clock — a unit world
     * — remembers nothing); who rang is heard, not kept. An office's bell
     * tells its office who rang (`OfficeBell`, alpha-places D20b).
     */
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    public struck(_by?: Stuff): void {
      try {
        this._lastRungAtS = WorldClockApi.getNow().rawValue();
      } catch {
        /* no clock: the ring is heard and not remembered */
      }
    }
  };
}
