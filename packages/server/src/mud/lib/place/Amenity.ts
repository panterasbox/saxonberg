/**
 * Amenity — ⭐ **where a body's need is met, as every place answers it**
 * (sanitation N10, D14; requirements pattern 5).
 *
 * Every indoor place answers *where do you go here*: a way here that leads
 * to it (a restroom door), somewhere else (*The restroom is downstairs.*), or
 * nowhere for the public (`none`, which still names the nearest elsewhere
 * above it). A place says it on its own row or inherits it from a zone row
 * above it (`amenities:`), and a way says what it leads to on its kind row
 * (`amenity:`), so the far side is never loaded to answer.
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

import type Exit from '../boundary/Exit';

/** The needs a place answers (closed; `lint:closed-vocabularies`). */
export const AMENITIES = ['restroom'] as const;
export type Amenity = (typeof AMENITIES)[number];

/**
 * What an author declares for one need: `none` (nothing here for the
 * public), or `{ elsewhere: <words> }` — the sentence that tells a person
 * where to go (*The restroom is downstairs.*), said after *There's no
 * restroom here.* and named again by every `none` below it — and, when the
 * elsewhere is one place, `at: <its path>`: the place it points at, which
 * a person who walks there finds by the words and a hand on an errand
 * (`fends`, sanitation D28) by the reference.
 */
export type AmenityDeclaration = 'none' | { elsewhere: string; at?: string };

/** The authored record: one declaration per need it answers. */
export type AmenityRecord = Partial<Record<Amenity, AmenityDeclaration>>;

/**
 * How a place answered — the one call (`Location.amenityAnswer`):
 *  - `door` — a way here leads to it;
 *  - `elsewhere` — none here; the words say where;
 *  - `none` — nothing for the public; `nearest` is the first `elsewhere`
 *    above the `none`, or `null`;
 *  - `unanswered` — nothing here or above says (the place check counts it).
 */
export type AmenityAnswer =
  | { kind: 'door'; exit: Exit }
  | { kind: 'elsewhere'; words: string; at: string | null }
  | { kind: 'none'; nearest: string | null }
  | { kind: 'unanswered' };

/**
 * ⭐ An authored `amenities:` record, checked once where it is set — a
 * place's and a zone's alike (the `HorizonOverride` precedent). An unknown
 * need or a declaration of the wrong shape throws: the hydrator would
 * otherwise keep a word no reader ever asks for.
 */
export class Amenities {
  private readonly record: AmenityRecord;

  constructor(raw: unknown) {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new TypeError(`amenities: expected a record of needs, got ${JSON.stringify(raw)}`);
    }
    const out: AmenityRecord = {};
    for (const [word, value] of Object.entries(raw as Record<string, unknown>)) {
      if (!(AMENITIES as readonly string[]).includes(word)) {
        throw new TypeError(`amenities: '${word}' is not one of ${AMENITIES.join(', ')}`);
      }
      out[word as Amenity] = this.declaration(word, value);
    }
    this.record = out;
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
      `amenities.${word}: expected 'none' or { elsewhere: "<words>", at?: "<place path>" }, got ${JSON.stringify(value)}`,
    );
  }

  /** The declaration for one need, or `null` when this record says nothing of it. */
  public declarationFor(word: Amenity): AmenityDeclaration | null {
    return this.record[word] ?? null;
  }

  public toJSON(): AmenityRecord {
    return { ...this.record };
  }
}
