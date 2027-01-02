/**
 * Stock — the counter MECHANISM: a container fixture that holds the shelf
 * goods, prices them (via `PricedOfferMixin`, Law 1: worth on the offer),
 * and attends its customers (via `AttendantMixin`, the storefront lease).
 * One fixture, the `BankCounter` precedent (a `Holder` that
 * composes its capability). The `buy` verb resolves this fixture as both the
 * shelf and the attend point.
 *
 * ⚠ **It used to be a `Vessel`, and that was one rung too far.** Since the
 * base-class narrowing (D14) `Vessel` sits on `Good`, which composes
 * `Chattel` and `Concealable`. A shop counter is part of the shop: it is
 * nobody's chattel — the GOODS on it are, which is the whole point of
 * `stampChattel` at the sale — and you cannot hide it. The container
 * behavior it wanted is one mixin, so it composes that mixin.
 *
 * Stock is authored declaratively: `stockLines` names each line
 * (`itemTemplatePath` + `par` + optional `brandKey`), the shelf inventory is
 * `props`-cloned into the container, and `prices` is keyed by the item
 * template path (the offer key). A buy moves one shelf item to the buyer;
 * the reset sweep (see `ResettableMixin`) tops each line back to `par`.
 * A counter with NO `stockLines` is a pure brokerage — everything on it
 * was consigned (the cash-and-carry distributor).
 *
 * ⭐ **This is substrate: it is never instanced.** The counter is a
 * *vocation's instrument*, so the class a row names ships in that
 * vocation's pack — `/trade/shopkeeping/thing/Stock`, the concrete twin,
 * which adds only the affordance statics. The mechanism stays here
 * because the kernel reads it: the price index, the credit ladder's rung
 * 0 (`termsPriceFor`), the wage engine's par read and four controllers
 * all narrow on this base, and a kernel module may never import a pack.
 * See `docs/subsystems/retail.md § The kernel/pack line` and
 * `lint:counters`.
 */

import { GrammarApi } from "../../api/grammar";
import Holder from "../stuff/Holder";
import { ContainerMixin } from "../spatial/Container";
import { PricedOfferMixin, type Fare } from "../commerce/PricedOffer";
import { AttendantMixin } from "../attendant/Attendant";
import { ResettableMixin } from "../residency/Resettable";
import { PersistableMixin } from "../persistence/Persistable";
import { ConsignmentShelfMixin } from "./ConsignmentShelf";
import type { ConsignmentListing } from "./ConsignmentShelf";
import type { SaleOutcome, SaleRequest } from "./ForSale";
import { Mml } from "../../api/mml";
import { ContainmentApi } from "../../api/containment";
import { MixinApi } from "../../api/mixin";
import { StuffApi } from "../../api/stuff";
import type { Stuff } from "../stuff/Stuff";
import type { Container } from "../spatial/Container";
import type { Containable } from "../spatial/Containable";
import type { Wearable } from "../slot/Wearable";
import { SAID_WITH_AN } from "../slot/SizeChart";
import type Species from "../species/Species";
import type { FieldMeta } from "../mixin";
import type { Store } from "../storage/Store";
import { AppApi } from "../../api/app";
import { AppSettingKeys } from "../config/AppSettings";
import { EmploymentApi, type BusinessStuff } from "../../api/employment";
import { Refusal } from "../errors";
import { BankingApi, Currency, Money } from "../../api/banking";
import { CommandApi } from "../../api/command";

/**
 * How a line is priced (economic bootstrap D14). `fixed`: the authored
 * price, as always. `stocking`: the market-maker's ask, derived on read
 * from the shelf against par — `base × (1 + e × (1 − onHand/par))`, an
 * offer never an oracle: an empty shelf asks more, a full one less.
 */
export const STOCK_PRICINGS = ["fixed", "stocking"] as const;
export type StockPricing = (typeof STOCK_PRICINGS)[number];

/**
 * What a counter accepts from a consignor (economic bootstrap D11).
 * `consignment`: the consignor's own ask, the shop takes a commission.
 * `terms`: supplier terms — the SHOP sets the ask and keeps the margin,
 * the supplier is owed its price at sale, title retained until then.
 */
export const STOCK_PURCHASINGS = ["consignment", "terms"] as const;
export type StockPurchasing = (typeof STOCK_PURCHASINGS)[number];

/** One authored stock line: what to shelve, how deep, and any brand. */
export interface StockLine {
  /** The good's clone-source template path (the offer key too). */
  itemTemplatePath: string;
  /** The target shelf depth the reset sweep tops back up to. */
  par: number;
  /** Optional brand key (an independent shelf mark). */
  brandKey?: string;
  /**
   * ⭐ Where the shelf is refilled from — exactly ONE source, so the line
   * says it once (`from:`), never as two optional fields that must not
   * both be set:
   *
   *   - absent — an **import**: the reset sweep clones it from nothing
   *     (goods, never money — the malt sack nobody produces);
   *   - `{ supplier: <business> }` — **bought**: the keeper's `stocks` beat
   *     walks there and buys the shortfall on terms; never cloned;
   *   - `{ store: <store> }` — **brought up** from a store on the HOUSE'S
   *     claim (storage-and-ice D8), at the sweep and to order; never cloned,
   *     never bought; an empty claim leaves the shelf bare.
   *
   * Read through {@link Stock.sourceOf}, the one place the shape is decoded.
   */
  from?: StockFrom;
  /** How the line is priced; `fixed` by default. */
  pricing?: StockPricing;
  /**
   * ⭐ The house BUYS this good from anyone who brings one (`sell`) — an
   * ice company buys a cutter's blocks. Its bid is derived from the ask,
   * never authored: see {@link Stock.bidFor}. Absent: the house buys none.
   */
  buys?: boolean;
  /**
   * ⭐ The sizes this line is stocked in (`['1', … '5']`), for clothes and
   * shoes: `par` of EACH, for each people it is cut for, minted to that size.
   * Every size asks the one price. Absent: one unsized pile, as any good.
   */
  sizes?: string[];
  /**
   * The peoples a sized line is cut for (species paths). Absent: the people
   * its body plan's unsized stock is cut for.
   */
  cutFor?: string[];
}

/** One size of one people on a sized line; `people` is `null` for the usual one. */
interface StockRun {
  people: string | null;
  size: string;
}

/**
 * A line's authored source (`from:`); absent means an import.
 *
 * ⭐ `importBackstop` (ceramics D28): a supplied line may name a DEARER
 * fallback — buy local first, and when the supplier's counter holds none,
 * the reset sweep imports to par, priced at the base × this. An import is
 * derivably *a good nobody here made*: it carries no maker.
 */
export type StockFrom = { supplier: string; importBackstop?: number } | { store: string };

/** A line's source, decoded — the one switch every reader takes. */
export type StockSource =
  | { kind: "import" }
  | { kind: "supplier"; business: string; importBackstop: number | null }
  | { kind: "store"; store: string };

/** What a counter answers when somebody sells it a good (`sell`). */
export type BuyFromOutcome =
  | { ok: true; paidMinor: number; intoStore: boolean }
  | { ok: false; reason: string; line: string };

// One counter is BOTH the house's shelf and a brokerage shelf (libations
// D4): `ConsignmentShelfMixin` holds the listings a consignor (a player,
// or a producer's floor hand consigning AS its business) puts up, so a
// distributor whose counter carries no `stockLines` at all — the
// cash-and-carry — is still a `Stock` (`buy` resolves either). `Persistable`
// is load-bearing exactly as on `ConsignmentShelf`: a good
// in the shop's custody survives a bounce.
const StockBase = ResettableMixin(
  PricedOfferMixin(
    PersistableMixin(
      ConsignmentShelfMixin(
        AttendantMixin(Holder),
      ),
    ),
  ),
);

export default class Stock extends StockBase {
  // ⭐ Fixed in place. A shop's counter is joinery — the goods ON it
  // are the goods; the counter is not one of them.
  public override fixedInPlace = true;

  static fieldMeta: FieldMeta = {
    stockLines: { persistent: true, authorable: true },
    purchasing: { persistent: true, authorable: true },
  };

  /**
   * ⭐ The counter's policy for what it accepts from a consignor (economic
   * bootstrap D11): `consignment` (the consignor's ask, a commission at
   * sale) or `terms` (supplier terms — this shop prices the good and owes
   * the supplier at sale). Rung 0 of the credit ladder is a counter that
   * says `terms`.
   */
  public purchasing: StockPurchasing = "consignment";

  /** The applier's Phase-1 setter: an unknown policy is refused, never read as consignment. */
  public setPurchasing(value: unknown): void {
    if (!(STOCK_PURCHASINGS as readonly unknown[]).includes(value)) {
      throw new Error(
        `Stock.purchasing: '${String(value)}' is not a policy (expected one of ${STOCK_PURCHASINGS.join(", ")})`,
      );
    }
    this.purchasing = value as StockPurchasing;
  }

  public getPurchasing(): StockPurchasing {
    return this.purchasing;
  }

  /** ⭐ A stock's basis is its purchasing policy (economic bootstrap D11). */
  public override listingBasis(): StockPurchasing {
    return this.purchasing;
  }

  /** The authored lines, read-only. */
  public getStockLines(): readonly StockLine[] {
    return this.stockLines;
  }

  /**
   * The applier's Phase-1 setter (and a restore's): every line's source is
   * checked here, once. A line naming two sources, or the retired
   * `supplier:` / `source:` keys, is an authoring error and says so.
   */
  public setStockLines(value: unknown): void {
    if (!Array.isArray(value)) throw new Error("Stock.stockLines: expected a list of lines");
    for (const raw of value as Array<Record<string, unknown>>) {
      const at = String(raw?.itemTemplatePath ?? "?");
      for (const retired of ["supplier", "source"]) {
        if (raw && retired in raw) {
          throw new Error(`Stock.stockLines '${at}': '${retired}:' is retired — write from: { ${retired === "source" ? "store" : "supplier"}: … }`);
        }
      }
      if (raw?.sizes !== undefined) {
        if (!Array.isArray(raw.sizes) || raw.sizes.length === 0) throw new Error(`Stock.stockLines '${at}': sizes: lists the sizes it comes in`);
        // Only what the shop itself mints is cut to a size here.
        if (raw.from) throw new Error(`Stock.stockLines '${at}': a line in sizes is an import — it names no from:`);
        raw.sizes = raw.sizes.map(String);
      } else if (raw?.cutFor !== undefined) {
        throw new Error(`Stock.stockLines '${at}': cutFor: says whose sizes a line comes in — give it sizes:`);
      }
      const from = raw?.from as Record<string, unknown> | undefined;
      if (from === undefined || from === null) continue;
      const keys = Object.keys(from).filter((k) => k !== "importBackstop");
      const ok =
        keys.length === 1 &&
        (keys[0] === "supplier" || keys[0] === "store") &&
        typeof from[keys[0]!] === "string" &&
        (from[keys[0]!] as string).length > 0 &&
        (from.importBackstop === undefined ||
          (keys[0] === "supplier" && typeof from.importBackstop === "number" && from.importBackstop >= 1));
      if (!ok) {
        throw new Error(`Stock.stockLines '${at}': from: names exactly one of supplier or store (got ${JSON.stringify(from)})`);
      }
    }
    this.stockLines = value as StockLine[];
  }

  /** ⭐ The one decoding of a line's `from:`. */
  public sourceOf(line: StockLine): StockSource {
    const from = line.from;
    if (from && "supplier" in from) {
      return {
        kind: "supplier",
        business: from.supplier,
        importBackstop: typeof from.importBackstop === "number" ? from.importBackstop : null,
      };
    }
    if (from && "store" in from) return { kind: "store", store: from.store };
    return { kind: "import" };
  }

  /** The stock line for a template, or null. */
  public lineFor(itemTemplatePath: string): StockLine | null {
    return this.stockLines.find((l) => l.itemTemplatePath === itemTemplatePath) ?? null;
  }

  /**
   * ⭐ The line a good is bought on: what it is MADE OF before the shape it
   * came in, when its material names its own lump and the house lists that
   * lump. Firing keeps a piece's identity (ceramics M1), so a cake of black
   * salts calcined in the kiln is the same cake — and it is pearl ash now,
   * and sells as pearl ash. Otherwise the good's own row.
   */
  public lineKeyFor(item: Stuff): string {
    const material = MixinApi.isTangible(item) ? item.getMaterial() : null;
    const lump = material && MixinApi.hasFusion(material) ? material.getCastTemplate() : "";
    if (lump !== "" && this.lineFor(lump) !== null) return lump;
    return item.getTemplatePath() ?? "";
  }

  /** The supplied lines currently short of par — what the keeper's `stocks` beat buys. */
  public shortSuppliedLines(): Array<StockLine & { supplier: string; shortfall: number }> {
    const out: Array<StockLine & { supplier: string; shortfall: number }> = [];
    for (const line of this.stockLines) {
      const src = this.sourceOf(line);
      if (src.kind !== "supplier") continue;
      const shortfall = line.par - this.onHand(line.itemTemplatePath);
      if (shortfall > 0) out.push({ ...line, supplier: src.business, shortfall });
    }
    return out;
  }

  /**
   * ⭐ The shop's ask (economic bootstrap D14). A `stocking` line is the
   * market-maker's: `round(base × (1 + e × (1 − onHand/par)))` with `e`
   * the Schedule's `retail.stockingElasticity` — an empty shelf asks
   * base × (1 + e), a shelf at par asks base, one over par asks less.
   * A `fixed` line (the default) is the authored price. A good with no
   * authored base — a terms listing the shop never priced — asks the
   * supplier's price plus the Schedule's `retail.termsMargin`.
   */
  public override priceFor(key: string): number | null {
    return this.askWith(key, 0);
  }

  /**
   * {@link priceFor} with `added` more units on the shelf than it holds — the
   * ask the shelf WOULD post once a unit the house is buying is on it.
   */
  private askWith(key: string, added: number): number | null {
    const base = this.basePriceFor(key);
    const line = this.lineFor(key);
    if (base === null) {
      const owed = this.termsPriceFor(key);
      return owed === null ? null : Math.round(owed * (1 + Stock.dial(AppSettingKeys.retailTermsMargin, 0.25)));
    }
    const dearer = line !== null ? this.backstopFactor(line) : 1;
    if (line?.pricing !== "stocking" || line.par <= 0) return Math.round(base * dearer);
    const e = Stock.dial(AppSettingKeys.retailStockingElasticity, 0.5);
    // Never below one zorkmid: a stocking ask floors at the smallest posted price.
    return Math.max(BankingApi.money(1).minor, Math.round(base * dearer * (1 + e * this.scarcityOf(line, added))));
  }

  /**
   * ⭐ An import is dearer (ceramics D28): when every good of this line on
   * the shelf is one nobody here made (no maker — the reset imported it),
   * the line asks the backstop's multiple of its base. A local piece on
   * the shelf sells at the base.
   */
  private backstopFactor(line: StockLine): number {
    const src = this.sourceOf(line);
    if (src.kind !== "supplier" || src.importBackstop === null) return 1;
    const goods = this.offeredItems().filter((i) => i.getTemplatePath() === line.itemTemplatePath);
    if (goods.length === 0) return 1;
    const anyLocal = goods.some((g) => MixinApi.isCrafted(g) && g.getMaker() !== "");
    return anyLocal ? 1 : src.importBackstop;
  }

  /** Does a supplier business's counter hold any of this good? Loaded on use. */
  private async supplierHolds(business: string, itemTemplatePath: string): Promise<boolean> {
    const supplier = await StuffApi.singleton(business).catch(() => null);
    if (!supplier || !MixinApi.isBusiness(supplier)) return false;
    for (const path of supplier.getOperatingLocations()) {
      const live = StuffApi.findByTemplatePath(path);
      if (live instanceof Stock && live !== (this as unknown as Stock)) {
        if (live.onHand(itemTemplatePath) > 0) return true;
      }
    }
    return false;
  }

  /**
   * ⭐ How short a line is, asked of where it is refilled from — one
   * question, one price formula. A shelf line is short against its par
   * (`1 − onHand/par`: over par reads negative, and asks less). A store-fed
   * line holds one unit at a time, so its shelf says nothing: it is short
   * against the house's own days of supply in the store (D8), measured
   * against `retail.stockingHorizonDays`, between 0 and 1.
   */
  private scarcityOf(line: StockLine, added = 0): number {
    const src = this.sourceOf(line);
    if (src.kind === "store") {
      const store = this.storeAt(src.store);
      if (store !== null) {
        const days = store.houseDaysOfSupply(line.itemTemplatePath);
        const horizon = Stock.dial(AppSettingKeys.retailStockingHorizonDays, 120) || 120;
        return Math.min(1, Math.max(0, 1 - days / horizon));
      }
    }
    return 1 - (this.onHand(line.itemTemplatePath) + added) / (line.par * Math.max(1, this.runsOf(line).length));
  }

  /**
   * ⭐ What the house PAYS for a good it buys (`sell`): its own ask less
   * the margin a shop takes on a supplier's good (`retail.termsMargin`,
   * the terms rung's markup run backwards). Derived, never authored — so
   * when ice is short the house both asks and pays more, which is the
   * price a harvester reads. `null` for a line the house does not buy.
   *
   * ⭐ Read off the ask WITH the bought unit on the shelf (money-sweep #278):
   * the price the house will sell that unit back at. Bid against the ask
   * before it, and an empty `stocking` line paid more than it then asked —
   * sell, buy back, repeat, and the house (and the treasury lending behind
   * it) was pumped dry.
   */
  public bidFor(itemTemplatePath: string): number | null {
    const line = this.lineFor(itemTemplatePath);
    if (!line || line.buys !== true) return null;
    const ask = this.askWith(itemTemplatePath, 1);
    if (ask === null) return null;
    const margin = Stock.dial(AppSettingKeys.retailTermsMargin, 0.25);
    const bid = Math.floor(ask / (1 + margin));
    return bid > 0 ? bid : null;
  }

  /** The supplier's price owed at sale for a terms good of this template, or null. */
  private termsPriceFor(itemTemplatePath: string): number | null {
    let best: number | null = null;
    for (const item of this.offeredItems()) {
      if (item.getTemplatePath() !== itemTemplatePath || !MixinApi.isChattel(item)) continue;
      const listing = this.listingFor(item.getChattelId());
      if (listing?.basis === "terms") best = best === null ? listing.askMinor : Math.max(best, listing.askMinor);
    }
    return best;
  }

  private static dial(key: string, fallback: number): number {
    try {
      const text = AppApi.setting(key);
      if (!text) return fallback; // unseeded: `Number("")` is 0, not absent
      const raw = Number(text);
      return Number.isFinite(raw) && raw >= 0 ? raw : fallback;
    } catch {
      return fallback;
    }
  }

  /**
   * Boot-stock the shelf to par (then the reset sweep maintains it).
   *
   * ⚠ Not a counter whose record stands: its goods are about to be laid down
   * from the record, and a shelf stocked here as well came back with both, so
   * every restart added a whole shelf (48 bags and jars at the greengrocer's,
   * then 96, then 144), and a sign-in waited for each of them.
   */
  public override async onCreate(context?: unknown): Promise<void> {
    await super.onCreate(context);
    this.requireTradeLine();
    if (await this.recordStands()) return;
    await this.reset();
  }

  /** Is this counter's own record on file? No store to ask is no record. */
  private async recordStands(): Promise<boolean> {
    const scope = this.getTemplatePath();
    if (!scope) return false;
    try {
      const { PersistableApi } = await import("../../api/persistable");
      return await PersistableApi.hasRecord(scope);
    } catch {
      // @quiet a world with no record store (a bare test): it stocks as new.
      return false;
    }
  }

  /** The authored stock lines (what the store carries). */
  public stockLines: StockLine[] = [];


  /** The buyable goods currently on the shelf. */
  offeredItems(): (Stuff & Containable)[] {
    return (this as unknown as Stuff & Container).getContents();
  }

  /** ⭐ The food on the shelf: one of each line, since alike goods are one choice. */
  public override fare(): readonly Fare[] {
    const out = new Map<string, Fare>();
    for (const good of this.offeredItems()) {
      const key = good.getTemplatePath() ?? "";
      if (out.has(key) || !MixinApi.isTangible(good) || !good.isEdible()) continue;
      const price = this.priceFor(key);
      if (price !== null) out.set(key, { kind: "good", good, price });
    }
    return [...out.values()];
  }

  /**
   * Resolve a shelf good by keyword, or null.
   *
   * ⭐ The word the shelf list PRINTS is a name too. `getLong()` lists a
   * line by its template leaf ("rubber-boots (11)"), so a player who
   * types exactly what the slate says must be served — before this, a
   * good whose keywords were "rubber boots" was refused as *"the shelf
   * is bare"* by `carriesLine` (which does match the leaf) while a pair
   * sat on the counter. Keywords first; then the line {@link lineForWord}
   * names — the same matcher the sold-out refusal asks, so the two can
   * never disagree about a word.
   */
  resolveBuy(keyword: string, claimed = false): (Stuff & Containable) | null {
    // ⭐ By the one rule (naming overhaul D-C7): a good answers to its
    // keywords and to the line leaf the shelf list prints; alike goods are
    // one choice (the first), so eleven loaves never prompt. ⭐ A good whose
    // every piece a sale in flight has claimed is not on offer (money-sweep
    // D3) — unless `claimed`, which asks whether one WAS.
    const answer = GrammarApi.nameAmong(
      keyword,
      this.offeredItems().filter((item) => claimed || this.unclaimedPieces(item) > 0).map((item) => {
        const leaf = (item.getTemplatePath() ?? "").split("/").pop() ?? "";
        const words = MixinApi.isPerceptible(item) ? [...item.getKeywords()] : [];
        return { value: item, keywords: [...words, leaf, leaf.replace(/[-_]/g, " ")].map((k) => k.toLowerCase()), title: leaf };
      }),
    );
    return answer.kind === "one" ? answer.one : answer.kind === "tie" ? answer.tie[0]! : null;
  }

  /**
   * ⭐ The line a typed word names — the ONE reading (`buy`, its sold-out
   * refusal, and the bring-up all ask it). A line answers to the template
   * leaf the shelf list prints ("On the shelves: float-rod (11)") and its
   * words, by the one rule (naming overhaul D-C7): article, plural, word
   * start — `buy loaves`, `buy a loaf`, `buy block` at an ice-block counter.
   */
  public lineForWord(word: string): StockLine | null {
    const answer = GrammarApi.nameAmong(
      word,
      this.stockLines.map((l) => {
        const leaf = l.itemTemplatePath.split("/").pop() ?? "";
        return { value: l, keywords: [leaf, leaf.replace(/[-_]/g, " ")].map((k) => k.toLowerCase()), title: leaf };
      }),
    );
    return answer.kind === "one" ? answer.one : answer.kind === "tie" ? answer.tie[0]! : null;
  }

  /** Does a stock line carry this word — the shop SELLS it, even with a bare shelf? */
  carriesLine(keyword: string): boolean {
    return this.lineForWord(keyword) !== null;
  }

  /* ──────────────── the offer protocol (`buy`) ──────────────── */

  /**
   * ⭐ What this counter offers: a line it carries (even on a bare shelf),
   * a good standing on it by any word of its own (*seed wheat*, of the line `wheat`),
   * a priced good its house keeps lying in the room (a boat on the shingle),
   * or a good consigned to it. `ForSaleMixin.sellerFor` asks it, so a market
   * square's several stalls each answer for their own — `buy water filter`
   * once went to whichever the binder found first and was told it "isn't
   * for sale here" (the ceramics drive). The counter answers, not the
   * controller.
   */
  public override offers(word: string): boolean {
    return (
      this.carriesLine(word) ||
      this.resolveBuy(word, true) !== null ||
      this.pricedKeyFor(word) !== null ||
      this.resolveConsigned(word) !== null
    );
  }

  /**
   * ⭐ The counter's sale (`buy`): the house is brought current and a closed
   * counter refuses; then a shelf good — brought up from the store to order
   * if the shelf is bare — or a good consigned here. A good that carries a
   * live listing is a consignment wherever it sits, never a priced stock
   * line. Every refusal is returned before any money moves.
   */
  public override async sell(sale: SaleRequest): Promise<SaleOutcome> {
    const out = await this.sellUnvoiced(sale);
    if (!out.ok) return out;
    // ⭐ The counter's own voice (alpha-places D15, one vocabulary with
    // eternal-city D3): `skin.sale` leads the outcome (said in `bought`),
    // `skin.served` follows it — an unset key says nothing.
    const served = this.getSkin("served");
    return served ? { ...out, self: Mml.compose`${out.self} ${Mml.text(served)}` } : out;
  }

  /** The sale, before the counter's voice is put around it. */
  private async sellUnvoiced(sale: SaleRequest): Promise<SaleOutcome> {
    const { buyer, word, size } = sale;
    // Attendant: a store with a counter refuses when it's closed. The
    // operator is brought current FIRST — its roster, and its closed sign
    // (economic bootstrap D16) — so a cold venue's first customer meets
    // the house as it stands, not as the last tick left it.
    await EmploymentApi.ensureOperatorAt((this as unknown as Stuff).getIdentityPath() ?? "");
    const key = buyer.getIdentityPath();
    if (key && this.requestAttention(key).status === "closed") {
      return {
        ok: false,
        line: Mml.compose`There's no one behind the counter just now.`,
        note: { kind: "controller-rejected", reason: "unattended", detail: "closed" },
      };
    }
    // ⭐ A trade-only counter refuses a person on their own money before
    // anything is brought up, resolved or settled (eternal-city D1).
    const trade = await this.tradeRefusal(sale);
    if (trade) return trade;
    const sized = this.sizedLineFor(word);
    if (sized !== null) return this.sellSized(sale, sized);
    if (size !== undefined && this.offers(word)) throw this.noSuchSize(size, word);
    // ⭐ A store-fed line is brought up TO ORDER (storage-and-ice D8): a
    // shelf holding fewer than the count asked for asks the store for the
    // rest before the counter sells, or says it is out. ⚠ Past one piece
    // only for a buyer who could pay for the whole count — a draw takes the
    // goods out of the store (an ice block out of the cold), so a broke
    // buyer's `buy block 1000` draws nothing for the count and is refused
    // for it, the shelf as it was.
    const count = sale.count ?? 1;
    const covers = await this.buyerCovers(word, count);
    await this.bringUpFor(word, covers ? count : 1);
    const candidate = this.resolveBuy(word);
    const listed = candidate && MixinApi.isChattel(candidate) ? this.listingFor(candidate.getChattelId()) !== null : false;
    const shelfGood = candidate && !listed ? candidate : null;
    // A listing a sale in flight holds gives way to another matching one (W5).
    const listItem = listed && this.unclaimedPieces(candidate!) > 0 ? candidate : shelfGood ? null : this.resolveConsigned(word);
    const each = shelfGood && !covers ? this.priceFor(shelfGood.getTemplatePath() ?? "") : null;
    if (shelfGood && each != null) return this.refusedBroke(shelfGood, word, each * count, count);
    if (shelfGood) return this.sellShelfGood(sale, shelfGood);
    if (listItem) return this.sellListing(sale, listItem);
    // ⭐ A good too big for any shelf, lying in the counter's room: sold
    // where it lies (a boat on the shingle).
    const lying = this.houseGoodLyingHere(word);
    if (lying !== null) return this.sellWhereItLies(sale, lying);
    // ⭐ Sold out is not the same as not sold. The counter's own
    // description lists every line it carries, so refusing a bare shelf
    // with "isn't for sale here" contradicts what the player just read
    // (the fishing drive, live, run 2 — every new tackle line is `par: 1`).
    // ⭐ The last one is in another buyer's hands right now (money-sweep D3).
    if (this.resolveBuy(word, true) !== null) throw new Refusal("sold-just-now");
    if (this.carriesLine(word)) return this.soldOut(word);
    const priced = this.pricedKeyFor(word);
    if (priced !== null) {
      const leaf = priced.slice(priced.lastIndexOf("/") + 1);
      return this.refused(
        Mml.compose`There is no ${leaf} of the house's lying here to sell.`,
        "sold-out",
        word,
      );
    }
    return this.refused(Mml.compose`"${word}" isn't for sale here.`, "not-on-shelf", word);
  }

  /** The house sells it, and has none today. */
  private soldOut(word: string): SaleOutcome {
    return this.refused(
      Mml.compose`The shelf is bare of "${word}". It is sold here — there is just none of it today.`,
      "sold-out",
      word,
    );
  }

  /* ──────────────── sizes ──────────────── */

  /** The line in sizes `word` names — by a piece on the shelf first, as any good — or null. */
  private sizedLineFor(word: string): StockLine | null {
    const path = this.resolveBuy(word, true)?.getTemplatePath() ?? "";
    const line = this.lineFor(path) ?? this.lineForWord(word);
    return line?.sizes ? line : null;
  }

  /**
   * Sell off a line in sizes: the size asked for, or the one in stock nearest
   * the buyer's own body — always among those cut for the buyer's people.
   */
  private async sellSized(sale: SaleRequest, line: StockLine): Promise<SaleOutcome> {
    const { buyer, word } = sale;
    const cut = this.peoplesOf(line);
    const own = MixinApi.isOrganism(buyer) ? buyer.getSpeciesPath() : null;
    if (own !== null && cut.length > 0 && !cut.includes(own)) {
      throw new Refusal("nothing-cut-for-you", { people: GrammarApi.phrase(this.kindName(buyer), "indefinite").render() });
    }
    const asked = sale.size === undefined ? undefined : this.sizeNamed(line, sale.size);
    if (sale.size !== undefined && asked === undefined) throw this.noSuchSize(sale.size, word, line);
    const pieces = this.shelfOf(line.itemTemplatePath).filter(
      (item) => (own === null || item.cutForPeople() === own) && (asked === undefined || item.sizeLabel() === asked),
    );
    const free = pieces.filter((item) => this.unclaimedPieces(item) > 0);
    if (free.length > 0) {
      const off = (item: Stuff & Wearable): number => item.fitOn(buyer).distance;
      return this.sellShelfGood(sale, free.reduce((best, item) => (off(item) < off(best) ? item : best)));
    }
    const listed = asked === undefined ? this.resolveConsigned(word) : null;
    if (listed) return this.sellListing(sale, listed);
    if (pieces.length > 0) throw new Refusal("sold-just-now");
    if (asked !== undefined) throw new Refusal("sold-out-in-size", { good: word, size: `${SAID_WITH_AN.test(asked) ? "an" : "a"} ${asked}` });
    return this.soldOut(word);
  }

  /** The size of a line a typed word names, by the one naming rule. */
  private sizeNamed(line: StockLine, word: string): string | undefined {
    const answer = GrammarApi.nameAmong(word, (line.sizes ?? []).map((size) => ({ value: size, keywords: [size.toLowerCase()], title: size })));
    return answer.kind === "one" ? answer.one : undefined;
  }

  /** What `buyer`'s people are called. */
  private kindName(buyer: Stuff): string {
    return (MixinApi.isOrganism(buyer) ? buyer.getSpecies()?.getCommonNames()[0] : undefined) ?? buyer.getPresentation();
  }

  /** There is no such size of it — and, of a line in sizes, which there are. */
  private noSuchSize(size: string, word: string, line?: StockLine): Refusal {
    const leaf = (line ?? this.lineForWord(word))?.itemTemplatePath.split("/").pop();
    const good = leaf?.replace(/[-_]/g, " ") ?? word;
    return new Refusal("no-such-size", { size, good, ...(line ? { run: this.runWords(line, " to ") } : {}) });
  }

  /** The house's own wearable pieces of a good on the shelf — nothing consigned. */
  private shelfOf(itemTemplatePath: string): (Stuff & Containable & Wearable)[] {
    return this.offeredItems().filter(
      (item): item is Stuff & Containable & Wearable =>
        item.getTemplatePath() === itemTemplatePath &&
        MixinApi.isWearable(item) &&
        !(MixinApi.isChattel(item) && this.listingFor(item.getChattelId()) !== null),
    );
  }

  /** The peoples a sized line is cut for: as it says, else as what is on the shelf was cut. */
  private peoplesOf(line: StockLine): readonly string[] {
    return line.cutFor ?? [...new Set(this.shelfOf(line.itemTemplatePath).map((item) => item.cutForPeople()))];
  }

  /** Every size of every people a line is stocked in; none for an unsized one. */
  private runsOf(line: StockLine): StockRun[] {
    const peoples: readonly (string | null)[] = line.cutFor ?? [null];
    return peoples.flatMap((people) => (line.sizes ?? []).map((size) => ({ people, size })));
  }

  /** A sized line's run in words: `1–5`. */
  private runWords(line: StockLine, between?: string): string {
    const sizes = line.sizes ?? [];
    const chart =
      this.shelfOf(line.itemTemplatePath)[0]?.sizeChart() ??
      StuffApi.findByTemplatePath<Species>(line.cutFor?.[0] ?? "")?.getBodyPlan()?.getSizeChart();
    return chart ? chart.run(sizes, between) : sizes.join(", ");
  }

  /** Which size of which people a piece off a sized line is; `""` off any other. */
  private runKey(item: Stuff): string {
    if (!this.lineFor(item.getTemplatePath() ?? "")?.sizes || !MixinApi.isWearable(item)) return "";
    return `${item.cutForPeople()}|${item.sizeLabel() ?? ""}`;
  }

  /**
   * Bring one size of a line up to par, each piece cut to it as it is minted.
   * ⚠ The shelf is counted again as each piece is ready: a jump of the clock
   * runs many sweeps at once, and each would otherwise fill the same gap.
   */
  private async mintRun(line: StockLine, run: StockRun): Promise<void> {
    // A size is read back beside its people's average, so they stand first.
    if (run.people !== null) await StuffApi.singleton(run.people);
    const short = (): boolean =>
      this.shelfOf(line.itemTemplatePath).filter(
        (item) => item.sizeLabel() === run.size && (run.people === null || item.cutForPeople() === run.people),
      ).length < line.par;
    while (short()) {
      const item = await StuffApi.clone<Stuff & Containable>(line.itemTemplatePath);
      if (!MixinApi.isWearable(item)) {
        StuffApi.destruct(item);
        throw new Error(`Stock.stockLines '${line.itemTemplatePath}': sizes are for what is worn`);
      }
      await item.cutToBand(run.people, run.size);
      if (item.sizeLabel() !== run.size) {
        StuffApi.destruct(item);
        throw new Error(`Stock.stockLines '${line.itemTemplatePath}': it comes in no size (it covers nothing)`);
      }
      if (short()) ContainmentApi.move(item, this as unknown as Stuff & Container);
      else StuffApi.destruct(item);
    }
  }

  /**
   * ⭐ A priced key the counter sells with no stock line, whose leaf the word
   * names — a good the house sells where it lies rather than off the shelf
   * (`rowboat (160)` on the put-in's counter). The `lineForWord` matcher,
   * over the price list.
   */
  private pricedKeyFor(word: string): string | null {
    const answer = GrammarApi.nameAmong(
      word,
      this.pricedKeys()
        .filter((key) => this.lineFor(key) === null)
        .map((key) => {
          const leaf = key.split("/").pop() ?? "";
          return { value: key, keywords: [leaf, leaf.replace(/[-_]/g, " ")].map((k) => k.toLowerCase()), title: leaf };
        }),
    );
    return answer.kind === "one" ? answer.one : answer.kind === "tie" ? answer.tie[0]! : null;
  }

  /**
   * ⭐ A good the HOUSE owns lying loose in the counter's room that the word
   * names and the counter prices — an oversize good no shelf holds (a boat
   * on the shingle). The house's own: stamped to the counter's business, or
   * stamped to nobody (the room's authored stock). Never one out on hire,
   * and never somebody else's.
   */
  private houseGoodLyingHere(word: string): (Stuff & Containable) | null {
    const self = this as unknown as Stuff;
    const room = MixinApi.isContainable(self) ? self.getContainer() : null;
    if (room === null || !MixinApi.isContainer(room)) return null;
    const key = this.pricedKeyFor(word);
    for (const thing of room.getContents() as Stuff[]) {
      if (thing === self || !MixinApi.isContainable(thing) || !MixinApi.isChattel(thing)) continue;
      const path = thing.getTemplatePath() ?? "";
      if (this.lineFor(path) !== null || this.priceFor(path) == null) continue;
      const named = path === key || (MixinApi.isPerceptible(thing) && GrammarApi.nameAmong(word, [{ value: thing, keywords: [...thing.getKeywords()].map((k) => k.toLowerCase()), title: "" }]).kind === "one");
      if (!named) continue;
      if (MixinApi.isHirable(thing) && thing.isHired()) continue;
      const owner = thing.stampedOwner();
      const houses = owner !== null && owner.kind === "organization" && owner.templatePath === this.businessPath;
      if (owner !== null && !houses) continue;
      return thing;
    }
    return null;
  }

  /**
   * Sell a good where it lies: settle the price to the house, transfer the
   * title to the buyer (or their house), and leave it there — what lies in
   * it (a boat's bow line) goes with it, because nothing moved.
   */
  private async sellWhereItLies(sale: SaleRequest, item: Stuff & Containable): Promise<SaleOutcome> {
    // A good sold where it lies is one piece (a boat): no count over one.
    const counted = this.singleRefusal(sale);
    if (counted !== null) throw counted;
    const { word } = sale;
    const price = this.priceFor(item.getTemplatePath() ?? "");
    if (price == null) return this.refused(Mml.compose`${Mml.thing(item)} isn't for sale.`, "not-priced", word);
    // ⭐ Claimed before the money (money-sweep D3): one buyer, one boat.
    if (!this.claimPieces(item)) throw new Refusal("sold-just-now");
    try {
      return await this.sellClaimedWhereItLies(sale, item, price);
    } finally {
      this.releasePieces(item);
    }
  }

  /** {@link sellWhereItLies} once the good is claimed. */
  private async sellClaimedWhereItLies(sale: SaleRequest, item: Stuff & Containable, price: number): Promise<SaleOutcome> {
    const { buyer: giver, word } = sale;
    const paid = await this.settleHere(giver, price, price);
    if (!paid) return this.refusedBroke(item, word, price);
    const owner = await this.purchaserOf(giver, paid.receipt);
    if (MixinApi.isChattel(item)) {
      await item.transferChattel(owner, { kind: "sale", txId: paid.receipt.txId ?? "" });
      // ⚠ Nothing moved, so the movement primitive recorded nothing: where
      // the new owner keeps her is recorded here, as a move would.
      await item.followCustody();
    }
    const out = this.bought(giver, item, price, owner);
    if (!out.ok) return out;
    return { ...out, self: Mml.compose`${out.self} It is yours where it lies.` };
  }

  /** ⭐ The shop's posted price for the kind, else a consignor's ask. */
  protected override postedPriceOf(item: Stuff): number | null {
    return this.priceFor(item.getTemplatePath() ?? "") ?? super.postedPriceOf(item);
  }

  /** ⭐ A good this counter holds on supplier terms sells at the SHOP's price. */
  public override termsAskFor(item: Stuff, listing: ConsignmentListing): number | null {
    return this.priceFor(item.getTemplatePath() ?? "") ?? listing.askMinor;
  }

  /**
   * Buy fresh stock goods — settle full, hand over, stamp the buyer.
   *
   * ⭐ A COUNT (alpha-places D14): `buy flour 2` prices two pieces, settles
   * once and hands over two. A shelf holding fewer sells what it holds,
   * charges for that many, and says so (the `short-shelf` row) — it never
   * sells one and says nothing.
   */
  private async sellShelfGood(sale: SaleRequest, shelfGood: Stuff & Containable): Promise<SaleOutcome> {
    const asked = sale.count ?? 1;
    if (!Number.isInteger(asked) || asked < 1) {
      throw new RangeError(`Stock.sell: a count is a whole number of pieces, got ${String(asked)}`);
    }
    const path = shelfGood.getTemplatePath() ?? "";
    const price = this.priceFor(path);
    if (price == null) return this.refused(Mml.compose`${Mml.thing(shelfGood)} isn't for sale.`, "not-priced", sale.word);
    // The pieces of this good on the shelf no sale in flight holds — never a
    // consigned one (a listing is the consignor's and sells at their ask).
    // A count is all of one size, the size of the piece picked.
    const run = this.runKey(shelfGood);
    const piles = this.offeredItems().filter(
      (item) =>
        item.getTemplatePath() === path &&
        this.runKey(item) === run &&
        !(MixinApi.isChattel(item) && this.listingFor(item.getChattelId()) !== null) &&
        this.unclaimedPieces(item) > 0,
    );
    // ⭐⭐ Every piece of the count is claimed before the money (money-sweep
    // D3), with no await since the shelf was read: two buyers of the last
    // ones — one pays and takes them, the other gets what is left (or is
    // told it went) and pays for nothing it does not get.
    const claims: { pile: Stuff & Containable; take: number }[] = [];
    let wanted = asked;
    for (const pile of piles) {
      if (wanted <= 0) break;
      const take = Math.min(wanted, this.unclaimedPieces(pile));
      if (!this.claimPieces(pile, take)) continue;
      claims.push({ pile, take });
      wanted -= take;
    }
    if (claims.length === 0) throw new Refusal("sold-just-now");
    try {
      return await this.sellClaimedShelfGood(sale, shelfGood, price, claims);
    } finally {
      for (const { pile, take } of claims) this.releasePieces(pile, take);
    }
  }

  /** {@link sellShelfGood} once its pieces are claimed. */
  private async sellClaimedShelfGood(
    sale: SaleRequest,
    shelfGood: Stuff & Containable,
    price: number,
    claims: readonly { pile: Stuff & Containable; take: number }[],
  ): Promise<SaleOutcome> {
    const { buyer: giver, word } = sale;
    const asked = sale.count ?? 1;
    const n = claims.reduce((sum, c) => sum + c.take, 0);
    // ⭐ The money, then the good (owner, 2026-11-15): a sale that does not
    // settle moves nothing — the heap is named as one. One posting for the
    // whole count, its tax folded in.
    const total = price * n;
    const paid = await this.settleHere(giver, total, total); // the whole price is the store's taxable revenue
    if (!paid) return this.refusedBroke(shelfGood, word, total, n);
    const size = this.runKey(shelfGood) !== "" && MixinApi.isWearable(shelfGood) ? (shelfGood.sizeLabel() ?? undefined) : undefined;
    const phrase = shelfGood.presentationPhrase();
    const counted = n > 1 ? phrase.withCount(n, phrase.plural ?? GrammarApi.pluralize(shelfGood, phrase.stem)).render() : undefined;
    const owner = await this.purchaserOf(giver, paid.receipt);
    let last: Stuff & Containable = shelfGood;
    let named = shelfGood.getPresentation();
    for (const { pile, take } of claims) {
      let item = pile;
      // ⚠⚠ A price is per PIECE, and a restocked stackable sits on the
      // shelf as one heap: handing over the heap sold thirty staves for the
      // price of one (found by the assembly drive). What was bought comes
      // off the heap.
      if (MixinApi.isStackable(item) && item.getQuantity() > take) {
        item = (await item.split(take)) as unknown as Stuff & Containable;
      }
      // Stamped before the hand-over, so `move` records the buyer's
      // custody (the fishing drive's restart: a bought good never placed
      // was in nobody's estate); a piece that then merges into the
      // buyer's like is gone, and its like is theirs.
      if (MixinApi.isChattel(item)) await item.stampChattel(owner);
      // Named before the move: a piece that arrives where its like already
      // is merges INTO it and is destroyed (the resident absorbs it).
      named = item.getPresentation();
      // Handed: `move` routes it onto the buyer, or sets it down at their
      // feet with the line.
      this.handOver(item, giver);
      last = item;
    }
    const out = this.bought(giver, last, total, owner, named, counted, size);
    if (!out.ok || n === asked) return out;
    const short = await CommandApi.wordReason("short-shelf", {});
    if (short === null) throw new Error("Stock: the 'short-shelf' row did not word");
    return { ...out, self: Mml.compose`${out.self} ${short.line}` };
  }

  /** The authored par depth for a line (by item template path). */
  parFor(itemTemplatePath: string): number {
    return (
      this.stockLines.find((l) => l.itemTemplatePath === itemTemplatePath)
        ?.par ?? 0
    );
  }

  /** The shelf count currently on hand for a line (by item template path). */
  onHand(itemTemplatePath: string): number {
    let n = 0;
    for (const item of this.offeredItems()) {
      if (item.getTemplatePath() !== itemTemplatePath) continue;
      // ⚠⚠ A STACK is its quantity, not one thing. A restocked stackable
      // merges on arrival, so counting objects read a shelf of thirty
      // staves as ONE and cloned twenty-nine more every hour, without
      // bound — found by the assembly drive, whose first forty-day clock
      // jump drained ~28,000 stave clones and wedged the world. Every
      // stackable stock line had the defect; timber was the first to sit
      // on a shelf long enough to show it.
      n += MixinApi.isStackable(item) ? item.getQuantity() : 1;
    }
    return n;
  }

  /**
   * Reset (repop): top each stock line back to its authored par by cloning
   * fresh goods from the line's template into the shelf. Notional restock —
   * items, never money (Law 2). The shelf clones are author-owned until
   * bought (they resolve via the chattel author fallback).
   */
  override async reset(): Promise<void> {
    for (const line of this.stockLines) {
      const src = this.sourceOf(line);
      // ⭐ A SUPPLIED line is bought, never cloned (economic bootstrap
      // D14): the keeper walks to the supplier and buys the shortfall on
      // terms. Only the import lines — goods nobody produces — come from
      // nothing.
      if (src.kind === "supplier") {
        // ⭐ …unless it names a backstop and the supplier has none to sell
        // (ceramics D28): then the shelf is imported to par, dearer.
        if (src.importBackstop === null) continue;
        if (await this.supplierHolds(src.business, line.itemTemplatePath)) continue;
      }
      // ⭐ A STORE-FED line is brought up from the store, never cloned.
      if (src.kind === "store") {
        await this.bringUp(line.itemTemplatePath);
        continue;
      }
      if (line.sizes) {
        for (const run of this.runsOf(line)) await this.mintRun(line, run);
        continue;
      }
      // ⚠ Par is counted in PIECES, as `onHand` counts them, and a stack is
      // made with its own many in it: par 2400 sheets is twelve rolls. Counted
      // as one, each, they made twenty-four hundred rolls of two hundred.
      let need = line.par - this.onHand(line.itemTemplatePath);
      while (need > 0) {
        const item = await StuffApi.clone<Stuff & Containable>(
          line.itemTemplatePath,
        );
        need -= MixinApi.isStackable(item) ? Math.max(1, item.getQuantity()) : 1;
        ContainmentApi.move(item, this as unknown as Stuff & Container);
      }
    }
  }

  /**
   * ⭐ Bring a store-fed line up to par from its store, on the house's
   * claim (D8) — or up to `atLeast` on the shelf, when a buyer asks for
   * more than par (`buy block 5`). Returns how many came up — 0 when the
   * house holds no claim or the store is empty: *an empty store means an
   * empty counter*.
   */
  public async bringUp(itemTemplatePath: string, atLeast = 0): Promise<number> {
    const line = this.lineFor(itemTemplatePath);
    if (!line) return 0;
    const src = this.sourceOf(line);
    if (src.kind !== "store") return 0;
    const store = this.storeAt(src.store);
    if (store === null) return 0;
    const need = Math.max(line.par, atLeast) - this.onHand(itemTemplatePath);
    if (need < 1) return 0;
    const goods = await store.drawForHouse(itemTemplatePath, need);
    for (const g of goods) {
      if (MixinApi.isContainable(g)) ContainmentApi.move(g, this as unknown as Stuff & Container);
    }
    return goods.length;
  }

  /**
   * Could the person buying pay for `count` of the store-fed line `word`
   * names? True for anything else (a shelf-only line is sold as it stands,
   * short or not) and for an unpriced line (refused at the sale).
   */
  private async buyerCovers(word: string, count: number): Promise<boolean> {
    const line = this.lineForWord(word);
    if (line === null || this.sourceOf(line).kind !== "store") return true;
    const price = this.priceFor(line.itemTemplatePath);
    return price == null || BankingApi.canSettle(Money.of(price * count, BankingApi.compactCurrency()));
  }

  /**
   * Bring up the store-fed line a buyer's word names — `buy block` as well
   * as `buy ice-block` — so the shelf holds the `count` asked for before the
   * counter sells (or says it is bare). Returns how many came up.
   */
  public async bringUpFor(keyword: string, count = 1): Promise<number> {
    const line = this.lineForWord(keyword);
    if (line === null || this.onHand(line.itemTemplatePath) >= count) return 0;
    return this.bringUp(line.itemTemplatePath, count);
  }

  /** The live store at a path, or null. */
  private storeAt(path: string): (Stuff & Store) | null {
    const s = StuffApi.findByTemplatePath<Stuff>(path);
    return s && MixinApi.isStore(s) ? s : null;
  }

  /**
   * ⭐ The house BUYS a good off somebody (`sell`) — the act a counter
   * performs, so the counter owns the sequence and returns its refusals:
   * the line must say the house buys it; somebody is behind the counter;
   * the good is the seller's own; a store-fed line's store has room; the
   * seller has an account; the house can pay. Every gate is asked BEFORE
   * the money moves. Then the house pays its bid as cost of goods (the
   * terms leg: the house paying a supplier), and the good goes where the
   * line is refilled from — into the store on the house's claim, or onto
   * the shelf as the house's.
   */
  public async buyFrom(seller: Stuff, item: Stuff & Containable): Promise<BuyFromOutcome> {
    const no = (reason: string, line: string): BuyFromOutcome => ({ ok: false, reason, line });
    const path = this.lineKeyFor(item);
    const line = this.lineFor(path);
    if (!line || line.buys !== true) return no("not-bought", "The house does not buy that.");
    const venue = (this as unknown as Stuff).getIdentityPath() ?? "";
    const business = await EmploymentApi.ensureOperatorAt(venue);
    const who = seller.getIdentityPath();
    if (!business || !who || this.requestAttention(who).status === "closed") {
      return no("unattended", "There's no one behind the counter just now.");
    }
    if (MixinApi.isChattel(item)) {
      const owner = await item.chattelOwner();
      if ((owner?.kind === "player" || owner?.kind === "organization") && owner.templatePath !== who) {
        return no("not-yours", "That is not yours to sell.");
      }
      // ⭐ A bound title never moves (aether-devices D10) — refused before
      // the house pays, never discovered after the money moved.
      if (item.isTitleBound()) return no("bound", "That is bound to you — no one can buy it.");
    }
    const src = this.sourceOf(line);
    const store = src.kind === "store" ? this.storeAt(src.store) : null;
    if (src.kind === "store") {
      if (store === null) return no("no-store", "The house has nowhere to put it.");
      const veto = (MixinApi.isContainer(store) ? store.canAddContainable?.(item) : undefined) ?? { ok: true };
      if (!veto.ok) return no("store-refuses", veto.reason ?? "The house has no room for it.");
    }
    const bid = this.bidFor(path);
    if (bid === null) return no("not-priced", "The house will not put a price on that.");
    const sellerAccount = await BankingApi.primaryAccountIdOf(who);
    if (!sellerAccount) return no("no-account", "You have no bank account to be paid into.");
    // ⭐ Claimed before the house pays (money-sweep D3): the same good sold
    // twice at once is bought once — the second finds it the house's.
    const count = MixinApi.isStackable(item) ? item.getQuantity() : 1;
    if (!this.claimPieces(item, count)) return no("not-yours", "That is not yours to sell.");
    try {
      return await this.buyClaimed(item, who, business, sellerAccount, bid, store);
    } finally {
      this.releasePieces(item, count);
    }
  }

  /** {@link buyFrom} once the good is claimed: the house pays, then takes it. */
  private async buyClaimed(
    item: Stuff & Containable,
    who: string,
    business: BusinessStuff,
    sellerAccount: string,
    bid: number,
    store: (Stuff & Store) | null,
  ): Promise<BuyFromOutcome> {
    const no = (reason: string, line: string): BuyFromOutcome => ({ ok: false, reason, line });
    // Read again under the claim: a sale of this good that finished while
    // this one awaited has made it the house's.
    if (MixinApi.isChattel(item)) {
      const owner = await item.chattelOwner();
      if ((owner?.kind === "player" || owner?.kind === "organization") && owner.templatePath !== who) {
        return no("not-yours", "That is not yours to sell.");
      }
    }
    let boughtTx = "";
    try {
      const houseAccount = await EmploymentApi.operatingAccountOf(business);
      boughtTx = await BankingApi.payTerms(houseAccount, sellerAccount, Money.of(bid, BankingApi.compactCurrency()), `bought: ${item.getPresentation()}`);
    } catch (err) {
      // ⭐ Only a refusal is the house not paying (P3); a defect propagates.
      if (!(err instanceof Refusal)) throw err;
      this._shortOfMoney = true;
      return no("house-cannot-pay", "The house cannot pay for that just now.");
    }
    this._shortOfMoney = false;
    // The house's from the moment it is paid for — BEFORE the store can
    // adopt it as a line's face, or the seller could `get` it back as
    // theirs and sell it twice (the pre-merge audit).
    if (MixinApi.isChattel(item)) await item.transferChattel(business, { kind: "sale", txId: boughtTx });
    if (store !== null) {
      const taken = await store.receive(item, store.getBusinessPath());
      if (taken.ok) return { ok: true, paidMinor: bid, intoStore: true };
      // Paid for and refused by the book: the good is the house's either
      // way — it goes on the counter rather than vanish.
    }
    ContainmentApi.move(item, this as unknown as Stuff & Container);
    return { ok: true, paidMinor: bid, intoStore: false };
  }

  /** The shop restocks while browsed — repop-ing a watched room is fine. */
  override resetsWhilePresent(): boolean {
    return true;
  }

  override getLong(): string {
    const base = super.getLong();
    // ⭐ Everything the counter SELLS, not only what it restocks: a house's
    // own goods (the silk house's cocoons, set out by its hand) are priced
    // with no stock line, and a slate that leaves them off tells a buyer
    // the one thing on the table is not for sale (silk's browser walk).
    const keys = [
      ...new Set([
        ...this.stockLines.map((l) => l.itemTemplatePath),
        ...this.pricedKeys(),
      ]),
    ];
    // The slate's shipped form is a bare number in zorkmids — `float-rod
    // (11)` — and a computed ask with a fraction keeps its two decimals
    // (`(4.50)`); the price itself is minor (D14).
    const per = Currency.of(BankingApi.compactCurrency()).minorPerUnit;
    const lines = keys
      .map((key) => {
        const price = this.priceFor(key);
        const line = this.lineFor(key);
        const leaf = key.split("/").pop() ?? key;
        const name = line?.sizes ? `${leaf} (${this.runWords(line)})` : leaf;
        if (price == null) return name;
        const units = price % per === 0 ? String(price / per) : (price / per).toFixed(2);
        return `${name} (${units})`;
      })
      .join(", ");
    const shelves = lines.length > 0 ? `${base} On the shelves: ${lines}.` : base;
    const buying = this.buyingWords();
    return buying ? `${shelves} ${buying}` : shelves;
  }

  /**
   * ⭐ What the house BUYS, said before anybody makes the trip (the review:
   * a newcomer's sale failed on a limit nobody could see). The bid; or that
   * the store is full; or that the house turned a seller away for want of
   * money (remembered from the last failed sale, cleared by the next good
   * one — a counter cannot read its balance on a look).
   */
  private buyingWords(): string {
    const parts: string[] = [];
    for (const line of this.stockLines) {
      if (line.buys !== true) continue;
      const name = line.itemTemplatePath.split("/").pop() ?? line.itemTemplatePath;
      const src = this.sourceOf(line);
      const store = src.kind === "store" ? this.storeAt(src.store) : null;
      if (store !== null) {
        const cap = store.getCapacityKg();
        const held = store.totalKg();
        if (cap > 0 && held >= cap) {
          parts.push(`The house is buying no ${name} — its store is full.`);
          continue;
        }
      }
      if (this._shortOfMoney) {
        parts.push(`The house is buying no ${name} just now — it is short of money.`);
        continue;
      }
      const bid = this.bidFor(line.itemTemplatePath);
      if (bid !== null) parts.push(`The house buys ${name} at ${Money.of(bid, BankingApi.compactCurrency()).render()}.`);
    }
    return parts.join(" ");
  }

  /** Transient: the last sale to the house failed on its money (cleared by a good one). */
  private _shortOfMoney = false;

  /**
   * The line `look` appends for a good on this counter (economic bootstrap
   * D11): a terms good says whose it still is — *held on the farm outfit's
   * terms until sold* — and the shop's ask; a consigned good its consignor's
   * ask. A stock good says the shop's ask alone; a good the shop has not
   * priced says nothing.
   */
  public termsLineFor(item: Stuff): string {
    if (!MixinApi.isChattel(item)) return "";
    const listing = this.listingFor(item.getChattelId());
    if (!listing) {
      const ask = this.priceFor(item.getTemplatePath() ?? "");
      return ask === null ? "" : `The shop asks ${Money.of(ask, BankingApi.compactCurrency()).render()}.`;
    }
    const consignor = StuffApi.findByTemplatePath(listing.consignorKey);
    const who = consignor && MixinApi.isOrganization(consignor)
      ? consignor.label()
      : consignor?.getPresentation() ?? "its supplier";
    if (listing.basis === "terms") {
      const ask = this.priceFor(item.getTemplatePath() ?? "");
      return `Held on ${who}'s terms until sold${ask !== null ? `; the shop asks ${Money.of(ask, BankingApi.compactCurrency()).render()}` : ""}.`;
    }
    return `On consignment for ${who} at ${Money.of(listing.askMinor, BankingApi.compactCurrency()).render()}.`;
  }
}
