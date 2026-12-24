/**
 * KeptDeadlines — ⭐ **a heap by deadline, with removal**: the storage a kept
 * collection uses when its answer is "what is due" or "what is next" (the
 * kept-collection layer, `docs/subsystems/kept-collections.md`).
 *
 * A binary min-heap keyed on `atS`, with a position map so a member is
 * re-timed or dropped in `O(log n)` without a search. `earliest()` is the
 * root; `due(nowS)` walks only the part of the heap that is due (a child is
 * never earlier than its parent, so a branch whose root is not due holds
 * nothing due) — the cost is the answer's, never the schedule's.
 *
 * Storage only: what a member's deadline IS, and when it changes, is the
 * declaration's and the act's. Members compare by identity.
 */

interface Slot<M> {
  member: M;
  atS: number;
}

export class KeptDeadlines<M> {
  #heap: Slot<M>[] = [];
  /** member → its index in the heap. */
  #pos = new Map<M, number>();

  /** Give `member` the deadline `atS` (game seconds), replacing any it had. */
  public set(member: M, atS: number): void {
    const at = this.#pos.get(member);
    if (at !== undefined) {
      const slot = this.#heap[at]!;
      const was = slot.atS;
      slot.atS = atS;
      if (atS < was) this.#up(at);
      else if (atS > was) this.#down(at);
      return;
    }
    this.#heap.push({ member, atS });
    this.#pos.set(member, this.#heap.length - 1);
    this.#up(this.#heap.length - 1);
  }

  /** Take `member` off the schedule. */
  public drop(member: M): void {
    const at = this.#pos.get(member);
    if (at === undefined) return;
    const last = this.#heap.length - 1;
    this.#swap(at, last);
    this.#heap.pop();
    this.#pos.delete(member);
    if (at < this.#heap.length) {
      this.#up(at);
      this.#down(at);
    }
  }

  /** `member`'s deadline, or null when it has none. */
  public atOf(member: M): number | null {
    const at = this.#pos.get(member);
    return at === undefined ? null : this.#heap[at]!.atS;
  }

  /** The member due first and its deadline, or null when nothing is scheduled. */
  public earliest(): { member: M; atS: number } | null {
    const root = this.#heap[0];
    return root === undefined ? null : { member: root.member, atS: root.atS };
  }

  /**
   * Every member whose deadline is at or before `nowS`, earliest first. A
   * read: nothing is removed (whoever fires a deadline drops it).
   */
  public due(nowS: number): M[] {
    const out: Slot<M>[] = [];
    const stack: number[] = this.#heap.length > 0 ? [0] : [];
    while (stack.length > 0) {
      const i = stack.pop()!;
      const slot = this.#heap[i];
      if (slot === undefined || slot.atS > nowS) continue;
      out.push(slot);
      stack.push(2 * i + 1, 2 * i + 2);
    }
    out.sort((a, b) => a.atS - b.atS);
    return out.map((s) => s.member);
  }

  /** How many members are scheduled. */
  public get size(): number {
    return this.#heap.length;
  }

  /** Replace the whole schedule — a rebuild; built aside, then swapped in. */
  public replaceWith(entries: Iterable<readonly [M, number]>): void {
    const next = new KeptDeadlines<M>();
    for (const [member, atS] of entries) next.set(member, atS);
    this.#heap = next.#heap;
    this.#pos = next.#pos;
  }

  /** Empty the schedule. */
  public clear(): void {
    this.#heap = [];
    this.#pos = new Map();
  }

  #up(i: number): void {
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.#heap[parent]!.atS <= this.#heap[i]!.atS) return;
      this.#swap(i, parent);
      i = parent;
    }
  }

  #down(i: number): void {
    const n = this.#heap.length;
    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      let least = i;
      if (l < n && this.#heap[l]!.atS < this.#heap[least]!.atS) least = l;
      if (r < n && this.#heap[r]!.atS < this.#heap[least]!.atS) least = r;
      if (least === i) return;
      this.#swap(i, least);
      i = least;
    }
  }

  #swap(a: number, b: number): void {
    if (a === b) return;
    const sa = this.#heap[a]!;
    const sb = this.#heap[b]!;
    this.#heap[a] = sb;
    this.#heap[b] = sa;
    this.#pos.set(sb.member, a);
    this.#pos.set(sa.member, b);
  }
}
