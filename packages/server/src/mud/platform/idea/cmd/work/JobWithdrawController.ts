/**
 * JobWithdrawController — `job withdraw [<#|title>] [--for <position>]`:
 * take back a waiting application, one job of it, or (bare) everything
 * still waiting (hiring W2, G6).
 *
 * Input and output only: one `EmploymentApi.withdraw`, which reads only the
 * asker's own waiting rows; nothing waiting that matches is refused by its
 * row. The line is modeled on the transcript's notice (*Iffy applied
 * through Moderators' Guild: member.*) — G8.
 */

import type { CommandContext, CommandModel } from '../../../../api/command';
import { JobControllerBase, TOPIC } from './JobControllerBase';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';
import { EmploymentApi } from '../../../../api/employment';

interface WithdrawModel extends CommandModel {
  /** The application's number, or its ad's title. */
  application?: string;
  /** One job of it (`--for`). */
  position?: string;
}

export default class JobWithdrawController extends JobControllerBase<WithdrawModel> {
  async execute(model: WithdrawModel, context: CommandContext): Promise<void> {
    const answer = await EmploymentApi.withdraw({
      application: model.application,
      position: model.position,
    });
    if (!answer.ok) return this.refuse(context, answer);
    const lines = answer.withdrawn.map((w) => {
      const nouns = w.jobs.map((j) => j.noun).join(', ');
      return `Withdrew your application through ${w.adTitle}: ${nouns}.`;
    });
    MessageApi.scene(context.commandGiver)
      .topic(TOPIC)
      .toSelf(Mml.text(lines.join('\n')))
      .send();
  }
}
