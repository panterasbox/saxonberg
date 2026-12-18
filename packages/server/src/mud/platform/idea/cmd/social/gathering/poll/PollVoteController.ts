/**
 * PollVoteController — `poll vote <#> <answer#>` (the court build). One vote
 * per account, replaced by voting again until the poll closes — the
 * poll's to keep (D8).
 *
 * Input and output only: one `VoteApi.vote`, worded by its row.
 */

import type { CommandContext, CommandModel } from '../../../../../../api/command';
import { VoteApi } from '../../../../../../api/vote';
import { Refusal } from '../../../../../../lib/errors';
import { CommandController } from '../../../../../../lib/command/CommandController';

interface PollVoteModel extends CommandModel {
  poll?: string;
  answer?: string;
  in?: string;
}

export default class PollVoteController extends CommandController<PollVoteModel> {
  async execute(model: PollVoteModel, context: CommandContext): Promise<void> {
    const voted = await VoteApi.vote(model.poll ?? '', model.answer ?? '', model.in);
    if (voted instanceof Refusal) return this.refuse(context, voted);
    return this.sayRows(context, [{ reason: 'poll-voted', facts: { poll: voted.poll, owner: voted.owner, answer: voted.answer } }]);
  }
}
