/**
 * ForumMoveController — `forum move <thread> <board>` — the holder moves a thread to another board they hold (forums D16).
 */

import type { CommandContext } from '../../../../../../api/command';
import { ForumControllerBase, type ForumModel } from './ForumControllerBase';

export default class ForumMoveController extends ForumControllerBase {
  async execute(model: ForumModel, context: CommandContext): Promise<void> {
    if (this.refuseUnlessForums(context)) return;
    const entry = await this.entryNamed(model, context);
    if (!entry) return;
    const board = (model.board ?? '').trim();
    if (!board) return this.fail(context, 'board required', 'board-required');
    return this.answered(context, () => this.actor(context).moveThread(entry, board));
  }
}
