/**
 * JobApplicationController — `job application`: your applications, each
 * job you ticked and where it stands (hiring W2) — *waiting*,
 * *appointed*, *declined* (with the employer's note, if written) or
 * *withdrawn*.
 *
 * Input and output only: one `EmploymentApi.applicationsMine` read — which
 * reads only the asker's own rows — laid out on the shape of `job ads`'
 * lines (G8: the transcript gives this listing no words of its own).
 */

import type { CommandContext, CommandModel } from '../../../../api/command';
import { JobControllerBase } from './JobControllerBase';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';
import { EmploymentApi } from '../../../../api/employment';

export default class JobApplicationController extends JobControllerBase<CommandModel> {
  async execute(_model: CommandModel, context: CommandContext): Promise<void> {
    const mine = await EmploymentApi.applicationsMine();
    const lines: string[] = [];
    if (mine.length === 0) {
      lines.push('You have no applications.');
    } else {
      lines.push('Your applications:');
      for (const application of mine) {
        const jobs = application.jobs
          .map((j) => `${j.noun} at ${j.organizationLabel}: ${j.state}`)
          .join('; ');
        lines.push(`  ${String(application.n)}  ${application.adTitle} — ${jobs}`);
      }
    }
    MessageApi.scene(context.commandGiver)
      .topic('shell.result')
      .toSelf(Mml.text(`\n${lines.join('\n')}\n`))
      .send();
  }
}
