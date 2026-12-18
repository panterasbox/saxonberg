/**
 * StandingTermsController — `standing terms [make|fund|play]`: a chamber's terms. Fund's are the posted capital terms, the same page as panterasbox.com/terms — posted (with its version and when it took effect), the draft (not in effect), or withdrawn; Make's and Play's are the law's own provisions, each citing itself. Lays out {@link StandingApi.terms}.
 */

import type { CommandContext } from '../../../../../../api/command';
import { StandingApi } from '../../../../../../api/standing';
import { Refusal } from '../../../../../../lib/errors';
import { StandingActControllerBase, type StandingActModel } from './StandingActControllerBase';

export default class StandingTermsController extends StandingActControllerBase {
  async execute(model: StandingActModel, context: CommandContext): Promise<void> {
    const page = await StandingApi.terms(model.which ?? 'fund');
    if (!page.ok) return this.refuse(context, new Refusal(page.reason, page.facts));
    if (page.state === 'law') return this.sendLines(context, page.pages);
    this.sendLines(context, [page.heading, '', ...page.pages.flatMap((p) => p.split('\n'))]);
  }
}
