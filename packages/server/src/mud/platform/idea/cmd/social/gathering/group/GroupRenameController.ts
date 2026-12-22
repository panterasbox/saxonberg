/**
 * GroupRenameController — `group rename <group> <new name>`: the group
 * moves to a sibling path — the pen's to do at both (over
 * {@link GroupControllerBase}). Nothing that named the old path follows.
 */

import type { CommandContext } from '../../../../../../api/command';
import { GroupApi } from '../../../../../../api/group';
import { GroupControllerBase, type GroupModel } from './GroupControllerBase';

export default class GroupRenameController extends GroupControllerBase {
  async execute(model: GroupModel, context: CommandContext): Promise<void> {
    const path = await this.groupNamed(context, model.old_name);
    if (path === null) return;
    const moved = await GroupApi.rename(path, model.new_name ?? '');
    if (!moved.ok) return this.refuse(context, moved);
    return this.sayRows(context, [{ reason: 'group-renamed', facts: moved.facts }]);
  }
}
