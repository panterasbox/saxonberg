/**
 * GroupRoleController — `group role <group> <person> admin|member`: trust a
 * member to add and remove, or take that back — the pen's alone. `owner` is
 * retired: the owner is whoever holds the path (over {@link GroupControllerBase}).
 */

import type { CommandContext } from '../../../../../../api/command';
import { GroupApi } from '../../../../../../api/group';
import { GroupControllerBase, type GroupModel } from './GroupControllerBase';

export default class GroupRoleController extends GroupControllerBase {
  async execute(model: GroupModel, context: CommandContext): Promise<void> {
    const path = await this.groupNamed(context, model.name);
    if (path === null) return;
    const set = await GroupApi.setRole(path, String(model.target ?? ''), (model.role_name ?? '').trim());
    if (!set.ok) return this.refuse(context, set);
    return this.sayRows(context, [{ reason: 'group-role-set', facts: set.facts }]);
  }
}
