/**
 * GroupControllerBase — what every `group` subcommand shares
 * (controllers-are-io W7, D9: one controller per subcommand over a base per
 * noun): the player surface over the groups kept at paths (paths D5) —
 * make / delete / rename / add / remove / role / show / list (bare `group`
 * lists).
 *
 * Input and output only: each subcommand names its group through
 * `GroupApi.named` (a path, or the shortest trailing part that names one of
 * yours), calls one `GroupApi` act — which asks the pen at the act — and
 * words the answer by its row, or refuses by it.
 */

import { CommandController } from '../../../../../../lib/command/CommandController';
import type {
  CommandContext,
  CommandModel,
} from '../../../../../../api/command';
import type { MqlOneResult } from '../../../../../../api/mql';
import { GroupApi } from '../../../../../../api/group';

export interface GroupModel extends CommandModel {
  /** The group as typed: a path, `~/…`, or a trailing part of one. */
  name?: string;
  /**
   * Two shapes by subcommand:
   *   - `add`: `MqlOneResult` (the person, resolved by the view's scope)
   *   - `remove` / `role`: `string` (a member typed by name)
   */
  target?: MqlOneResult | string;
  old_name?: string;
  new_name?: string;
  role_name?: string;
}

export abstract class GroupControllerBase extends CommandController<GroupModel> {
  /**
   * The path of the group the person typed — or null after refusing by
   * its row (none of theirs is called that, or several are).
   */
  protected async groupNamed(context: CommandContext, typed: string | undefined): Promise<string | null> {
    const answer = await GroupApi.named(typed ?? '');
    if (!answer.ok) {
      this.refuse(context, answer);
      return null;
    }
    return answer.facts.path;
  }
}
