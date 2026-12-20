/**
 * GroupRemoveController — `group remove <group> <person>`: take a member
 * off — the pen's to do, or an admin's (over {@link GroupControllerBase}).
 */

import type { CommandContext } from '../../../../../../api/command';
import { GroupApi } from '../../../../../../api/group';
import { GroupControllerBase, type GroupModel } from './GroupControllerBase';

export default class GroupRemoveController extends GroupControllerBase {
  async execute(model: GroupModel, context: CommandContext): Promise<void> {
    const path = await this.groupNamed(context, model.name);
    if (path === null) return;
    const removed = await GroupApi.remove(path, String(model.target ?? ''));
    if (!removed.ok) return this.refuse(context, removed);
    return this.sayRows(context, [{ reason: 'group-removed', facts: removed.facts }]);
  }
}
