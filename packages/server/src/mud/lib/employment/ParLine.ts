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
  /**
   * ⭐ What the house pays to have ONE unit of this line delivered — goods
   * plus carriage, in whole zorkmids, authored (sugar W6; the reader converts). Set, it prices the order by
   * the shortfall, and the keeper orders only what the house can fund at
   * that rate; unset (0), the keeper's brain prices every line alike.
   */
  rewardPerUnit?: number;
}

export class ParLine {
  private constructor(
    public readonly category: string,
    public readonly minGrade: string,
    public readonly level: number,
    public readonly unit: ParUnit,
    public readonly supplier: string,
    public readonly exemplar: string,
    public readonly rewardPerUnit: number,
  ) {}

  /** Coerce a loosely-typed (authored / hydrated) blob into a ParLine. */
  public static fromData(data: Partial<ParLineData>): ParLine {
    const unit = PAR_UNITS.includes(data.unit as ParUnit)
      ? (data.unit as ParUnit)
      : 'count';
    const level = Number(data.level ?? 0);
    const perUnit = Number(data.rewardPerUnit ?? 0);
    return new ParLine(
      String(data.category ?? ''),
      String(data.minGrade ?? ''),
      Number.isFinite(level) && level > 0 ? level : 0,
      unit,
      String(data.supplier ?? ''),
      String(data.exemplar ?? ''),
      // Whole zorkmids, kept to the hundredth (a keg's carriage is 0.05/L).
      Number.isFinite(perUnit) && perUnit > 0 ? Math.round(perUnit * 100) / 100 : 0,
    );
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
      ...(this.rewardPerUnit ? { rewardPerUnit: this.rewardPerUnit } : {}),
    };
  }
}
