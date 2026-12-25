/**
 * ForumRetractController — `forum retract <entry>` — its author takes a post back; it reads *retracted by its author* (forums D16).
 */

import type { CommandContext } from '../../../../../../api/command';
import { ForumControllerBase, type ForumModel } from './ForumControllerBase';

export default class ForumRetractController extends ForumControllerBase {
  async execute(model: ForumModel, context: CommandContext): Promise<void> {
    if (this.refuseUnlessForums(context)) return;
    const entry = await this.entryNamed(model, context);
    if (!entry) return;
    return this.answered(context, () => this.actor(context).retractEntry(entry));
  }
}
