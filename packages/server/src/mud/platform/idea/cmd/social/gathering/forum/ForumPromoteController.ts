/**
 * ForumPromoteController — `forum promote <board> <thread> <name>` — fork a
 * thread into the child subject `<subject>/<name>` (the floor build, D23)
 * (over {@link ForumControllerBase}). Who may is the parent's `children`
 * setting, asked in the subject logic.
 */

import type { CommandContext } from '../../../../../../api/command';
import { ForumsApi } from '../../../../../../api/forums';
import type { Stuff } from '../../../../../../lib/stuff/Stuff';
import type { SubjectSubscriber } from '../../../../../../lib/forum/SubjectSubscriber';
import type { CommandGiver } from '../../../../../../lib/command/CommandGiver';
import { ForumControllerBase, type ForumModel } from './ForumControllerBase';

export default class ForumPromoteController extends ForumControllerBase {
  async execute(model: ForumModel, context: CommandContext): Promise<void> {
    if (this.refuseUnlessForums(context)) return;
    const actor = context.commandGiver as Stuff & CommandGiver &
      SubjectSubscriber;
    const handle = (model.board ?? '').trim();
    const threadId = (model.thread ?? '').trim();
    const name = (model.name ?? '').trim();
    if (!handle || !threadId || !name) {
      return this.fail(context, 'board, thread and name required', 'arg-required');
    }
    const named = await ForumsApi.resolveBoard(actor, handle);
    if (!named.ok) return this.refuse(context, named);
    const found = await ForumsApi.findEntry(threadId);
    const thread = found.ok ? found.entry : null;
    if (!thread || thread.getSubject() !== named.board.subject.getPath()) {
      return this.fail(context, `No thread '${threadId}'.`, 'no-such-thread');
    }
    try {
      const answer = await actor.promoteThread(thread, name);
      if (!answer.ok) return this.refuse(context, answer);
      return this.sayRows(context, [{ reason: answer.reason, facts: answer.facts }]);
    } catch (err) {
      return this.failFrom(context, err, 'promote-failed');
    }
  }
}
