/**
 * GroupListController — `group list` (and bare `group`): the groups you belong to (over {@link GroupControllerBase}). A subject mints no group (the floor build, D22), so every group listed is one somebody made.
 */

import type { CommandContext } from '../../../../../../api/command';
import { Mml } from '../../../../../../api/mml';
import { Group } from '../../../../../../lib/social/Group';
import { GroupControllerBase, type GroupModel } from './GroupControllerBase';

export default class GroupListController extends GroupControllerBase {
  async execute(_model: GroupModel, context: CommandContext): Promise<void> {
    const avatar = this.avatarOf(context);
    if (!avatar) return;
    const groups = await Group.find({ memberIds: avatar.getIdentityPath() ?? '' });
    if (groups.length === 0) {
      this.send(context, Mml.fromMarkup(`\nYou belong to no groups.\n`));
      return;
    }
    const lines = ['You belong to:'];
    for (const g of groups) {
      const role = g.roleOf(avatar.getIdentityPath() ?? '') ?? 'member';
      lines.push(`  ${g.name}  [${role}]`);
    }
    this.send(context, Mml.fromMarkup(`\n${lines.join('\n')}\n`));
  }
}
