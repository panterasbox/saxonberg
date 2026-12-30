/**
 * LogListController — bare `log`: this session's log, oldest first, every line
 * whether it printed or not (`RecordApi.sessionLog`: the giver's own). A guest has none, and is told so.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { CardApi } from '../../../../../api/card';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';
import { RecordApi } from '../../../../../api/record';

export default class LogListController extends CommandController<CommandModel> {
  async execute(_model: CommandModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const read = await RecordApi.sessionLog();
    if (!read.ok) return this.refuse(context, read);
    const { lines } = read;
    const printed = lines.map(({ at, level, category, text }) => {
      // Whoever reads it reads their own clock; no level's word is longer than `fatal`.
      const head = Mml.compose`${Mml.when(at, 'clock')}  ${level.padEnd('fatal'.length)}  ${category === undefined ? '' : `${category}: `}`;
      return `${head.toString()}${text.replace(/\n/g, '\n        ')}`;
    });
    const body =
      printed.length === 0
        ? Mml.compose`Your log is empty. It keeps what the game told you about its own workings since you signed in.`
        : Mml.fromMarkup(['Your log this session', ...printed].join('\n'));
    MessageApi.scene(giver).topic('shell.result').tags([MessageApi.Tags.Privacy.Private]).toSelf(body).send();
    CardApi.open(context, 'log', { title: 'Log', prose: body, payload: { kind: 'log', lines } });
  }
}
