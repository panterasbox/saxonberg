/**
 * ExchangeWorks — **the Exchange's works**: the register of every player's
 * line, the up-or-down state the apps ride on, and the sale of an app (the
 * Exchange build, aether-devices-slate § 12).
 *
 * The kernel's lines meet the Exchange through this one object, over the
 * kernel protocol `LineKeeperMixin` (found by the setting
 * `exchange.worksPath`) — the way `teleport` meets a TPA node over
 * `TravelNode`. The kernel never names `/system/exchange`.
 *
 * ## ⭐⭐ You file; you do not hold the pen
 *
 * A line is the Exchange's book about a person: the apps installed and every
 * credential issued (the payment link, clearance, keys, licenses). It lives
 * under the Exchange's own branch (`/system/exchange/lines/<key>`, kind
 * `line`), written only by this register through the register transport
 * (`DocumentApi.saveToRegister`). A line its subscriber could edit would be
 * a forged license. Every read re-checks the path lies under this
 * register's prefix and is of its kind.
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

import { Idea } from "@saxonberg/server/mud/lib/stuff/Idea";
import { RegistrarMixin, type Registrar } from "@saxonberg/server/mud/lib/document/Registrar";
import {
  LineKeeperMixin,
  type AppSale,
  type LineRecord,
} from "@saxonberg/server/mud/lib/augmentation/LineKeeper";
import { Refusal, type VetoResult } from "@saxonberg/server/mud/lib/errors";
import { DocumentApi } from "@saxonberg/server/mud/api/document";
import { AppApi } from "@saxonberg/server/mud/api/app";
import { AppSettingKeys } from "@saxonberg/server/mud/lib/config/AppSettings";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import { BankingApi } from "@saxonberg/server/mud/api/banking";
import { EmploymentApi } from "@saxonberg/server/mud/api/employment";
import type { Stuff, EvictionContext } from "@saxonberg/server/mud/lib/stuff/Stuff";
import type { FieldMeta } from "@saxonberg/server/mud/lib/mixin";
import type { Charge, RemittanceSplit, SettlementReceipt } from "@saxonberg/server/mud/lib/banking/Charge";
import type { SerializedCredential } from "@saxonberg/server/mud/lib/credential/Credential";
import { Money } from "@saxonberg/server/mud/lib/banking/Money";

/** The document kind a line is filed as (declared by this pack's `content/kinds/line.yaml`). */
export const LINE_KIND = "line";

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

export default class ExchangeWorks extends LineKeeperMixin(RegistrarMixin(Idea)) {
  static fieldMeta: FieldMeta = {
    authority: { persistent: true, authorable: true },
  };

  /** The Exchange Business — whose operating account takes the Exchange's cut. */
  protected authority = "";

  /** Up or down. Runtime only: nothing sets it in the game yet, and a restart brings the works up. */
  private _worksUp = true;

  public getAuthority(): string {
    return this.authority;
  }
  public setAuthority(value: string): void {
    this.authority = typeof value === "string" ? value : "";
  }

  public isWorksUp(): boolean {
    return this._worksUp;
  }

  /** The stage seam and, later, the grid's: bring the works down or up. */
  public setWorksUp(value: boolean): void {
    this._worksUp = value === true;
  }

  /** The works are the book, and their up-or-down state is held here — never evicted. */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: "the Exchange's works hold the register and the works' state" };
  }

  /* ───────────── the register ───────────── */

  /** The document path a line is filed at. */
  public pathOf(key: string): string {
    return `${this.getRegisterPrefix()}/${key}`;
  }

  /** Is `path` inside this register's own branch? (the boundary every read checks) */
  private isOwnPath(path: string): boolean {
    const prefix = this.getRegisterPrefix();
    return prefix !== "" && path.startsWith(`${prefix}/`);
  }

  public override async readLine(key: string): Promise<LineRecord | null> {
    if (!key || this.getRegisterPrefix() === "") return null;
    const doc = await DocumentApi.read(this.pathOf(key));
    if (doc === null || !this.isOwnPath(doc.getPath()) || doc.getKind() !== LINE_KIND) return null;
    return this.parseRecord(doc.getData());
  }

  public override async fileLine(key: string, record: LineRecord): Promise<void> {
    if (!key) throw new Error("ExchangeWorks.fileLine: a line is filed under a key");
    await DocumentApi.saveToRegister(
      this as unknown as Stuff & Registrar,
      this.pathOf(key),
      { ...record } as unknown as Record<string, unknown>,
    );
  }

  /** Close a line: its record is filed closed, and reads as no line. */
  public override async closeLine(key: string): Promise<void> {
    if (!key) return;
    await DocumentApi.saveToRegister(this as unknown as Stuff & Registrar, this.pathOf(key), {
      subscriber: "",
      installedApps: [],
      credentials: [],
      closed: true,
    });
  }

  /** Parse a stored payload into a record, or `null` when it is not one (or is closed). */
  private parseRecord(data: unknown): LineRecord | null {
    if (typeof data !== "object" || data === null) return null;
    const d = data as Record<string, unknown>;
    if (d.closed === true) return null;
    return {
      subscriber: typeof d.subscriber === "string" ? d.subscriber : "",
      installedApps: Array.isArray(d.installedApps)
        ? d.installedApps.filter((p): p is string => typeof p === "string")
        : [],
      credentials: Array.isArray(d.credentials)
        ? (d.credentials.filter((c) => typeof c === "object" && c !== null) as SerializedCredential[])
        : [],
    };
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
    const exchange = await this.operatingAccount(this.authority);
    if (publisher === null || exchange === null) {
      throw new Refusal("no-exchange", { app: sale.listing });
    }
    const base = Math.max(0, Math.floor(dial(AppSettingKeys.exchangeCutBase, 0)));
    const rate = Math.max(0, dial(AppSettingKeys.exchangeCutRate, 0));
    const royaltyRate = Math.min(1, Math.max(0, dial(AppSettingKeys.exchangeRoyaltyRate, 0)));
    const cut = Math.min(price, base + Math.floor(price * rate));
    const royalty = Math.floor(cut * royaltyRate);
    const share = sale.makers.length > 0 ? Math.floor(royalty / sale.makers.length) : 0;
    const splits: RemittanceSplit[] = [];
    let paidOn = 0;
    if (share > 0) {
      const bank = await this.exchangeBank();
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

  /** The bank the Exchange banks at — where it pays the makers' treasuries. */
  private async exchangeBank(): Promise<string> {
    const business = await StuffApi.singleton<Stuff>(this.authority).catch(() => null);
    return business && MixinApi.isBusiness(business) ? business.getBanksAt() : "";
  }
}
