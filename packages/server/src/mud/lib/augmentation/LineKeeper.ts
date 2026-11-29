/**
 * LineKeeper — **the shape the Exchange answers**, declared in the kernel so
 * a person's line never imports a pack.
 *
 * The Exchange build (aether-devices-slate § 12): every player has a line —
 * their apps, licenses and aether credentials. The live line is a kernel
 * object (`AetherLine`), stood up for every player body by the kernel's
 * `Avatar`, so `dm`, `pay` and `wallet` need no pack. Keeping the RECORD of
 * it, running the works the apps ride on, and selling an app are the
 * Exchange's — a `/system/` pack — and meet the kernel over this shape, the
 * way `teleport` meets `TravelNode`.
 *
 * With no keeper standing, a line is a **session line**: free listings
 * install, a priced one is refused `no-exchange`, and nothing is filed.
 *
 * One implementer by design (`ExchangeWorks`): the alternative is the kernel
 * naming `/system/exchange`. Found by the setting `exchange.worksPath`.
 */

import type { Stuff } from '../stuff/Stuff';
import type { MixinConstructor } from '../mixin';
import { Refusal } from '../errors';
import type { SerializedCredential } from '../credential/Credential';
import type { SettlementReceipt } from '../banking/Charge';
import type { Money } from '../banking/Money';

/** The Exchange's book about one person's line — the `line` document's data. */
export interface LineRecord {
  /** Whose line: the person's identity path. */
  subscriber: string;
  /** The app row paths installed on the line. */
  installedApps: string[];
  /** Every credential the line holds, serialized. */
  credentials: SerializedCredential[];
}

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

/** The public shape of a line keeper. */
export interface LineKeeper {
  /** The filed record for `key`, or `null` when none is filed. */
  readLine(key: string): Promise<LineRecord | null>;
  /** File `record` under `key`. */
  fileLine(key: string, record: LineRecord): Promise<void>;
  /** Delete the record under `key` (account deletion). */
  closeLine(key: string): Promise<void>;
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

export function LineKeeperMixin<TBase extends MixinConstructor<Stuff>>(Base: TBase) {
  return class LineKeeperMixin extends Base implements LineKeeper {
    static _mixinName: string = 'LineKeeperMixin';
    static _mixinKind = 'protocol' as const;

    /** @hook The filed record; the default files nothing. */
    public async readLine(_key: string): Promise<LineRecord | null> {
      return null;
    }

    /** @hook File a record; the default keeps nothing. */
    public async fileLine(_key: string, _record: LineRecord): Promise<void> {
      return;
    }

    /** @hook Close a record; the default has none. */
    public async closeLine(_key: string): Promise<void> {
      return;
    }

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
