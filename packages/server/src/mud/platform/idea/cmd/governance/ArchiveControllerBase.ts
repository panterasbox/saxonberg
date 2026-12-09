/**
 * ArchiveControllerBase — what the `archive` subcommands share: one
 * controller per subcommand, each laying out a read model the archive's
 * logic has already worded.
 *
 *   - bare `archive` — the archive at a glance (`ArchiveDashboardController`);
 *   - `archive log` — what it has done, newest first (`ArchiveLogController`).
 *
 * The verb is innate and the same for everyone: the archive's acts are
 * public. Every act that opens a copy happens on the box, with both key
 * shares, never here.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';

const TOPIC = 'shell.result';

export type ArchiveModel = CommandModel;

export abstract class ArchiveControllerBase extends CommandController<ArchiveModel> {
  /** Lines as one reply to the giver. */
  protected sendLines(context: CommandContext, lines: readonly string[]): void {
    const body = lines.slice(1).reduce((all, line) => Mml.compose`${all}\n${Mml.text(line)}`, Mml.text(lines[0] ?? ''));
    MessageApi.scene(context.commandGiver).topic(TOPIC).toSelf(body).send();
  }
}
