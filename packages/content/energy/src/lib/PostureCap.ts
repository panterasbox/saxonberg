/**
 * PostureCap — ⭐ the ONE rule for what a premises draws under its posture
 * ceiling (D6), read by dispatch (what is asked of a feeder, what a shed
 * relieves) and by the meter (what each line draws and is billed, what a
 * shed line is credited).
 *
 * A premises draws its UNSHED lines, scaled down alike when together they
 * ask past the ceiling. Shedding a line relieves the feeder by what the
 * premises drew before less what it draws after — which under a ceiling is
 * less than the line's own draw. Ceiling 1000 W, lines A and B at 800 W
 * each, A shed: B draws its 800 W, and A's shed relieved 200 W (found by
 * the /finalize audit: the meter had billed B at 500 W and credited A for
 * 500 W while dispatch planned 800 and 200).
 *
 * A value object over a premises' draws; nothing persisted.
 */
export class PostureCap {
  private readonly draws: ReadonlyMap<string, number>;
  private readonly shed: ReadonlySet<string>;
  private readonly ceilingW: number;

  /** `draws` by line, the lines `shed` now, and the posture's ceiling, W. */
  constructor(draws: ReadonlyMap<string, number>, shed: ReadonlySet<string>, ceilingW: number) {
    const clean = new Map<string, number>();
    for (const [line, w] of draws) clean.set(line, Number.isFinite(w) && w > 0 ? w : 0);
    this.draws = clean;
    this.shed = shed;
    this.ceilingW = Number.isFinite(ceilingW) ? Math.max(0, ceilingW) : Infinity;
  }

  /** Watts the premises draws: its unshed lines, capped. */
  servedW(): number {
    return Math.min(this.unshedSum(), this.ceilingW);
  }

  /** Watts the premises would draw with nothing shed, capped. */
  askedW(): number {
    let sum = 0;
    for (const w of this.draws.values()) sum += w;
    return Math.min(sum, this.ceilingW);
  }

  /** Watts `line` draws: 0 when shed; else its draw, scaled alike under the cap. */
  lineW(line: string): number {
    if (this.shed.has(line)) return 0;
    const w = this.draws.get(line) ?? 0;
    const sum = this.unshedSum();
    return sum > this.ceilingW && sum > 0 ? (w * this.ceilingW) / sum : w;
  }

  /**
   * Watts a shed `line` relieves now: the premises' whole relief
   * ({@link askedW} less {@link servedW}) shared among its shed lines by
   * their draws. 0 for a line not shed.
   */
  reliefW(line: string): number {
    if (!this.shed.has(line)) return 0;
    let shedSum = 0;
    for (const [l, w] of this.draws) if (this.shed.has(l)) shedSum += w;
    if (!(shedSum > 0)) return 0;
    return ((this.askedW() - this.servedW()) * (this.draws.get(line) ?? 0)) / shedSum;
  }

  private unshedSum(): number {
    let sum = 0;
    for (const [line, w] of this.draws) if (!this.shed.has(line)) sum += w;
    return sum;
  }
}
