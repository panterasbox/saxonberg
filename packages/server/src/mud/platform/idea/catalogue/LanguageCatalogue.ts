/**
 * LanguageCatalogue — the singleton that serves the `language` documents
 * (the platform's trade tongue at `/platform/languages/trade`, a culture's
 * own under `/culture/<people>/languages/`), reached as
 * `CultureApi.languages()`. What a language IS: `lib/culture/Language.ts`.
 *
 * ⭐ A language is named by its path, or by its `handle` — the word
 * `say --in` takes, unique across the install set (the kind is keyworded
 * on it), so `byWord('hold')` finds the hold tongue.
 *
 * ⭐ The parse is the lexicon's gate at install and at every save: a core
 * word or set phrase that breaks the language's own sounds, unless marked
 * `loan` or `homage`, is refused naming the word.
 */

import { DocumentCatalogue } from '../../../lib/document/DocumentCatalogue';
import { Language } from '../../../lib/culture/Language';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';

export default class LanguageCatalogue extends DocumentCatalogue<Language> {
  /** A reference catalogue everyone reads (the commons). */
  static boundaryRole: BoundaryRole = 'commons';

  protected readonly kind = 'language';

  /** Read one language's data; throws naming a malformed field or a word that breaks the sounds. */
  public parse(data: Record<string, unknown>, path: string): Language {
    const language = new Language(data, path);
    const misfits = language.misfits();
    if (misfits.length > 0) {
      throw new Error(
        `language '${path}': ${misfits.join(', ')} break${misfits.length === 1 ? 's' : ''} the sounds of ${language.inWords()} (mark a borrowed word 'loan: <reason>')`,
      );
    }
    return language;
  }
}
