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
 *
 * ⭐⭐ **Only the reserve makes coin** (money-sweep D6). Three locks, each on
 * a different door:
 *   - *birth* — `onCreate` refuses a coin born anywhere but issuance
 *     (`BankingLogic`), a split (`StackableLogic`) or a restore
 *     (`PersistableLogic`): the `clone` verb, a `props:` entry, a recipe
 *     output and a saved row are all refused with the reason row's line;
 *   - *stamp* — `setCurrency` is write-once and only for the currency's own
 *     coin row, so enumerating live coin by that row is complete;
 *   - *fields* — `quantity`, `currency` and `denomination` are ACCESSORS on
 *     the instance whose setters throw unless one of the gated methods is
 *     writing (`coin.quantity = 5` throws), and every one is `birthOnly`, so
 *     going live on the coin row leaves a live stack's value alone.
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
import { SecurityApi } from "../../api/security";
import { Refusal } from "../errors";
import { SecurityPolicies } from "../security/SecurityPolicies";
import { CallSecurity, Final, Unshadowable } from "../security/decorators";
import { Quantity } from "../quantity";
import { Currency } from "./Currency";
import { Money } from "./Money";

/**
 * ⭐ Where a coin may be born or stamped (money-sweep D6): issuance, a
 * split, a restore. Module ids — `SecurityApi.assertWithin` walks the stack
 * for a frame whose class is stamped with one of them.
 */
const COIN_MAKERS: readonly string[] = [
  "/platform/idea/api/BankingLogic#BankingLogic",
  "/platform/idea/api/StackableLogic#StackableLogic",
  "/platform/idea/api/PersistableLogic#PersistableLogic",
];

/** The three fields the seal guards — a cash stack's value. */
const SEALED_FIELDS = ["quantity", "currency", "denomination"] as const;

/** Public shape added by CashMixin. */
export interface Cash {
  /** The currency this stack is money of (`""` on an unstamped clone). */
  getCurrency(): string;
  /**
   * Stamp the currency — and with it the currency's one coin entry, the
   * stack's identity half (D5). Issuance's door.
   */
  setCurrency(currency: string): void;
  /**
   * Restore's door for the identity half: write-once, and only the entry
   * the stamped currency lists.
   */
  setDenomination(valueMinor: number): void;
  /** The stack's value in minor units: `quantity × denomination`. */
  getValueMinor(): number;
  /**
   * Test seam — raw fixture state (a stack of `quantity` pieces of
   * `currency`), with no birth, row or write-once check. Refused outside a
   * test runner.
   */
  _stampForTesting(fields: { currency?: string; denomination?: number; quantity?: number }): void;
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
      // ⚠⚠ `birthOnly` on every value field (D6): going live on the coin
      // row re-applies authored fields to every LIVE stack, and none of a
      // stack's value is the row's to say.
      currency: { persistent: true, stackIdentity: true, birthOnly: true },
      denomination: { persistent: true, stackIdentity: true, birthOnly: true },
    };

    /**
     * The currency this stack is money of. Unstamped (`""`) on a bare clone
     * — issuance stamps it, and an unstamped stack cannot be valued.
     * ⚠ Sealed: an accessor on the instance (see the constructor).
     */
    public currency: string = "";

    /**
     * The stack's entry on its currency's coin list: one piece's value in
     * MINOR units (the zorkmid's is 1, a hundredth). Stack identity, stamped
     * with the currency; 0 on an unstamped clone. ⚠ Sealed.
     */
    public denomination: number = 0;

    /**
     * Is a gated method writing the sealed fields right now? A
     * TypeScript-private flag, not `#`: every method runs with `this` the
     * call-security proxy, where a `#` slot cannot be read (CLAUDE.md
     * § Member Privacy, hard constraint 2).
     */
    private _sealOpen = false;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    constructor(...args: any[]) {
      super(...args);
      // ⭐ The seal (D6): replace the three value fields on THIS instance
      // with accessors whose setters throw unless a gated method is
      // writing. The values live in this closure; reads by name (capture,
      // the applier's fallback, `getQuantity`) go through the getter.
      // Instance-level, not a hook on Stackable: a pile of ore keeps its
      // plain field.
      for (const field of SEALED_FIELDS) {
        let value = (this as unknown as Record<string, unknown>)[field];
        Object.defineProperty(this, field, {
          enumerable: true,
          configurable: false,
          get: () => value,
          set: (next: unknown) => {
            if (!this._sealOpen) {
              throw new Error(
                `${field} on a cash stack is sealed: coin is issued by the ` +
                  `reserve, and its size changes only through the stack and ` +
                  `banking doors (money-sweep D6)`
              );
            }
            value = next;
          },
        });
      }
    }

    /** Run `write` with the seal open — the gated methods' one way in. */
    private unsealed(write: () => void): void {
      const was = this._sealOpen;
      this._sealOpen = true;
      try {
        write();
      } finally {
        this._sealOpen = was;
      }
    }

    /**
     * ⭐ The birth check (D6): a coin is born inside issuance, a split or a
     * restore, or not at all — refused with the reason row's line, which
     * unregisters the half-built stack.
     *
     * @hook chains `super.onCreate(context)`.
     */
    public async onCreate(context?: unknown): Promise<void> {
      SecurityApi.assertWithin(
        "coin",
        COIN_MAKERS,
        () => new Refusal("coin-not-issued")
      );
      await super.onCreate(context);
    }

    public getCurrency(): string {
      return this.currency;
    }

    /**
     * ⭐ Write-once, inside the coin makers only, and only on the
     * currency's own coin row (D6) — so a coin at any other row can never
     * be money. Stamps the currency's one coin entry with it.
     */
    public setCurrency(currency: string): void {
      SecurityApi.assertWithin("setCurrency", COIN_MAKERS);
      if (this.currency !== "") {
        if (this.currency === currency) return;
        throw new Error(
          `CashMixin.setCurrency: this stack is already ${this.currency}; ` +
            `a currency is stamped once`
        );
      }
      const record = Currency.of(currency);
      const row = (this as unknown as Stuff).getTemplatePath();
      if (row !== record.coinRow) {
        throw new Error(
          `CashMixin.setCurrency: '${row}' is not ${currency}'s coin row ` +
            `(${record.coinRow}) — coin is issued from its currency's row only`
        );
      }
      const sole = Currency.soleDenomination(currency);
      if (this.denomination !== 0) Currency.denominationOf(currency, this.denomination);
      this.unsealed(() => {
        this.currency = currency;
        if (this.denomination === 0) this.denomination = sole.valueMinor;
      });
    }

    /**
     * Restore's door for the identity half (D6): write-once, inside the
     * coin makers only, and only an entry the stamped currency lists.
     */
    public setDenomination(valueMinor: number): void {
      SecurityApi.assertWithin("setDenomination", COIN_MAKERS);
      if (this.denomination === valueMinor) return;
      if (this.denomination !== 0) {
        throw new Error(
          `CashMixin.setDenomination: this stack is already worth ` +
            `${this.denomination} a piece; a denomination is stamped once`
        );
      }
      if (this.currency !== "") Currency.denominationOf(this.currency, valueMinor);
      this.unsealed(() => {
        this.denomination = valueMinor;
      });
    }

    public _stampForTesting(fields: { currency?: string; denomination?: number; quantity?: number }): void {
      // A fact about the PROCESS, not the caller: the stack-walking
      // `assertTestOnly` loses the spec frame behind the proxy's own frames.
      if (!SecurityApi.isTestRunner()) {
        throw new Error("CashMixin._stampForTesting: a test runner's seam — coin is issued by the reserve");
      }
      this.unsealed(() => {
        if (fields.currency !== undefined) {
          this.currency = fields.currency;
          this.denomination = Currency.soleDenomination(fields.currency).valueMinor;
        }
        if (fields.denomination !== undefined) this.denomination = fields.denomination;
        if (fields.quantity !== undefined) {
          (this as unknown as { quantity: number }).quantity = fields.quantity;
        }
      });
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
      this.unsealed(() => super.setQuantity(n));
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
