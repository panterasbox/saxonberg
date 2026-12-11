/**
 * CapitalControllerBase — what the `capital` subcommands share: one
 * controller per subcommand, each calling one `StandingApi` static and laying
 * out the lines it answers, or passing its refusal to the reason row.
 *
 *   - bare `capital` / `capital terms` — the terms (`CapitalTermsController`);
 *   - `capital post` / `capital withdraw` — the Receiver-General's switch;
 *   - `capital lines <who>` / `capital reverse …` — the Receiver-General's
 *     reading and filing (W4).
 *
 * Who may is the capital logic's decision (it asks the seat); these only
 * print. See docs/subsystems/capital.md.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import type { StandingAnswer } from '../../../../../api/standing';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';
import { Refusal } from '../../../../../lib/errors';

const TOPIC = 'shell.result';

export type CapitalModel = CommandModel & { line?: string; reference?: string; reason?: string; who?: string };

export abstract class CapitalControllerBase extends CommandController<CapitalModel> {
  /** Lines as one reply to the giver. */
  protected sendLines(context: CommandContext, lines: readonly string[]): void {
    const body = lines.slice(1).reduce((all, line) => Mml.compose`${all}\n${Mml.text(line)}`, Mml.text(lines[0] ?? ''));
    MessageApi.scene(context.commandGiver).topic(TOPIC).toSelf(body).send();
  }

  /** An act's answer: its lines, or its refusal worded by its row. */
  protected answer(context: CommandContext, answer: StandingAnswer): void {
    if (!answer.ok) return this.refuse(context, new Refusal(answer.reason, answer.facts));
    this.sendLines(context, answer.lines);
  }
}
