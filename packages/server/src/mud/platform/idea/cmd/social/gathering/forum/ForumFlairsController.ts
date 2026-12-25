/**
 * ForumFlairsController — `forum flairs <board> [add <f> | remove <f>]` — a board's flairs, listed; its holder adds or removes one (forums D16).
 */

import type { CommandContext } from '../../../../../../api/command';
import { ForumControllerBase, type ForumModel } from './ForumControllerBase';

export default class ForumFlairsController extends ForumControllerBase {
  async execute(model: ForumModel, context: CommandContext): Promise<void> {
    if (this.refuseUnlessForums(context)) return;
    const board = (model.board ?? '').trim();
    if (!board) return this.fail(context, 'board required', 'board-required');
    const op = model.op;
    if (op === undefined) return this.answered(context, () => this.actor(context).boardFlairs(board, null));
    const flair = (model.flair ?? '').trim();
    if (!flair) return this.fail(context, 'flair required', 'flair-required');
    const change = { op: op === 'remove' ? ('remove' as const) : ('add' as const), flair };
    return this.answered(context, () => this.actor(context).boardFlairs(board, change));
  }
}
