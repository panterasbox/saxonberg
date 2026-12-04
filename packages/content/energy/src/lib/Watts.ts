/**
 * Watts — a power figure as the grid's readings and the meter say it, in
 * ONE place (the /finalize audit, finding 11: the same wording had been
 * written out in the sources, the readings and the ledger).
 *
 * A value object over watts; nothing persisted.
 */
export class Watts {
  private readonly w: number;

  constructor(w: number) {
    this.w = Number.isFinite(w) ? w : 0;
  }

  /** A source's reading: *380 W* under a kilowatt, else kW to the tenth, trimmed — *3.1 kW*, *2 kW*. */
  said(): string {
    return this.w >= 1000 ? `${this.kilowattTenths()} kW` : `${Math.round(this.w)} W`;
  }

  /** Always in kilowatts, to the tenth, trimmed — *250 kW*, *48.7 kW*. */
  kilowatts(): string {
    return `${this.kilowattTenths()} kW`;
  }

  /** Kilowatts to the tenth, as a number — *41*, *0.2*. */
  kilowattTenths(): number {
    return Number((this.w / 1000).toFixed(1));
  }

  /** The meter's columns: *410* W under a kilowatt, else kW to the hundredth, trimmed (*1.5*, *1.73*). */
  worded(): { figure: string; unit: string } {
    if (this.w < 1000) return { figure: String(Math.round(this.w)), unit: 'W' };
    return { figure: String(Number((this.w / 1000).toFixed(2))), unit: 'kW' };
  }
}
