/**
 * moderation-addresses — the OPERATOR's read of the addresses an account
 * signed up and signed in from, and the network bans that hold them
 * (moderation-go-live D7).
 *
 * ⛔ This script is the only read of `account_addresses` there is. No Api
 * returns a row and no verb shows one: "no seat holder ever sees an
 * address" holds because no in-game surface exists, not because one is
 * gated. It runs on the box, with the database credentials, by the person
 * who holds them.
 *
 * Usage:
 *   tsx scripts/moderation-addresses.ts <character name>
 *
 * The name is matched as `ban` matches it off a signed-out character: the
 * name on its stored record, case-insensitively. Every account answering
 * to the name is printed.
 */

import 'dotenv/config';
import { PersistenceManager } from '../src/backend/PersistenceManager';
import { Collections } from '../src/mud/lib/persistence/Collections';

const AVATAR_PREFIX = '/platform/agent/Avatar/';

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function main(): Promise<void> {
  const name = process.argv.slice(2).join(' ').trim();
  if (name === '') throw new Error('usage: tsx scripts/moderation-addresses.ts <character name>');
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DATABASE ?? 'saxonberg';
  if (!uri) throw new Error('moderation-addresses: MONGODB_URI is not set');

  const pm = PersistenceManager.get();
  await pm.connect(uri, dbName);
  try {
    const snapshots = await pm.getCollection(Collections.HolderSnapshots).find({
      scope: { $regex: `^${escape(AVATAR_PREFIX)}` },
      'state.NamedMixin.fields.name': { $regex: `^${escape(name)}$`, $options: 'i' },
    }).toArray();
    const playerIds = [...new Set(snapshots.map((s) => String(s.scope).slice(AVATAR_PREFIX.length)))];
    if (playerIds.length === 0) {
      console.log(`No character called '${name}' is on record.`);
      return;
    }
    const users = await pm.getCollection(Collections.Users).find({ playerIds: { $in: playerIds } }).toArray();
    for (const user of users) {
      const userId = String(user._id);
      console.log(`account ${userId} (characters: ${(user.playerIds as string[]).join(', ')})`);
      const rows = await pm
        .getCollection(Collections.AccountAddresses)
        .find({ userId })
        .sort({ at: 1 })
        .toArray();
      if (rows.length === 0) console.log('  no address on record');
      for (const row of rows) {
        const entry = row.kind === 'ban' ? ` (held by entry ${row.entry})` : '';
        console.log(`  ${row.kind}: ${row.address} at ${new Date(Number(row.at)).toISOString()}${entry}`);
      }
    }
  } finally {
    await pm.disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
