/**
 * Consignment — the store's brokerage layer over **real ownership**. A
 * consigned good moves *custody* to the shop's shelf while its owner-stamp
 * stays with the consignor (custody ≠ ownership, the whole point of the
 * chattel core). The `ConsignmentListing` is a brokerage record — ask price,
 * who to pay, which good — NOT an ownership pointer: "whose is it" is always
 * answered by `ChattelApi.ownerOf`, never by the listing.
 *
 * `ConsignmentShelfMixin` holds the listing registry. Its host composes
 * `Persistable` (see `ConsignmentShelf`), which is **load-bearing, not
 * incidental**: it is what lets a consigned player-owned good and its
 * `_chattelId` survive a relog while in the shop's custody — a transient
 * shelf would drop consigned items on a server bounce.
 *
 * ⭐ A consignment shelf is one implementer of `buy`'s offer protocol
 * (`ForSaleMixin`): it offers what it holds a live
 * listing for, and sells it at the consignor's ask — settle, split the
 * remainder to the consignor, transfer the title. `Stock` (which composes
 * this) adds its own shelf goods on top.
 */

import { MaterialApi } from "../../api/material";
import type { MixinConstructor, FieldMeta } from "../mixin";
import type { Stuff } from "../stuff/Stuff";
import type { Container } from "../spatial/Container";
import type { Containable } from "../spatial/Containable";
import { MixinApi } from "../../api/mixin";
import { ContainmentApi } from "../../api/containment";
import { EmploymentApi } from "../../api/employment";
import { BankingApi, Money } from "../../api/banking";
import type { RemittanceSplit, SettlementReceipt } from "../../api/banking";
import { AppApi } from "../../api/app";
import { AppSettingKeys } from "../config/AppSettings";
import { Mml } from "../../api/mml";
import { ForSaleMixin } from "./ForSale";
import type { ForSale, SaleOutcome, SaleRequest } from "./ForSale";
import { HeldGoodsMixin } from "./HeldGoods";
import type { HeldGood, HeldGoodsShelf, ReleaseRefusal } from "./HeldGoods";
import { Freshness } from "../material/Freshness";
import type { Chattel } from "../chattel/Chattel";
import type { ActOutcome, ActRefusal } from "../craft/ActPlan";
import { AccessApi } from "../../api/access";
import { ContractApi } from "../../api/contract";
import { ContentError, Refusal } from "../errors";
import { DiagnosticApi } from "../../api/diagnostics";
import type { BusinessStuff } from "../../api/employment";
import { CategoryMeasure } from "../employment/CategoryMeasure";
import type { ParLine } from "../employment/ParLine";

/** {@link ConsignmentShelfMixin}'s supplier-terms payer: the house operating the counter, and its account. */
interface TermsPayer {
  business: BusinessStuff;
  account: string;
  venuePath: string;
}

/** Why `consignBy` refused — each a gate of the shelf's, in order. */
export type ConsignRefusal =
  | ActRefusal<"worn" | "unsplittable" | "not-owner" | "bound" | "no-account" | "turned">
  | ActRefusal<"over-cap", { cap: number }>;

/** What `consignBy` did: the lot listed, what stayed in hand, the basis. */
export type ConsignAnswer =
  | ActOutcome<{ listed: Stuff & Containable; kept: number; basis: ListingBasis }>
  | ConsignRefusal;

/**
 * The basis a good sits on a counter under (economic bootstrap D11).
 * `consignment`: the consignor's own ask; the shop takes a commission at
 * sale. `terms`: supplier terms — the SHOP sets the ask and keeps the
 * margin; `askMinor` is what the supplier is OWED at sale (title retained
 * until paid). Rung 0 of the credit ladder: consignment grown up.
 */
export const LISTING_BASES = ["consignment", "terms"] as const;
export type ListingBasis = (typeof LISTING_BASES)[number];

/** A consignment listing — a held good offered for **sale** at a price. */
export interface ConsignmentListing extends HeldGood {
  /** The asking price (consignment) or the supplier's price owed at sale (terms), in minor units. */
  askMinor: number;
  /** The basis it sits here under; absent on a row written before the bootstrap reads as `consignment`. */
  basis?: ListingBasis;
}

/**
 * The listing-registry surface — the held-goods base plus the **sale**
 * layer (the ask + the per-consignor cap). A coat-check rack composes only
 * {@link HeldGoodsShelf}; a store shelf composes this.
 */
export interface ConsignmentShelf extends HeldGoodsShelf, ForSale {
  /**
   * The authored per-shelf listing cap, or null to ride the global
   * `retail.consignment.listingCap`. A market stall selling LOOSE
   * produce means dozens of listings per seller, so the stall authors a
   * generous cap — an authored, per-venue fact, never a global raise
   * that leaks to every shelf.
   */
  getListingCapOverride(): number | null;
  setListingCapOverride(value: number | null): void;
  recordListing(
    itemChattelId: string,
    consignorKey: string,
    askMinor: number,
    basis?: ListingBasis,
  ): ConsignmentListing;
  removeListing(itemChattelId: string): void;
  listingFor(itemChattelId: string): ConsignmentListing | null;
  listingsOf(consignorKey: string): ConsignmentListing[];
  /** Every live listing on the shelf, any consignor, any basis. */
  allListings(): ConsignmentListing[];
  activeListingCount(consignorKey: string): number;
  /** A shelf good, matched by keyword, that carries a live listing. */
  resolveConsigned(keyword: string): (Stuff & Containable) | null;
  /**
   * ⭐⭐ `actor` lists one unit of `item` at `askMinor` (controller-
   * liquidity D9, C63): every gate is the shelf's — the title rule shared
   * with reclaim (`mayDisposeOf`), the payout account, the cap, the turned
   * good — and every refusal comes before the split, the stamp or the move.
   */
  consignBy(actor: Stuff, item: Stuff & Containable, askMinor: number): Promise<ConsignAnswer>;
  /** What an ask means here — the consignor's own price, or the supplier's terms. @hook */
  listingBasis(): ListingBasis;
  /**
   * ⭐ One piece of a par `line` as this counter sells it now (front-page
   * D31, D35): its posted price (minor) and how much of the line one piece
   * holds — the line's exemplar first (the buying house's choice of *which*
   * gin), else the piece of the category cheapest by what it holds. Null
   * when the counter sells nothing of the line: nobody could buy it here.
   * The keeper's order and the house's opening orders price through this.
   */
  pieceFor(line: ParLine): CounterPiece | null;
  /**
   * The line this counter keeps itself that `item` would fill, when it is
   * short of it: its key, and who usually supplies it. Null for a counter that
   * keeps no lines. @hook
   */
  shortLineFor(item: Stuff): { key: string; supplier: string } | null;
}

/** What {@link ConsignmentShelf.pieceFor} answers: a piece's price and what it holds of the line. */
export interface CounterPiece {
  /** The posted price of one piece, minor units. */
  priceMinor: number;
  /** How much of the line one piece holds, in the line's unit (a bag of ten limes holds ten). */
  holds: number;
}

/** Any fixture that brokers listings — a `ConsignmentShelf`, or a `Stock` counter. */
export type ShelfStuff = Stuff & Container & ConsignmentShelf;

export function ConsignmentShelfMixin<TBase extends MixinConstructor<Stuff>>(
  Base: TBase,
) {
  class ConsignmentShelfMixin
    extends HeldGoodsMixin(ForSaleMixin(Base))
    implements ConsignmentShelf
  {
    static _mixinName = "ConsignmentShelfMixin";

    static fieldMeta: FieldMeta = {
      listingCapOverride: { persistent: true, authorable: true },
      tradeOnly: { persistent: true, authorable: true },
    };

    // Re-surface the inherited HeldGoodsShelf members for TS — a
    // mixin-extends-mixin composition doesn't propagate the base instance
    // type through the generic. `declare` emits no runtime code; the real
    // members come from `HeldGoodsMixin` at runtime.
    declare heldGoods: HeldGood[];
    declare recordHolding: HeldGoodsShelf["recordHolding"];
    declare removeHolding: HeldGoodsShelf["removeHolding"];
    declare keepForOwner: HeldGoodsShelf["keepForOwner"];
    declare unfinishedFor: HeldGoodsShelf["unfinishedFor"];
    declare finishedFor: HeldGoodsShelf["finishedFor"];
    declare handToOwner: HeldGoodsShelf["handToOwner"];
    declare holdingFor: HeldGoodsShelf["holdingFor"];
    declare holdingsOf: HeldGoodsShelf["holdingsOf"];
    declare countHeld: HeldGoodsShelf["countHeld"];
    declare resolveHeld: HeldGoodsShelf["resolveHeld"];
    declare resolveHeldFor: HeldGoodsShelf["resolveHeldFor"];
    declare actingHouseOf: HeldGoodsShelf["actingHouseOf"];
    declare mayDisposeOf: HeldGoodsShelf["mayDisposeOf"];
    declare accepts: HeldGoodsShelf["accepts"];
    declare checkIn: HeldGoodsShelf["checkIn"];
    declare purchaserOf: ForSale["purchaserOf"];
    declare payingHouse: ForSale["payingHouse"];
    declare sellerFor: ForSale["sellerFor"];
    declare singleRefusal: ForSale["singleRefusal"];

    /** Authored per-shelf cap; null = the global dial. See the getter. */
    public listingCapOverride: number | null = null;

    /**
     * ⭐ Pieces claimed by a sale in flight, by the good's `stuffId`
     * (money-sweep D3). Runtime: a claim lives exactly as long as the sale
     * that made it.
     */
    private _claimedPieces: Map<string, number> = new Map();

    /** The pieces of `item` no sale in flight has claimed — a heap's count, else one. */
    protected unclaimedPieces(item: Stuff): number {
      const pieces = MixinApi.isStackable(item) ? item.getQuantity() : 1;
      return pieces - (this._claimedPieces.get(item.stuffId) ?? 0);
    }

    /**
     * ⭐⭐ Claim before the money (money-sweep D3): `count` pieces of `item`
     * are set aside for one sale, synchronously, so a second buyer of the
     * last one is told so before either pays. False: not that many are left.
     */
    protected claimPieces(item: Stuff, count = 1): boolean {
      if (count <= 0 || this.unclaimedPieces(item) < count) return false;
      this._claimedPieces.set(item.stuffId, (this._claimedPieces.get(item.stuffId) ?? 0) + count);
      return true;
    }

    /**
     * ⭐ A good a sale in flight has claimed (any of its pieces) is not
     * handed back: the buyer's money is on its way, and the good is theirs
     * the moment it lands (money-sweep finalize — a consignor reclaiming
     * mid-sale took the good the buyer was paying for).
     *
     * @hook overrides the custody base's yes.
     */
    public releases(item: Stuff): ReleaseRefusal | null {
      return (this._claimedPieces.get(item.stuffId) ?? 0) > 0
        ? { ok: false, reason: "sold-just-now" }
        : super.releases(item);
    }

    /** The sale that claimed `count` pieces of `item` is over — committed or refused. */
    protected releasePieces(item: Stuff, count = 1): void {
      const left = (this._claimedPieces.get(item.stuffId) ?? 0) - count;
      if (left > 0) this._claimedPieces.set(item.stuffId, left);
      else this._claimedPieces.delete(item.stuffId);
    }

    /**
     * ⭐ The counter sells to the TRADE only (eternal-city D1): a buyer
     * whose wallet routes from a house's account is served; a person on
     * their own money or coin is refused with the row's `skin.tradeOnly`
     * line, before anything resolves or settles. Off by default.
     */
    public tradeOnly = false;

    /**
     * A trade-only counter's refusal is its machine's own line — a row that
     * sets `tradeOnly` and writes none is a content error, never a silent
     * default (eternal-city D3). `Stock` asks at create; every sale asks too,
     * so a host with no create check still fails loudly, never silently.
     */
    protected requireTradeLine(): void {
      if (this.tradeOnly && this.skinLine("tradeOnly") === "") {
        const self = this as unknown as Stuff;
        throw new ContentError(
          self.getTemplatePath() ?? "",
          "skin.tradeOnly",
          "a trade-only counter must write its refusal line (skin.tradeOnly)",
        );
      }
    }

    /** The counter's own authored line for `key`, or "" — a shelf with no attendant writes none. */
    private skinLine(key: string): string {
      const self = this as unknown as Stuff;
      return MixinApi.isAttendant(self) ? self.getSkin(key) : "";
    }

    /**
     * ⭐ The trade-only gate (D1/D2): null when this buyer may buy here,
     * else the refusal. Asked by every `sell` after its closed check and
     * before anything resolves or settles; no money moves on a refusal.
     *
     * @nothing the buyer may buy here: there is nothing to refuse.
     */
    protected async tradeRefusal(sale: SaleRequest): Promise<SaleOutcome | null> {
      if (!this.tradeOnly) return null;
      this.requireTradeLine();
      if ((await this.payingHouse(sale.buyer)) !== null) return null;
      return this.refused(Mml.text(this.skinLine("tradeOnly")), "trade-only", sale.word);
    }

    /**
     * Settle a sale at this counter. A trade-only counter takes the house's
     * account and nothing else: settlement falls back to cash, so a house
     * buyer whose account cannot cover the price is answered by the shipped
     * broke line (a null here), never served on coin (D2).
     */
    protected async settleHere(
      buyer: Stuff,
      amountMinor: number,
      taxableMinor: number,
      splits: RemittanceSplit[] = [],
      good?: Stuff,
    ): Promise<{ tail: string; receipt: SettlementReceipt } | null> {
      const venuePath = (this as unknown as Stuff).getIdentityPath();
      if (this.tradeOnly) {
        const house = venuePath ? await EmploymentApi.ensureOperatorAt(venuePath) : null;
        const till = house ? await BankingApi.standingAccountOf(house.getAccountPath()) : null;
        const quote = await BankingApi.quoteSettle(buyer, Money.of(amountMinor, BankingApi.compactCurrency()), null, till);
        if (quote?.by !== "credential") return null;
      }
      return EmploymentApi.settleSale(venuePath, amountMinor, taxableMinor, "a purchase", splits, good);
    }

    public getListingCapOverride(): number | null {
      return this.listingCapOverride;
    }

    public setListingCapOverride(value: number | null): void {
      this.listingCapOverride =
        typeof value === "number" && Number.isFinite(value) && value >= 0
          ? Math.floor(value)
          : null;
    }

    /** Record a holding and offer it for sale at `askMinor` — a listing
     * is a held good with an ask (the sale layer over custody). */
    public recordListing(
      itemChattelId: string,
      consignorKey: string,
      askMinor: number,
      basis: ListingBasis = "consignment",
    ): ConsignmentListing {
      const listing = this.recordHolding(
        itemChattelId,
        consignorKey,
      ) as ConsignmentListing;
      listing.askMinor = askMinor;
      listing.basis = basis;
      return listing;
    }

    public allListings(): ConsignmentListing[] {
      return [...this.heldGoods] as ConsignmentListing[];
    }

    public removeListing(itemChattelId: string): void {
      this.removeHolding(itemChattelId);
    }

    public listingFor(itemChattelId: string): ConsignmentListing | null {
      return this.holdingFor(itemChattelId) as ConsignmentListing | null;
    }

    public shortLineFor(_item: Stuff): { key: string; supplier: string } | null {
      return null;
    }

    /** See {@link ConsignmentShelf.pieceFor}. */
    public pieceFor(line: ParLine): CounterPiece | null {
      let best: (CounterPiece & { exemplar: boolean }) | null = null;
      for (const item of (this as unknown as Stuff & Container).getContents() as Stuff[]) {
        const holds = ConsignmentShelfMixin.holdsOf(item, line);
        if (holds <= 0) continue;
        const priceMinor = this.postedPriceOf(item);
        if (priceMinor === null || priceMinor <= 0) continue;
        const exemplar = line.exemplar !== "" && item.getTemplatePath() === line.exemplar;
        const better =
          best === null ||
          (exemplar && !best.exemplar) ||
          (exemplar === best.exemplar && priceMinor / holds < best.priceMinor / best.holds);
        if (better) best = { priceMinor, holds, exemplar };
      }
      return best === null ? null : { priceMinor: best.priceMinor, holds: best.holds };
    }

    /**
     * How much of `line` one piece holds — itself, and what is in it (a bag
     * of ten limes is ten limes; the bag is paper), by the measure the
     * stock sheet sums.
     */
    private static holdsOf(item: Stuff, line: ParLine): number {
      let holds = CategoryMeasure.contribution(item, line.category, line.unit);
      if (MixinApi.isContainer(item)) {
        for (const inner of item.getContents() as Stuff[]) holds += ConsignmentShelfMixin.holdsOf(inner, line);
      }
      return Math.round(holds * 1000) / 1000;
    }

    /** What this counter asks for a piece on it: a consignor's ask — a counter with posted prices asks its own first. */
    protected postedPriceOf(item: Stuff): number | null {
      if (!MixinApi.isChattel(item)) return null;
      return this.listingFor(item.getChattelId())?.askMinor ?? null;
    }

    public listingsOf(consignorKey: string): ConsignmentListing[] {
      return this.holdingsOf(consignorKey) as ConsignmentListing[];
    }

    public activeListingCount(consignorKey: string): number {
      return this.countHeld(consignorKey);
    }

    public resolveConsigned(keyword: string): (Stuff & Containable) | null {
      // ⭐ A listing a sale in flight has claimed is not the one a second
      // buyer means when another matches their word (money-sweep W5): they
      // get the other. Only with none left do they find the claimed one —
      // and are told it just sold.
      return this.resolveHeld(keyword, (item) => this.unclaimedPieces(item) > 0);
    }

    /* ──────────────── the offer protocol (`buy`) ──────────────── */

    /** ⭐ A shelf offers what it holds a live listing for. */
    public offers(word: string): boolean {
      return this.resolveConsigned(word) !== null;
    }

    /** ⭐ Sell a consigned good off this shelf at its listing. */
    public async sell(sale: SaleRequest): Promise<SaleOutcome> {
      const trade = await this.tradeRefusal(sale);
      if (trade) return trade;
      const item = this.resolveConsigned(sale.word);
      if (item === null) {
        return {
          ok: false,
          line: Mml.compose`"${sale.word}" isn't for sale here.`,
          note: { kind: "controller-rejected", reason: "not-on-shelf", detail: sale.word },
        };
      }
      return this.sellListing(sale, item);
    }

    /**
     * @hook The SHOP's ask for a good held on supplier terms (economic
     * bootstrap D11), or `null` when this shelf sells nothing on terms — a
     * bare shelf sells every listing at the consignor's ask. `Stock`
     * answers its own price.
     */
    /** @hook A plain shelf is a consignment shelf; `Stock` reads its own policy. */
    public listingBasis(): ListingBasis {
      return "consignment";
    }

    public async consignBy(
      actor: Stuff,
      item: Stuff & Containable,
      askMinor: number,
    ): Promise<ConsignAnswer> {
      // who is acting must be who is named (call-security pass D5)
      AccessApi.requireActor(actor);
      // ⭐ What you WEAR does not go up: you hand the shop a good you carry
      // (a hand, a pocket, a belt, a bag) — the shirt on your back you take
      // off first. Since the flip `inventory` is everything on you, and a
      // consignor's whole outfit was one `shelf consign` from the counter.
      if (MixinApi.isAttired(actor) && actor.wears(item)) return { ok: false, reason: "worn" };
      // ⭐ A stack goes up ONE UNIT at a time (a stack cannot bear title, a
      // lot of one can) — the split comes LAST, after every gate.
      const stack = MixinApi.isStackable(item) ? item : null;
      if (stack && !stack.canSplit(1)) return { ok: false, reason: "unsplittable" };
      // ⭐ A bound title never moves (aether-devices D10): refused here,
      // before anything is listed, never discovered at the sale.
      if (MixinApi.isChattel(item) && item.isTitleBound()) return { ok: false, reason: "bound" };

      const house = await this.actingHouseOf(actor);
      const principal: Stuff = house ?? actor;
      const consignorKey = principal.getIdentityPath();

      // Title to sell: the shared rule — or NO title at all. A good nobody
      // has ever owned (unstamped, or one the parcel derives to a group or
      // nobody) is the possessor's to put up, and is stamped to the
      // principal below, so the same principal can take it back down.
      const owner = MixinApi.isChattel(item) ? await item.chattelOwner() : null;
      const nobodys =
        owner === null || owner.kind === "group" || (MixinApi.isChattel(item) && !item.isStamped());
      if (!nobodys && !(await this.mayDisposeOf(actor, item))) {
        return { ok: false, reason: "not-owner" };
      }
      if (!consignorKey || (await BankingApi.receivingAccountOf(consignorKey)) === null) {
        return { ok: false, reason: "no-account" };
      }
      const cap = this.getListingCapOverride() ?? ConsignmentShelfMixin.globalListingCap();
      if (cap > 0 && this.activeListingCount(consignorKey) >= cap) {
        return { ok: false, reason: "over-cap", facts: { cap } };
      }
      // ⭐ No shelf lists what has TURNED (fishing D11).
      if (ConsignmentShelfMixin.hasTurned(item)) return { ok: false, reason: "turned" };

      const listed = stack
        ? ((await stack.split(1)) as unknown as Stuff & Containable)
        : item;
      // Stamp the title to the principal when nobody's name is on it — a
      // freshly split lot is always unstamped (identity is per-instance).
      if (MixinApi.isChattel(listed) && (!listed.getChattelId() || !listed.isStamped())) {
        await (listed as unknown as Stuff & Chattel).stampChattel(principal);
      }
      const chattelId = MixinApi.isChattel(listed) ? listed.getChattelId() : "";
      const basis = this.listingBasis();
      ContainmentApi.move(listed, this as unknown as Stuff & Container);
      this.recordListing(chattelId, consignorKey, askMinor, basis);
      const kept = stack && listed !== item ? stack.getQuantity() : 0;
      return { ok: true, facts: { listed, kept, basis } };
    }

    /** The global per-consignor cap (the shared-shelf guard; 0 disables). */
    private static globalListingCap(): number {
      try {
        const raw = AppApi.setting(AppSettingKeys.retailConsignmentListingCap);
        const n = raw ? Number(raw) : NaN;
        return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 5;
      } catch {
        return 5;
      }
    }

    /** Past `fresh` — a provision's own gauge, or a dead body's flesh. */
    private static hasTurned(item: Stuff): boolean {
      if (MixinApi.isFresh(item)) return item.getFreshnessBand() !== "fresh";
      if (MixinApi.isPostmortem(item) && item.sinceDeath() !== null) {
        return MaterialApi.freshnessBandFor(item.freshnessLoad()) !== "fresh";
      }
      return false;
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    public termsAskFor(_item: Stuff, _listing: ConsignmentListing): number | null {
      return null;
    }

    /**
     * Buy a listed good — settle the ask, split to the consignor, transfer
     * the owner-stamp to the buyer, hand it over.
     */
    protected async sellListing(sale: SaleRequest, item: Stuff & Containable): Promise<SaleOutcome> {
      // ⭐ A listed good is one piece: a count over one is refused in words.
      const counted = this.singleRefusal(sale);
      if (counted !== null) throw counted;
      const listing = MixinApi.isChattel(item) ? this.listingFor(item.getChattelId()) : null;
      if (!listing) {
        return this.refused(Mml.compose`${Mml.thing(item)} isn't for sale.`, "no-listing", sale.word);
      }
      // ⭐ The listing is claimed before the money (money-sweep D3), with no
      // await since it was found: two buyers of one listing, one sale.
      const count = MixinApi.isStackable(item) ? item.getQuantity() : 1;
      if (!this.claimPieces(item, count)) throw new Refusal("sold-just-now");
      try {
        return await this.sellClaimedListing(sale, item, listing);
      } finally {
        this.releasePieces(item, count);
      }
    }

    /** {@link sellListing} once the listing is claimed. */
    private async sellClaimedListing(
      sale: SaleRequest,
      item: Stuff & Containable,
      listing: ConsignmentListing,
    ): Promise<SaleOutcome> {
      const giver = sale.buyer;
      // Pay the authoritative current owner (the consignor — the stamp never
      // moved during consignment); refuse if they've since closed their account.
      // Only a `player` owner names a payable account; a good resolving to a
      // parcel/group owner falls back to the listing's recorded consignor.
      const owner = MixinApi.isChattel(item) ? await item.chattelOwner() : null;
      const consignorKey =
        owner?.kind === "player" || owner?.kind === "organization"
          ? owner.templatePath
          : listing.consignorKey;
      const consignorPrimary = await BankingApi.receivingAccountOf(consignorKey);
      if (!consignorPrimary) {
        return this.refused(Mml.compose`${Mml.thing(item)} can't be sold right now.`, "consignor-no-account", sale.word);
      }
      // ⭐ The counter's IDENTITY path — a rented stall is minted from one
      // seed row and its house operates the minted counter, not the seed.
      const venuePath = (this as unknown as Stuff).getIdentityPath();
      let paid: { tail: string; receipt: SettlementReceipt } | null;
      let charged: number;
      // ⭐ The money, then the good (owner, 2026-11-15): a sale that does not
      // settle moves nothing; a settled one is handed over — `move` routes
      // it onto the buyer, or sets it down at their feet with the line.
      // The ask is read while the good is still on the shelf (a terms price
      // reads the stock on hand).
      const termsAsk = listing.basis === "terms" ? this.termsAskFor(item, listing) : null;
      if (termsAsk !== null) {
        // ⭐ Rung 0 — supplier terms (economic bootstrap D11): the buyer pays
        // the SHOP'S ask in full (the shop's sale, its taxable revenue); the
        // shop then pays the supplier what it is owed — a second, conserving
        // post, kind `payment`, category `terms` (the shop's P&L reads it as
        // cogs, the supplier's as sales; the ladder's rung-1 gate counts it).
        // Two posts, one command.
        // ⭐ Who pays the supplier is decided BEFORE the buyer is charged
        // (money-sweep finalize): a counter with no house to owe the debt
        // cannot take the buyer's money for it.
        const house = listing.askMinor > 0 ? await this.termsPayer(venuePath) : null;
        if (listing.askMinor > 0 && !house) {
          return this.refused(Mml.compose`${Mml.thing(item)} can't be sold right now.`, "no-operator", sale.word);
        }
        charged = termsAsk;
        paid = await this.settleHere(giver, termsAsk, termsAsk);
        if (!paid) return this.refusedBroke(item, sale.word, termsAsk);
        if (house) {
          await this.settleTerms(house, consignorPrimary, consignorKey, owner?.kind === "organization" ? "organization" : "player", listing.askMinor, item);
        }
      } else {
        const ask = listing.askMinor;
        charged = ask;
        const commission = Math.round(ask * this.commissionRate());
        const remainder = ask - commission;
        const splits: RemittanceSplit[] =
          remainder > 0
            ? [
                {
                  accountId: consignorPrimary,
                  amount: Money.of(remainder, BankingApi.compactCurrency()),
                  category: "consignment",
                },
              ]
            : [];
        paid = await this.settleHere(
          giver,
          ask,
          commission, // only the commission is the store's taxable revenue
          splits,
          item,
        );
        if (!paid) return this.refusedBroke(item, sale.word, ask);
      }
      const buyer = await this.purchaserOf(giver, paid.receipt);
      if (MixinApi.isChattel(item)) {
        // stamp → buyer (or their house), a sale on its money leg (tropes D7)
        await item.transferChattel(buyer, { kind: "sale", txId: paid?.receipt.txId ?? "" });
      }
      if (MixinApi.isChattel(item)) this.removeListing(item.getChattelId());
      // Named before the move: a piece that meets its like merges into it.
      const named = item.getPresentation();
      this.handOver(item, giver);
      return this.bought(giver, item, charged, buyer, named);
    }

    /**
     * The shop pays its supplier for a terms good that just sold: one
     * `payment` leg, the shop's account → the supplier's primary, category
     * `terms` (economic bootstrap D11). Posted as the SHOP (the house is the
     * payer — the buyer's transaction already cleared), so it rides the
     * house's own balance and the floor; a shop that cannot cover what it
     * owes keeps the debt on its book (`house book` lists it) rather than
     * failing the sale that funds it.
     *
     * ⭐ The debt is WRITTEN (money-sweep #278): a payment the house's account
     * refuses becomes an arrears row — the house the debtor, the supplier the
     * creditor, the counter the origin — which `house book` lists among what
     * the house owes. It used to be logged and forgotten. A defect that is
     * not a refusal propagates.
     */
    private async settleTerms(
      house: TermsPayer,
      supplierAccountId: string,
      supplierKey: string,
      supplierKind: "player" | "organization",
      owedMinor: number,
      item: Stuff,
    ): Promise<void> {
      const { business, account, venuePath } = house;
      try {
        await BankingApi.payTerms(
          account,
          supplierAccountId,
          Money.of(owedMinor, BankingApi.compactCurrency()),
          `terms: ${item.getPresentation()}`,
          "terms",
          supplierKey,
        );
        return;
      } catch (err) {
        // ⭐ The buyer has paid: whatever stops the supplier's payment, the
        // debt is written, never thrown back at a sale that took the money
        // (money-sweep finalize). A defect that is not a refusal is said
        // loudly as well.
        if (!(err instanceof Refusal)) {
          await DiagnosticApi.record({
            path: venuePath,
            severity: "error",
            message: `supplier-terms payment failed after the sale (written as arrears): ${String(err)}`,
            stack: err instanceof Error ? (err.stack ?? null) : null,
          });
        }
      }
      try {
        await ContractApi.writeArrears({
          debtorKey: business.getAccountPath(),
          debtorKind: "business",
          creditorKey: supplierKey,
          creditorKind: supplierKind,
          origin: venuePath,
          amountMinor: owedMinor,
        });
      } catch (err) {
        await DiagnosticApi.record({
          path: venuePath,
          severity: "error",
          message: `supplier-terms arrears of ${owedMinor} to ${supplierKey} could not be written after the sale: ${String(err)}`,
          stack: err instanceof Error ? (err.stack ?? null) : null,
        });
      }
    }

    /**
     * The house that pays this counter's supplier, and the account it pays
     * from — asked before the buyer is charged. `null`: nobody operates the
     * counter, so nobody can owe the supplier.
     */
    private async termsPayer(venuePath: string | null): Promise<TermsPayer | null> {
      if (!venuePath) return null;
      const business = await EmploymentApi.ensureOperatorAt(venuePath);
      if (!business) return null;
      return { business, account: await EmploymentApi.operatingAccountOf(business), venuePath };
    }

    private commissionRate(): number {
      try {
        const raw = AppApi.setting(AppSettingKeys.retailConsignmentCommissionRate);
        const n = raw ? Number(raw) : NaN;
        return Number.isFinite(n) && n >= 0 && n <= 1 ? n : 0.15;
      } catch {
        return 0.15;
      }
    }

    /**
     * Hand a sold good over (owner, 2026-11-15): `move` routes it onto the
     * buyer — a hand, a pocket, a bag — or, with nowhere for it, sets it
     * down at their feet with the routing's line. Honest; nothing lost. A
     * buyer that holds nothing (no body) leaves it where it is, theirs.
     */
    protected handOver(item: Stuff & Containable, giver: Stuff): void {
      if (MixinApi.isContainer(giver)) ContainmentApi.move(item, giver);
    }

    /**
     * What the buyer and the room are told of a sale — the requirements'
     * words (alpha-places): *You buy 2 sacks of flour for ⊙10 (charged to
     * Dave's Bar).* The price is the whole sale's; the house is named only
     * when the purchase was for one. `named` is said for a piece that merged
     * into a stack on arrival; `counted` (*4 bottles of gin*) for a count;
     * `size` for a sized good, told to the buyer alone.
     */
    protected bought(
      giver: Stuff,
      item: Stuff,
      priceMinor: number,
      owner: Stuff,
      named?: string,
      counted?: string,
      size?: string,
    ): SaleOutcome {
      const house = owner === giver ? "" : owner.getPresentation();
      const charged = house ? ` (charged to ${house})` : "";
      const forHouse = house ? ` for ${house}` : "";
      const price = Money.of(priceMinor, BankingApi.compactCurrency()).render();
      const what =
        counted !== undefined
          ? Mml.text(counted)
          : item.isDestroyed()
            ? Mml.text(named ?? "it")
            : Mml.thing(item);
      // ⭐ The machine's own sale line, when its row writes one (D3).
      const sale = this.skinLine("sale");
      const lead = sale === "" ? "" : `${sale} `;
      return {
        ok: true,
        self: Mml.compose`${lead}You buy ${what}${size === undefined ? "" : ` (${size})`} for ${price}${charged}.`,
        peers: Mml.compose`${Mml.actor(giver)} buys ${what}${forHouse}.`,
      };
    }

    /** A refusal in words, with its reason. */
    protected refused(line: Mml, reason: string, detail: string): SaleOutcome {
      return { ok: false, line, note: { kind: "controller-rejected", reason, detail } };
    }

    /**
     * A sale that did not settle, told by WHICH side failed — "you can't
     * cover it" was the one line for all three, and a newcomer with no
     * account read it as being poor (the water-supply browser walk).
     *
     * ⚠ ONE piece: the price is per piece, and a stocked heap sits on the
     * shelf as one stack — naming the heap told a broke buyer they had
     * tried to buy all three (found by the assembly browser walk).
     */
    protected async refusedBroke(item: Stuff, word: string, priceMinor: number, count = 1): Promise<SaleOutcome> {
      const one = item.presentationPhrase().withCount(count).render();
      const currency = BankingApi.compactCurrency();
      if (await BankingApi.canSettle(Money.of(priceMinor, currency))) {
        // The buyer could pay; the counter could not take it.
        return this.refused(
          Mml.compose`The counter can't take payment for ${one} just now.`,
          "venue-cannot-take-payment",
          word,
        );
      }
      if (!(await BankingApi.canSettle(BankingApi.money(1)))) {
        return this.refused(
          Mml.compose`You have nothing to pay for ${one} with — no coin, and no account your wallet can reach. A bank will open one (\`bank open\`).`,
          "no-means-of-payment",
          word,
        );
      }
      return this.refused(Mml.compose`You can't cover ${one} just now.`, "insufficient-funds", word);
    }
  }
  return ConsignmentShelfMixin;
}
