/**
 * AlertQueue — what leaves for the overlay, and when (broadcast D9).
 *
 * ⭐ **Two rules, both the server's.**
 *   - **The hold.** While held (`rodney alert --off`) nothing leaves; what
 *     would have left waits, in order, and resuming releases it all.
 *   - **The burst.** Alerts sharing a burst key (gift subs from one
 *     gifter) inside `burstMs` of the first leave as ONE, their counts
 *     summed (*"…and 9 more"*). An alert admitted after an open burst waits
 *     behind it, so the overlay receives them in the order they came.
 *
 * Generic over the payload: an alert is worded only once it leaves, since
 * a burst's words name its count. The overlay plays what it receives one
 * at a time; the queue never times anything itself — the caller asks
 * `due(at)` at `nextDueAt()`.
 *
 * Pure: no Api, no timer, time is a parameter.
 *
 * @internal
 */

/** An alert offered to the queue. */
export interface PendingAlert<T> {
  payload: T;
  /** Alerts with one key inside the window collapse; null never collapses. */
  burstKey: string | null;
  /** What this alert counts (a gift's subs); at least 1. */
  count: number;
}

/** An alert leaving the queue — a burst's first payload with the summed count. */
export interface ReleasedAlert<T> {
  payload: T;
  count: number;
}

interface Entry<T> {
  payload: T;
  burstKey: string | null;
  count: number;
  /** When an open burst closes; null for an alert ready now. */
  dueAt: number | null;
}

/** One broadcaster's alert queue. @internal */
export class AlertQueue<T> {
  /** Admitted and not yet released, in order. */
  private pending: Array<Entry<T>> = [];
  /** Released while held, waiting for the hold to end. */
  private held: Array<ReleasedAlert<T>> = [];
  private holding = false;

  constructor(private readonly burstMs: number) {
    if (!(burstMs >= 0)) throw new Error('AlertQueue: the burst must be a span');
  }

  /** Admit an alert at `at`; answers what leaves now. */
  public admit(alert: PendingAlert<T>, at: number): Array<ReleasedAlert<T>> {
    const count = alert.count > 0 ? alert.count : 1;
    const open =
      alert.burstKey === null
        ? undefined
        : this.pending.find((e) => e.burstKey === alert.burstKey && e.dueAt !== null && at < e.dueAt);
    if (open) open.count += count;
    else {
      this.pending.push({
        payload: alert.payload,
        burstKey: alert.burstKey,
        count,
        dueAt: alert.burstKey === null ? null : at + this.burstMs,
      });
    }
    return this.drain(at);
  }

  /** What leaves at `at` — a burst whose window closed, and what waited behind it. */
  public due(at: number): Array<ReleasedAlert<T>> {
    return this.drain(at);
  }

  /** When the next open burst closes; null when none is open. */
  public nextDueAt(): number | null {
    let next: number | null = null;
    for (const e of this.pending) if (e.dueAt !== null && (next === null || e.dueAt < next)) next = e.dueAt;
    return next;
  }

  public isHeld(): boolean {
    return this.holding;
  }

  /** How many alerts are waiting — held, or not yet released. */
  public waiting(): number {
    return this.held.length + this.pending.length;
  }

  /**
   * Hold (`true`) or resume (`false`). Resuming answers everything that
   * waited, in order, then whatever is ready now.
   */
  public setHeld(on: boolean, at: number): Array<ReleasedAlert<T>> {
    this.holding = on;
    if (on) return [];
    const out = this.held;
    this.held = [];
    return [...out, ...this.drain(at)];
  }

  /** Drop everything and end the hold (the broadcast went off). */
  public clear(): void {
    this.pending = [];
    this.held = [];
    this.holding = false;
  }

  private drain(at: number): Array<ReleasedAlert<T>> {
    const out: Array<ReleasedAlert<T>> = [];
    while (this.pending.length > 0) {
      const head = this.pending[0]!;
      if (head.dueAt !== null && at < head.dueAt) break;
      this.pending.shift();
      out.push({ payload: head.payload, count: head.count });
    }
    if (!this.holding) return out;
    this.held.push(...out);
    return [];
  }
}
