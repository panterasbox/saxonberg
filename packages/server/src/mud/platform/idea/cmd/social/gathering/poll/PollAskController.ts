/**
 * PollAskController — `poll ask "<question>" <answer> <answer>…` — an
 * ordinary poll (the court build). Who may ask (the host, D10) and how
 * many answers (2–6) are the poll's to decide.
 *
 * Input and output only: one `VoteApi.ask`, worded by its row.
 */

import type { CommandContext, CommandModel } from '../../../../../../api/command';
import { VoteApi } from '../../../../../../api/vote';
import { Refusal } from '../../../../../../lib/errors';
import { CommandController } from '../../../../../../lib/command/CommandController';

interface PollAskModel extends CommandModel {
  question?: string;
  answers?: string;
  in?: string;
}

export default class PollAskController extends CommandController<PollAskModel> {
  async execute(model: PollAskModel, context: CommandContext): Promise<void> {
    // A poll is asked under the show (paths D8): `--in` names nothing to ask under.
    if (model.in !== undefined) return this.refuse(context, new Refusal('poll-asked-under-show', {}));
    const asked = await VoteApi.ask(model.question ?? '', model.answers ?? '');
    if (asked instanceof Refusal) return this.refuse(context, asked);
    return this.sayRows(context, [
      { reason: 'poll-asked', facts: { poll: asked.poll, question: asked.question, choices: asked.choices } },
    ]);
  }
}
