/**
 * ⭐ FeltLadder — **speak once per worsening, once on recovery** (sleep N8).
 *
 * The body tells you how it is in a few ordered words — breath (`fresh` ·
 * `tired` · `winded` · `spent`), sleepiness (none · `drowsy` · `weary` ·
 * `exhausted`) — and the cue that goes with them follows one rule, which
 * breath shipped first and sleep needed a second time:
 *
 * - the first read of a session **seeds** silently (a restart says nothing);
 * - a band **worse** than any since you last recovered speaks once — and
 *   only deeper, so a body hovering on an edge (a swimmer resting up to
 *   `winded` and stroking back to `spent`) is not told on every beat;
 * - coming back from the band it speaks from to above it says
 *   **recovered** once, for the whole climb back, and resets the mark.
 *
 * ⭐ With `{ everyStep: true }` (mind D16) a ladder also speaks each step
 * BACK up — `better`, naming the band reached — so a mind climbing from
 * ragged to steady hears each word lift, and `recovered` only at the top.
 * Each step back resets the mark, so the next step down speaks again.
 *
 * Runtime state only, never persisted: a ladder is a hearing aid for the
 * cue, not a fact about the body. Built once per ladder as a field.
 *
 * ⚠ Pain keeps its own notice (`Vitals.noticePain`): its recovery is the
 * UNDULLED pain reaching none, a second axis (relief) this rule does not
 * model.
 */
export class FeltLadder<B extends string> {
  #last: number | null = null;
  #deepest = -1;
  readonly #bands: readonly B[];
  readonly #speaksFrom: number;
  readonly #everyStep: boolean;

  /**
   * @param bands the words, best first.
   * @param speaksFrom the band from which the ladder counts as worse off —
   *   coming back above it is the recovery.
   */
  constructor(bands: readonly B[], speaksFrom: B, opts: { everyStep?: boolean } = {}) {
    this.#bands = bands;
    this.#speaksFrom = bands.indexOf(speaksFrom);
    this.#everyStep = opts.everyStep === true;
  }

  /** The band last noted, or `null` before the first (seeding) note. */
  last(): B | null {
    return this.#last === null ? null : (this.#bands[this.#last] ?? null);
  }

  /** Note the body's band now; what (if anything) the cue should say. */
  note(band: B): 'seed' | 'worse' | 'better' | 'recovered' | null {
    const now = this.#bands.indexOf(band);
    const was = this.#last;
    this.#last = now;
    // The seed marks nothing: what the body is told first is the first
    // worsening after it (breath's shipped rule).
    if (was === null) return 'seed';
    if (now === was) return null;
    let said: 'worse' | 'better' | 'recovered' | null = null;
    if (now > was) {
      if (now > this.#deepest) said = 'worse';
    } else if (was >= this.#speaksFrom && now < this.#speaksFrom) {
      said = 'recovered';
    } else if (this.#everyStep && now < was) {
      said = 'better';
      this.#deepest = now;
    }
    if (now > this.#deepest) this.#deepest = now;
    if (now < this.#speaksFrom) this.#deepest = now;
    return said;
  }
}
