/**
 * UpstairsExit — the generic stairwell edge of a holdings institution
 * (residences D12): a {@link CirculationExit} to the NEXT circulation
 * node, gated synchronously
 * on the plan's reachability — a floor with no provisioned holding on
 * it or above is impassable ("the stairs go no higher"), the dorm's
 * `FloorStairExit` rule generalized over the {@link CirculationWarren}
 * base.
 */

import CirculationExit from './CirculationExit';
import { type TraversalGuard, type TraverseOptions } from '@saxonberg/server/mud/lib/boundary/Exit';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { Containable } from '@saxonberg/server/mud/lib/spatial/Containable';

export default class UpstairsExit extends CirculationExit {
  public override async canTraverse(
    mover: Stuff & Containable,
    mode?: string, opts?: TraverseOptions,
  ): Promise<TraversalGuard> {
    const base = await super.canTraverse(mover, mode, opts);
    if (!base.ok) return base;
    const warren = this.warren();
    if (warren && !warren.nodeReachable(this.targetNode)) {
      return {
        ok: false,
        gate: 'blocked',
        reason: 'The stairs go no higher.',
      };
    }
    return base;
  }
}
