/**
 * Animal — a body with a mind that can suffer: the wolf, the bullfrog, the
 * cricket, every wild kind.
 *
 * A species CLASS (species build, plan D3): what the creature is.
 * Composes `Fauna` + `Mind` + `Sentience`. Consumers never narrow on a
 * species class — they ask for a capability (`MixinApi.has<Capability>`).
 *
 * ⭐ Every animal's mind is fed by the same seven body states (mind D2;
 * `relief` joined at sanitation) — a value every row of the class states,
 * so it is the class's initializer (it was the `kind/animal` row's line
 * until the species build). A people adds filth on its kind row.
 *
 * ⭐ And every animal's body produces waste (`Waste`, sanitation N2) —
 * composed here, not on `Fauna`, because an insect does not.
 */
import Fauna from "../../../lib/species/Fauna";
import { MindMixin } from "../../../lib/species/Mind";
import { SentienceMixin } from "../../../lib/species/Sentience";
import { WasteMixin } from "../../../lib/species/Waste";
import type { MindFeed } from "../../../lib/mind/MindFeed";

export default class Animal extends WasteMixin(
  SentienceMixin(
    MindMixin(Fauna),
  ),
) {
  protected override mind: readonly MindFeed[] = ['hunger', 'thirst', 'tiredness', 'pain', 'cold', 'heat', 'relief'];
}
