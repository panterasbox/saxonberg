/**
 * GroupDeleteController — `group delete <group>`: disband it — the pen's
 * to do (over {@link GroupControllerBase}).
 */

import type { CommandContext } from '../../../../../../api/command';
import { GroupApi } from '../../../../../../api/group';
import { GroupControllerBase, type GroupModel } from './GroupControllerBase';

export default class GroupDeleteController extends GroupControllerBase {
  async execute(model: GroupModel, context: CommandContext): Promise<void> {
    const path = await this.groupNamed(context, model.name);
    if (path === null) return;
    const gone = await GroupApi.disband(path);
    if (!gone.ok) return this.refuse(context, gone);
    return this.sayRows(context, [{ reason: 'group-disbanded', facts: { path: gone.facts.shown } }]);
  }
}
