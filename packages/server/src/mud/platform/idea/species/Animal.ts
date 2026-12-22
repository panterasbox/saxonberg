/**
 * Animal — a body with a mind that can suffer: the wolf, the bullfrog, the
 * cricket, every wild kind.
 *
 * A species CLASS (species build, plan D3): what the creature is.
 * Composes `Fauna` + `Mind` + `Sentience`. Consumers never narrow on a
 * species class — they ask for a capability (`MixinApi.has<Capability>`).
 *
 * ⭐ Every animal's mind is fed by the same six body states (mind D2) — a
 * value every row of the class states, so it is the class's initializer
 * (it was the `kind/animal` row's line until the species build). A people
 * adds filth on its kind row.
 */
import Fauna from "../../../lib/species/Fauna";
import { MindMixin } from "../../../lib/species/Mind";
import { SentienceMixin } from "../../../lib/species/Sentience";
import type { MindFeed } from "../../../lib/mind/MindFeed";

export default class Animal extends MindMixin(SentienceMixin(Fauna)) {
  protected override mind: readonly MindFeed[] = ['hunger', 'thirst', 'tiredness', 'pain', 'cold', 'heat'];
}
