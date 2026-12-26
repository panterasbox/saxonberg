/**
 * SizeChart — ⭐ **the sizes stock clothes and shoes are made in**, for one
 * body plan: S to L, 1 to 5.
 *
 * A band is a SHARE of the mean of the people a piece is cut for, so a 3 is
 * the average foot of that people whoever they are, and one chart serves
 * every people of a plan. The document (`<root>/size-charts/<name>`) states
 * the bands; a body plan names it (`BodyPlan.getSizeChart`).
 *
 * A size is read two ways: which band a BODY would take ({@link takes}), and
 * which band a piece was CUT to ({@link sizeOf}) — the second answers `null`
 * for a piece cut to one body, which has no size.
 */

import type Species from '../species/Species';

/** What a chart sizes: clothes by height and girth, shoes by the foot. */
export type SizedKind = 'garments' | 'shoes';

/** A body's measures, or what a piece was cut to: metres, and the girth index. */
export interface Measures {
  readonly statureM: number;
  readonly girthIndex: number;
  readonly footM: number;
}

/** One size, as shares of a people's mean. */
interface Band {
  readonly size: string;
  readonly stature: number;
  readonly girth: number;
  readonly foot: number;
}

/**
 * A misfit (signed, a share of the cut) under this is a fit, and nothing is
 * said of it. A body farther than this from every band takes none of them.
 */
export const FIT_SAYS_NOTHING_BELOW = 0.05;

/** The sizes said with *an*: an S, an M, an L, an 8. */
export const SAID_WITH_AN = /^(?:[AEFHILMNORSX]|8|11$|18$)/i;

/** A cut this near a band's own measures IS that size; farther, it is one body's. */
const SAME_CUT = 0.005;

export class SizeChart {
  private readonly bands: Readonly<Record<SizedKind, readonly Band[]>>;
  private readonly stock: Readonly<{ people: string } & Record<SizedKind, string>>;

  constructor(path: string, data: Record<string, unknown>) {
    const share = (where: string, value: unknown): number => {
      if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
        throw new Error(`size chart '${path}': ${where} must be a share above 0, got ${JSON.stringify(value)}`);
      }
      return value;
    };
    const read = (kind: SizedKind, measures: ReadonlyArray<'stature' | 'girth' | 'foot'>): Band[] => {
      const rows = data[kind];
      if (!Array.isArray(rows) || rows.length === 0) throw new Error(`size chart '${path}': ${kind} must list its sizes`);
      const bands = rows.map((raw: Record<string, unknown>): Band => {
        const size = String(raw?.size ?? '');
        if (size === '') throw new Error(`size chart '${path}': every one of its ${kind} needs a size`);
        const of = (m: 'stature' | 'girth' | 'foot'): number => (measures.includes(m) ? share(`${kind} ${size}.${m}`, raw[m]) : 0);
        return { size, stature: of('stature'), girth: of('girth'), foot: of('foot') };
      });
      if (new Set(bands.map((b) => b.size)).size !== bands.length) throw new Error(`size chart '${path}': two of its ${kind} share a size`);
      return bands;
    };
    this.bands = { garments: read('garments', ['stature', 'girth']), shoes: read('shoes', ['foot']) };
    const stock = (data.stock ?? {}) as Record<string, unknown>;
    this.stock = { people: String(stock.people ?? ''), garments: String(stock.garments ?? ''), shoes: String(stock.shoes ?? '') };
    if (!this.stock.people.startsWith('/')) throw new Error(`size chart '${path}': stock.people must name a species`);
    for (const kind of ['garments', 'shoes'] as const) {
      if (!this.bands[kind].some((b) => b.size === this.stock[kind])) {
        throw new Error(`size chart '${path}': stock.${kind} '${this.stock[kind]}' is not one of its sizes`);
      }
    }
  }

  /** The sizes there are, smallest first. */
  public sizes(kind: SizedKind): readonly string[] {
    return this.bands[kind].map((b) => b.size);
  }

  /** The species whose size a piece with no size on it is. */
  public stockPeople(): string {
    return this.stock.people;
  }

  /** The size a piece with no size on it is. */
  public stockSize(kind: SizedKind): string {
    return this.stock[kind];
  }

  /** What a piece in `size` is cut to, for `people`; `null` for a size there is none of. */
  public cutFor(kind: SizedKind, size: string, people: Species): Measures | null {
    const band = this.bands[kind].find((b) => b.size === size);
    return band ? this.measuresOf(band, people) : null;
  }

  /**
   * The size a body of `people` would take, and whether it fits: `false` is a
   * body no size on the chart fits, for whom this is only the least bad.
   */
  public takes(kind: SizedKind, body: Measures, people: Species): { size: string; fits: boolean } {
    let best: { size: string; off: number } | null = null;
    for (const band of this.bands[kind]) {
      const off = this.off(kind, body, this.measuresOf(band, people));
      if (best === null || Math.abs(off) < Math.abs(best.off)) best = { size: band.size, off };
    }
    return { size: best!.size, fits: Math.abs(best!.off) <= FIT_SAYS_NOTHING_BELOW };
  }

  /** The size a piece cut to `cut` for `people` is, or `null`: it was cut to one body. */
  public sizeOf(kind: SizedKind, cut: Measures, people: Species): string | null {
    const near = (a: number, b: number): boolean => b > 0 && Math.abs(a / b - 1) <= SAME_CUT;
    for (const band of this.bands[kind]) {
      const at = this.measuresOf(band, people);
      if (kind === 'shoes' ? near(cut.footM, at.footM) : near(cut.statureM, at.statureM) && near(cut.girthIndex, at.girthIndex)) {
        return band.size;
      }
    }
    return null;
  }

  /**
   * Several sizes said as a run: `1–5`, or `1 to 5` with `between` — a stretch
   * of the chart by its ends, anything else listed.
   */
  public run(sizes: readonly string[], between = '–'): string {
    for (const kind of ['garments', 'shoes'] as const) {
      const all = this.sizes(kind);
      const from = all.indexOf(sizes[0] ?? '');
      if (sizes.length < 2 || from < 0) continue;
      if (sizes.every((s, i) => all[from + i] === s)) return `${sizes[0]}${between}${sizes[sizes.length - 1]}`;
    }
    return sizes.join(', ');
  }

  private measuresOf(band: Band, people: Species): Measures {
    const stature = people.getStature();
    return {
      statureM: band.stature * stature,
      girthIndex: stature > 0 ? band.girth * Math.sqrt(people.getBaseMass() / stature) : 0,
      footM: band.foot * people.getFootMean(),
    };
  }

  /** How much bigger `body` is than `cut`, a share of the cut. */
  private off(kind: SizedKind, body: Measures, cut: Measures): number {
    const by = (b: number, c: number): number => (c > 0 ? b / c - 1 : 0);
    return kind === 'shoes'
      ? by(body.footM, cut.footM)
      : (by(body.statureM, cut.statureM) + by(body.girthIndex, cut.girthIndex)) / 2;
  }
}
