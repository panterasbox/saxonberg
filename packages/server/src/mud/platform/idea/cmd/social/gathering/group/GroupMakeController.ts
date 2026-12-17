/**
 * GroupMakeController — `group make <name>` → `~/groups/<name>`; `group
 * make <path>` where you hold the pen (over {@link GroupControllerBase}).
 */

import type { CommandContext } from '../../../../../../api/command';
import { GroupApi } from '../../../../../../api/group';
import { GroupControllerBase, type GroupModel } from './GroupControllerBase';

export default class GroupMakeController extends GroupControllerBase {
  async execute(model: GroupModel, context: CommandContext): Promise<void> {
    const made = await GroupApi.make(model.name ?? '');
    if (!made.ok) return this.refuse(context, made);
    return this.sayRows(context, [{ reason: 'group-made', facts: { path: made.facts.shown } }]);
  }
}
