/**
 * SplittableMixin — the `split` protocol (`_mixinKind = 'protocol'`,
 * controllers-are-io D8a).
 */

import type { MixinConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { Tooled } from '../craft/Tool';
import type { SplitBegin, SplitDone, SplitRefusal, SplitWorkable, WorkPlan } from './Workable';

/**
 * ⭐ **A thing too big or too aggregated to use, and dividing it.**
 *
 * Named because the pattern already had a second member before this build:
 * `fell bole` cross-cut a felled trunk a length at a time (it is `cut bole`
 * since controller-liquidity D14) under a verb
 * that means something else, as its own view admits (*"Fell a standard with
 * an axe, or cross-cut a felled one"*). A `Stackable` is the third
 * candidate. So the mandate is deliberately wider than stone:
 *
 * > **divide an oversized or aggregated thing into usable units.**
 */
export type Splittable = SplitWorkable;

/**
 * ⭐ **`SplittableMixin` — the split protocol, as a mixin.** It shipped as a
 * bare shape with a `splittable: true` marker the controller probed; its
 * implementers in more than one pack (a hive, a quarried block) earned it a
 * mixin, and `split` asks `MixinApi.isSplittable`. ⭐ A cheese wheel was the
 * third until food had an act of its own for it: food is `cut`
 * (`PortionedMixin`, `lib/craft/Portioned.ts`).
 *
 * IS: a thing too big or too aggregated to use that comes apart into
 * usable units, a piece per act. IS NOT: ground you turn over (`dig` —
 * the working's own), nor a stack you count off (`Stackable` splits by
 * number, with no act).
 *
 * ⚠ The default REFUSES (`not-splittable`, worded by `split`); a host
 * overrides `planWork`, and its plan's completion lands the piece.
 */
export function SplittableMixin<TBase extends MixinConstructor<Stuff>>(Base: TBase) {
  return class SplittableMixin extends Base implements Splittable {
    static _mixinName: string = 'SplittableMixin';
    static _mixinKind = 'protocol' as const;

    /** @hook What one piece would be, or why not; the default refuses. */
    public async planWork(
      _by: Stuff,
      _tool: (Stuff & Tooled) | null,
      _what: string | null,
    ): Promise<WorkPlan<SplitBegin, SplitDone, SplitRefusal> | SplitRefusal> {
      return { ok: false, reason: 'not-splittable' };
    }
  };
}
