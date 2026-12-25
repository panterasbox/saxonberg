/**
 * ForumRemoveController — `forum remove <entry> <reason>` — the board's holder or a moderator removes a post; it reads *removed by a moderator — <reason>* (ruling G4).
 */

import type { CommandContext } from '../../../../../../api/command';
import { ForumControllerBase, type ForumModel } from './ForumControllerBase';

export default class ForumRemoveController extends ForumControllerBase {
  async execute(model: ForumModel, context: CommandContext): Promise<void> {
    if (this.refuseUnlessForums(context)) return;
    const entry = await this.entryNamed(model, context);
    if (!entry) return;
    const reason = (model.reason ?? '').trim();
    if (!reason) return this.fail(context, 'reason required', 'reason-required');
    return this.answered(context, () => this.actor(context).removeEntry(entry, reason));
  }
}
