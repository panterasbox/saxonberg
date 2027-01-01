/**
 * ForSaleMixin — ⭐ **a thing that has something for sale**:
 * the ONE protocol `buy` speaks. `buy <thing>` binds the thing in front
 * of you that composes this, asks it which of the sellers standing here
 * offers the word (`sellerFor`), and hands that seller the whole sale
 * (`sell`) — every refusal comes back in words, before any money moves.
 * The controller narrows by this mixin and nothing else, so a new way of
 * selling is a new implementer and never a new branch in `buy`.
 *
 * Shipped implementers:
 *   - **the consignment shelf** (`ConsignmentShelfMixin`) — a good a
 *     consignor left there, sold at their ask;
 *   - **the shop counter** (`Stock`) — goods off its shelf, and a priced good
 *     its house owns lying in its room (a boat on the shingle: too big for
 *     any shelf, sold where she lies);
 *   - **the yard's hull book** (`/system/transport/thing/HullBook`) — title
 *     to a ship from a finite list of hulls on the stocks.
 *
 * ⚠ Worth lives on the OFFER (Law 1) and a sale settles through
 * `EmploymentApi.settleSale` to a venue its house operates — an implementer
 * never invents a payment path. ⛔ Not a price list: `PricedOfferMixin` is
 * the price map a menu, a tariff and a counter share; this is the act.
 */

import type { MixinConstructor } from "../mixin";
import type { Stuff } from "../stuff/Stuff";
import type { Note } from "@saxonberg/types";
import type { SettlementReceipt } from "../../api/banking";
import { BankingApi } from "../../api/banking";
import { MixinApi } from "../../api/mixin";
import { StuffApi } from "../../api/stuff";
import { Mml } from "../../api/mml";
import { Refusal } from "../errors";

/** One sale, as `buy` hands it to the seller. */
export interface SaleRequest {
  /** Who is buying — the one who typed `buy`. */
  buyer: Stuff;
  /** What they asked for, as they typed it. */
  word: string;
  /**
   * Ask the buyer a question in words (a ship's name) — rejects when they
   * will not answer. `null` when there is nobody to ask (a scripted caller).
   */
  ask: ((question: string) => Promise<string>) | null;
  /**
   * ⭐ How many they asked for (`buy flour 2`) — default 1. A seller that
   * can sell several prices and hands over that many (a short shelf sells
   * what it holds and says so); one that cannot REFUSES a count over 1 in
   * words ({@link ForSale.singleRefusal}) — never sells one and says nothing.
   */
  count?: number;
  /**
   * The size they asked for (`buy canvas-shoes --size 4`); unset, a sized
   * good is chosen for the buyer. A seller with no sizes of what was asked
   * for refuses one, as it does a count ({@link ForSale.singleRefusal}).
   */
  size?: string;
}

/** How a sale ended: what the buyer and the room are told, or the refusal. */
export type SaleOutcome =
  | { ok: true; self: Mml; peers: Mml }
  | {
      ok: false;
      line: Mml;
      note: Note;
    };

export interface ForSale {
  /** ⭐ Does this offer what `word` names — even if none is left to sell today? */
  offers(word: string): boolean;
  /**
   * The seller standing here that offers `word`: this one when it does,
   * else another `ForSale` in the same place that does, else this one (whose
   * refusal then names the good). A market square holds several stalls.
   */
  sellerFor(word: string): Stuff & ForSale;
  /** ⭐ The whole sale — every refusal returned, before any money moves. */
  sell(sale: SaleRequest): Promise<SaleOutcome>;
  /**
   * Whom a purchase is for: the live Business whose operating account the
   * receipt routed from (a purchasing holder ran `wallet use house`), else
   * the buyer. Cash always buys personally.
   */
  purchaserOf(buyer: Stuff, receipt: SettlementReceipt): Promise<Stuff>;
  /**
   * ⭐ What a seller of one-of-a-kind goods refuses in a sale (a consigned
   * piece, a hull, a boat where she lies): more than one of it, or a size —
   * worded by the `count-not-taken` and `no-such-size` rows at emit — else
   * `null`. The seller THROWS what this answers (a `Refusal`, the response
   * envelope's refused path); nothing is sold.
   */
  singleRefusal(sale: SaleRequest): Refusal | null;
  /**
   * ⭐ The house a buyer would pay for, read BEFORE money moves: the live
   * Business whose account the acting wallet routes from (the buyer ran
   * `wallet use house`), else null — a person on their own money or coin.
   * The pre-settle twin of {@link purchaserOf}, over the same owner read.
   */
  payingHouse(buyer: Stuff): Promise<Stuff | null>;
}

export function ForSaleMixin<TBase extends MixinConstructor<Stuff>>(Base: TBase) {
  class ForSaleMixin extends Base implements ForSale {
    static _mixinName: string = "ForSaleMixin";

    /** @hook Override: what this sells. Default: nothing. */
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    public offers(_word: string): boolean {
      return false;
    }

    public sellerFor(word: string): Stuff & ForSale {
      const self = this as unknown as Stuff & ForSale;
      if (this.offers(word)) return self;
      const here = MixinApi.isContainable(self) ? self.getContainer() : null;
      if (here === null || !MixinApi.isContainer(here)) return self;
      for (const other of here.getContents() as Stuff[]) {
        if (other !== self && MixinApi.isForSale(other) && other.offers(word)) return other;
      }
      return self;
    }

    /** @hook Override: the sale. Default: nothing is sold here. */
    public async sell(sale: SaleRequest): Promise<SaleOutcome> {
      return {
        ok: false,
        line: Mml.compose`"${sale.word}" isn't for sale here.`,
        note: { kind: "controller-rejected", reason: "not-on-shelf", detail: sale.word },
      };
    }

    /** @nothing one piece in no particular size asks nothing special of the seller. */
    public singleRefusal(sale: SaleRequest): Refusal | null {
      if (sale.size !== undefined) return new Refusal("no-such-size", { size: sale.size, good: sale.word });
      if ((sale.count ?? 1) <= 1) return null;
      return new Refusal("count-not-taken", { seller: (this as unknown as Stuff).getPresentation() });
    }

    public async purchaserOf(buyer: Stuff, receipt: SettlementReceipt): Promise<Stuff> {
      if (receipt.method !== "credential" || !receipt.accountId) return buyer;
      return (await ForSaleMixin.houseOwning(receipt.accountId, buyer)) ?? buyer;
    }

    public async payingHouse(buyer: Stuff): Promise<Stuff | null> {
      const accountId = BankingApi.activeCredential()?.getActiveAccount() ?? null;
      return accountId ? ForSaleMixin.houseOwning(accountId, buyer) : null;
    }

    /** The live Business that pays from `accountId`, when it is not the buyer. */
    private static async houseOwning(accountId: string, buyer: Stuff): Promise<Stuff | null> {
      const ownerKey = await BankingApi.ownerKeyOf(accountId);
      if (!ownerKey || ownerKey === buyer.getIdentityPath()) return null;
      const live = StuffApi.findByTemplatePath(ownerKey);
      if (live && MixinApi.isBusiness(live)) return live;
      // A ground's coffers are no one house's: it is the one they buy for there.
      for (const house of MixinApi.isEmployed(buyer) ? await buyer.buysFor() : []) {
        if ((await BankingApi.standingAccountOf(house.getAccountPath())) === accountId) return house;
      }
      return null;
    }
  }
  return ForSaleMixin;
}
