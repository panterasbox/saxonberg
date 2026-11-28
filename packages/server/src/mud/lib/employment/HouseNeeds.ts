/**
 * HouseNeeds — what one house most wants, as it last filed it: its largest
 * open seat and its deepest-short bought line (front-page-sources D21–D23).
 *
 * ⭐ A value object over the `house-needs` document the house files at
 * `<house>/needs` (the `Program` / `Release` shape: a document, a value
 * class over its data). One top need of each kind per house is enough —
 * the world's largest is the largest of the houses' largest, and when it
 * is met the house's next pass files its next.
 *
 * ⚠ A derived projection, never a source of truth: nothing in the world
 * reads one to decide anything, and a deleted report is filed again by the
 * house's next pass. `…SinceS` is the game second this need first became
 * the house's top one, kept while it stays the top one — the ranking's
 * *newest* tiebreak.
 */

/** The document kind a house's report is filed as. */
export const HOUSE_NEEDS_KIND = 'house-needs';

/** The leaf a house files its report under, below its own path. */
export const HOUSE_NEEDS_LEAF = 'needs';

/** The stored shape (the `house-needs` kind's fields). */
export interface HouseNeedsData {
  /** The house's own name, for the line's *where*. */
  label: string;
  /** Places in the house's largest opening; 0 for none or a closed house. */
  hiringOpen: number;
  /** That seat in words (its noun, else its label); '' with none. */
  hiringWhat: string;
  /** Game second that seat became the top one; 0 with none. */
  hiringSinceS: number;
  /** The deepest shortfall among its bought lines, per mille (0–1000). */
  buyingShort: number;
  /** That good in words; '' with none. */
  buyingWhat: string;
  /** Game second that line became the top one; 0 with none. */
  buyingSinceS: number;
}

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

export class HouseNeeds {
  public readonly label: string;
  public readonly hiringOpen: number;
  public readonly hiringWhat: string;
  public readonly hiringSinceS: number;
  public readonly buyingShort: number;
  public readonly buyingWhat: string;
  public readonly buyingSinceS: number;

  /**
   * ⚠ A public constructor over loose data rather than a `fromData`
   * static: `lint:lib-statics` is a ratchet (the `Opening` precedent). A
   * stored report read back from the document tree is passed straight in;
   * anything missing or mistyped reads as no need.
   */
  public constructor(data: Partial<HouseNeedsData> | Record<string, unknown> = {}) {
    const d = data as Record<string, unknown>;
    this.label = str(d.label);
    this.hiringOpen = Math.max(0, Math.floor(num(d.hiringOpen)));
    this.hiringWhat = this.hiringOpen > 0 ? str(d.hiringWhat) : '';
    this.hiringSinceS = this.hiringOpen > 0 ? num(d.hiringSinceS) : 0;
    this.buyingShort = Math.min(1000, Math.max(0, Math.round(num(d.buyingShort))));
    this.buyingWhat = this.buyingShort > 0 ? str(d.buyingWhat) : '';
    this.buyingSinceS = this.buyingShort > 0 ? num(d.buyingSinceS) : 0;
  }

  /** Does this report say exactly what `other` says? (The pass writes only on a difference.) */
  public sameAs(other: HouseNeeds | null): boolean {
    if (other === null) return false;
    const a = this.serialize();
    const b = other.serialize();
    return (Object.keys(a) as Array<keyof HouseNeedsData>).every((k) => a[k] === b[k]);
  }

  /** The document's data. */
  public serialize(): HouseNeedsData {
    return {
      label: this.label,
      hiringOpen: this.hiringOpen,
      hiringWhat: this.hiringWhat,
      hiringSinceS: this.hiringSinceS,
      buyingShort: this.buyingShort,
      buyingWhat: this.buyingWhat,
      buyingSinceS: this.buyingSinceS,
    };
  }
}
