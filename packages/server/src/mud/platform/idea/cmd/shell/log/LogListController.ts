/**
 * LogListController — bare `log`: this session's log, oldest first, every line
 * kept, whatever prints as it happens. The person's own (`LogMixin.sessionLog`).
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { MessageApi } from '../../../../../api/message';
import { MixinApi } from '../../../../../api/mixin';
import { Mml } from '../../../../../api/mml';
import { LEVEL_COLUMN } from '../../../../../lib/shell/Log';

export default class LogListController extends CommandController<CommandModel> {
  async execute(_model: CommandModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    if (!MixinApi.isLog(giver)) return context.note({ kind: 'mixin-missing', mixin: 'LogMixin' });
    const lines = giver.sessionLog().map(({ at, level, category, said }) => {
      // Whoever reads it reads their own clock.
      const head = Mml.compose`${Mml.when(at, 'clock')}  ${level.padEnd(LEVEL_COLUMN)}  ${category === null ? '' : `${category}: `}`;
      return `${head.toString()}${said.replace(/\n/g, '\n        ')}`;
    });
    const body =
      lines.length === 0
        ? Mml.compose`Your log is empty. It keeps what the game told you about its own workings since you signed in.`
        : Mml.fromMarkup(['Your log this session', ...lines].join('\n'));
    MessageApi.scene(giver).topic('shell.result').tags([MessageApi.Tags.Privacy.Private]).toSelf(body).send();
  }
}
