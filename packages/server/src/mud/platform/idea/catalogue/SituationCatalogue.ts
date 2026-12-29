/**
 * SituationCatalogue — the singleton that serves the `situation` documents.
 * What a situation IS: `lib/narrative/Situation.ts`.
 *
 * ⭐ A text names what it tells by a situation's WORD (`tells: the-promise`),
 * the leaf of its path, and {@link byWord} finds it. A word nothing answers to
 * is nobody's situation, and the text reads as it would without it: a game with
 * no roster installed has none.
 *
 * ⛔ One saved in somebody's home, or in a studio, is never found by its word:
 * anybody may write there, and a second `the-promise` would answer for everyone's.
 */

import { DocumentCatalogue } from '../../../lib/document/DocumentCatalogue';
import { Situation } from '../../../lib/narrative/Situation';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';

/** Where anybody may write their own. */
const PRIVATE_ROOTS: readonly string[] = ['/home/', '/studio/'];

export default class SituationCatalogue extends DocumentCatalogue<Situation> {
  /** Read from inside a circle, as every document family's catalogue is. */
  static boundaryRole: BoundaryRole = 'commons';

  protected readonly kind = 'situation';

  public parse(data: Record<string, unknown>, path: string): Situation {
    return new Situation(data, path);
  }

  /** ⛔ One in a home is not kept: a word is looked for here before the store is asked. */
  public override remember(path: string, value: Situation): Situation {
    return this.isPrivate(path) ? value : super.remember(path, value);
  }

  public override async byWord(word: string): Promise<Array<{ path: string; value: Situation }>> {
    return (await super.byWord(word)).filter(({ path }) => !this.isPrivate(path));
  }

  /** Every one a pack ships, by name. */
  public async roster(): Promise<Situation[]> {
    return (await this.all()).filter((s) => !this.isPrivate(s.path)).sort((a, b) => a.name.localeCompare(b.name));
  }

  private isPrivate(path: string): boolean {
    return PRIVATE_ROOTS.some((root) => path.startsWith(root));
  }
}
