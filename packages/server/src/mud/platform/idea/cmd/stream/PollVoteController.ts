/**
 * PollVoteController — `poll vote <#> <answer#>` (the court build). One vote
 * per account, replaced by voting again until the poll closes — the
 * poll's to keep (D8).
 *
 * Input and output only: one `PollApi.vote`, worded by its row.
 */

import type { CommandContext, CommandModel } from '../../../../api/command';
import { PollApi } from '../../../../api/poll';
import { Refusal } from '../../../../lib/errors';
import { CommandController } from '../../../../lib/command/CommandController';

interface PollVoteModel extends CommandModel {
  poll?: string;
  answer?: string;
}

export default class PollVoteController extends CommandController<PollVoteModel> {
  async execute(model: PollVoteModel, context: CommandContext): Promise<void> {
    const voted = await PollApi.vote(model.poll ?? '', model.answer ?? '');
    if (voted instanceof Refusal) return this.refuse(context, voted);
    return this.sayRows(context, [{ reason: 'poll-voted', facts: { poll: voted.poll } }]);
  }
}
