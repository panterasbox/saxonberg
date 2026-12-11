/**
 * ForumOnController — `forum on <subject> [--ordered]` — light a board on a
 * subject; the pen at its path, asked in the subject logic (the floor build,
 * D21) (over {@link ForumControllerBase}).
 */

import type { CommandContext } from '../../../../../../api/command';
import { Mml } from '../../../../../../api/mml';
import { ForumsApi } from '../../../../../../api/forums';
import { ForumControllerBase, type ForumModel } from './ForumControllerBase';

export default class ForumOnController extends ForumControllerBase {
  async execute(model: ForumModel, context: CommandContext): Promise<void> {
    if (this.refuseUnlessForums(context)) return;
    const ordered = model.ordered === true;
    const answer = await ForumsApi.lightBoard(
      context.commandGiver,
      (model.name ?? '').trim(),
      ordered ? 'ordered' : 'open',
    );
    if (!answer.ok) return this.refuse(context, answer);
    const kind = ordered ? 'an ordered forum' : 'a forum';
    this.send(context, Mml.compose`\nAttached ${kind} to '${answer.path}'.\n`);
  }
}
