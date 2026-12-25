/**
 * LinguistMixin — **the languages a person knows.**
 *
 * One persisted field, `languages` (the paths of the `language` rows this
 * person knows beyond the common ones), and the two questions everything
 * else asks of it: does this person know a language ({@link knowsLanguage}),
 * and can they read a script ({@link readsScript}).
 *
 * ⭐ Knowing is yes or no (language-slate: languages are TEXTURE). There is
 * no fluency, no learning curve and nothing that measures how much of one
 * anybody has. Everyone knows every `common` language (the trade tongue) —
 * that is not a list entry, it is the answer for every person, so the list
 * stays empty for everyone raised in the city.
 *
 * ⭐ A script is never known on its own: a person reads a script when a
 * language they know names it, and everyone reads the common letters
 * (`''`). So nobody reads braille, as before.
 *
 * Who writes the list: the person's own upbringing (`PersonaMixin.raiseIn`
 * → {@link addLanguage}), an authored `languages:` line on a row, the
 * restore that replays a record, and the test stage. Nothing teaches one
 * at alpha.
 *
 * Composed on `Character` (plan F1): every person, player or NPC, can be
 * asked; an animal is not a Linguist and knows no language. Not on
 * `VocalMixin`, whose sentence is the voice — reading asks this too.
 *
 * ⭐ {@link knowsLanguage} is the shadowable point: a translation charm is
 * a shadow on it, never a second list.
 */

import type { FieldMeta, MixinConstructor } from '../mixin';
import type { Language } from './Language';
import { CultureApi } from '../../api/culture';
import { SecurityApi } from '../../api/security';
import type { Stuff } from '../stuff/Stuff';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';

/** Public shape provided by LinguistMixin. */
export interface Linguist {
  /** The paths of the languages this person knows beyond the common ones. */
  getLanguages(): readonly string[];
  /**
   * Replace the list (a row's `languages:`, a restore). Each path is loaded
   * first, so a path with no `language` row throws (an authored citation).
   */
  setLanguages(paths: readonly string[]): Promise<void>;
  /**
   * Know one more language. A common language is known already and is not
   * listed; a language already known is a no-op. The person's own act (its
   * upbringing) or the test stage's.
   */
  addLanguage(path: string): Promise<void>;
  /** ⭐ Whether this person knows `language` — the shadowable point. */
  knowsLanguage(language: Language): boolean;
  /** Whether this person reads marks in the script at `scriptPath` (`''` = the common letters). */
  readsScript(scriptPath: string): boolean;
}

/**
 * Who may replace the whole list: the person, the clone pipeline and the
 * restore that stand it up from a row or a record, and the system root.
 */
/** The spine's restore: a record replayed onto a person. */
const RESTORER = '/platform/idea/api/PersistableLogic#PersistableLogic';

const LanguageListWriters = SecurityPolicies.AnyOf(
  SecurityPolicies.SelfOnly,
  SecurityPolicies.SystemRoot,
  SecurityPolicies.FromModule('/platform/idea/TemplateApplier', { includeSubclasses: true }),
  SecurityPolicies.FromTemplate('/platform/idea/TemplateApplier'),
  SecurityPolicies.FromModule('/platform/idea/api/PersistableLogic#PersistableLogic'),
);

/** A language path, or a throw naming what was given. */
function languagePath(v: unknown): string {
  if (typeof v !== 'string' || !v.startsWith('/')) {
    throw new Error(`languages: '${String(v)}' is not a language path`);
  }
  return v;
}

export function LinguistMixin<TBase extends MixinConstructor>(Base: TBase) {
  // Declared-then-returned so method decorators are legal (a class
  // EXPRESSION cannot carry them).
  class LinguistMixin extends Base implements Linguist {
    static _mixinName = 'LinguistMixin';

    static fieldMeta: FieldMeta = {
      languages: { persistent: true, authorable: true },
    };

    /** The languages known beyond the common ones, as row paths. */
    public languages: string[] = [];

    public getLanguages(): readonly string[] {
      return this.languages;
    }

    /**
     * Replace the whole list. Each path is loaded (an authored row citing
     * a language that is not there throws, P3). ⭐ A RESTORE is a record of
     * what this person knew, not an authored citation: a language whose
     * row has since been deleted is dropped from it and said in the
     * diagnostics, and the rest of the record restores (the applier's
     * stale-reference rule, per entry).
     */
    @CallSecurity(LanguageListWriters)
    public async setLanguages(paths: readonly string[]): Promise<void> {
      if (!Array.isArray(paths)) throw new Error('languages: must be a list of language paths');
      const restoring = SecurityApi.isWithin([RESTORER]);
      const out: string[] = [];
      for (const raw of paths) {
        const path = languagePath(raw);
        if (restoring && !CultureApi.languages().has(path) && (await (await import('../../api/document')).DocumentApi.read(path)) === null) {
          const { DiagnosticApi } = await import('../../api/diagnostics');
          await DiagnosticApi.record({
            path: (this as unknown as Stuff).getIdentityPath() ?? (this as unknown as Stuff).stuffId,
            severity: 'warning',
            channel: 'persistence',
            message: `restored without the language '${path}' — no row holds it any more (a stale reference; the rest restores)`,
          });
          continue;
        }
        await CultureApi.languages().ensure(path);
        if (!out.includes(path)) out.push(path);
      }
      this.languages = out;
    }

    @CallSecurity(
      SecurityPolicies.AnyOf(
        SecurityPolicies.SelfOnly,
        // The test stage (`TestHarnessApi.stage(<person>, 'addLanguage', …)`).
        SecurityPolicies.FromModule('/platform/idea/api/TestHarnessLogic#TestHarnessLogic'),
      ),
    )
    public async addLanguage(path: string): Promise<void> {
      const language = await CultureApi.languages().ensure(languagePath(path));
      if (language.common || this.languages.includes(path)) return;
      this.languages = [...this.languages, path];
    }

    public knowsLanguage(language: Language): boolean {
      return language.common || this.languages.includes(language.path);
    }

    public readsScript(scriptPath: string): boolean {
      if (scriptPath === '') return true;
      // Each listed language was loaded when it was listed (the setters
      // await the load), so the read is resident by construction.
      const catalogue = CultureApi.languages();
      return this.languages.some((path) => catalogue.need(path).script === scriptPath);
    }
  }
  return LinguistMixin;
}
