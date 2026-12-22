/**
 * PollEndController — `poll end <#>` (the court build): whoever asked an
 * ordinary poll ends it, and its totals are recorded. A jury's poll is the
 * court's — the poll says so.
 *
 * Input and output only: one `VoteApi.end`, worded by its row.
 */

import type { CommandContext, CommandModel } from '../../../../../../api/command';
import { VoteApi } from '../../../../../../api/vote';
import { Refusal } from '../../../../../../lib/errors';
import { CommandController } from '../../../../../../lib/command/CommandController';

interface PollEndModel extends CommandModel {
  poll?: string;
  in?: string;
}

export default class PollEndController extends CommandController<PollEndModel> {
  async execute(model: PollEndModel, context: CommandContext): Promise<void> {
    const ended = await VoteApi.end(model.poll ?? '', model.in);
    if (ended instanceof Refusal) return this.refuse(context, ended);
    return this.sayRows(context, [{ reason: 'poll-ended', facts: { poll: ended.poll, tally: ended.words } }]);
  }
}
