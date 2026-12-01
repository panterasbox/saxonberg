/**
 * AppWorks — **the shape the Exchange's works answer**, declared in the kernel
 * so a person's line never imports a pack (the Exchange build, re-planned W9).
 *
 * A person's apps and credentials are the person's own (`HasLineMixin`). What
 * belongs to the Exchange — a `/system/` pack — is the WORKS the apps ride on
 * (up or down; Messages rides the field itself and never asks) and the SALE
 * of an app (the publisher's leg, the Exchange's cut, the carriers' makers'
 * royalty). They meet the kernel over this shape, the way `teleport` meets a
 * TPA node over `TravelNode`. With no works standing, free apps install and a
 * priced one is refused `no-exchange`.
 *
 * One implementer by design (the exchange pack's `Exchange`, a Business): the alternative is the kernel
 * naming `/system/exchange`. Found by the setting `exchange.worksPath`.
 */

import type { Stuff } from '../stuff/Stuff';
import type { MixinConstructor } from '../mixin';
import { Refusal } from '../errors';
import type { SettlementReceipt } from '../banking/Charge';
import type { Money } from '../banking/Money';

/** One sale the Exchange settles: who pays, for what, and who earns. */
export interface AppSale {
  /** The listing key sold (`testbed-notes`). */
  listing: string;
  /** The price, in the payer's currency. */
  price: Money;
  /** The publisher's Business row path — paid the main leg. */
  publisher: string;
  /** The corpo keys of the carriers the line reached through at the sale. */
  makers: readonly string[];
  /** The memo on every leg. */
  reason: string;
}

/** The public shape of the works. */
export interface AppWorks {
  /**
   * Why the works will not run the app named `app` now (`works-down`), or
   * `null`. Messages rides the field and never asks.
   */
  worksRefusal(app: string): Refusal | null;
  /**
   * Settle one sale from the acting person's payment credential: the
   * publisher's leg, the Exchange's cut and the makers' royalty, one charge.
   * Throws the settlement's `Refusal` when it cannot clear.
   */
  sell(sale: AppSale): Promise<SettlementReceipt>;
}

export function AppWorksMixin<TBase extends MixinConstructor<Stuff>>(Base: TBase) {
  return class AppWorksMixin extends Base implements AppWorks {
    static _mixinName: string = 'AppWorksMixin';
    static _mixinKind = 'protocol' as const;

    /** @hook @nothing the default works are always up. */
    public worksRefusal(_app: string): Refusal | null {
      return null;
    }

    /** @hook Settle a sale; the default sells nothing. */
    public async sell(_sale: AppSale): Promise<SettlementReceipt> {
      throw new Refusal('no-exchange', {});
    }
  };
}
