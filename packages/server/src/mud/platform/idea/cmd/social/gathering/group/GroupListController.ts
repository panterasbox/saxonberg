/**
 * GroupListController — `group list` (and bare `group`): your groups by
 * path, each with your role (over {@link GroupControllerBase}).
 */

import type { CommandContext } from '../../../../../../api/command';
import { GroupApi } from '../../../../../../api/group';
import type { ReasonLine } from '../../../../../../lib/command/CommandController';
import { GroupControllerBase, type GroupModel } from './GroupControllerBase';

export default class GroupListController extends GroupControllerBase {
  async execute(_model: GroupModel, context: CommandContext): Promise<void> {
    const groups = await GroupApi.mine();
    const lines: ReasonLine[] = groups.map((g) => ({ reason: 'group-listed', facts: { path: g.shown, role: g.role } }));
    return this.sayRows(context, [{ reason: groups.length === 0 ? 'group-list-none' : 'group-list-head', facts: {} }, ...lines]);
  }
}
