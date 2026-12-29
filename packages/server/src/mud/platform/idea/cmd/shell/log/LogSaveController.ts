/**
 * LogSaveController — `log save <name>`: a copy of this session's log, kept in
 * the giver's home. What may be saved, and where, is `LogMixin.saveLog`'s.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { MessageApi } from '../../../../../api/message';
import { MixinApi } from '../../../../../api/mixin';
import { Mml } from '../../../../../api/mml';

interface LogSaveModel extends CommandModel {
  name: string;
}

export default class LogSaveController extends CommandController<LogSaveModel> {
  async execute(model: LogSaveModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    if (!MixinApi.isLog(giver)) return context.note({ kind: 'mixin-missing', mixin: 'LogMixin' });
    const saved = await giver.saveLog(model.name);
    if (!saved.ok) return this.refuse(context, saved);
    MessageApi.scene(giver).topic('shell.result').toSelf(Mml.compose`Saved your log to ${saved.path}.`).send();
  }
}
