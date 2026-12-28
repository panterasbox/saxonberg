/**
 * WindableMixin — a thing that RUNS DOWN UNTIL IT IS WOUND: a spring or a
 * weight in it drives it, one second of its winding for every second it goes,
 * and when that is spent it stops. It offers `wind`.
 *
 * How long a full winding lasts is the row's (`windingRunsS`): two days for a
 * watch, eight for a clock on the wall. What is left is a `Reserve` of the
 * host's (`ReservedMixin`), full the first time it goes.
 *
 * ⭐ It knows nothing of what it drives: a music box is wound as a watch is.
 * What it tells anybody is how much is left ({@link Windable.runLeftS}) and how
 * long it has gone in all ({@link Windable.secondsRun}), a count that stands
 * still while it is run down.
 *
 * It is settled when it is read, never on a timer.
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { CommandContributions } from '../../api/command';
import { Reserve, type Reserved } from '../reserve/Reserved';
import { Quantity } from '../quantity';
import { StuffApi } from '../../api/stuff';
import { WorldClockApi } from '../../api/worldclock';
import { TemplatePaths } from '../paths';

/** The reserve key what is left of the winding is kept under. */
const WINDING = 'winding';
/** An implausibly long gap is skipped: it neither ran nor ran down across it. */
const LONGEST_GAP_S = 90 * 86_400;

const WIND = ['platform/cmd/device/wind.yaml'];

export interface Windable {
  /** Wind it full: it goes, or goes on. */
  wind(): void;
  /** How long it has left to run, game seconds; `0` once it has stopped. */
  runLeftS(): number;
  /** How long it has run in all, game seconds: a count that only grows, and stands still while it is run down. */
  secondsRun(): number;
}

// mixin-order: outside ClockDriftingMixin -- what drives a thing says how long it has run; a clock's own answer is that it never stops.
export function WindableMixin<TBase extends MixinConstructor<Stuff & Reserved>>(Base: TBase) {
  return class WindableMixin extends Base implements Windable {
    static _mixinName = 'WindableMixin';

    /** `inventory` for one in the hand, `environment` for one that stands or hangs where you are. */
    static commandContributions: CommandContributions = {
      self: [],
      inventory: WIND,
      environment: WIND,
      peers: [],
    };

    /** How long a full winding runs, game seconds. */
    public windingRunsS = 172_800;

    /** How long it has run in all, as of {@link windingSettledS}. */
    public hasRunS = 0;
    /** The game second what is left is true as of; `null` until it first goes. */
    public windingSettledS: number | null = null;

    static fieldMeta: FieldMeta = {
      windingRunsS: { persistent: true, authorable: true },
      hasRunS: { persistent: true, runtimeState: true },
      windingSettledS: { persistent: true, runtimeState: true, clock: 's' },
    };

    setWindingRunsS(seconds: number): void {
      if (!Number.isFinite(seconds) || seconds <= 0) {
        throw new RangeError(`Windable: a winding runs for some time, got ${seconds}`);
      }
      this.windingRunsS = seconds;
    }

    wind(): void {
      this.settleWinding();
      this.fillWinding();
    }

    runLeftS(): number {
      return this.settleWinding();
    }

    secondsRun(): number {
      this.settleWinding();
      return this.hasRunS;
    }

    /** Let it run up to now, or until it stops; what is left. */
    private settleWinding(): number {
      const self = this as unknown as Reserved;
      if (!self.hasReserve(WINDING)) this.fillWinding();
      const left = self.getReserve(WINDING)!.current.rawValue();
      // No world clock, as in a bare harness: nothing goes.
      if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) return left;
      const now = WorldClockApi.getNow().rawValue();
      const gapS = this.windingSettledS === null ? 0 : now - this.windingSettledS;
      this.windingSettledS = now;
      if (gapS <= 0 || gapS > LONGEST_GAP_S) return left;
      const ranS = Math.min(gapS, left);
      this.hasRunS += ranS;
      self.adjustReserve(WINDING, Quantity.of(-ranS, 's'));
      return left - ranS;
    }

    private fillWinding(): void {
      const full = Quantity.of(this.windingRunsS, 's');
      (this as unknown as Reserved).setReserve(new Reserve(WINDING, full, full, 'mechanical', 'stopped'));
    }
  };
}
