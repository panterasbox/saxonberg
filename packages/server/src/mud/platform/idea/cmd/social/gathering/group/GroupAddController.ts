/**
 * GroupAddController — `group add <group> <person>`: put a person on a
 * group — the pen's to do, or an admin's (over {@link GroupControllerBase}).
 */

import type { CommandContext } from '../../../../../../api/command';
import type { MqlOneResult } from '../../../../../../api/mql';
import { GroupApi } from '../../../../../../api/group';
import { Refusal } from '../../../../../../lib/errors';
import { GroupControllerBase, type GroupModel } from './GroupControllerBase';

export default class GroupAddController extends GroupControllerBase {
  async execute(model: GroupModel, context: CommandContext): Promise<void> {
    const path = await this.groupNamed(context, model.name);
    if (path === null) return;
    const person = (model.target as MqlOneResult | undefined)?.stuff;
    if (!person) return this.refuse(context, new Refusal('group-no-person', {}));
    const added = await GroupApi.add(path, person);
    if (!added.ok) return this.refuse(context, added);
    return this.sayRows(context, [{ reason: 'group-added', facts: added.facts }]);
  }
}
