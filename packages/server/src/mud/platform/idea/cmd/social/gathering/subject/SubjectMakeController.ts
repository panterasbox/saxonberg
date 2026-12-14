/**
 * SubjectMakeController — `subject make <name | path>` (the floor build,
 * D18): a bare name in your home, a path anywhere you hold the pen. Who
 * reads it is the path's readers (`title readers`); the reply says which.
 */

import type { CommandContext } from '../../../../../../api/command';
import { SubjectApi } from '../../../../../../api/subject';
import { SubjectControllerBase, type SubjectModel } from './SubjectControllerBase';

export default class SubjectMakeController extends SubjectControllerBase {
  async execute(model: SubjectModel, context: CommandContext): Promise<void> {
    return this.answer(context, await SubjectApi.make(context.commandGiver, model.where ?? ''));
  }
}
