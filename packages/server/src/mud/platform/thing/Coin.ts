/**
 * Coin — physical, weighed, fungible cash.
 *
 * A `Coin` is a {@link CashMixin} stack over {@link StackableMixin} over
 * {@link Good} (so it is Containable, Tangible, Perceptible and Visible):
 * carry / split / merge come from the shipped stack substrate, and its
 * currency, its coin entry, its value, its mass and how it presents come
 * from `CashMixin` — a stack that is money.
 *
 * Cash is the **bearer** money form: off the *governed* account ledger
 * (hand-to-hand moves change location, not total supply), self-limiting by
 * mass, no recourse if lost.
 *
 * ⭐ One coin at the ledger's unit (money-sweep D5): a stack is worth its
 * pieces × one hundredth, presents by value (`a purse of coin (⊙18.00)`),
 * and weighs what its value says.
 *
 * A concrete standalone content object that composes only shipped mixins, so
 * it lives at `/platform/thing/` beside `Flask` / `AirTank` / `Campfire`
 * (memory: *obj vs lib Stuff placement*) — not in `lib/banking/`.
 */

import Good from "../../lib/stuff/Good";
import { StackableMixin } from "../../lib/stuff/Stackable";
import { CashMixin } from "../../lib/banking/Cash";

const CoinBase = CashMixin(StackableMixin(Good));

export default class Coin extends CoinBase {
  /**
   * ⭐ A coin pile's mass is already the whole pile's (`getMass`), so its
   * room is its matter — not a stack's count × one unit (size and carrying
   * D2).
   */
  public override getVolumeM3(): number | null {
    return this.getMatterVolumeM3();
  }
}
