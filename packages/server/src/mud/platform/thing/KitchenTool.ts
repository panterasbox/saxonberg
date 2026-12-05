/**
 * KitchenTool — a tool that works on FOOD, and therefore one that can
 * carry what the food was carrying: the sieve, the press, the churn.
 *
 * A `Tool` (capabilities + a wear-on-use condition) plus
 * `ContaminableMixin`, and the split from its parent is the point.
 *
 * ⚠⚠ **The mixin was on `Tool` itself for one build**, on the
 * argument that *"this can carry pathogens between things"* is true of a
 * billhook and a kitchen sieve. It is — and it was the wrong question.
 * That class's host set is a felling axe, a sledge, a pick, a pick-haft, a
 * pinch bar, a smith's hammer, an assay kit and a shovel: **most tools in
 * this game are mining and smithing kit that never meets food.**
 *
 * ⭐ Its producer is the craft itself: a working dirties the tools it was
 * done with, so a press that pressed contaminated fruit is a dirty press.
 * That happens in `CraftingLogic` for every craft in the game, and which
 * tools can HOLD it is exactly this class decision — a shovel is offered
 * the same contamination and cannot take it.
 */

import Tool from './Tool';
import { ContaminableMixin } from '../../lib/material/Contaminable';
import { SoilableMixin } from '../../lib/cleanliness/Soilable';
import { HeatedMixin } from '../../lib/fire/Heated';
import { DirtKinds } from '../../lib/cleanliness/DirtKind';

/**
 * What one use leaves on a kitchen tool: a film of what it worked — the
 * food's fat and oils, the kind eating and cooking already leave on a hand
 * (`Eating.leaveCrumbs`, the roast's `soils:`). One use reads *a little
 * greasy*; three read *soiled*. Hot soapy water lifts it.
 */
const GREASE_PER_USE = 0.15;

// ⭐ Soilable (cleanliness D3, D14): the kit the kitchen tier reads — a
// greasy knife, a board scrubbed in hot soapy water. `Tool` itself stays
// unsoilable: a sledge is soilable for nobody.
// ⭐ Held in the flame it is sterilized — `HeatedMixin` (controller-liquidity W7c).
const KitchenToolBase = HeatedMixin(SoilableMixin(ContaminableMixin(Tool)));

export default class KitchenTool extends KitchenToolBase {
  /**
   * ⭐ A used kitchen tool is a dirty one (thing-rows W7): the craft's used
   * tools and a manual build's instrument both end here. The deposit is a
   * film, so the kitchen tier reads it as `dirty` until it is washed.
   */
  public override afterUse(): void {
    super.afterUse();
    this.soil(DirtKinds.GREASE, GREASE_PER_USE);
  }
}
