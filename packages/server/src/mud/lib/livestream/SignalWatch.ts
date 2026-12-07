/**
 * SignalWatch — a rate against its running rate (broadcast D5): the chat
 * line count, or the rise in in-game reactions, over the last window,
 * set against the broadcast's own per-window rate since it opened.
 *
 * ⭐ It fires when the last window's count is at least `factor ×` the
 * running rate (the current window excluded) AND at least `floor`. With
 * less than one full window of history before the current one there is
 * no baseline, and no signal: a broadcast's first minute is not a spike.
 *
 * It fires on every note while the spike lasts; the gap between signals
 * is the log's (`BroadcastLog.addSignal`), which skips the repeats.
 *
 * Pure: no Api, no timer, time is a parameter.
 *
 * @internal
 */

import type { SignalReading } from './BroadcastLog';

/** The watch's tuning (the `stream.signal*` settings). */
export interface SignalTuning {
  factor: number;
  floor: number;
  windowMs: number;
}

/** One rate watch. @internal */
export class SignalWatch {
  /** The notes inside the current window, oldest first. */
  private recent: Array<{ at: number; n: number; label: string | null }> = [];
  /** Everything noted before the current window. */
  private before = 0;

  constructor(
    private readonly source: SignalReading['source'],
    private readonly openedAt: number,
    private readonly tuning: SignalTuning,
  ) {
    if (!(tuning.windowMs > 0)) throw new Error('SignalWatch: the window must be positive');
  }

  /**
   * Note `n` at `at` (a chat line, or an emote's rise, labelled by the
   * emote) and answer the signal it makes, or null.
   */
  public note(at: number, n = 1, label: string | null = null): SignalReading | null {
    if (n > 0) this.recent.push({ at, n, label });
    const edge = at - this.tuning.windowMs;
    while (this.recent.length > 0 && this.recent[0]!.at <= edge) {
      this.before += this.recent.shift()!.n;
    }
    const history = edge - this.openedAt;
    if (history < this.tuning.windowMs) return null;
    const count = this.recent.reduce((sum, r) => sum + r.n, 0);
    const rate = this.before / (history / this.tuning.windowMs);
    if (count < this.tuning.floor || count < this.tuning.factor * rate) return null;
    return { source: this.source, count, ratio: rate > 0 ? count / rate : null, top: this.top() };
  }

  /** The label that rose most in the window, with its count. */
  private top(): SignalReading['top'] {
    const by = new Map<string, number>();
    for (const r of this.recent) if (r.label !== null) by.set(r.label, (by.get(r.label) ?? 0) + r.n);
    let best: SignalReading['top'] = null;
    for (const [label, count] of by) if (!best || count > best.count) best = { label, count };
    return best;
  }
}
