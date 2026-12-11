/**
 * SubjectCloseController — `subject close <subject> [<where it continues>]`
 * (the floor build, D23): the holder closes a subject — read-only, showing
 * the pointer (the merge, for now).
 */

import type { CommandContext } from '../../../../../../api/command';
import { SubjectApi } from '../../../../../../api/subject';
import { SubjectControllerBase, type SubjectModel } from './SubjectControllerBase';

export default class SubjectCloseController extends SubjectControllerBase {
  async execute(model: SubjectModel, context: CommandContext): Promise<void> {
    return this.answer(
      context,
      await SubjectApi.close(context.commandGiver, model.subject ?? '', model.continuesAt ?? null),
    );
  }
}
