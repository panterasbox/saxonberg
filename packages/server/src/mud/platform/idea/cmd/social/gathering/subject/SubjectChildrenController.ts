/**
 * SubjectChildrenController — `subject children <subject> anyone|holder`
 * (the floor build, D23): who may open child subjects under a subject — its
 * holder's setting. Absent, anyone who can read it may.
 */

import type { CommandContext } from '../../../../../../api/command';
import { SubjectApi } from '../../../../../../api/subject';
import { SubjectControllerBase, type SubjectModel } from './SubjectControllerBase';

export default class SubjectChildrenController extends SubjectControllerBase {
  async execute(model: SubjectModel, context: CommandContext): Promise<void> {
    return this.answer(
      context,
      await SubjectApi.setChildren(context.commandGiver, model.subject ?? '', model.who ?? ''),
    );
  }
}
