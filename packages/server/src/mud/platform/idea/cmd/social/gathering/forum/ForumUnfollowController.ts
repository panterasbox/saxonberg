/**
 * ForumUnfollowController — `forum unfollow <board>` — stop following a
 * subject: its board leaves your Home, its chat your channels (owner,
 * after W7). Over {@link ForumControllerBase}.
 */

import type { CommandContext } from '../../../../../../api/command';
import { ForumControllerBase, type ForumModel } from './ForumControllerBase';

export default class ForumUnfollowController extends ForumControllerBase {
  async execute(model: ForumModel, context: CommandContext): Promise<void> {
    return this.follow(model, context, false);
  }
}
