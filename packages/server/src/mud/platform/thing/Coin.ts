/**
 * Coin — physical, massed, fungible cash.
 *
 * A `Coin` is a {@link StackableMixin} over {@link Thing} (so it is
 * Containable, Tangible, Perceptible and Visible): carry / split / merge /
 * count come from the shipped stack substrate, and each coin carries a
 * **mass** (`Tangible`), so a large stack blows past carry capacity through
 * the shipped `LoadBearing` / encumbrance gauge — the cap on cash is the
 * honest physics, not an arbitrary rule (banking-requirements § Goals).
 *
 * Cash is the **bearer** money form: off the *governed* account ledger
 * (hand-to-hand moves change location, not total supply), self-limiting by
 * mass, no recourse if lost.
 *
 * **Identity is `(currency, denomination)`** — the currency key plus the
 * coin's face value in whole units. There is no coin *name*: `zorkmid` is
 * the only authored money noun, and a coin presents as *"a 25-zorkmid
 * piece"*, derived from the pair via {@link Currency.describeDenomination}.
 * A second issuer's coins therefore render and stack correctly the moment
 * its currency record exists, with no naming ceremony and no content edit.
 * (banking Law 1 still holds: the face value is intrinsic to the
 * *currency*, read by the banking layer — the number here is the
 * denomination's structural key, not a worth stamped on the good, and a
 * pair that does not resolve **throws** rather than being worth what it
 * says.)
 *
 * ⚠⚠ `stackIdentityFields = ['currency', 'denomination']`: two stacks merge
 * only when **both** match. The currency half is load-bearing — without it
 * two issuers' like-valued coins would merge into one stack, creating money
 * by a merge with no ledger row and no error. The key is the defence, not a
 * rule someone remembers.
 *
 * A concrete standalone content object that composes only shipped mixins, so
 * it lives at `/platform/thing/` beside `Flask` / `AirTank` / `Campfire`
 * (memory: *obj vs lib Stuff placement*) — not in `lib/banking/`.
 */

import { GrammarApi } from '../../api/grammar';
import Good from "../../lib/stuff/Good";
import { StackableMixin } from "../../lib/stuff/Stackable";
import { SecurityPolicies } from "../../lib/security/SecurityPolicies";
import { CallSecurity, Final, Unshadowable } from "../../lib/security/decorators";
import { Currency } from "../../lib/banking/Currency";
import { Quantity } from "../../lib/quantity";
import type { FieldMeta } from "../../lib/mixin";
import type { Stuff } from "../../lib/stuff/Stuff";

const CoinBase = StackableMixin(Good);

/**
 * ⚠⚠ Who may change a coin stack's size — the cash-side conservation gate.
 *
 * `setQuantity` on a coin **mints money by assignment**: it moves value with
 * no ledger row, no conservation check and no error. The ledger has a sealed
 * chokepoint (`postTransaction`, the single writer); cash, being ordinary
 * `Stuff`, had nothing equivalent. This closes that asymmetry with the
 * discipline `Stuff.destroy()` already uses.
 *
 * The realistic threat is not an attacker — it is a future contributor's
 * well-meant feature inflating the supply while nobody notices. This caller
 * set IS the policy: the stack mechanics (split/merge) and the cash faucet.
 * Anything else is a design conversation, not a list edit.
 *
 * ⚠ Gated **here and not on `StackableMixin`**: a stack is not necessarily
 * money. Gating the mixin would gate every pile of ore and every stack of
 * apples in the world, which is both wrong and enormously disruptive. The
 * generalization — a *value-bearing* marker that a scrip token or a bearer
 * credential could also carry — is the money-integrity slate's own cycle
 * (docs/slates/tech-debt/money-integrity-slate.md § open question 2). Until
 * then, `Coin` is the value-bearing stack, and scrip will be a `Coin` with a
 * different currency, so it inherits this gate for free.
 */
const CoinQuantityMutators = SecurityPolicies.AnyOf(
  // ⚠ The CLONE PIPELINE. The applier applies a template's (or a captured
  // snapshot's) `quantity` through the two-phase `set<Field>` dispatch, so
  // hydration is how a coin stack legitimately comes into existence at all —
  // both for a fresh `/stuff/thing/Coin` clone and for a logged-out player's cash
  // being reconstituted from `holder_snapshots`. Reconstituting a stack that
  // already exists is not minting.
  //
  // ⚠ This does mean a template authored with `data.quantity: 1000000` would
  // clone into a fortune. That is a CONTENT-authoring surface, not a code
  // one: `class` is a wizard-gated field, and
  // "can a template mint coins" is enumerated in
  // docs/slates/tech-debt/money-integrity-slate.md § the audit surface
  // (clone-a-coin, content packs, the CMS coin row) as that cycle's work.
  // Two arms: the applier's code provenance and its template lineage.
  // ⚠⚠ The template arm used to be the GLOB `/platform/idea/persistence/
  // *Hydrator`, and `lint:gates` does not resolve a plain `FromTemplate`
  // glob — so that arm was never verified by anything, on the method
  // that guards money, for as long as it existed. It names the one row
  // exactly now, and the gate check resolves it.
  SecurityPolicies.FromModule("/platform/idea/TemplateApplier", {
    includeSubclasses: true,
  }),
  SecurityPolicies.FromTemplate("/platform/idea/TemplateApplier"),
  // The stack mechanics: split subtracts what it hands out, merge sums what it
  // absorbs — both conserve by construction.
  SecurityPolicies.FromModule("/api/stackable#StackableApi", {
    includeSubclasses: false,
  }),
  SecurityPolicies.FromTemplate("/platform/idea/api/stackable"),
  // The cash faucet: `issueCash` sizes a freshly minted stack, and every mint
  // it performs is a logged `mint` leg through the conservation chokepoint.
  SecurityPolicies.FromModule("/api/banking#BankingApi", {
    includeSubclasses: false,
  }),
  SecurityPolicies.FromTemplate("/platform/idea/api/banking"),
);

export default class Coin extends CoinBase {
  static fieldMeta: FieldMeta = {
    currency: { persistent: true, stackIdentity: true },
    denomination: { persistent: true, stackIdentity: true },
  };

  /**
   * The currency this coin is money of. Unstamped (`""`) on a bare clone —
   * `issueCash` stamps it, and an unstamped coin cannot be valued.
   */
  public currency: string = "";

  /**
   * The coin's denomination: its **face value in whole units** (a 25 is a 25; never minor), which is
   * its identity within the currency (there is no name).
   */
  public denomination: number = 0;

  /**
   * ⚠⚠ The cash-side conservation gate — see {@link CoinQuantityMutators}.
   * Only the stack mechanics and the cash faucet may resize a money stack.
   */
  @CallSecurity(CoinQuantityMutators)
  @Final
  @Unshadowable
  public override setQuantity(n: number): void {
    super.setQuantity(n);
  }

  /** Inter-stuff read of the currency. */
  public getCurrency(): string {
    return this.currency;
  }

  /** Inter-stuff read of the denomination (face value in whole units). */
  public getDenomination(): number {
    return this.denomination;
  }

  /**
   * ⭐ A coin pile's mass is already the whole pile's ({@link getMass}), so
   * its room is its matter — not a stack's count × one unit (size and
   * carrying D2).
   */
  public override getVolumeM3(): number | null {
    return this.getMatterVolumeM3();
  }

  /**
   * The **stack's** total mass: the per-coin mass — derived from
   * `(currency, denomination)` ({@link Currency.perCoinMass},
   * currency-intrinsic like face value, NOT a worth on the good) — scaled
   * by the stack size. Deriving from preserved `stackIdentityField`s makes
   * mass correct across clone / split / merge without depending on the
   * stored `Tangible` mass, so a 25-value stack is always heavier per coin
   * than a pile of 1-value pieces of the same total. This is what flows
   * through the shipped `LoadBearing` tree-walk, so a large fortune
   * measurably blows past carry capacity — the honest-physics cash cap.
   *
   * ⚠ **Throws on an unstamped or unresolvable pair.** Valuation must never
   * guess: the retired `?? 1` fallback silently revalued high denominations
   * on an unmigrated rename, and the conservation audit passed anyway
   * because it recomputed from the same broken lookup.
   */
  public override getMass(): Quantity<"kg"> {
    return Currency.perCoinMass(this.currency, this.denomination).scale(
      this.getQuantity()
    );
  }

  /**
   * How the stack presents — derived from `(currency, denomination)`, or
   * the issuer's chosen `label` when it named its coins.
   *
   * ⚠ **The asymmetry with {@link getMass} is deliberate**: presentation
   * degrades to a blank rather than throwing, because an unstamped coin
   * must never crash a `look`; valuation throws, because it must never lie.
   */
  public override getShortDescription(): string {
    try {
      return Currency.describeDenomination(this.currency, this.denomination);
    } catch {
      return "blank coin";
    }
  }

  /**
   * The counted form — `"4 5-zorkmid pieces"`.
   *
   * ⭐ The wart this used to work around is **gone**: a description was a
   * string with an article typed into it, so a stack read *"4 a red
   * apples"* and every host that counted had to opt out by hand. A
   * description is a stem now and `NounPhrase.render()` drops the article
   * whenever the count is not 1. This override survives for the real
   * reason — `"piece"` pluralizes irregularly enough to be worth saying
   * — not to dodge a doubled article.
   */
  public getPluralForm(): string {
    let singular = "";
    try {
      singular = String(
        Currency.describeDenomination(this.currency, this.denomination) ?? ""
      );
    } catch {
      singular = "";
    }
    if (!singular) return "coins";
    return `${GrammarApi.withoutArticle(singular)}s`;
  }

  /**
   * Keywords gain the currency vocabulary — ⚠ **including the ones the
   * description used to supply for free.**
   *
   * The `Perceptible` pool tokenized `getShortDescription()` until
   * 2026-09-11, so `"a 25-zorkmid piece"` yielded `25-zorkmid` and
   * `piece` on its own, and that is what makes a 25-value stack
   * separately addressable from a 1-value one at the parser. Keywords
   * are authored now — and a coin's description is **computed at
   * runtime from its denomination**, so there is no row an author could
   * write them in. This override is where they come from instead.
   */
  public override getKeywords(viewer?: Stuff): string[] {
    const base = super.getKeywords(viewer);
    if (!this.currency || !Currency.has(this.currency)) return base;
    const record = Currency.of(this.currency);
    const described = this.getShortDescription()
      .split(/\s+/)
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t.length > 1);
    return [...new Set([...base, ...described, record.unit, record.plural])];
  }
}
