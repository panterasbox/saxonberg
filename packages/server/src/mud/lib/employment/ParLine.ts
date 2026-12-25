/**
 * ParLine — one line of a Business's **par manifest**: the level of a
 * category of goods the house means to keep on hand, and the supplier it
 * buys from when short.
 *
 * A value object (the `Position` precedent): plain data plus `fromData`,
 * no `Stuff`, no identity. The manifest lives on the Business because
 * policy is the owner's — the supplier is a business relationship, the
 * level is a decision, and neither is a fact about the room. What is *on
 * hand* against a line is never stored: `EmploymentApi.stockSheetFor`
 * derives it from what the viewer can perceive (the aether is a modem,
 * not a sense organ — a sheet shows what you could see from where you
 * stand).
 *
 * ⭐⭐ `exemplar` is what the house ORDERS when the line is short and
 * there is none left to point at. A carriage order names an item, and a
 * keeper with an empty rail has none — so without this a venue that
 * opens with nothing on the shelf can never order anything and never
 * opens at all. It is the proprietor's decision (*which* gin this bar
 * stocks), which is why it is authored beside the level rather than read
 * off whatever the supplier happens to have.
 *
 * `category` is matched against a **material tag** (a bottle of gin
 * carries the `gin` tag on its interior material; a crate of limes the
 * `lime` tag on the fruit's material) or, for glassware, the glass row's
 * own `category` field. Units: `L` sums bulk litres, `count` counts
 * discrete items, `kg` sums bulk mass.
 *
 * ⭐ A line carries no price: what an order of it pays is the goods at
 * the supplier's posted prices, read when it is posted — the fetching is the
 * house's courier run's to pay
 * (the `restocks` brain; owner, 2026-12-17).
 */

/** The unit a par level is denominated in. */
export type ParUnit = 'L' | 'count' | 'kg';
export const PAR_UNITS: readonly ParUnit[] = ['L', 'count', 'kg'];

/** The stored / authored shape of a {@link ParLine}. */
export interface ParLineData {
  /** The category key — a material tag, or a glass row's `category`. */
  category: string;
  /** The lowest grade band the house accepts (`''` = any). */
  minGrade?: string;
  /** The level to keep on hand, in `unit`. */
  level: number;
  unit: ParUnit;
  /** The Business (templatePath) this line is bought from (`''` = none). */
  supplier?: string;
  /**
   * The template path of the good to order when the line is short and
   * nothing of it is on hand (`''` = none — the line can then only be
   * re-ordered while a unit is still on the shelf).
   */
  exemplar?: string;
}

export class ParLine {
  private constructor(
    public readonly category: string,
    public readonly minGrade: string,
    public readonly level: number,
    public readonly unit: ParUnit,
    public readonly supplier: string,
    public readonly exemplar: string,
  ) {}

  /** Coerce a loosely-typed (authored / hydrated) blob into a ParLine. */
  public static fromData(data: Partial<ParLineData>): ParLine {
    const unit = PAR_UNITS.includes(data.unit as ParUnit)
      ? (data.unit as ParUnit)
      : 'count';
    const level = Number(data.level ?? 0);
    return new ParLine(
      String(data.category ?? ''),
      String(data.minGrade ?? ''),
      Number.isFinite(level) && level > 0 ? level : 0,
      unit,
      String(data.supplier ?? ''),
      String(data.exemplar ?? ''),
    );
  }

  /**
   * ⭐ How many pieces cover `shortfall` of this line when one piece holds
   * `holds` of it (front-page D18) — to the thousandth, so a 0.75 L bottle's
   * 6 L is 8, never 9. The keeper's order and the front page's words read
   * this one rule. `0` when a piece holds nothing.
   */
  public piecesFor(shortfall: number, holds: number): number {
    if (!(holds > 0) || !(shortfall > 0)) return 0;
    return Math.ceil(Math.round((shortfall / holds) * 1000) / 1000);
  }

  /** The plain-data round-trip form. */
  public serialize(): ParLineData {
    return {
      category: this.category,
      level: this.level,
      unit: this.unit,
      ...(this.minGrade ? { minGrade: this.minGrade } : {}),
      ...(this.supplier ? { supplier: this.supplier } : {}),
      ...(this.exemplar ? { exemplar: this.exemplar } : {}),
    };
  }
}
