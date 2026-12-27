/**
 * Waits — what wakes a thing when the next of what it owes comes due: one wait
 * on the real clock and one on the game's, and never a second of either.
 *
 * The thing keeps its own record of what is due and says how it is told; this
 * is only the waiting. Nothing scheduled outlives a restart, so the thing asks
 * again when it is back.
 */

import type { Stuff } from '../stuff/Stuff';
import { Quantity } from '../quantity';
import { ExecutionContextApi } from '../../api/execution-context';
import { ScheduleApi, type ScheduleHandle } from '../../api/schedule';
import { WorldClockApi, type ClockHandle } from '../../api/worldclock';

/** The longest wait a real timer takes at once, ms; a longer one is asked again. */
const LONGEST_WAIT_MS = 2 ** 31 - 1;

/** The next moment due on each clock, or `null` for none. */
export interface NextDue {
  /** Wall-clock milliseconds. */
  readonly realMs: number | null;
  /** Game seconds. */
  readonly gameS: number | null;
}

export class Waits {
  private real: ScheduleHandle | null = null;
  private game: ClockHandle | null = null;

  /**
   * Wait for `next` and nothing else, then call `come` — which tells what is
   * due and waits again. ⚠ Call it from a method of `host`: the wait is its
   * own upkeep, begun by nobody's command.
   */
  public until(host: Stuff, next: NextDue, come: () => void): void {
    this.drop();
    const alive = (): void => {
      if (!host.isDestroyed()) come();
    };
    const { realMs, gameS } = next;
    if (realMs !== null) {
      const waitMs = Math.min(LONGEST_WAIT_MS, Math.max(0, realMs - WorldClockApi.wallNowMs()));
      this.real = ExecutionContextApi.runAsSelf(() => ScheduleApi.schedule(waitMs, alive, { propagateAttribution: false }));
    }
    if (gameS !== null) this.game = WorldClockApi.at(Quantity.of(gameS, 's'), alive, { host });
  }

  /** Stop waiting. */
  public drop(): void {
    if (this.real !== null) ScheduleApi.cancel(this.real);
    this.real = null;
    this.game?.cancel();
    this.game = null;
  }
}
