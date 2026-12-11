/**
 * StandingTermsController — `standing terms [fund]`: a chamber's terms, the same page as panterasbox.com/terms — posted (with its version and when it took effect), the draft (not in effect), or withdrawn. Lays out {@link StandingApi.terms}.
 */

import type { CommandContext } from '../../../../../../api/command';
import { StandingApi } from '../../../../../../api/standing';
import { Refusal } from '../../../../../../lib/errors';
import { StandingActControllerBase, type StandingActModel } from './StandingActControllerBase';

export default class StandingTermsController extends StandingActControllerBase {
  async execute(model: StandingActModel, context: CommandContext): Promise<void> {
    const page = await StandingApi.terms(model.chamber ?? 'fund');
    if (!page.ok) return this.refuse(context, new Refusal(page.reason, page.facts));
    this.sendLines(context, [page.heading, '', ...page.pages.flatMap((p) => p.split('\n'))]);
  }
}
