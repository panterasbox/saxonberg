/**
 * TrackedIndex — ⭐ **members under keys, with the reverse map**: the storage a
 * tracked collection uses when its answer is "which things are X" (the
 * tracked-collection layer, `docs/subsystems/tracked-collections.md`).
 *
 * A set is an index with one key (`''`); a count is a bucket's size. Every
 * member remembers the keys it sits under, so moving a member from one key
 * to another — or dropping it — costs its own keys, never the index.
 *
 * Storage only: no world knowledge, no rule, no feed. What a member's keys
 * ARE is the declaration's question (`TrackedDeclaration.feed`); when they are
 * asked is the layer's (`TrackedRegistry`). The sibling shapes are
 * `DeadlineQueue` (a heap by deadline) and `WarmedIndex` (one value per
 * key, replaced atomically) — C4: they look alike on purpose, and differ in
 * that this one holds many members under a key and can find a member's keys.
 *
 * Members compare by identity (a live Stuff is its proxy; a relation member
 * is an identity-path string).
 */

/** The answer for a key nothing sits under — shared, never mutated. */
const NONE: ReadonlySet<never> = new Set<never>();

export class TrackedIndex<M> {
  /** key → the members under it. A bucket is deleted when it empties. */
  #byKey = new Map<string, Set<M>>();
  /** member → the keys it sits under (never empty: a keyless member is not held). */
  #keysOf = new Map<M, readonly string[]>();

  /**
   * Put `member` under exactly `keys`, replacing whatever it sat under.
   * An empty `keys` drops it. Answers whether anything changed.
   */
  public set(member: M, keys: readonly string[]): boolean {
    const was = this.#keysOf.get(member);
    if (keys.length === 0) {
      if (was === undefined) return false;
      this.drop(member);
      return true;
    }
    const next = keys.length > 1 ? [...new Set(keys)] : keys;
    if (was !== undefined && sameKeys(was, next)) return false;
    // ⭐ Only what changed moves: a key it keeps keeps its place in that
    // bucket, so a rename never sends a member to the end of the whole set.
    if (was !== undefined) this.#leave(member, was.filter((k) => !next.includes(k)));
    for (const k of next) {
      let bucket = this.#byKey.get(k);
      if (bucket === undefined) {
        bucket = new Set<M>();
        this.#byKey.set(k, bucket);
      }
      bucket.add(member);
    }
    this.#keysOf.set(member, next);
    return true;
  }

  /** Take `member` out of every key it sits under. */
  public drop(member: M): void {
    const was = this.#keysOf.get(member);
    if (was === undefined) return;
    this.#leave(member, was);
    this.#keysOf.delete(member);
  }

  /** The members under `key` — a live, read-only view (never copy per read). */
  public members(key: string): ReadonlySet<M> {
    return this.#byKey.get(key) ?? NONE;
  }

  /** How many members sit under `key`. */
  public countOf(key: string): number {
    return this.#byKey.get(key)?.size ?? 0;
  }

  /** Is `member` under `key`? */
  public has(key: string, member: M): boolean {
    return this.#byKey.get(key)?.has(member) ?? false;
  }

  /** The keys `member` sits under (empty when it is not held). */
  public keysOf(member: M): readonly string[] {
    return this.#keysOf.get(member) ?? [];
  }

  /** Is `member` held under any key? */
  public holds(member: M): boolean {
    return this.#keysOf.has(member);
  }

  /** How many distinct members are held. */
  public get size(): number {
    return this.#keysOf.size;
  }

  /**
   * Replace the whole index — a rebuild. ⭐ Atomic, as `WarmedIndex` is:
   * the next maps are built aside and swapped in, so a reader mid-rebuild
   * sees the old index whole.
   */
  public replaceWith(entries: Iterable<readonly [M, readonly string[]]>): void {
    const next = new TrackedIndex<M>();
    for (const [member, keys] of entries) next.set(member, keys);
    this.#byKey = next.#byKey;
    this.#keysOf = next.#keysOf;
  }

  /** Empty the index. */
  public clear(): void {
    this.#byKey = new Map();
    this.#keysOf = new Map();
  }

  #leave(member: M, keys: readonly string[]): void {
    for (const k of keys) {
      const bucket = this.#byKey.get(k);
      if (bucket === undefined) continue;
      bucket.delete(member);
      if (bucket.size === 0) this.#byKey.delete(k);
    }
  }
}

/** Do two key lists name the same keys (order aside)? Both are de-duplicated. */
function sameKeys(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  if (a.length === 1) return a[0] === b[0];
  const seen = new Set(a);
  return b.every((k) => seen.has(k));
}
