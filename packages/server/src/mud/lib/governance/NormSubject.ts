/**
 * NormSubject — ⭐ **one thing a house rule can speak of**, declared by
 * whoever can judge it.
 *
 * A house rule's `norm:` block is a law's: who made it, where it reaches,
 * which of two stands. What it is ABOUT — how dirty a place may be left,
 * shoes at the door — is not, so the law holds a subject as a word and a
 * plain value and asks the subject's own declaration what the value means.
 *
 * ```ts
 *   export const FOOTWEAR = new NormSubject<FootwearRule | null>('footwear', {
 *     unstated: null,
 *     legal: `is one of ${FOOTWEAR_RULES.join(' · ')}`,
 *     read: (stated) => FOOTWEAR_RULES.find((r) => r === stated),
 *   });
 * ```
 *
 * ⭐ The declaration is an **exported constant beside the mixin or class that
 * judges the subject**, in the kernel or in any pack's `source/`, and it is the
 * whole of the work: `SourceTreeApi.declared` finds it on disk, so a law read
 * before the judge has loaded knows its subject all the same. A reader passes
 * the constant (`commons.rule(FOOTWEAR)`) and gets its own type back.
 *
 * IS: a word, what may be written under it, and what silence means. IS NOT:
 * a place's rule (`LawCatalogue.normAt`), nor a refusal — a norm stops nobody.
 */

/** What the judge of a subject says of it. */
export interface NormReading<T> {
  /** What a place no house rule speaks of expects. */
  readonly unstated: T;
  /** What may be written, as the end of *norm footwear …* — `is one of off · required`. */
  readonly legal: string;
  /**
   * The value as the judge reads it, or undefined for one it cannot. A value
   * that names something kept elsewhere (a row) may be looked up.
   */
  readonly read: (stated: unknown) => T | undefined | Promise<T | undefined>;
}

export class NormSubject<T> {
  constructor(
    private readonly _key: string,
    private readonly _reading: NormReading<T>,
  ) {}

  /** The word a house rule states it by (`footwear`). */
  getKey(): string {
    return this._key;
  }

  /** What a place no house rule speaks of expects. */
  getUnstated(): T {
    return this._reading.unstated;
  }

  /** What may be written under it, in words. */
  getLegal(): string {
    return this._reading.legal;
  }

  /** The value as the judge reads it, or undefined for one it cannot. */
  async read(stated: unknown): Promise<T | undefined> {
    return this._reading.read(stated);
  }
}
