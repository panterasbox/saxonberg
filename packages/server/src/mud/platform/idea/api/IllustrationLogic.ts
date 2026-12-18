// IllustrationLogic — the hot-reloadable logic singleton behind IllustrationApi.
// (Doc comment on the class so @internal lands on the reflection.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { StuffApi } from '../../../api/stuff';
import PenCatalogue from '../catalogue/PenCatalogue';
import type { Pen } from '../../../lib/media/Pen';

const IllustrationApiCallers = SecurityPolicies.FromModule('/api/illustration#IllustrationApi');

/**
 * The hot-reloadable logic singleton behind {@link IllustrationApi}: the
 * pens today; the record, the label, the commission and the spend line as
 * the images build lands them.
 *
 * @internal every method is gated to the facade.
 */
export class IllustrationLogic extends ApiLogic {
  /** The pen catalogue — rowless, reached by its path. */
  private catalogue(): PenCatalogue {
    return StuffApi.singletonSync('/platform/idea/catalogue/PenCatalogue', () => new PenCatalogue());
  }

  /** See {@link IllustrationApi.needs}: read every pen, once. */
  @CallSecurity(IllustrationApiCallers)
  public standPens(): Promise<void> {
    return this.catalogue().ensureAll();
  }

  /** See {@link IllustrationApi.pens}. */
  @CallSecurity(IllustrationApiCallers)
  public pens(): readonly Pen[] {
    return this.catalogue().pens();
  }

  /**
   * See {@link IllustrationApi.penListing}: one line per pen — its name,
   * its attribution and what it draws, in columns; the longest attribution
   * keeps two spaces before what it draws.
   */
  @CallSecurity(IllustrationApiCallers)
  public penListing(): string[] {
    const rows = this.catalogue()
      .pens()
      .map((p) => [p.getName(), p.attribution(), p.getDraws()] as const);
    const nameWidth = Math.max(0, ...rows.map(([name]) => name.length)) + 3;
    const attrWidth = Math.max(0, ...rows.map(([, attr]) => attr.length));
    return rows.map(
      ([name, attr, draws]) =>
        `  ${name.padEnd(nameWidth)}${attr}${' '.repeat(Math.max(2, attrWidth - attr.length))}${draws}`,
    );
  }
}
