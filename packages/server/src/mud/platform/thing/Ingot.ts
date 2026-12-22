/**
 * Ingot — a solid metal bar: the concrete {@link MeltableMixin} content object
 * the smithy demonstrator melts. Composes `Meltable + Thermal` over a `Thing`.
 * Its melting point + latent heat come from its authored `Material` (iron);
 * heated in a forge past that point it holds a latent-heat plateau, then flows
 * to a molten pool in the scope's Floor — the crafting substrate, no recipe.
 *
 * Also composes {@link ManualBuildMixin}: the workpiece **is** the buffer
 * of the by-hand smithing path (`heat` latches the reached K, `hammer`
 * banks the forming work, `quench` reverse-matches + mints — consuming
 * the ingot into the formed good).
 *
 * ⭐ And {@link AlloyedMixin}: a bar can say what is dissolved in it.
 * What that claims of every ingot — a copper one included — is *"this
 * piece can say how its minor constituents came out"*, which is true and
 * empty by default. The ferrous ladder is the one consumer that needs
 * it: the same iron at 0.05 %, 0.6 % and 4 % carbon is a bloom, a steel
 * and a pig, and a `Material` is a singleton so it cannot carry the
 * figure for one bar.
 */

import Good from '../../lib/stuff/Good';
import { ThermalMixin } from '../../lib/thermal/Thermal';
import { MeltableMixin } from '../../lib/thermal/Meltable';
import { ManualBuildMixin } from '../../lib/craft/ManualBuild';
import { AlloyedMixin } from '../../lib/material/Alloyed';
import { MarkedMixin } from '../../lib/description/Marked';
// ⭐ A casting is MADE (B95): a maker, a grade, and what it was cast from.
import { CraftedMixin } from '../../lib/craft/Crafted';

// ⭐ An ingot or a struck token may bear a stamped device — a smelter's mark,
// a die's (`MarkedMixin`); a plain one bears none and reads as before.
// mixin-order: diverges -- keeps the order its look reads in: in the
// canonical order its description lines (markupAugmenters, folded inner to
// outer) would come Marked, Thermal rather than Thermal, Marked. The tree has
// no one order for those lines yet; choosing one is the owner's.
const IngotBase = MarkedMixin(CraftedMixin(AlloyedMixin(ManualBuildMixin(MeltableMixin(ThermalMixin(Good))))));

export default class Ingot extends IngotBase {}
