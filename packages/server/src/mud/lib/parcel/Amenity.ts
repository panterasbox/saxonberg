/**
 * Amenity — ⭐ **where a body's need is met, as the premises answers it**
 * (sanitation N10, D14; requirements pattern 5; review R1d, D148).
 *
 * Every indoor place answers *where do you go here*: a way here that leads
 * to it (a restroom door), somewhere else (*The restroom is downstairs.*), or
 * nowhere for the public (`none`, which still names the nearest elsewhere
 * above it). ⭐ The answer is the PREMISES' to give, on its title claim (the
 * owner in review, !918: *"the amenities thing is also specific to like
 * certain places only"*): `amenities:` for the premises as a whole, and
 * `amenitiesAt:` for one place of it, keyed by its path. The door is the
 * place's entry to name (`via:` its way's name): a way carries no word for
 * what it leads to, and the far side is never loaded to answer.
 *
 * ⭐ The vocabulary is the engine's own list of bodily needs a place can
 * answer — read by code, by name — and it has one word today. A second word
 * (where you sleep, where you get water, where you get warm) needs a body
 * that asks for it, which is code.
 *
 * IS: the closed word list, what an author may declare, and the answer.
 * IS NOT: who may use it (the kernel ships no access rule), or a law that
 * a place must have one (the floor's to legislate; `lint:restrooms` counts
 * the places that have not answered at all).
 */

/** The needs a place answers (closed; `lint:closed-vocabularies`). */
export const AMENITIES = ['restroom'] as const;
export type Amenity = (typeof AMENITIES)[number];

/**
 * What an author declares for one need: `{ via: <a way's name> }` (a way
 * here leads to it — the name its `exits:` entry has: `restroom`, `east`;
 * one place's entry only, since a premises has no ways), `none` (nothing here
 * for the public), or `{ elsewhere: <words> }` — the sentence that tells a person
 * where to go (*The restroom is downstairs.*), said after *There's no
 * restroom here.* and named again by every `none` below it — and, when the
 * elsewhere is one place, `at: <its path>`: the place it points at, which
 * a person who walks there finds by the words and a hand on an errand
 * (`fends`, sanitation D28) by the reference.
 */
export type AmenityDeclaration = 'none' | { elsewhere: string; at?: string };

/** A place's `{ via: <a way's name> }` — the way there that leads to it. */
export type AmenityWay = { via: string };

/** The authored record: one declaration per need it answers. */
export type AmenityRecord = Partial<Record<Amenity, AmenityDeclaration | AmenityWay>>;

/**
 * What stands for a need once the way is set aside — the premises' word:
 *  - `elsewhere` — none here; the words say where;
 *  - `none` — nothing for the public; `nearest` is the first `elsewhere`
 *    above the `none`, or `null`;
 *  - `unanswered` — nothing here or above says (the place check counts it).
 */
export type AmenityAnswer =
  | { kind: 'elsewhere'; words: string; at: string | null }
  | { kind: 'none'; nearest: string | null }
  | { kind: 'unanswered' };

/**
 * The premises' citation for one need at one place (`ParcelApi.amenityOf`):
 * `via` is the way's NAME the place's entry gives (`null` when it gives
 * none), and `answer` what stands without it — the reader that holds the
 * place resolves the way and falls through to the answer when it is gone
 * or unbuilt.
 */
export interface AmenityCitation {
  via: string | null;
  answer: AmenityAnswer;
}

/**
 * ⭐ An authored amenity record, checked once where it is read — a
 * premises' (`amenities:`) and one place's (an `amenitiesAt:` entry) alike
 * (the `HorizonOverride` precedent). An unknown need or a declaration of
 * the wrong shape throws: the claim would otherwise keep a word no reader
 * ever asks for. A premises' record refuses `via:` — it has no ways to
 * name.
 */
export class Amenities {
  /** `none` and the elsewheres — what a premises above may answer too. */
  private readonly record: Partial<Record<Amenity, AmenityDeclaration>> = {};
  /** The ways a place names (`via:`), by need — a place's own only. */
  private readonly ways: Partial<Record<Amenity, string>> = {};

  constructor(
    raw: unknown,
    private readonly holder: 'place' | 'premises' = 'place',
  ) {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new TypeError(`amenities: expected a record of needs, got ${JSON.stringify(raw)}`);
    }
    for (const [word, value] of Object.entries(raw as Record<string, unknown>)) {
      if (!(AMENITIES as readonly string[]).includes(word)) {
        throw new TypeError(`amenities: '${word}' is not one of ${AMENITIES.join(', ')}`);
      }
      const way = this.way(word, value);
      if (way !== null) this.ways[word as Amenity] = way;
      else this.record[word as Amenity] = this.declaration(word, value);
    }
  }

  /** A `{ via: <name> }` declaration's way name, or `null` when it is not one. */
  private way(word: string, value: unknown): string | null {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
    const { via, ...rest } = value as { via?: unknown };
    if (via === undefined) return null;
    if (this.holder === 'premises') {
      throw new TypeError(`amenities.${word}: a premises has no ways to name — \`via\` is a place's own (\`amenitiesAt:\`), got ${JSON.stringify(value)}`);
    }
    if (typeof via === 'string' && via.trim() !== '' && Object.keys(rest).length === 0) return via.trim();
    throw new TypeError(`amenities.${word}: expected { via: "<a way's name>" }, got ${JSON.stringify(value)}`);
  }

  private declaration(word: string, value: unknown): AmenityDeclaration {
    if (value === 'none') return 'none';
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      const { elsewhere: words, at, ...rest } = value as { elsewhere?: unknown; at?: unknown };
      const place = at === undefined ? null : typeof at === 'string' && at.startsWith('/') ? at : undefined;
      if (typeof words === 'string' && words.trim() !== '' && Object.keys(rest).length === 0 && place !== undefined) {
        return place === null ? { elsewhere: words.trim() } : { elsewhere: words.trim(), at: place };
      }
    }
    throw new TypeError(
      `amenities.${word}: expected 'none', { via: "<a way's name>" } or { elsewhere: "<words>", at?: "<place path>" }, got ${JSON.stringify(value)}`,
    );
  }

  /** The name of the way here that leads to one need, or `null` when this record names none. */
  public wayFor(word: Amenity): string | null {
    return this.ways[word] ?? null;
  }

  /** The `none` or elsewhere for one need, or `null` when this record says nothing of it. */
  public declarationFor(word: Amenity): AmenityDeclaration | null {
    return this.record[word] ?? null;
  }

  public toJSON(): AmenityRecord {
    const out: AmenityRecord = { ...this.record };
    for (const [word, via] of Object.entries(this.ways)) out[word as Amenity] = { via };
    return out;
  }
}
