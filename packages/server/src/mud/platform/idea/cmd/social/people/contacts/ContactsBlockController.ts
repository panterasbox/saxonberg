/**
 * ContactsBlockController — `contacts block <who>` / `--msg <#>` / `--lift` — your own
 * privacy (moderation-go-live W7, D9; over
 * {@link PersonalListControllerBase}). The `blocked` list; their DMs,
 * remote emotes and group DMs do not reach you, and to them you read as
 * not in the world.
 */

import { BLOCKED_LIST } from '../../../../../../lib/social/Contacts';
import { PersonalListControllerBase } from '../../PersonalListControllerBase';

export default class ContactsBlockController extends PersonalListControllerBase {
  protected readonly list = BLOCKED_LIST;
  protected readonly verb = 'block';
}
