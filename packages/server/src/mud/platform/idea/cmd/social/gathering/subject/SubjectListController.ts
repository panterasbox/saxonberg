/**
 * SubjectListController — `subject list` — the subjects you may read, by
 * path and readers (the floor build, D19), each with its lit surfaces (over
 * {@link SubjectControllerBase}).
 */

import type { CommandContext } from '../../../../../../api/command';
import { Mml } from '../../../../../../api/mml';
import { SubjectApi } from '../../../../../../api/subject';
import { SubjectControllerBase, type SubjectModel } from './SubjectControllerBase';

export default class SubjectListController extends SubjectControllerBase {
  async execute(_model: SubjectModel, context: CommandContext): Promise<void> {
    const subjects = await SubjectApi.readableBy(context.commandGiver);
    if (subjects.length === 0) {
      SubjectControllerBase.send(context, Mml.fromMarkup(`\nNo subjects.\n`));
      return;
    }
    const lines = ['Subjects:'];
    for (const s of subjects) {
      const surfaces = s.getSurfaces().join(', ');
      const readers = await SubjectApi.readersWord(s.getPath());
      lines.push(`  ${s.getPath()}  [${readers}]${surfaces ? `  — ${surfaces}` : ''}`);
    }
    SubjectControllerBase.send(context, Mml.fromMarkup(`\n${lines.join('\n')}\n`));
  }
}
