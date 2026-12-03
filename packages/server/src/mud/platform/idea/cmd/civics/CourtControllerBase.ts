/**
 * CourtControllerBase — what the `court` subcommands share (the court
 * build): wording an answer by its reason rows, one row per line, and
 * sending the lines to the reader as one result.
 *
 * Input and output only: the projection — who is named, which lines are
 * private, what a case's state reads — is `CourtApi`'s; a row's words are
 * the row's.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import { CommandApi, type CommandContext, type CommandModel } from '../../../../api/command';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';

/** One line to word: its row and the facts. */
export interface CourtLine {
  reason: string;
  facts: Record<string, unknown>;
}

export abstract class CourtControllerBase<M extends CommandModel> extends CommandController<M> {
  /** Word each line by its row and send them to the reader, in order, as one result. */
  protected async sayLines(context: CommandContext, lines: readonly CourtLine[]): Promise<void> {
    const worded: Mml[] = [];
    for (const { reason, facts } of lines) {
      const w = await CommandApi.wordReason(reason, facts);
      if (w === null) throw new Error(`court: the row '${reason}' did not word`);
      worded.push(w.line);
    }
    const body = worded.reduce<Mml>((all, line) => Mml.compose`${all}\n${line}`, Mml.text(''));
    MessageApi.scene(context.commandGiver).topic('shell.result').toSelf(Mml.compose`${body}\n`).send();
  }
}
