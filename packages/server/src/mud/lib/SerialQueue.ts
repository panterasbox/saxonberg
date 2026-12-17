/**
 * SerialQueue — runs work for one key in arrival order.
 *
 * Each `run(key, work)` starts only after every earlier `run` with the same
 * key has settled, whether it resolved or rejected; different keys never
 * wait on each other. The caller sees its own work's result or failure —
 * an earlier failure never poisons a later caller.
 *
 * This is the one in-process ordering primitive (money-sweep D1). It
 * replaced seven hand-rolled `Map<string, Promise>` chains: the ledger's
 * postings (per currency), a holder record's writes, a socket's (now an
 * account's) inbound commands, a good's custody record, a landing's berth
 * roll, a chooser's trope matching and an account's arrival telling.
 *
 * ⚠ It ORDERS; it does not share. A coalescer (`inFlight` in the power and
 * water ledgers — a second caller awaits the read already running) and a
 * batcher (`NavigationLogic`'s map writes) are different concepts and are
 * not this class.
 *
 * ⚠⚠ **Never enter a queue from inside a section of the same queue and
 * key** — the inner `run` waits for the outer one, which waits for the
 * inner one, forever. A section that must post or write under the same key
 * calls the section's body directly (the ledger's `postWithin`). A section
 * that awaits a DIFFERENT queue is a lock-ordering question; the money
 * sweep's rule is that a section ends before money moves (D3), so the
 * ledger queue is always innermost.
 *
 * Runtime state only: a restart loses the queue, never a row. A key's
 * entry is dropped as soon as its last section settles, so the map holds
 * only keys with work in flight.
 */
export class SerialQueue {
  /** The settled-either-way tail per key — never rejects, so a chain never breaks. */
  private readonly tails = new Map<string, Promise<void>>();

  /**
   * Run `work` after every earlier section for `key` has settled. Resolves
   * or rejects with `work`'s own outcome.
   */
  public run<T>(key: string, work: () => Promise<T> | T): Promise<T> {
    const prior = this.tails.get(key) ?? Promise.resolve();
    const mine = prior.then(() => work());
    const forget = (): void => {
      if (this.tails.get(key) === tail) this.tails.delete(key);
    };
    const tail: Promise<void> = mine.then(forget, forget);
    this.tails.set(key, tail);
    return mine;
  }

  /**
   * Resolves once every section queued at the moment of the call has
   * settled (a shutdown sweep that must write after them). Never rejects.
   */
  public async allSettled(): Promise<void> {
    await Promise.all([...this.tails.values()]);
  }
}
