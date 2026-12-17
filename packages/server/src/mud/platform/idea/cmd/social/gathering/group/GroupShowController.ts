/**
 * GroupShowController — `group show <group>`: its roster, to the path's
 * readers and the group's own people (over {@link GroupControllerBase}).
 */

import type { CommandContext } from '../../../../../../api/command';
import { GroupApi } from '../../../../../../api/group';
import { GrammarApi } from '../../../../../../api/grammar';
import type { ReasonLine } from '../../../../../../lib/command/CommandController';
import { GroupControllerBase, type GroupModel } from './GroupControllerBase';

export default class GroupShowController extends GroupControllerBase {
  async execute(model: GroupModel, context: CommandContext): Promise<void> {
    const path = await this.groupNamed(context, model.name);
    if (path === null) return;
    const roster = await GroupApi.roster(path);
    if (!roster.ok) return this.refuse(context, roster);
    const { shown, name, members, admins } = roster.facts;
    const lines: ReasonLine[] = [
      { reason: 'group-shown', facts: { path: shown, name, count: members.length, members: GrammarApi.joinList(members) } },
    ];
    if (admins.length > 0) lines.push({ reason: 'group-shown-admins', facts: { admins: GrammarApi.joinList(admins) } });
    return this.sayRows(context, lines);
  }
}
