/**
 * Utility — ⭐⭐ **a business that sells power** (power-utility S9, D13).
 *
 * A `Business` (one object: the house, its account, its staff) that adds
 * the terms it posts for the power it sells:
 *
 * - **`pricing`** — `moving` (the default: the marginal source's rate plus
 *   the utility's `margin`, so the price follows what the last watt cost),
 *   `flat` (`flatRate`, whatever the sources cost), or `free`;
 * - **`margin`** — what a moving rate adds to the marginal source's rate;
 * - **`billsOwn`** — whether it bills premises inside its own pen (the
 *   billing wave reads it);
 * - **`order`** — its posted shedding order, class words and premises
 *   extents ({@link shedOrder}; empty is the requirements' default);
 * - **`feeders`** — the keys of the trunks it serves. The grid finds a
 *   utility by its row, under any root, exactly as it finds a feeder, and
 *   stands it up as it compiles — so a trunk's utility is standing before
 *   its first dispatch.
 *
 * ⚠ Not `BusinessMixin` fields: 76 businesses would carry a margin. A
 * subclass, because selling power is a kind of business, not a property
 * every business has. Not a `Tariff` (the shipped service price list).
 *
 * See [docs/subsystems/energy.md].
 */

import Business from '@saxonberg/server/mud/platform/idea/Business';
import type { FieldMeta } from '@saxonberg/server/mud/lib/mixin';

/** The utility's class path — what the grid's roster keeps. */
export const UTILITY_CLASS = '/system/energy/idea/Utility';

/**
 * ⭐ The shedding classes, in the requirements' default order: premises in
 * arrears, then commercial, domestic, the street lights, industrial. A
 * utility that names no class sheds in this order; premises it names
 * (extents) leave their class and shed at their named place.
 */
export const SHED_CLASSES = ['arrears', 'commercial', 'domestic', 'streets', 'industrial'] as const;
export type ShedClass = (typeof SHED_CLASSES)[number];

/** How a utility prices what it sells. */
export const PRICINGS = ['moving', 'flat', 'free'] as const;
export type Pricing = (typeof PRICINGS)[number];

export default class Utility extends Business {
  static fieldMeta: FieldMeta = {
    pricing: { persistent: true, authorable: true },
    margin: { persistent: true, authorable: true },
    flatRate: { persistent: true, authorable: true },
    billsOwn: { persistent: true, authorable: true },
    order: { persistent: true, authorable: true },
    feeders: { persistent: true, authorable: true },
  };

  /** Authored: how it prices power. */
  public pricing: Pricing = 'moving';
  /** Authored: zorkmids a kWh a moving rate adds to the marginal source's. */
  public margin = 0;
  /** Authored: zorkmids a kWh under `flat` pricing. */
  public flatRate = 0;
  /** Authored: bill premises inside its own pen too. */
  public billsOwn = false;
  /** Authored: the posted shedding order. */
  public order: string[] = [];
  /** Authored: the keys of the trunks it serves. */
  public feeders: string[] = [];

  /** The applier's setter: an unknown pricing is refused loudly. */
  public setPricing(value: unknown): void {
    if (!(PRICINGS as readonly unknown[]).includes(value)) {
      throw new Error(
        `Utility.pricing: '${String(value)}' is not a pricing (expected one of ${PRICINGS.join(', ')})`,
      );
    }
    this.pricing = value as Pricing;
  }

  public getPricing(): Pricing {
    return this.pricing;
  }

  public setMargin(value: unknown): void {
    this.margin = Utility.nonNegative('margin', value);
  }

  public getMargin(): number {
    return this.margin;
  }

  public setFlatRate(value: unknown): void {
    this.flatRate = Utility.nonNegative('flatRate', value);
  }

  public getFlatRate(): number {
    return this.flatRate;
  }

  public setBillsOwn(value: unknown): void {
    this.billsOwn = value === true;
  }

  /** Does it bill premises inside its own pen too? */
  public getBillsOwn(): boolean {
    return this.billsOwn;
  }

  public setOrder(value: unknown): void {
    const list = Utility.stringList('order', value);
    const unknown = list.filter(
      (w) => !w.startsWith('/') && !(SHED_CLASSES as readonly string[]).includes(w),
    );
    if (unknown.length > 0) {
      throw new Error(
        `Utility.order: '${unknown.join("', '")}' is neither a premises extent nor a class (${SHED_CLASSES.join(', ')})`,
      );
    }
    this.order = list;
  }

  /**
   * ⭐ The shedding order it plans under (D10): class words and premises
   * extents, first to go first. An order that names no class keeps the
   * default classes and sheds the premises it names after them — Terminus
   * Power names only the infirmary, so the infirmary goes last. Nothing is
   * immune: a premises in no class named still sheds, after all of these.
   */
  public shedOrder(): readonly string[] {
    const namesAClass = this.order.some((w) => !w.startsWith('/'));
    return namesAClass ? [...this.order] : [...SHED_CLASSES, ...this.order];
  }

  public setFeeders(value: unknown): void {
    this.feeders = Utility.stringList('feeders', value);
  }

  /** The keys of the trunks it serves. */
  public getFeeders(): readonly string[] {
    return [...this.feeders];
  }

  /**
   * ⭐ The rate it charges now, zorkmids a kWh, given the marginal source's
   * rate: moving → that rate plus the margin; flat → the flat rate; free →
   * 0. With no marginal source (nothing on the trunk can make anything) a
   * moving rate has nothing to follow and is `null`.
   */
  public rateFor(marginalRate: number | null): number | null {
    switch (this.pricing) {
      case 'free':
        return 0;
      case 'flat':
        return this.flatRate;
      case 'moving':
        return marginalRate === null ? null : Utility.roundRate(marginalRate + this.margin);
    }
  }

  // ---------- private helpers (folded in from module scope) ----------

  /** A rate to the ten-thousandth, so 0.03 + 0.12 reads 0.15 and not 0.15000000000000002. */
  private static roundRate(r: number): number {
    return Math.round(r * 10_000) / 10_000;
  }

  private static nonNegative(field: string, value: unknown): number {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) {
      throw new Error(`Utility.${field}: a rate is a number of zorkmids, 0 or more (got ${String(value)})`);
    }
    return n;
  }

  private static stringList(field: string, value: unknown): string[] {
    if (!Array.isArray(value) || value.some((v) => typeof v !== 'string' || v === '')) {
      throw new Error(`Utility.${field}: a list of names (got ${JSON.stringify(value)})`);
    }
    return [...(value as string[])];
  }
}
