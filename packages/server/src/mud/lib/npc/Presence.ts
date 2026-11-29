/**
 * Presence — ⭐⭐ **how an NPC is simulated, and where it is off shift**
 * (cast-in-winter D17): one value, on the NPC, defaulted by its rung.
 *
 * ```yaml
 * presence: watched                              # the short form: just `as`
 * presence: { as: watched, offShift: /world/…/cottage }
 * ```
 *
 * - `as`: `live` (always simulated; never leaves the story), `watched`
 *   (simulated while somebody is in its place, reconciled by the same
 *   physics when somebody arrives), or `role` (watched on shift, and a
 *   fresh body each shift: the role continues, the body does not).
 * - `offShift`: `out` (out of the story, and out of time), `here` (stays
 *   where the shift left it), or a place path (its home: it goes there).
 *   A `role` is always `out`.
 *
 * The rung is the default and not a knob: a Cast is `watched`, `out`; an
 * Extra is a `role`. An author who writes nothing gets the rung's.
 */

/** How an NPC is simulated. */
export const PRESENCE_AS = ['live', 'watched', 'role'] as const;
export type PresenceAs = (typeof PRESENCE_AS)[number];

/** The authored shape: the short form, or both keys. */
export type PresenceData = PresenceAs | { as?: PresenceAs; offShift?: string };

export class Presence {
  private constructor(
    /** How the NPC is simulated. */
    public readonly as: PresenceAs,
    /** `out`, `here`, or a place path. */
    public readonly offShift: string,
  ) {}

  /** A presence from its two parts. */
  public static of(as: PresenceAs, offShift = 'out'): Presence {
    return new Presence(as, as === 'role' ? 'out' : offShift);
  }

  /**
   * Parse an authored value over the rung's default. ⚠ A typo THROWS — an
   * unknown `as`, a `role` given a home, an empty off-shift place — rather
   * than read as the default (refuse, skip or throw).
   */
  public static parse(raw: unknown, fallback: Presence): Presence {
    if (raw == null || raw === '') return fallback;
    if (typeof raw === 'string') {
      if (!(PRESENCE_AS as readonly string[]).includes(raw)) {
        throw new Error(`presence: '${raw}' — an NPC is \`live\`, \`watched\` or a \`role\``);
      }
      return Presence.of(raw as PresenceAs, raw === 'role' ? 'out' : fallback.offShift);
    }
    if (typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error(`presence: expected a word or { as, offShift }, got ${JSON.stringify(raw)}`);
    }
    const r = raw as { as?: unknown; offShift?: unknown };
    const extra = Object.keys(r).filter((k) => k !== 'as' && k !== 'offShift');
    if (extra.length > 0) throw new Error(`presence: unknown key(s) ${extra.join(', ')}`);
    const as = r.as === undefined ? fallback.as : r.as;
    if (typeof as !== 'string' || !(PRESENCE_AS as readonly string[]).includes(as)) {
      throw new Error(`presence.as: '${String(as)}' — \`live\`, \`watched\` or \`role\``);
    }
    const off = r.offShift === undefined ? fallback.offShift : r.offShift;
    if (typeof off !== 'string' || off.trim() === '') {
      throw new Error(`presence.offShift: '${String(off)}' — \`out\`, \`here\` or a place path`);
    }
    if (as === 'role' && off !== 'out') {
      throw new Error(`presence: a role has no home — its body is fresh each shift (offShift '${off}')`);
    }
    return Presence.of(as as PresenceAs, off.trim());
  }

  /** Never leaves the story, always simulated. */
  public isLive(): boolean {
    return this.as === 'live';
  }

  /** A fresh body each shift. */
  public isRole(): boolean {
    return this.as === 'role';
  }

  /** Off shift, it stays where it is. */
  public staysOffShift(): boolean {
    return this.as === 'live' || this.offShift === 'here';
  }

  /** Off shift, the place it goes to, or null (out of the story, or stays). */
  public home(): string | null {
    return this.staysOffShift() || this.offShift === 'out' ? null : this.offShift;
  }

  /** The authored short form where it is one, else both keys. */
  public serialize(): PresenceData {
    return this.offShift === 'out' ? this.as : { as: this.as, offShift: this.offShift };
  }
}
