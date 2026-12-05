/**
 * Exchange — **the Exchange**: the phone company and app store, a `Business`
 * (everything is a business) whose works the apps ride on and which settles
 * the sale of an app (the Exchange build, aether-devices-slate § 12).
 *
 * A person's apps and credentials are the person's own (`HasLineMixin`, on
 * the body's snapshot). The kernel meets the Exchange through this one
 * object, over the kernel protocol `AppWorksMixin` (found by the setting
 * `exchange.worksPath`) — the way `teleport` meets a TPA node over
 * `TravelNode`. The kernel never names `/system/exchange`.
 *
 * ⭐ One object (owner, review of !742): the Business that takes the cut IS
 * the works. It was two rows — a plain `Business` and an `ExchangeWorks`
 * pointing back at it through an `authority` field — copied from the TPA's
 * shape, where the network's nodes really are separate things placed in the
 * world. The Exchange's works are its own state, so they live on it
 * (`CarrierBusiness` is the precedent for a pack's own Business class).
 *
 * ## The works
 *
 * Up or down (`setWorksUp`). While down every app but Messages refuses with
 * that reason; Messages rides the field itself and never asks. Nothing in
 * the game sets it yet — the works go on the grid with the power-generation
 * build (§ 12.4) — so it is not persisted, and a restart brings them up.
 *
 * ## The sale
 *
 * One charge from the buyer's payment credential (coin cannot cross the
 * aether): the publisher's operating account takes the main leg; the
 * Exchange's cut, `min(price, base + floor(price × rate))` — the TPA network
 * fee's formula — goes to the Exchange's operating account, less the
 * makers' royalty, `floor(cut × royaltyRate)`, divided equally among the
 * corpos whose carriers the line reached the buyer through and paid into
 * each maker's treasury at the Exchange's own bank. A carrier with no maker
 * earns nothing; its share, and any remainder, stays with the Exchange.
 */

import BusinessEntity from "@saxonberg/server/mud/platform/idea/Business";
import { AppWorksMixin, type AppSale } from "@saxonberg/server/mud/lib/augmentation/AppWorks";
import { Refusal, type VetoResult } from "@saxonberg/server/mud/lib/errors";
import { AppApi } from "@saxonberg/server/mud/api/app";
import { AppSettingKeys } from "@saxonberg/server/mud/lib/config/AppSettings";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import { BankingApi } from "@saxonberg/server/mud/api/banking";
import { EmploymentApi } from "@saxonberg/server/mud/api/employment";
import type { Stuff, EvictionContext } from "@saxonberg/server/mud/lib/stuff/Stuff";
import type { Charge, RemittanceSplit, SettlementReceipt } from "@saxonberg/server/mud/lib/banking/Charge";
import { Money } from "@saxonberg/server/mud/lib/banking/Money";

/** A numeric dial, read at the sale; an unset or unwarmed one reads `fallback`. */
function dial(key: string, fallback: number): number {
  try {
    const n = Number(AppApi.setting(key));
    return Number.isFinite(n) ? n : fallback;
  } catch {
    // @quiet settings unwarmed (unit fixtures): the dial's fallback.
    return fallback;
  }
}

export default class Exchange extends AppWorksMixin(BusinessEntity) {
  /** Up or down. Runtime only: nothing sets it in the game yet, and a restart brings the works up. */
  private _worksUp = true;

  public isWorksUp(): boolean {
    return this._worksUp;
  }

  /** The stage seam and, later, the grid's: bring the works down or up. */
  public setWorksUp(value: boolean): void {
    this._worksUp = value === true;
  }

  /** The works' up-or-down state is held here — never evicted. */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: "the Exchange holds the works' state" };
  }

  /* ───────────── the works ───────────── */

  /** @nothing the works are up: nothing stops the app. */
  public override worksRefusal(app: string): Refusal | null {
    return this._worksUp ? null : new Refusal("/system/exchange/reasons/works-down", { app });
  }

  /* ───────────── the sale ───────────── */

  public override async sell(sale: AppSale): Promise<SettlementReceipt> {
    const price = sale.price.minor;
    const publisher = await this.operatingAccount(sale.publisher);
    const exchange = await EmploymentApi.operatingAccountOf(this).catch(() => null);
    if (publisher === null || exchange === null) {
      throw new Refusal("no-exchange", { app: sale.listing });
    }
    // The base is a dial in whole zorkmids; the cut is minor (D14).
    const base = BankingApi.money(Math.max(0, Math.floor(dial(AppSettingKeys.exchangeCutBase, 0)))).minor;
    const rate = Math.max(0, dial(AppSettingKeys.exchangeCutRate, 0));
    const royaltyRate = Math.min(1, Math.max(0, dial(AppSettingKeys.exchangeRoyaltyRate, 0)));
    const cut = Math.min(price, base + Math.floor(price * rate));
    const royalty = Math.floor(cut * royaltyRate);
    const share = sale.makers.length > 0 ? Math.floor(royalty / sale.makers.length) : 0;
    const splits: RemittanceSplit[] = [];
    let paidOn = 0;
    if (share > 0) {
      const bank = this.getBanksAt();
      for (const corpo of sale.makers) {
        const treasury = await BankingApi.ensureCorpoTreasury(corpo, bank, sale.price.currency);
        if (treasury === publisher || treasury === exchange) continue;
        splits.push({ accountId: treasury, amount: Money.of(share, sale.price.currency), category: "fee" });
        paidOn += share;
      }
    }
    const kept = cut - paidOn;
    if (kept > 0 && exchange !== publisher) {
      splits.unshift({ accountId: exchange, amount: Money.of(kept, sale.price.currency), category: "fee" });
    }
    const charge: Charge = {
      amount: sale.price,
      reason: sale.reason,
      presented: true,
      payeeAccountId: publisher,
      category: "sales",
      splits,
    };
    return BankingApi.settle(charge, { kind: "credential" });
  }

  /** The operating account of the Business at `path`, or `null`. */
  private async operatingAccount(path: string): Promise<string | null> {
    if (!path) return null;
    const business = await StuffApi.singleton<Stuff>(path).catch(() => null);
    if (!business || !MixinApi.isBusiness(business)) return null;
    return EmploymentApi.operatingAccountOf(business).catch(() => null);
  }
}
