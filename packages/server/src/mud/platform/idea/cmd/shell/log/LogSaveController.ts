/**
 * LogSaveController — `log save <name>`: a copy of this session's log, kept in
 * the giver's home. What may be saved, and where, is `RecordApi.saveSessionLog`'s.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';
import { RecordApi } from '../../../../../api/record';

interface LogSaveModel extends CommandModel {
  name: string;
}

export default class LogSaveController extends CommandController<LogSaveModel> {
  async execute(model: LogSaveModel, context: CommandContext): Promise<void> {
    const saved = await RecordApi.saveSessionLog(model.name);
    if (!saved.ok) return this.refuse(context, saved);
    MessageApi.scene(context.commandGiver).topic('shell.result').toSelf(Mml.compose`Saved your log to ${saved.path}.`).send();
  }
}
