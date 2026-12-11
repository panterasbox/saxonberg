/**
 * CapitalTermsController — bare `capital` and `capital terms`: the beta
 * capital terms, the same page as panterasbox.com/terms — posted (with its
 * version and when it took effect), the draft (not in effect), or withdrawn.
 * Lays out {@link StandingApi.terms}.
 */

import type { CommandContext } from '../../../../../api/command';
import { StandingApi } from '../../../../../api/standing';
import { CapitalControllerBase, type CapitalModel } from './CapitalControllerBase';

export default class CapitalTermsController extends CapitalControllerBase {
  async execute(_model: CapitalModel, context: CommandContext): Promise<void> {
    const page = await StandingApi.terms();
    this.sendLines(context, [page.heading, '', ...page.pages.flatMap((p) => p.split('\n'))]);
  }
}
