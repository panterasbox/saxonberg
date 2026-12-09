/**
 * Emote — the value shape of a named expressive verb (wave, smile, bow,
 * cry, etc.).
 *
 * NOT a Stuff and, since content-packs wave 2, NOT a persistence
 * `Document` either: an emote is one `documents` row of `kind: 'emote'`
 * (`data` = this shape's `toData()`), installed by the `expression`
 * content pack at `/expression/emotes/<verb>` or minted by an author at
 * `/emotes/<verb>`. The live `SoulCatalogue` Stuff holds the verb→Emote
 * runtime cache, warmed from `DocumentApi.listOfKind('emote')`.
 *
 * Fields:
 *   - `path` — the document's path (the edit/delete address).
 *   - `verb` — canonical lookup key; unique per kind at the collection
 *     level (`{kind, data.verb}`), and the ONLY word that dispatches.
 *   - `searchTerms` — catalogue lookup words (`hi`, `hello` for `greet`),
 *     never dispatched: `;hi` does nothing, `soul search hi` finds greet.
 *     Replaces the retired `aliases` (a second dispatch namespace that
 *     shadowed `AliasMixin`).
 *   - `grammar` — single Liquid template + per-slot kind metadata. See
 *     `EmoteGrammar.ts` for the runtime types.
 *   - `echo` — reserved for the future remote-emote echo layer.
 *   - `emoji` — optional Layer-2 glyph payload.
 *   - `tags` — reactions / classification hook.
 *   - `valence` — signed renown valence.
 */

import type { EmoteGrammar } from './EmoteGrammar';
import type { StoredDocument } from '../document/StoredDocument';

export type EmoteEcho = 'default' | 'always' | 'never';

export class Emote {
  /** The document's path — where `edit` / `delete` write. */
  path: string = '';

  /** Canonical verb word; the one word that dispatches. */
  verb: string = '';

  /** Catalogue lookup words only — never dispatched. */
  searchTerms: string[] = [];

  /** Single Liquid template + per-slot metadata. */
  grammar: EmoteGrammar = { slots: {}, template: '' };

  /** Future remote-emote echo policy. Reserved; not enforced in v1. */
  echo: EmoteEcho = 'default';

  /** Optional single Layer-2 glyph. */
  emoji?: string;

  /** Free-form classification / reactions hook. */
  tags: string[] = [];

  /**
   * Switched off by the soul committee (`soul disable`): the emote stays
   * on the record — the pack file that ships it is the source, and a
   * later pack change over this edited row is a CONFLICT, never an
   * overwrite — but `resolve` refuses it, and it is absent from `all` /
   * `snapshot`. `soul show` still sees it (`resolveAny`).
   */
  disabled: boolean = false;

  /**
   * Signed renown valence: how this expressive act reads as a *reaction*
   * to another's act — positive = esteem, negative = notoriety, 0 =
   * neutral (the default; most emotes don't move standing). This is the
   * polity's declared value *for the emote*, read by the renown recompute
   * (`SoulApi.all()`), not a central config map.
   */
  valence: number = 0;

  /**
   * The words of each vocabulary an `enum` slot names, by vocabulary
   * path — read by the `SoulCatalogue` when it warms (D15) and never
   * persisted: `toData()` writes the slot's `vocabulary` path, not its
   * words. A vocabulary that was never attached admits nothing, so every
   * fill of its slot reads as the person's own words (fail closed).
   */
  private vocabularyWords: Map<string, ReadonlySet<string>> = new Map();

  /** The vocabulary paths this emote's `enum` slots name (distinct). */
  vocabularyPaths(): string[] {
    const out = new Set<string>();
    for (const spec of Object.values(this.grammar.slots)) {
      if (spec.kind === 'enum' && typeof spec.vocabulary === 'string') out.add(spec.vocabulary);
    }
    return [...out];
  }

  /** Attach one vocabulary's words (the catalogue's read of its document). */
  attachVocabulary(path: string, words: readonly string[]): void {
    this.vocabularyWords.set(path, new Set(words.map(normalizeWord).filter((w) => w !== '')));
  }

  /**
   * Is `fill` one of the words an `enum` slot lists — inline `values`, or
   * its vocabulary's? Case and surrounding space do not matter; a fill of
   * several words is one of the list only if the list holds it whole.
   * False for any other kind of slot.
   */
  slotAdmits(slot: string, fill: string): boolean {
    const spec = this.grammar.slots[slot];
    if (!spec || spec.kind !== 'enum') return false;
    const word = normalizeWord(fill);
    if (word === '') return false;
    if ((spec.values ?? []).some((v) => normalizeWord(v) === word)) return true;
    const vocab = spec.vocabulary !== undefined ? this.vocabularyWords.get(spec.vocabulary) : undefined;
    return vocab?.has(word) ?? false;
  }

  /**
   * ⭐ The slots of `fills` filled with the person's own words (D15): a
   * `free` slot's non-empty fill, and an `enum` slot's fill from outside
   * its list. A `stuff` fill is the target's presentation — never free.
   */
  freeSlotsOf(fills: Readonly<Record<string, string>>): string[] {
    const out: string[] = [];
    for (const [slot, fill] of Object.entries(fills)) {
      const spec = this.grammar.slots[slot];
      if (!spec || (fill ?? '').trim() === '') continue;
      if (spec.kind === 'free') out.push(slot);
      else if (spec.kind === 'enum' && !this.slotAdmits(slot, fill)) out.push(slot);
    }
    return out;
  }

  /**
   * Hydrate from a `kind: 'emote'` document. Validates the two required
   * fields (`data.verb`, `data.grammar.template`) so a malformed pack
   * file or document fails loudly at warm, not silently at dispatch;
   * lowercases the verb and the search terms.
   */
  static fromDocument(doc: StoredDocument): Emote {
    return Emote.fromData(doc.getData(), doc.getPath());
  }

  /**
   * The same validation over a bare `data` object at `path` (the pack
   * reader's use). ⭐ The verb is the path's LEAF — a document's path is its
   * only name (`/expression/emotes/face/smile` is `smile`); no field repeats it.
   */
  static fromData(data: Record<string, unknown>, path: string): Emote {
    const verb = path.slice(path.lastIndexOf('/') + 1);
    if (verb.length === 0) {
      throw new Error(`Emote: document at '${path}' has no leaf to be its verb`);
    }
    const grammar = data.grammar as EmoteGrammar | undefined;
    if (!grammar || typeof grammar !== 'object' || typeof grammar.template !== 'string') {
      throw new Error(`Emote '${verb}' is missing required 'grammar.template'`);
    }
    for (const [name, spec] of Object.entries(grammar.slots ?? {})) {
      if (spec?.kind === 'enum' && typeof spec.vocabulary !== 'string' && !Array.isArray(spec.values)) {
        throw new Error(`Emote '${verb}': enum slot '${name}' names no vocabulary and no values`);
      }
    }
    const e = new Emote();
    e.path = path;
    e.verb = verb.toLowerCase();
    e.searchTerms = stringList(data.searchTerms).map((t) => t.toLowerCase());
    e.grammar = { slots: grammar.slots ?? {}, template: grammar.template };
    const echo = data.echo;
    e.echo = echo === 'always' || echo === 'never' ? echo : 'default';
    if (typeof data.emoji === 'string' && data.emoji.length > 0) e.emoji = data.emoji;
    e.tags = stringList(data.tags);
    e.valence = typeof data.valence === 'number' ? data.valence : 0;
    e.disabled = data.disabled === true;
    return e;
  }

  /** The inverse — the `data` the catalogue writes for this emote. */
  toData(): Record<string, unknown> {
    const data: Record<string, unknown> = {
      grammar: this.grammar,
      echo: this.echo,
      tags: [...this.tags],
      valence: this.valence,
    };
    if (this.searchTerms.length > 0) data.searchTerms = [...this.searchTerms];
    if (this.emoji !== undefined) data.emoji = this.emoji;
    if (this.disabled) data.disabled = true;
    return data;
  }
}

function normalizeWord(word: string): string {
  return String(word ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}
