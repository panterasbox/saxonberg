/**
 * ContactsIgnoreController — `contacts ignore <who>` / `--msg <#>` / `--lift` — your own
 * attention (moderation-go-live W7, D9; over
 * {@link PersonalListControllerBase}). The `ignored` list; nothing they
 * say reaches you, and they are never told.
 */

import { IGNORED_LIST } from '../../../../../../lib/social/Contacts';
import { PersonalListControllerBase } from '../../PersonalListControllerBase';

export default class ContactsIgnoreController extends PersonalListControllerBase {
  protected readonly list = IGNORED_LIST;
  protected readonly verb = 'ignore';
}
