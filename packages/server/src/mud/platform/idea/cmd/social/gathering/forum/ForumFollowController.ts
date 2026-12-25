/**
 * ForumFollowController — `forum follow <board>` — follow a subject: its
 * board stands on your Home, its chat among your channels (owner, after
 * W7). Over {@link ForumControllerBase}; `forum unfollow` is the reverse.
 */

import type { CommandContext } from '../../../../../../api/command';
import { ForumControllerBase, type ForumModel } from './ForumControllerBase';

export default class ForumFollowController extends ForumControllerBase {
  async execute(model: ForumModel, context: CommandContext): Promise<void> {
    return this.follow(model, context, true);
  }
}
