/**
 * SubjectControllerBase — what the `subject` subcommands share
 * (controller-liquidity W7a, D13: one controller per subcommand over a
 * base per noun). A subject is a place to talk kept at a path (the floor
 * build, D18): `make` makes one, `children` and `close` are its holder's
 * acts, `list` reads the tree. Surfaces light separately via `chat on` /
 * `forum on`. Every decision is `SubjectApi`'s; these controllers word it.
 */

import { CommandController } from '../../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../../api/command';
import type { SubjectAnswer } from '../../../../../../api/subject';
import { MessageApi } from '../../../../../../api/message';
import type { Mml } from '../../../../../../api/mml';

export interface SubjectModel extends CommandModel {
  /** `make`: a bare name, or a path. */
  where?: string;
  /** `children` / `close`: the subject, by its path or its last word. */
  subject?: string;
  /** `children`: anyone · holder. */
  who?: string;
  /** `close`: where the conversation continues. */
  continuesAt?: string;
}

export abstract class SubjectControllerBase extends CommandController<SubjectModel> {
  /** Word a subject act's answer — its reason row, either way. */
  protected async answer(context: CommandContext, answer: SubjectAnswer): Promise<void> {
    if (!answer.ok) return this.refuse(context, answer);
    return this.sayRows(context, [{ reason: answer.reason, facts: answer.facts }]);
  }

  protected static send(context: CommandContext, body: Mml): void {
    MessageApi.scene(context.commandGiver)
      .topic('shell.result')
      .toSelf(body)
      .send();
  }
}
