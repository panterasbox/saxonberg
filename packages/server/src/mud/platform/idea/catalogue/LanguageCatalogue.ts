/**
 * LanguageCatalogue — the singleton that serves the `language` documents
 * (the platform's trade tongue at `/platform/languages/trade`, a culture's
 * own under `/culture/<people>/languages/`), reached as
 * `CultureApi.languages()`. What a language IS: `lib/culture/Language.ts`.
 *
 * ⭐ A language is named by its path, or by its `handle` — the word
 * `say`/`whisper`/`shout --in` take, unique across the install set (the
 * kind is keyworded on it), so `byWord('hold')` finds the hold tongue.
 *
 * ⭐ The parse is the lexicon's gate at install and at every save: a core
 * word or set phrase that breaks the language's own sounds, unless marked
 * `loan` or `homage`, is refused naming the word.
 */

import { DocumentCatalogue } from '../../../lib/document/DocumentCatalogue';
import { Language } from '../../../lib/culture/Language';
import type { Stuff } from '../../../lib/stuff/Stuff';
import { MixinApi } from '../../../api/mixin';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import { GrammarApi, type NameAnswer } from '../../../api/grammar';
import { Refusal } from '../../../lib/errors';
import { ParcelApi } from '../../../api/parcel';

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

  /**
   * ⭐ The language at `path` when words written in it are closed to `reader`,
   * or null when they may read them — asked by every copy of a text (a book, a
   * sheet, a screen) before it hands over a word. An animal, or anything that
   * is not a Linguist, reads the common tongues alone.
   */
  public async closedTo(reader: Stuff, path: string): Promise<Language | null> {
    if (path === '') return null;
    const language = await this.ensure(path);
    if (language.common) return null;
    return MixinApi.isLinguist(reader) && reader.knowsLanguage(language) ? null : language;
  }

  /**
   * ⛔ P29: may a language at `path` be named by everyone's `--in`? The
   * canonical tree (`/culture`), the platform's own (the trade tongue), or
   * a PUBLISHED locality's extent — never a home or a studio, where anyone
   * may write a `language` document.
   */
  private fenced(path: string): boolean {
    if (path.startsWith('/culture/') || path.startsWith('/platform/')) return true;
    return path.startsWith('/world/') && ParcelApi.isPathPublished(path);
  }

  /**
   * Every language, as a person is offered them: the common ones first,
   * then by name — fenced (P29). ⚠ A read of the whole kind: only the
   * refusal and a word that is not a whole handle pay for it.
   */
  public async roster(): Promise<Language[]> {
    return (await this.all())
      .filter((l) => this.fenced(l.path))
      .sort((a, b) => Number(b.common) - Number(a.common) || a.name.localeCompare(b.name));
  }

  /**
   * ⭐ The language a player's word names (`say`/`whisper`/`shout --in
   * hold`). ⭐ The common case is the whole handle, and the kind is
   * keyworded on it (unique across the install set): ONE card lookup
   * (`byWord`), never a read of every language per utterance (P36). Any
   * other word — a handle's start (`ho`), a tie — goes through the one
   * naming rule over the fenced roster, each entry titled as the roster
   * offers it (*the hold tongue (hold)*): a word no language answers to is
   * refused `no-such-language` with the roster in order — never a silent
   * fall to plain speech. One place for the three speech verbs (ruling 36).
   */
  public async languageNamed(text: string): Promise<NameAnswer<Language>> {
    const word = text.trim();
    const whole = (await this.byWord(word)).filter(({ path }) => this.fenced(path));
    if (whole.length === 1) return { kind: 'one', one: whole[0]!.value };
    const answer = GrammarApi.nameAmong(
      word,
      (await this.roster()).map((l) => ({ value: l, keywords: [l.handle], title: `${l.inWords()} (${l.handle})` })),
    );
    if (answer.kind === 'none') {
      throw new Refusal('no-such-language', { word, roster: answer.offered.join(', ') });
    }
    return answer;
  }
}
