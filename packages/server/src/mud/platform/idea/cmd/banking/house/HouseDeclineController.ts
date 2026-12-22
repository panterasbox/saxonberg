/**
 * HouseDeclineController — `house decline <#> [--for <position>] [--note
 * <text>]`: decline an application's waiting jobs at your employers, or one
 * of them (hiring W3, D5). The applicant is told at once if signed in, else
 * at their next sign-in; the note is shown only when written.
 *
 * Input and output only: one `EmploymentApi.decline`, which admits only the
 * jobs you appoint for; anything it will not do is refused by its row. The
 * success line is the transcript's.
 */

import { HouseControllerBase } from './HouseControllerBase';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { EmploymentApi } from '../../../../../api/employment';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';
import { GrammarApi } from '../../../../../api/grammar';

interface DeclineModel extends CommandModel {
  /** The application's number. */
  application?: string;
  /** `at <house>` — whose application, when two houses you appoint for share the number (paths D7). */
  organization?: string;
  /** One job of it (`--for`). */
  position?: string;
  /** The note the applicant reads (`--note`). */
  note?: string;
}

export default class HouseDeclineController extends HouseControllerBase<DeclineModel> {
  async execute(model: DeclineModel, context: CommandContext): Promise<void> {
    const answer = await EmploymentApi.decline(model.application ?? '', {
      position: model.position,
      note: model.note,
      at: model.organization,
    });
    if (!answer.ok) return this.refuse(context, answer);
    const byOrg = new Map<string, string[]>();
    for (const j of answer.jobs) byOrg.set(j.organizationLabel, [...(byOrg.get(j.organizationLabel) ?? []), j.noun]);
    const jobs = GrammarApi.joinList([...byOrg].map(([label, nouns]) => `${GrammarApi.joinList(nouns)} at ${label}`));
    // ⚠ Plain text: an applicant's name and answers are theirs, never markup.
    MessageApi.scene(context.commandGiver).topic('shell.result').toSelf(Mml.text(`\nDeclined ${answer.applicantName} for ${jobs}.\n`)).send();
  }
}
