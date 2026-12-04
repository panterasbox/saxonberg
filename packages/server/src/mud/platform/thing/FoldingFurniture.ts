/**
 * FoldingFurniture — the collapsible camp-chair variant of {@link Furniture}.
 *
 * `FoldingFurniture` = `Furniture` + `Foldable`: it folds down. A folded chair
 * refuses its posture slot (the gate lives in `Slotted.canOccupy`), so
 * `fold`/`unfold` and `sit` compose with no verb knowing about the other.
 * Gus's camp chair is a `FoldingFurniture` he keeps deployed forever — the
 * someday in aluminum and canvas — but the folded state exists; his never
 * goes into it.
 *
 * ⭐ Folded, it takes nothing on it either (thing-rows W7): a folded chair is
 * a flat bundle, not a surface, so it offers no placement and `put … on` is
 * told it cannot put things there — the same line any host with no surface
 * gives.
 *
 * Its own file (not a named export of Furniture.ts) so seeds can reference it
 * by path as `/platform/thing/FoldingFurniture`: the clone pipeline resolves a template's
 * `class:` by file basename, so one concrete Stuff class per file.
 */

import Furniture from './Furniture';
import { FoldableMixin } from '../../lib/slot/Foldable';

const FoldingFurnitureBase = FoldableMixin(Furniture);

export default class FoldingFurniture extends FoldingFurnitureBase {
  /** Folded, no placement is offered; unfolded, the row's (or the surface). */
  public override getPlacements(): readonly string[] {
    return this.isFolded() ? [] : super.getPlacements();
  }
}
