/**
 * JobAdsController — `job ads`: what you can apply to from where you
 * stand, numbered (hiring W2, D8, D9).
 *
 * Input and output only: one `EmploymentApi.boardAt` read, laid out in the
 * transcript's shape — the ads first (number, title, who posted it, its
 * jobs), then the openings (a seat, its house, how it is filled, its pay).
 * A reviewed seat's opening is not repeated under the openings: its ad,
 * above, is how it is applied for.
 */

import type { CommandContext, CommandModel } from '../../../../api/command';
import { JobControllerBase } from './JobControllerBase';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';
import { EmploymentApi } from '../../../../api/employment';
import { Opening } from '../../../../lib/employment/Opening';

export default class JobAdsController extends JobControllerBase<CommandModel> {
  async execute(_model: CommandModel, context: CommandContext): Promise<void> {
    const board = await EmploymentApi.boardAt(context.location ?? null);
    const openings = board.openings.filter((o) => !o.isThroughAd());
    const lines: string[] = [];
    if (board.ads.length === 0 && openings.length === 0) {
      lines.push("There's nothing to apply to from here.");
    }
    if (board.ads.length > 0) {
      lines.push('Ads you can apply to from here:');
      for (const listing of board.ads) {
        // A job at the poster is its noun alone (*member*); a job at
        // another employer names it.
        const jobs = listing.jobs
          .map((j) => {
            const noun = j.position.noun ?? j.position.key;
            return j.organizationPath === listing.ad.postedBy ? noun : `${noun} at ${j.organizationLabel}`;
          })
          .join(', ');
        lines.push(`  ${String(listing.n)}  ${listing.ad.title} — by ${listing.posterLabel}: ${jobs}`);
      }
    }
    if (openings.length > 0) {
      lines.push('Openings:');
      for (const opening of openings) {
        const noun = opening.position.noun ?? opening.position.key;
        const pay = opening.position.payPhrase();
        const how = opening.paid ? `${opening.howFilled()}${pay ? ` · ${pay}` : ''}` : Opening.NOT_HIRING;
        lines.push(`  ${noun} — ${opening.houseLabel}: ${how}`);
      }
    }
    MessageApi.scene(context.commandGiver)
      .topic('shell.result')
      .toSelf(Mml.text(`\n${lines.join('\n')}\n`))
      .send();
  }
}
