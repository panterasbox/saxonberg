/**
 * ForumUnlockController — `forum unlock <thread>` — the board's holder opens a locked thread again (forums D16).
 */

import type { CommandContext } from '../../../../../../api/command';
import { ForumControllerBase, type ForumModel } from './ForumControllerBase';

export default class ForumUnlockController extends ForumControllerBase {
  async execute(model: ForumModel, context: CommandContext): Promise<void> {
    if (this.refuseUnlessForums(context)) return;
    const entry = await this.entryNamed(model, context);
    if (!entry) return;
    return this.answered(context, () => this.actor(context).lockThread(entry, false));
  }
}
