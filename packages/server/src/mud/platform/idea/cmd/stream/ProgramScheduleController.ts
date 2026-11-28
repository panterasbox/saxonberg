/**
 * ProgramScheduleController — `program schedule <name> <day> <time> <zone>
 * [--returns <date>]`: when the program airs each week, in the host's own
 * time zone; `--clear` removes the slot and any break (stream arrival D10,
 * D11; front-page-sources D19).
 *
 * IO only: the words go to `StreamApi.amendProgram` unread, and the slot
 * is judged there by `WeeklySlot` — a refusal is passed on to its row.
 */

import type { CommandContext } from '../../../../api/command';
import { StreamApi, type ProgramPatch } from '../../../../api/stream';
import { ProgramControllerBase, type ProgramModel } from './ProgramControllerBase';

export default class ProgramScheduleController extends ProgramControllerBase {
  async execute(model: ProgramModel, context: CommandContext): Promise<void> {
    const patch: ProgramPatch = model.clear
      ? { slot: null }
      : {
          slot: { day: model.day ?? '', time: model.time ?? '', zone: model.zone ?? '' },
          returnsOn: model.returns ?? '',
        };
    const answer = await StreamApi.amendProgram(this.nameOf(model), patch);
    if (!answer.ok) return this.refuse(context, answer);
    const program = answer.program;
    const words = program.scheduleInWords();
    if (!words) return this.tell(context, `'${program.getName()}' has no weekly slot.`);
    const next = program.nextShowAt(Date.now());
    return this.tell(
      context,
      `'${program.getName()}' airs ${words}.` +
        (next !== null ? `\nNext show: ${this.instantInWords(next)}.` : ''),
    );
  }
}
