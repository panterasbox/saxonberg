/**
 * AccountAddress — one row of `account_addresses`: the raw network address
 * an account signed up from, signed in from, or was network-banned at
 * (moderation-go-live D7).
 *
 * ⛔ **Read by `ModerationLogic` only, and no Api returns a row.** A seat
 * holder acts on an address (a network ban copies the offender's rows to
 * `kind: 'ban'` rows carrying the entry number) without ever being shown
 * one; the operator's read is a script run on the box with the database
 * credentials. "No seat holder ever sees an address" holds because no
 * in-game surface exists — not because one is gated.
 *
 * Kept off `User` on purpose: a `User` rides every live body as
 * `getUser()`, and the raw address must not sit on any Stuff a script can
 * reach.
 */

import { Document } from '../persistence/Document';
import { Collections } from '../persistence/Collections';
import type { FieldMeta } from '../mixin';

/** Why a row exists: where the account came from, or a ban that copied it. */
export type AccountAddressKind = 'signup' | 'signin' | 'ban';

export default class AccountAddress extends Document {
  static collectionName = Collections.AccountAddresses;
  static fieldMeta: FieldMeta = {
    userId: { persistent: true },
    kind: { persistent: true },
    address: { persistent: true },
    at: { persistent: true },
    entry: { persistent: true },
  };

  userId = '';
  kind: AccountAddressKind = 'signin';
  address = '';
  /** Real ms. */
  at = 0;
  /** For a `ban` row: the moderation entry whose ban it carries. */
  entry: number | null = null;
}
