/**
 * DecayMark — *a part has broken down in its surroundings, and this far.*
 *
 * The closed vocabulary of decay: five MECHANISMS (corrosion · rot · mold ·
 * frost · fade), each an ordered ladder of BANDS, and what a band does to
 * the part that carries it — the condition it caps the part at, the share
 * of its metal it has cost, whether it IS failure, what clears it, and the
 * words `look` uses for it.
 *
 * A mark is a plain record (`DecayMarkRecord`) kept beside condition — on a
 * part line, or on the whole of a one-piece thing; this class is the read
 * over one. Decay is AUTHORED, or derived once at mint from a history: there
 * is no clock here, and nothing advances a mark (decomposition D2, D7).
 *
 * ⭐ The correspondence with maturation's mechanisms, recorded so a later
 * live clock finds it: corrosion ~ `chemical`, rot and mold ~ `microbial`,
 * fade ~ `photochemical`. Frost has no maturation twin (it is mechanical).
 *
 * ⚠ Mold and fade are surface mechanisms and never fail a part: a furred
 * haft does not break (decomposition D2, lens 1). Corrosion, rot and frost
 * each end in a failing band.
 */

/** How a thing breaks down in its surroundings. */
export type DecayMechanism = "corrosion" | "rot" | "mold" | "frost" | "fade";

/**
 * ⭐ The five mechanisms. Closed because each has engine arithmetic behind
 * it (a driver over an environment, a ceiling, a cure); a sixth is code,
 * never a row (see `lint:closed-vocabularies`).
 */
export const DECAY_MECHANISMS: readonly DecayMechanism[] = [
  "corrosion",
  "rot",
  "mold",
  "frost",
  "fade",
];

/** A band — how far one mechanism has gone. Words as `look` prints them. */
export type DecayBand =
  | "bloom"
  | "flaking"
  | "pitted"
  | "eaten through"
  | "soft"
  | "punky"
  | "rotted through"
  | "spotted"
  | "furred"
  | "crazed"
  | "spalled"
  | "crumbled"
  | "faded"
  | "bleached";

/** What takes a mark off: a wire brush, any brush, a dye bath. */
export type DecayCure = "scouring" | "brushing" | "dye";

/**
 * The mechanisms a mark can be STORED for. ⭐ Fade is not one: it is the
 * dye's record (`Dyed.bleach`), so a fade leaves no mark on a part or a
 * whole (decomposition D8).
 */
export type MarkMechanism = Exclude<DecayMechanism, "fade">;

/** One decay state on one part. `scoured`: its scale brushed out (pitting only). */
export interface DecayMarkRecord {
  mechanism: MarkMechanism;
  band: DecayBand;
  scoured?: boolean;
}

/** What one band means. */
interface BandSpec {
  readonly band: DecayBand;
  /** The progress a derivation reaches it at; `null` = authored only. */
  readonly from: number | null;
  /** The condition the part is capped at while the mark stands; `0` on failure. */
  readonly ceiling: number;
  /** The share of the part's metal it has cost. */
  readonly lostShare: number;
  /** The band IS the part's failure. */
  readonly failure: boolean;
  /** What removes the mark outright; `null` = nothing does. */
  readonly clearedBy: DecayCure | null;
  /** Scouring leaves the mark, marked `scoured` (the pits stay). */
  readonly scourable: boolean;
  /** `look`'s words, after the part's name. `{product}` = the material's word. */
  readonly phrase: string;
  /** The words once scoured. */
  readonly scouredPhrase?: string;
  /** Fade only: the bleach dose the band stands for (`Dyed.bleach`). */
  readonly dose?: number;
}

/**
 * ⭐ The table (decomposition D2). Grain: the numbers may be tuned; the
 * unit tests pin the outcomes.
 */
const BANDS: Readonly<Record<DecayMechanism, readonly BandSpec[]>> = {
  corrosion: [
    {
      band: "bloom",
      from: 0.1,
      ceiling: 0.9,
      lostShare: 0,
      failure: false,
      clearedBy: "scouring",
      scourable: false,
      phrase: "has a bloom of {product}",
    },
    {
      band: "flaking",
      from: 0.3,
      ceiling: 0.6,
      lostShare: 0.03,
      failure: false,
      clearedBy: "scouring",
      scourable: false,
      phrase: "is flaking with {product}",
    },
    {
      band: "pitted",
      from: 0.6,
      ceiling: 0.35,
      lostShare: 0.15,
      failure: false,
      clearedBy: null,
      scourable: true,
      phrase: "is pitted with {product}",
      scouredPhrase: "is pitted, the {product} brushed out of it",
    },
    {
      band: "eaten through",
      from: 1.0,
      ceiling: 0,
      lostShare: 0.5,
      failure: true,
      clearedBy: null,
      scourable: false,
      phrase: "eaten through with {product}",
    },
  ],
  rot: [
    {
      band: "soft",
      from: 0.15,
      ceiling: 0.5,
      lostShare: 0,
      failure: false,
      clearedBy: null,
      scourable: false,
      phrase: "has gone soft",
    },
    // The eye cannot tell punky from soft — the probe can.
    {
      band: "punky",
      from: 0.5,
      ceiling: 0.15,
      lostShare: 0,
      failure: false,
      clearedBy: null,
      scourable: false,
      phrase: "has gone soft",
    },
    {
      band: "rotted through",
      from: 1.0,
      ceiling: 0,
      lostShare: 0,
      failure: true,
      clearedBy: null,
      scourable: false,
      phrase: "rotted through",
    },
  ],
  mold: [
    {
      band: "spotted",
      from: 0.2,
      ceiling: 0.95,
      lostShare: 0,
      failure: false,
      clearedBy: "brushing",
      scourable: false,
      phrase: "is spotted with mold",
    },
    {
      band: "furred",
      from: 0.6,
      ceiling: 0.8,
      lostShare: 0,
      failure: false,
      clearedBy: "brushing",
      scourable: false,
      phrase: "is furred with mold",
    },
  ],
  frost: [
    {
      band: "crazed",
      from: null,
      ceiling: 0.7,
      lostShare: 0,
      failure: false,
      clearedBy: null,
      scourable: false,
      phrase: "is crazed by frost",
    },
    {
      band: "spalled",
      from: null,
      ceiling: 0.35,
      lostShare: 0,
      failure: false,
      clearedBy: null,
      scourable: false,
      phrase: "has spalled",
    },
    {
      band: "crumbled",
      from: null,
      ceiling: 0,
      lostShare: 0,
      failure: true,
      clearedBy: null,
      scourable: false,
      phrase: "crumbled",
    },
  ],
  // ⚠ Fade is `Dyed`'s record AND rate (D8): these bands are words an author
  // writes, each standing for a bleach dose; they leave no mark, the ceiling
  // never caps, and no progress reaches them (the sun law derives fade).
  fade: [
    {
      band: "faded",
      from: null,
      ceiling: 1,
      lostShare: 0,
      failure: false,
      clearedBy: "dye",
      scourable: false,
      phrase: "has faded",
      dose: 0.5,
    },
    {
      band: "bleached",
      from: null,
      ceiling: 1,
      lostShare: 0,
      failure: false,
      clearedBy: "dye",
      scourable: false,
      phrase: "is bleached",
      dose: 0.9,
    },
  ],
};

/**
 * One mechanism's ladder of bands, in order. Constructing it for a word that
 * is not a mechanism throws — the one membership test.
 */
export class DecayLadder {
  readonly mechanism: DecayMechanism;

  constructor(mechanism: string) {
    if (!(DECAY_MECHANISMS as readonly string[]).includes(mechanism)) {
      throw new RangeError(
        `'${mechanism}' is not a decay mechanism (one of: ${DECAY_MECHANISMS.join(", ")})`,
      );
    }
    this.mechanism = mechanism as DecayMechanism;
  }

  /** The bands, mildest first. */
  public bands(): readonly DecayBand[] {
    return BANDS[this.mechanism].map((b) => b.band);
  }

  /** Whether `band` is one of this mechanism's. */
  public hasBand(band: string): band is DecayBand {
    return BANDS[this.mechanism].some((b) => b.band === band);
  }

  /** Whether a history can reach any band of it (frost cannot, this build). */
  public isDerivable(): boolean {
    return BANDS[this.mechanism].some((b) => b.from !== null);
  }

  /**
   * ⭐ The band a derivation's `progress` reaches: the last whose `from` is
   * at or below it; `null` when it reaches none (or the mechanism is
   * authored only).
   */
  public bandAt(progress: number): DecayBand | null {
    if (!Number.isFinite(progress)) return null;
    let found: DecayBand | null = null;
    for (const b of BANDS[this.mechanism]) {
      if (b.from !== null && b.from <= progress) found = b.band;
    }
    return found;
  }

  /** The mark for `band`, unscoured. Throws on a band of another mechanism. */
  public mark(band: string): DecayMark {
    return new DecayMark({
      mechanism: this.mechanism,
      band: band as DecayBand,
    });
  }
}

/** What a brush in hand offers (decomposition D9). */
export interface BrushOffer {
  /** A soft brush, a broom, a beater — anything that brushes. */
  brushing: boolean;
  /** A wire brush — the one thing that takes scale off metal. */
  scouring: boolean;
}

/** What a brushing does to one mark. */
export type BrushOutcome = "cleared" | "scoured" | "stays";

/** What a mark is read from: a stored record, or an authored fade. */
export interface DecayMarkInput {
  mechanism: DecayMechanism;
  band: DecayBand;
  scoured?: boolean;
}

/** The read over one {@link DecayMarkRecord}. Throws on an incoherent record. */
export class DecayMark {
  private readonly spec: BandSpec;
  private readonly rec: DecayMarkInput;

  constructor(record: DecayMarkInput) {
    const scale = new DecayLadder(record.mechanism);
    if (!scale.hasBand(record.band)) {
      throw new RangeError(
        `'${record.band}' is not a band of ${record.mechanism} (one of: ${scale.bands().join(", ")})`,
      );
    }
    this.spec = BANDS[scale.mechanism].find((b) => b.band === record.band)!;
    this.rec = {
      mechanism: scale.mechanism,
      band: record.band,
      ...(record.scoured === true && this.spec.scourable
        ? { scoured: true }
        : {}),
    };
  }

  public mechanism(): DecayMechanism {
    return this.rec.mechanism;
  }

  public band(): DecayBand {
    return this.rec.band;
  }

  public isScoured(): boolean {
    return this.rec.scoured === true;
  }

  /**
   * The plain record, for a part line or the whole to keep. ⚠ Throws on a
   * fade: a fade is the dye's and is never stored (decomposition D8).
   */
  public record(): DecayMarkRecord {
    if (this.rec.mechanism === "fade") {
      throw new TypeError(
        `a fade leaves no mark — it is the dye's (bleach the host instead)`,
      );
    }
    return { ...this.rec, mechanism: this.rec.mechanism };
  }

  /**
   * ⭐ What a brushing does to this mark (D9) — the model's decision, not
   * the verb's: a wire brush clears a bloom or flaking scale, and takes the
   * scale out of pitting but leaves the pits (`scoured`); any brush takes
   * mold off; nothing else comes off under a brush.
   */
  public under(tool: BrushOffer): BrushOutcome {
    const cure = this.spec.clearedBy;
    if (cure === "scouring") return tool.scouring ? "cleared" : "stays";
    if (cure === "brushing") return tool.brushing || tool.scouring ? "cleared" : "stays";
    if (this.isScourable()) return tool.scouring ? "scoured" : "stays";
    return "stays";
  }

  /** Scale a wire brush would still take out (unscoured corrosion short of failure). */
  public wantsScouring(): boolean {
    return this.spec.clearedBy === "scouring" || this.isScourable();
  }

  /** The record once a wire brush has been through it. */
  public scouredRecord(): DecayMarkRecord {
    return { ...this.record(), scoured: true };
  }

  /** Fade only: the bleach dose this band stands for; `null` on any other. */
  public bleachDose(): number | null {
    return this.spec.dose ?? null;
  }

  /** The condition the part is capped at while this mark stands (`0` = failed). */
  public ceiling(): number {
    return this.spec.ceiling;
  }

  /** The share of the part's metal this band has cost. */
  public lostShare(): number {
    return this.spec.lostShare;
  }

  /** The band is the part's failure (eaten through, rotted through, crumbled). */
  public isFailure(): boolean {
    return this.spec.failure;
  }

  /** What removes the mark outright; `null` = nothing (pitting stays for good). */
  public clearedBy(): DecayCure | null {
    return this.spec.clearedBy;
  }

  /** A wire brush takes the scale out of it but leaves the mark (pitting). */
  public isScourable(): boolean {
    return this.spec.scourable && !this.isScoured();
  }

  /**
   * `look`'s words after the part's name — *is pitted with rust*. `product`
   * is the material's own word for its corrosion (rust · verdigris ·
   * tarnish); only corrosion reads it.
   */
  public phrase(product: string): string {
    const words =
      this.isScoured() && this.spec.scouredPhrase
        ? this.spec.scouredPhrase
        : this.spec.phrase;
    return words.replace("{product}", product);
  }

  /**
   * The same words as a CAUSE after a condition word, with no verb of its
   * own — *badly worn: pitted with rust*, *worn: a bloom of rust*, *badly
   * worn: gone soft* (decomposition D13).
   */
  public cause(product: string): string {
    return this.phrase(product).replace(/^(is|has) /, "");
  }
}

/** One mark a brushing changed, by part (`null` = the whole). */
export interface ScourChange {
  part: string | null;
  mechanism: string;
  band: string;
  /** The material's word for its corrosion (rust · verdigris · tarnish). */
  product: string;
}

/** What a brushing did to a thing's decay, or why it would do nothing. */
export type ScourAnswer =
  | {
      ok: true;
      /** Marks that came off. */
      cleared: ScourChange[];
      /** Pitting brushed out, its pits left. */
      scoured: ScourChange[];
      /** Scale still stands that only a wire brush would take. */
      wantsWireBrush: boolean;
    }
  | { ok: false; reason: 'needs-wire-brush' | 'nothing-to-brush'; facts: Record<string, unknown> };

/**
 * ⭐ One brushing's tally over every mark list a thing has (the whole's,
 * each part's — decomposition D9): what came off, what was scoured, and
 * whether scale a wire brush would take still stands; and the ONE rule for
 * what that answers (`answer`). The decision per mark is the mark's own
 * (`DecayMark.under`).
 */
export class ScourTally {
  private readonly cleared: ScourChange[] = [];
  private readonly scoured: ScourChange[] = [];
  private wantsWireBrush = false;

  public constructor(private readonly tool: BrushOffer) {}

  /** Brush one list of marks: what stays of it (`part` null = the whole). */
  public take(part: string | null, marks: readonly DecayMarkRecord[], product: string): DecayMarkRecord[] {
    const kept: DecayMarkRecord[] = [];
    for (const r of marks) {
      const mark = new DecayMark(r);
      const change = { part, mechanism: r.mechanism, band: r.band, product };
      const outcome = mark.under(this.tool);
      if (outcome === 'cleared') {
        this.cleared.push(change);
        continue;
      }
      if (outcome === 'scoured') {
        this.scoured.push(change);
        kept.push(mark.scouredRecord());
        continue;
      }
      if (mark.wantsScouring()) this.wantsWireBrush = true;
      kept.push(r);
    }
    return kept;
  }

  /** Fold in what another brushing of the same thing answered (its whole, say). */
  public add(answer: ScourAnswer): void {
    if (answer.ok) {
      this.cleared.push(...answer.cleared);
      this.scoured.push(...answer.scoured);
      if (answer.wantsWireBrush) this.wantsWireBrush = true;
    } else if (answer.reason === 'needs-wire-brush') {
      this.wantsWireBrush = true;
    }
  }

  /** ⭐ The answer: what came off, else the scale wants a wire brush, else nothing would. */
  public answer(): ScourAnswer {
    if (this.cleared.length > 0 || this.scoured.length > 0) {
      return { ok: true, cleared: [...this.cleared], scoured: [...this.scoured], wantsWireBrush: this.wantsWireBrush };
    }
    if (this.wantsWireBrush) return { ok: false, reason: 'needs-wire-brush', facts: {} };
    return { ok: false, reason: 'nothing-to-brush', facts: {} };
  }
}
