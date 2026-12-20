/**
 * Brand — one product brand of the corpos Catalog as a leaf Idea.
 *
 * A `Brand` is a named product line (Volk vodka, Vionne Noir) that resolves
 * to **one** owning {@link Corpo} — or to **none** (the independent). Like
 * {@link Corpo}, a pure-data leaf template read by the catalogue from
 * `template.data`, never cloned as live Stuff.
 *
 * ⭐ **A mark lives under its owner (paths W5).** A firm's marks are rows at
 * `/corpo/<firm>/brands/<mark>`; an independent business's mark is a row
 * BESIDE its business row (a sibling under the same `idea/` folder). The
 * catalogue finds a mark wherever it lies by its class, so the path is the
 * mark's identity and its LEAF is its word (`volk`) — no `key:` is
 * authored. A `brand:` reference names a mark by path, or by its word while
 * the word names one mark.
 *
 * **`owner` is a Corpo `key`; the empty string is the independent.** Under
 * a firm's folder the folder says whose it is (`/corpo/veshko/brands/volk`
 * is Veshko's) and the row states no `owner:`; elsewhere the row states it. A
 * brand with `owner === ''` is a real, named brand carried by no corpo —
 * the microdistiller / family operation (Crowsfoot Gin). The independent
 * path falls out of the model as the *absence of an owner edge*, not a
 * special-cased second mechanism. The `''` sentinel mirrors
 * `Discipline.iscedf: ''` ("no anchor") and round-trips cleanly through the
 * descriptor coercer.
 *
 * **Real categories, fictional brands.** `category` is the honest product
 * category (`'gin'`, `'vodka'`, `'whiskey'`); the brand name is invented
 * (no trademark risk). `positioning` is an authored label as **data only**
 * — the price→quality economics (price tracks brand positioning, not the
 * verdict) belong to the bar / economy builds, not here.
 */

import { Idea } from "../../../lib/stuff/Idea";
import { NamedMixin } from "../../../lib/description/Named";
import type { FieldMeta } from "../../../lib/mixin";

/**
 * The runtime descriptor the catalogue caches — a plain projection of a
 * Brand template's `data`. `owner === ''` is the independent marker the
 * catalogue / logic interprets (resolves to a null corpo).
 */
export interface BrandDescriptor {
  /** The mark's template path — its identity (`/corpo/veshko/brands/volk`). */
  path: string;
  /** The mark's word: its path's leaf (`volk`). */
  key: string;
  name: string;
  /** Owning Corpo `key`, or `''` for an independent (no corpo mark). */
  owner: string;
  /**
   * ⭐ A polity's mark: the government key whose colors this
   * is — a flag. `''` for a trade brand. `owner` is unchanged: a
   * government's brand is carried by no corpo.
   */
  government: string;
  category: string;
  positioning: string;
  descriptor: string;
}

/**
 * ⭐ The brand's **display name** ("Volk") comes from `NamedMixin` — the one
 * general-purpose "something a person named" surface, reused rather than
 * reinvented. A brand uses only `name`; honorific/surname/suffix ride along
 * unused (the mixin's opt-out posture). `getAllFieldMeta` merges the mixin's
 * `name` meta with the block below property-by-property.
 */
export default class Brand extends NamedMixin(Idea) {
  /** The class every mark row names — the catalogue finds marks by it. */
  static readonly CLASS_PATH = "/platform/idea/corpo/Brand";

  /** Owning Corpo `key`, or `''` = independent (no corpo mark). */
  public owner: string = "";
  /** The government whose colors this is (`''` — a trade brand). */
  public government: string = "";
  /** Honest product category (e.g. `'vodka'`, `'gin'`, `'whiskey'`). */
  public category: string = "";
  /** Authored positioning label (data only; not a price). */
  public positioning: string = "";
  /** Authored flavor / descriptor line. */
  public descriptor: string = "";

  static fieldMeta: FieldMeta = {
    owner: { persistent: true },
    government: { persistent: true },
    category: { persistent: true },
    positioning: { persistent: true },
    descriptor: { persistent: true },
  };

  /** The owning Corpo `key`, or `''` for an independent. */
  public getOwner(): string {
    return this.owner;
  }
  public setOwner(value: string): void {
    if (typeof value !== "string") {
      throw new TypeError(
        "Brand.owner must be a string (a Corpo key, or '' for independent)"
      );
    }
    this.owner = value;
  }

  /** The government whose colors this is, or `''` for a trade brand. */
  public getGovernment(): string {
    return this.government;
  }
  public setGovernment(value: string): void {
    if (typeof value !== "string") {
      throw new TypeError("Brand.government must be a string (a government key, or '')");
    }
    this.government = value;
  }

  /** Whether this brand belongs to no corpo (the independent). */
  public isIndependent(): boolean {
    return this.owner.length === 0;
  }

  public getCategory(): string {
    return this.category;
  }
  public setCategory(value: string): void {
    if (typeof value !== "string") {
      throw new TypeError("Brand.category must be a string");
    }
    this.category = value;
  }

  public getPositioning(): string {
    return this.positioning;
  }
  public setPositioning(value: string): void {
    if (typeof value !== "string") {
      throw new TypeError("Brand.positioning must be a string");
    }
    this.positioning = value;
  }

  public getDescriptor(): string {
    return this.descriptor;
  }
  public setDescriptor(value: string): void {
    if (typeof value !== "string") {
      throw new TypeError("Brand.descriptor must be a string");
    }
    this.descriptor = value;
  }
}
