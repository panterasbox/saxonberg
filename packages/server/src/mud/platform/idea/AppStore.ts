/**
 * AppStore — the one app store (stream arrival D21), reached as
 * `TemplateApi.appStore()`.
 *
 * ⭐ **An app is in the store because a pack PUBLISHED it** — it ships an
 * `app-listing` document (`content/apps/<key>.yaml`) naming the `App` row a
 * device installs. Nothing searches the template table for apps: a row is
 * not an app because of where it is filed or what a field says, and the
 * store is what the packs declared when they were installed. A newly
 * published app reaches every phone that exists, because a phone installs
 * from the store at runtime like a real phone would.
 *
 * ⭐ A listing is named by the shortest unique suffix of its PATH (paths
 * W4): `apps install clock` while one pack lists a `clock`; with a second,
 * `apps install ice/apps/clock` (or the whole path), and the bare word is
 * answered with every path it names. A license is the listing's path, so
 * two `clock`s are two licenses. The person's own wallet, calendar and
 * forums are not listed, so they are never offered to a device.
 *
 * A document catalogue: `all()` reads every listing (documents are meant to
 * be read by kind), {@link AppStore.lookup} names one.
 */

import { DocumentCatalogue } from "../../lib/document/DocumentCatalogue";
import type { BoundaryRole } from "../../lib/security/BoundaryRole";
import type { NameAnswer } from "../../api/grammar";

/** How a listing is sold (the Exchange build): free, owned (one payment, kept) or a subscription (a term that renews). */
export type LicenseKind = "free" | "owned" | "subscription";

/** Validation array companion to {@link LicenseKind}. */
export const LICENSE_KINDS: readonly LicenseKind[] = ["free", "owned", "subscription"];

/** One app in the store. */
export interface StoreApp {
  /** The listing's leaf — its word while no other pack lists the same one. */
  key: string;
  /** The listing document's path — its identity, and the license it sells. */
  listing: string;
  /** The `App` row a line installs. */
  path: string;
  /** The price, in whole zorkmids (`z`) of the compact currency; 0 when free. */
  price: number;
  /** How it is sold. */
  license: LicenseKind;
  /** A subscription's term, in game days; 0 otherwise. */
  termDays: number;
  /** Who is paid the main leg of a sale — a Business row's path; `''` when free. */
  publisher: string;
}

/** What the store answers for a typed name: one listing, none, or a tie (`titles`: the paths a word names). */
export type StoreLookup = NameAnswer<StoreApp>;

export default class AppStore extends DocumentCatalogue<StoreApp> {
  /** A register everyone reads. */
  static boundaryRole: BoundaryRole = "commons";

  protected readonly kind = "app-listing";

  /**
   * Validate a listing; throws naming what is wrong (the installer's
   * validator too). The cross-field meaning (the Exchange build): `free` ⇔
   * price 0; a subscription has a term; a priced listing names its publisher.
   */
  public parse(data: Record<string, unknown>, path: string): StoreApp {
    const key = path.slice(path.lastIndexOf("/") + 1);
    const app = typeof data.app === "string" ? data.app.trim() : "";
    if (!app.startsWith("/")) throw new Error(`app listing '${path}': 'app' must name an App row's path`);
    const price = data.price === undefined ? 0 : Number(data.price);
    if (!Number.isInteger(price) || price < 0) throw new Error(`app listing '${path}': 'price' must be a whole number of z, 0 or more`);
    const license = (data.license === undefined ? "free" : String(data.license)) as LicenseKind;
    if (!LICENSE_KINDS.includes(license)) throw new Error(`app listing '${path}': 'license' must be one of ${LICENSE_KINDS.join(", ")}`);
    if ((license === "free") !== (price === 0)) throw new Error(`app listing '${path}': a free listing has price 0, and a priced one is owned or a subscription`);
    const termDays = data.termDays === undefined ? 0 : Number(data.termDays);
    if (license === "subscription" && !(termDays > 0)) throw new Error(`app listing '${path}': a subscription names its term ('termDays' > 0)`);
    const publisher = typeof data.publisher === "string" ? data.publisher.trim() : "";
    if (price > 0 && !publisher.startsWith("/")) throw new Error(`app listing '${path}': a priced listing names its publisher — a Business row's path`);
    return { key, listing: path, path: app, price, license, termDays: license === "subscription" ? termDays : 0, publisher };
  }

  /** Every published app, by key order (then path). */
  public async published(): Promise<StoreApp[]> {
    return (await this.all()).sort((a, b) => a.key.localeCompare(b.key) || a.listing.localeCompare(b.listing));
  }

  /**
   * The listing a typed name names — its word, more of its path, or the
   * whole path ({@link DocumentCatalogue.pathNamed}) — or nothing, or every
   * path a shared word names.
   */
  public async lookup(typed: string): Promise<StoreLookup> {
    const named = await this.pathNamed(typed);
    if (named.kind === "one") return { kind: "one", one: named.one.value };
    if (named.kind === "tie") return { kind: "tie", tie: named.tie.map((t) => t.value), titles: named.titles };
    return named;
  }
}
