/**
 * Amenities — ⭐⭐ **where a hand's cold, thirst and hunger are answered**
 * (cast-in-winter D11): one value, on a house (what it gives its hands) and
 * on a town (`Locality` — its commons, what it gives everyone).
 *
 * ```yaml
 * amenities:
 *   warmth: <place path>            # a warm room to go to
 *   fire:   <burner row path>       # the house fire a hand keeps (stokes)
 *   fuel:   <keyword>               # what that fire is fed, when not tagged fuel
 *   water:  <thing row path>        # a tap, a butt, a pump
 *   food:   <thing row path>        # a Stock counter
 *   pegs:   <thing row path>        # a kept container of the house's garments
 * ```
 *
 * An entry is a row path. It names the standing thing or place at that
 * path, or — a KIND row a place's `props:` stands up (its clones carry
 * that row's path) — the one in the hand's own place or the house's
 * premises. So a kind of business row carries amenities for every
 * instance, and a second dairy needs no code.
 *
 * ⚠ None says HOW MUCH: fuel is restocked by the house's `parLines`, water
 * by its supply, bread by the counter's stock. An amenity points at a
 * fixture; it holds nothing.
 */

/** What a hand may go to an amenity for. */
export const AMENITY_KEYS = ['warmth', 'fire', 'fuel', 'water', 'food', 'pegs'] as const;
export type AmenityKey = (typeof AMENITY_KEYS)[number];

/** The keys a town may not declare: a house's own fire, fuel and pegs. */
const HOUSE_ONLY: readonly AmenityKey[] = ['fire', 'fuel', 'pegs'];

export type AmenitiesData = Partial<Record<AmenityKey, string>>;

export class Amenities {
  private constructor(private readonly entries: AmenitiesData) {}

  /** Nothing declared. */
  public static readonly NONE = new Amenities({});

  /**
   * Parse an authored map. ⚠ An unknown key, an empty entry, or (on a
   * town) a house-only key THROWS — a typo is not an amenity nobody has.
   */
  public static parse(raw: unknown, host: 'house' | 'town'): Amenities {
    if (raw == null) return Amenities.NONE;
    if (typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error(`amenities: expected a map of ${AMENITY_KEYS.join(', ')}, got ${JSON.stringify(raw)}`);
    }
    const out: AmenitiesData = {};
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (!(AMENITY_KEYS as readonly string[]).includes(k)) {
        throw new Error(`amenities: unknown key '${k}' — ${AMENITY_KEYS.join(', ')}`);
      }
      if (host === 'town' && HOUSE_ONLY.includes(k as AmenityKey)) {
        throw new Error(`amenities.${k}: a town's commons have no ${k} — that is a house's`);
      }
      if (typeof v !== 'string' || v.trim() === '') throw new Error(`amenities.${k}: expected a path, got ${JSON.stringify(v)}`);
      out[k as AmenityKey] = v.trim();
    }
    return new Amenities(out);
  }

  /** The entry for `key`, or null. */
  public get(key: AmenityKey): string | null {
    return this.entries[key] ?? null;
  }

  /** Whether anything is declared. */
  public isEmpty(): boolean {
    return Object.keys(this.entries).length === 0;
  }

  /** The authored map. */
  public serialize(): AmenitiesData {
    return { ...this.entries };
  }
}
