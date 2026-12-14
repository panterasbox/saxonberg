/**
 * CashMixin — conserved bearer value: a stack that is money.
 *
 * A cash stack is a {@link StackableMixin} host (one Stuff, N pieces) that
 * carries the **currency** it is money of and its **entry on that
 * currency's coin list** (`denomination`, the piece's value in minor
 * units). Both are stack identity: two stacks merge only when both match,
 * so two issuers' like-valued coin can never fold into one pile — creating
 * money by a merge with no ledger row and no error.
 *
 * ⭐⭐ **One coin, at the ledger's unit** (money-sweep D5, Money Act 4.1).
 * The zorkmid lists one piece worth one hundredth, so a stack's value is
 * `quantity × denomination` and every amount pays exactly. The stack is
 * shown and named by VALUE — `a purse of coin (⊙18.00)`, `give 50 zorkmids`
 * — and a person never sees or types a piece count. Its mass is
 * `quantity × the entry's massKg`, so a fortune in coin weighs what its
 * value says and moves the shipped encumbrance gauge (the honest cap on
 * carried cash).
 *
 * Askers narrow with `MixinApi.isCash` — never a duck type. One host today
 * (`platform/thing/Coin`); a corpo scrip is the second, with a currency of
 * its own.
 *
 * ⚠⚠ **Who may change a cash stack's size is gated here** (moved from
 * `Coin`): `setQuantity` on money mints by assignment, so only the clone
 * pipeline, the stack mechanics and the banking faucet may call it. Gated on
 * this mixin and NOT on `StackableMixin`: a pile of ore keeps its plain
 * field.
 */

import type { MixinConstructor, FieldMeta } from "../mixin";
import type { Stuff, PresentationView } from "../stuff/Stuff";
import type { Stackable } from "../stuff/Stackable";
import type { Tangible } from "../material/Tangible";
import type { Perceptible } from "../description/Perceptible";
import type { Visible } from "../description/Visible";
import type { NounPhrase } from "../description/NounPhrase";
import { Mixins } from "../mixin";
import { GrammarApi } from "../../api/grammar";
import { SecurityPolicies } from "../security/SecurityPolicies";
import { CallSecurity, Final, Unshadowable } from "../security/decorators";
import { Quantity } from "../quantity";
import { Currency } from "./Currency";
import { Money } from "./Money";

/** Public shape added by CashMixin. */
export interface Cash {
  /** The currency this stack is money of (`""` on an unstamped clone). */
  getCurrency(): string;
  /**
   * Stamp the currency — and with it the currency's one coin entry, the
   * stack's identity half (D5). Issuance's door.
   */
  setCurrency(currency: string): void;
  /** The stack's value in minor units: `quantity × denomination`. */
  getValueMinor(): number;
}

/**
 * ⚠⚠ Who may change a cash stack's size — the cash-side conservation gate.
 *
 * `setQuantity` on money **mints by assignment**: it moves value with no
 * ledger row, no conservation check and no error. The ledger has a sealed
 * chokepoint (`postTransaction`, the single writer); this closes the
 * asymmetry with the discipline `Stuff.destroy()` already uses. This caller
 * set IS the policy; anything else is a design conversation, not a list
 * edit.
 */
const CashQuantityMutators = SecurityPolicies.AnyOf(
  // The CLONE PIPELINE: the applier applies a captured snapshot's `quantity`
  // through the two-phase `set<Field>` dispatch — reconstituting a stack
  // that already exists is not minting. (A row may not author a coin
  // stack's size at all: that is the money-sweep's birth check, W2.)
  SecurityPolicies.FromModule("/platform/idea/TemplateApplier", {
    includeSubclasses: true,
  }),
  SecurityPolicies.FromTemplate("/platform/idea/TemplateApplier"),
  // The stack mechanics: split subtracts what it hands out, merge sums what
  // it absorbs — both conserve by construction.
  SecurityPolicies.FromModule("/api/stackable#StackableApi", {
    includeSubclasses: false,
  }),
  SecurityPolicies.FromTemplate("/platform/idea/api/stackable"),
  // The cash faucet: issuance sizes a freshly issued stack, and every issue
  // is a logged leg through the conservation chokepoint.
  SecurityPolicies.FromModule("/api/banking#BankingApi", {
    includeSubclasses: false,
  }),
  SecurityPolicies.FromTemplate("/platform/idea/api/banking"),
);

export function CashMixin<
  TBase extends MixinConstructor<
    Stuff & Stackable & Tangible & Perceptible & Visible
  >,
>(Base: TBase) {
  class CashMixin extends Base implements Cash {
    static _mixinName = Mixins.Cash;
    static _mixinRefusal = "{} isn't money";

    static fieldMeta: FieldMeta = {
      currency: { persistent: true, stackIdentity: true },
      denomination: { persistent: true, stackIdentity: true },
    };

    /**
     * The currency this stack is money of. Unstamped (`""`) on a bare clone
     * — issuance stamps it, and an unstamped stack cannot be valued.
     */
    public currency: string = "";

    /**
     * The stack's entry on its currency's coin list: one piece's value in
     * MINOR units (the zorkmid's is 1, a hundredth). Stack identity, stamped
     * with the currency; 0 on an unstamped clone.
     */
    public denomination: number = 0;

    public getCurrency(): string {
      return this.currency;
    }

    public setCurrency(currency: string): void {
      const sole = Currency.soleDenomination(currency);
      this.currency = currency;
      this.denomination = sole.valueMinor;
    }

    /**
     * ⚠ **Throws on an unstamped or unresolvable stack.** Valuation must
     * never guess.
     */
    public getValueMinor(): number {
      return (
        Currency.denominationOf(this.currency, this.denomination).valueMinor *
        (this as unknown as Stackable).getQuantity()
      );
    }

    /**
     * ⚠⚠ The cash-side conservation gate — see {@link CashQuantityMutators}.
     */
    @CallSecurity(CashQuantityMutators)
    @Final
    @Unshadowable
    public setQuantity(n: number): void {
      super.setQuantity(n);
    }

    /**
     * The **stack's** total mass — what one piece weighs, read from the
     * stack's own list entry, times the pieces: ⊙500 weighs 1 kg. This is
     * what flows through the shipped `LoadBearing` walk. ⚠ Throws on an
     * unstamped or unresolvable stack, like {@link getValueMinor}.
     */
    public getMass(): Quantity<"kg"> {
      return Quantity.of(
        Currency.denominationOf(this.currency, this.denomination).massKg,
        "kg",
      ).scale((this as unknown as Stackable).getQuantity());
    }

    /**
     * How the stack presents: by its VALUE — `purse of coin (⊙18.00)`, a
     * stem. ⚠ Presentation degrades to a blank rather than throwing: an
     * unstamped stack must never crash a `look`; valuation throws, because
     * it must never lie.
     */
    public getShortDescription(): string {
      if (!this.currency || !Currency.has(this.currency)) return "blank coin";
      try {
        const value = Money.of(this.getValueMinor(), this.currency);
        return `purse of coin (${value.renderSignFixed()})`;
      } catch {
        return "blank coin";
      }
    }

    /**
     * ⭐ A cash stack is named by its value, never counted: the count a
     * stack would wear (`2000 coins`) is a piece count a person never sees.
     */
    public presentationPhrase(view: PresentationView = "own"): NounPhrase {
      const phrase = super.presentationPhrase(view);
      if (phrase.count === 1) return phrase;
      return GrammarApi.phrase(phrase.stem, phrase.register);
    }

    /**
     * Keywords gain the currency's words — `zorkmid`, `zorkmids` — so an
     * amount names the stack (`give 50 zorkmids`), and `purse`. A stack's
     * description is computed from its value, so there is no row an author
     * could write them in.
     */
    public getKeywords(viewer?: Stuff): string[] {
      const base = super.getKeywords(viewer);
      if (!this.currency || !Currency.has(this.currency)) return base;
      const record = Currency.of(this.currency);
      return [...new Set([...base, "purse", record.unit, record.plural])];
    }
  }
  return CashMixin;
}
