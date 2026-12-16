/**
 * TokenControllerBase — what the `token` subcommands share: one controller
 * per subcommand, each telling the lines of the requirements' transcript
 * over what `AccessTokenApi` answered.
 *
 *   - bare `token` and `token list` — your tokens (`TokenListController`);
 *   - `token issue <name>` — a new token, its secret shown once
 *     (`TokenIssueController`);
 *   - `token revoke <name>` — it stops working now (`TokenRevokeController`).
 *
 * Every refusal is the logic's `Refusal`, worded by its row under
 * `reasons/token/`; nothing here decides.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';

const TOPIC = 'shell.result';

export interface TokenModel extends CommandModel {
  name?: string;
  scope?: string;
  extent?: string;
  expires?: string;
}

export abstract class TokenControllerBase extends CommandController<TokenModel> {
  /** Lines as one reply to the giver, with `tags` on the frame. */
  protected sendLines(context: CommandContext, lines: readonly string[], tags: readonly string[] = []): void {
    const body = lines.slice(1).reduce((all, line) => Mml.compose`${all}\n${Mml.text(line)}`, Mml.text(lines[0] ?? ''));
    MessageApi.scene(context.commandGiver).topic(TOPIC).tags([...tags]).toSelf(body).send();
  }
}
