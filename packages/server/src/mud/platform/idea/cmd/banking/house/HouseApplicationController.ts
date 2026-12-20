/**
 * HouseApplicationController — `house application <#>`: one application as
 * the reader may read it (hiring W3, D1) — who applied, through which ad,
 * the jobs of yours they ticked and where each stands, the shared answers
 * and your jobs' supplements. Never another employer's job.
 *
 * Input and output only: one `EmploymentApi.applicationFor`; an application
 * with none of your jobs on it is refused by its row
 * (`hiring-not-yours`). The block is the transcript's; a job no longer
 * waiting adds where it stands in brackets (G8).
 */

import { HouseControllerBase } from './HouseControllerBase';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { EmploymentApi } from '../../../../../api/employment';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';

interface ApplicationModel extends CommandModel {
  /** The application's number. */
  application?: string;
  /** `at <house>` — whose application, when two houses you appoint for share the number (paths D7). */
  organization?: string;
}

export default class HouseApplicationController extends HouseControllerBase<ApplicationModel> {
  async execute(model: ApplicationModel, context: CommandContext): Promise<void> {
    const answer = await EmploymentApi.applicationFor(model.application ?? '', model.organization);
    if (!answer.ok) return this.refuse(context, answer);
    const jobs = answer.jobs
      .map((j) => `${j.noun} at ${j.organizationLabel}${j.state === 'waiting' ? '' : ` (${j.state})`}`)
      .join(', ');
    const lines = [
      `Application ${String(answer.n)} — ${answer.applicantName}, through ${answer.adTitle}, ${answer.ago}`,
      `For: ${jobs}`,
      ...answer.answers.filter((a) => a.answer.trim() !== '').map((a) => `  ${a.ask}  ${a.answer}`),
    ];
    // ⚠ Plain text: an applicant's name and answers are theirs, never markup.
    MessageApi.scene(context.commandGiver).topic('shell.result').toSelf(Mml.text(`\n${lines.join('\n')}\n`)).send();
  }
}
