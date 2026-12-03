/**
 * PowerMeter — ⭐⭐ **one premises' book** (power-utility S7, D8, D9).
 *
 * What a premises' appliances posted (their draws, by the place they stand
 * in and the line they are — a line is the appliance's template path, so
 * three of one lamp row are one line), and what that came to: today's kWh,
 * cost, shed kWh and credit per line. Plus what the holder has posted —
 * the order and the enrollment, kept with the holder key they were posted
 * for — the shed intervals, and `lastS`, the game second the book is true
 * as of.
 *
 * ⭐ **An appliance posts; the meter integrates; no sweep.** Before any
 * change the book {@link accrue}s `[lastS, now]` at the draws, the rate and
 * the state that HELD, then takes the change. So a rate that moves at noon
 * prices the morning at the morning's rate, and nothing ever samples.
 *
 * Load is the posted draws capped by the premises' posture: `min(Σ draw,
 * ceiling)` (D6). A book over its ceiling scales every line down alike.
 *
 * A value class. Its persisted form is plain data ({@link toData}; a
 * `new PowerMeter(data)` takes it back), filed by `PowerLedger` as one
 * `power-ledger` document per premises.
 */

/** One posted draw: the appliances of one line standing in one place. */
export interface MeterEntry {
  /** The place they stand in (its template path). */
  place: string;
  /** The line — the appliances' template path. */
  line: string;
  /** What they are called, as posted. */
  label: string;
  /** How many of that line stand in that place. */
  count: number;
  /** Watts they draw together, as posted. */
  drawW: number;
}

/** A line's day so far. */
export interface MeterLineDay {
  kWh: number;
  /** Zorkmids, unrounded — money is made once, at the bill line. */
  cost: number;
  /** kWh it was asking for while shed. */
  shedKWh: number;
  /** Zorkmids credited for being shed (the demand-response credit). */
  credit: number;
}

/** A stretch the premises (or one line of it) was shed. */
export interface ShedInterval {
  fromS: number;
  toS: number;
  /** The line shed, or `null` for the whole premises. */
  line: string | null;
}

/** The book as plain data — the `power-ledger` document's body. */
export interface PowerMeterData {
  extent: string;
  /** The feeder node metering it (`''` for none). */
  feeder: string;
  /** The premises' posture ceiling, W. */
  ceilingW: number;
  /** The holder the order and enrollment were posted for. */
  holderKey: string;
  /** The holder's posted order (the shedding wave's). */
  order: string[];
  /** Enrolled in the utility's demand response (the shedding wave's). */
  enrolled: boolean;
  entries: MeterEntry[];
  /** Today, by line. */
  today: Record<string, MeterLineDay>;
  /** Bounded ring of shed intervals. */
  shed: ShedInterval[];
  /** Lines shed right now. */
  shedLines: string[];
  /** Shed whole right now. */
  shedWhole: boolean;
  /** Is a live line reaching it right now (no cut, some supply)? */
  live: boolean;
  /** The rate that holds now, zorkmids a kWh (`null`: nobody prices it). */
  rate: number | null;
  /** Game second the book is true as of. */
  lastS: number;
}

/** How many shed intervals a book keeps. */
const SHED_RING_CAP = 64;

/** Joules in a kWh. */
const J_PER_KWH = 3_600_000;

export class PowerMeter {
  private data: PowerMeterData;

  constructor(data: Partial<PowerMeterData> & { extent: string }) {
    this.data = {
      extent: data.extent,
      feeder: typeof data.feeder === 'string' ? data.feeder : '',
      ceilingW: finiteOr(data.ceilingW, 0),
      holderKey: typeof data.holderKey === 'string' ? data.holderKey : '',
      order: Array.isArray(data.order) ? data.order.filter((x) => typeof x === 'string') : [],
      enrolled: data.enrolled === true,
      entries: Array.isArray(data.entries) ? data.entries.map(entryOf).filter(isEntry) : [],
      today: dayOf(data.today),
      shed: Array.isArray(data.shed) ? data.shed.filter(isInterval).map((x) => ({ ...x })) : [],
      shedLines: Array.isArray(data.shedLines) ? data.shedLines.filter((x) => typeof x === 'string') : [],
      shedWhole: data.shedWhole === true,
      live: data.live === true,
      rate: typeof data.rate === 'number' && Number.isFinite(data.rate) ? data.rate : null,
      lastS: finiteOr(data.lastS, 0),
    };
  }

  /** The premises extent. */
  extent(): string {
    return this.data.extent;
  }

  /** The feeder node metering it. */
  feeder(): string {
    return this.data.feeder;
  }

  /** The posture ceiling, W. */
  ceilingW(): number {
    return this.data.ceilingW;
  }

  /** The rate that holds now. */
  rate(): number | null {
    return this.data.rate;
  }

  /** Game second the book is true as of. */
  lastS(): number {
    return this.data.lastS;
  }

  /** Is a live line reaching it? */
  isLive(): boolean {
    return this.data.live;
  }

  /** Every posted draw. */
  entries(): readonly MeterEntry[] {
    return this.data.entries;
  }

  /** Watts asked — the posted draws, capped by the posture (D6). */
  loadW(): number {
    let sum = 0;
    for (const e of this.data.entries) sum += e.drawW;
    return Math.min(sum, this.data.ceilingW);
  }

  /** Today's figures for `line` (zeros if it has drawn nothing). */
  lineToday(line: string): MeterLineDay {
    return { ...(this.data.today[line] ?? zeroDay()) };
  }

  /** Every line with figures today. */
  linesToday(): string[] {
    return Object.keys(this.data.today);
  }

  /**
   * ⭐ Integrate `[lastS, nowS]` at the draws, rate and state that held,
   * and move `lastS` to `nowS`. A live premises adds kWh and cost per line
   * (a shed line adds shed kWh instead); a dead one draws nothing. A clock
   * that runs backward integrates nothing and does not move the book back.
   */
  accrue(nowS: number): void {
    if (!Number.isFinite(nowS)) return;
    const dt = nowS - this.data.lastS;
    if (!(dt > 0)) {
      if (this.data.lastS === 0) this.data.lastS = nowS;
      return;
    }
    if (this.data.lastS === 0) {
      // A book that has never been true as of anything starts here.
      this.data.lastS = nowS;
      return;
    }
    this.data.lastS = nowS;
    if (!this.data.live) return;
    const byLine = new Map<string, number>();
    let sum = 0;
    for (const e of this.data.entries) {
      byLine.set(e.line, (byLine.get(e.line) ?? 0) + e.drawW);
      sum += e.drawW;
    }
    if (!(sum > 0)) return;
    const scale = sum > this.data.ceilingW ? this.data.ceilingW / sum : 1;
    const rate = this.data.rate ?? 0;
    for (const [line, w] of byLine) {
      const kWh = (w * scale * dt) / J_PER_KWH;
      if (!(kWh > 0)) continue;
      const day = this.data.today[line] ?? (this.data.today[line] = zeroDay());
      if (this.data.shedWhole || this.data.shedLines.includes(line)) {
        day.shedKWh += kWh;
      } else {
        day.kWh += kWh;
        day.cost += kWh * rate;
      }
    }
  }

  /**
   * Replace every entry for `place` with `entries` (the place's grid
   * appliances, re-read), accruing first so the old draws price the time
   * they held (D9).
   */
  post(place: string, entries: readonly Omit<MeterEntry, 'place'>[], nowS: number): void {
    this.accrue(nowS);
    this.data.entries = [
      ...this.data.entries.filter((e) => e.place !== place),
      ...entries
        .filter((e) => Number.isFinite(e.drawW) && e.count > 0)
        .map((e) => ({ ...e, place, drawW: Math.max(0, e.drawW) })),
    ];
  }

  /** The places with posted draws. */
  places(): string[] {
    return [...new Set(this.data.entries.map((e) => e.place))];
  }

  /** Re-point the meter's citation (accrues first: the ceiling may move). */
  cite(feeder: string, ceilingW: number, nowS: number): void {
    this.accrue(nowS);
    this.data.feeder = feeder;
    this.data.ceilingW = finiteOr(ceilingW, 0);
  }

  /**
   * ⭐ What dispatch decided holds from now: whether a live line reaches the
   * premises and the rate. Accrues first, at what held until now.
   */
  price(live: boolean, rate: number | null, nowS: number): void {
    this.accrue(nowS);
    this.data.live = live;
    this.data.rate = rate !== null && Number.isFinite(rate) ? rate : null;
  }

  /**
   * Record a shed stretch in the bounded ring — what lets a fridge's
   * envelope warm across it after the fact (the shedding wave writes it).
   */
  noteShed(interval: ShedInterval): void {
    if (!(interval.toS > interval.fromS)) return;
    this.data.shed.push({ ...interval });
    if (this.data.shed.length > SHED_RING_CAP) this.data.shed.shift();
  }

  /** The shed ring, oldest first. */
  shedIntervals(): readonly ShedInterval[] {
    return this.data.shed;
  }

  /** The book as plain data — what the ledger files. */
  toData(): PowerMeterData {
    return {
      ...this.data,
      order: [...this.data.order],
      entries: this.data.entries.map((e) => ({ ...e })),
      today: Object.fromEntries(
        Object.entries(this.data.today).map(([k, v]) => [k, { ...v }]),
      ),
      shed: this.data.shed.map((x) => ({ ...x })),
      shedLines: [...this.data.shedLines],
    };
  }
}

function finiteOr(v: unknown, d: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : d;
}

function zeroDay(): MeterLineDay {
  return { kWh: 0, cost: 0, shedKWh: 0, credit: 0 };
}

function entryOf(raw: unknown): MeterEntry | null {
  if (raw === null || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.place !== 'string' || typeof r.line !== 'string') return null;
  return {
    place: r.place,
    line: r.line,
    label: typeof r.label === 'string' ? r.label : r.line,
    count: finiteOr(r.count, 1),
    drawW: Math.max(0, finiteOr(r.drawW, 0)),
  };
}

function isEntry(e: MeterEntry | null): e is MeterEntry {
  return e !== null;
}

function isInterval(raw: unknown): raw is ShedInterval {
  if (raw === null || typeof raw !== 'object') return false;
  const r = raw as Record<string, unknown>;
  return (
    typeof r.fromS === 'number' &&
    typeof r.toS === 'number' &&
    (r.line === null || typeof r.line === 'string')
  );
}

function dayOf(raw: unknown): Record<string, MeterLineDay> {
  const out: Record<string, MeterLineDay> = {};
  if (raw === null || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v === null || typeof v !== 'object') continue;
    const d = v as Record<string, unknown>;
    out[k] = {
      kWh: finiteOr(d.kWh, 0),
      cost: finiteOr(d.cost, 0),
      shedKWh: finiteOr(d.shedKWh, 0),
      credit: finiteOr(d.credit, 0),
    };
  }
  return out;
}
