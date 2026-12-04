/**
 * archive — the Record's box tool (durable-record W3): `restore` and `drill`.
 *
 * The nightly copy is made by the running server (ArchiveWarden). The two
 * acts here run on the box, by whoever holds the copy's PRIVATE key — the
 * Archivist; while the seat is the founder's, the founder — and each writes
 * its act to the Record (`archive_events`) under the Archivist's seat, which
 * `archive` and `archive log` then show.
 *
 *   pnpm -C packages/server archive restore "<cause>" [--from <file>]
 *   pnpm -C packages/server archive drill "<reason>" [--from <file>]
 *
 * Reads `MONGODB_URI` / `MONGODB_DATABASE` (the `.env`), the private key from
 * the file `ARCHIVE_IDENTITY_FILE` names (an `age-keygen` file), and the copy
 * from `--from`, else the newest `<ARCHIVE_DIR>/copies/record-*.age`.
 *
 * ⭐⭐ **A restore repairs a loss; it never undoes a legitimate act** (D12).
 * Per collection, a row is inserted only when neither its `_id` nor any of
 * its collection's unique keys is already present. It never updates and
 * never deletes, so it cannot overwrite a newer record. It refuses while
 * something answers on the server's port (a world standing would not see
 * the rows it put back), requires a cause, and writes its entry last.
 *
 * ⭐ **The drill** (D13) restores the copy into the scratch database
 * `saxonberg_drill` (dropped first if left over, and always dropped after),
 * reads it back, and compares what it read with the digest sealed inside the
 * copy. It counts the cluster's collections first and refuses above 480 —
 * the free tier holds 500, and the drill creates one per durable collection.
 *
 * Outside the mud taxonomy, like `record-sizes.ts`: a script, run with the
 * world down.
 */

import 'dotenv/config';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { MongoClient, type Db } from 'mongodb';
import { RecordCopy, type CopiedCollections, type OpenedCopy } from '../src/backend/RecordCopy';
import { loadDocs } from './gen-schema';

/** The drill's scratch database — the one named exception in deployment.md's table. */
export const DRILL_DATABASE = 'saxonberg_drill';

/** The drill refuses above this many collections in the cluster (the free tier holds 500). */
export const DRILL_COLLECTION_LIMIT = 480;

/** What a restore put back. */
export interface RestoreReport {
  restored: Record<string, number>;
  skipped: number;
}

/**
 * The unique keys of every collection, from its schema doc: what "already
 * present" means for a row besides its `_id`.
 */
export function uniqueKeysOf(): Record<string, string[][]> {
  const out: Record<string, string[][]> = {};
  for (const doc of loadDocs()) {
    out[doc.collection] = doc.indexes.filter((i) => i.unique).map((i) => Object.keys(i.keys));
  }
  return out;
}

/** True when `row` is already in `db.<name>`: by its `_id`, or by any unique key. */
async function present(db: Db, name: string, row: Record<string, unknown>, unique: string[][]): Promise<boolean> {
  const col = db.collection(name);
  if (row._id !== undefined && (await col.findOne({ _id: row._id as never })) !== null) return true;
  for (const key of unique) {
    if (!key.every((f) => row[f] !== undefined)) continue;
    const filter = Object.fromEntries(key.map((f) => [f, row[f]]));
    if ((await col.findOne(filter)) !== null) return true;
  }
  return false;
}

/**
 * ⭐ Insert every row of `collections` that is missing from `db` (D12):
 * never an update, never a delete. A duplicate the index refuses is a
 * counted skip, as a present row is.
 */
export async function restoreInto(
  db: Db,
  collections: CopiedCollections,
  unique: Record<string, string[][]>,
): Promise<RestoreReport> {
  const report: RestoreReport = { restored: {}, skipped: 0 };
  for (const [name, rows] of Object.entries(collections)) {
    report.restored[name] = 0;
    for (const row of rows) {
      if (await present(db, name, row, unique[name] ?? [])) {
        report.skipped += 1;
        continue;
      }
      try {
        await db.collection(name).insertOne({ ...row });
        report.restored[name] += 1;
      } catch (err) {
        if ((err as { code?: number }).code === 11000) report.skipped += 1;
        else throw err;
      }
    }
  }
  return report;
}

/**
 * Read back what a copy names from `db`, in the copy's own shape: a
 * collection copied with no `_id` (the narrowed character records) is read
 * without the `_id` the database added.
 */
export async function readBack(db: Db, copy: CopiedCollections): Promise<CopiedCollections> {
  const out: CopiedCollections = {};
  for (const [name, rows] of Object.entries(copy)) {
    const keepId = rows.length === 0 || rows.some((r) => r._id !== undefined);
    const back = await db.collection(name).find({}).toArray();
    out[name] = back.map((r) => {
      const row = { ...(r as Record<string, unknown>) };
      if (!keepId) delete row._id;
      return row;
    });
  }
  return out;
}

/** The private key from an `age-keygen` file. */
export function identityFrom(file: string): string {
  const line = readFileSync(file, 'utf-8')
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.startsWith('AGE-SECRET-KEY-'));
  if (!line) throw new Error(`archive: ${file} holds no AGE-SECRET-KEY line`);
  return line;
}

/** The copy to use: `--from`, else the newest on the box. */
export function copyFile(from: string | undefined, archiveDir: string | undefined): string {
  if (from) return from;
  if (!archiveDir) throw new Error('archive: give --from <file>, or set ARCHIVE_DIR');
  const copies = join(archiveDir, 'copies');
  const files = existsSync(copies)
    ? readdirSync(copies).filter((f) => /^record-\d{4}-\d{2}-\d{2}\.age$/.test(f)).sort()
    : [];
  const newest = files[files.length - 1];
  if (!newest) throw new Error(`archive: no copy in ${copies}`);
  return join(copies, newest);
}

/**
 * Who the act is by (D8): the Archivist's seated holder, else the founder
 * by default. Whoever holds the credentials acts as the Archivist — ruling
 * 8, stated in data.
 */
async function actor(db: Db): Promise<{ by: string; byDefault: boolean }> {
  const seat = await db.collection('office_holders').findOne({ officeKey: 'archivist' });
  const holder = (seat as { holderId?: string } | null)?.holderId;
  return holder ? { by: `/platform/agent/Avatar/${holder}`, byDefault: false } : { by: 'founder', byDefault: true };
}

/** True when something answers on the server's port. */
async function worldIsUp(port: string): Promise<boolean> {
  try {
    const res = await fetch(`http://localhost:${port}/auth/status`, { signal: AbortSignal.timeout(1500) });
    return res.status > 0;
  } catch {
    return false; // nothing answered: the world is down, which is what a restore needs
  }
}

/** How many collections the whole cluster holds. */
async function clusterCollections(client: MongoClient): Promise<number> {
  const { databases } = await client.db().admin().listDatabases({ nameOnly: true });
  let n = 0;
  for (const d of databases) {
    if (['admin', 'local', 'config'].includes(d.name)) continue;
    n += (await client.db(d.name).listCollections({}, { nameOnly: true }).toArray()).length;
  }
  return n;
}

/** Write one act to the Record — the same shape `ArchiveEvent` reads. */
async function record(db: Db, row: Record<string, unknown>): Promise<void> {
  const now = new Date();
  await db.collection('archive_events').insertOne({ ...row, createdAt: now, updatedAt: now });
}

/** `restore "<cause>"`: put back what is missing from the copy, then say so. */
export async function restore(
  client: MongoClient,
  dbName: string,
  opened: OpenedCopy,
  fingerprint: string,
  cause: string,
): Promise<RestoreReport> {
  const db = client.db(dbName);
  const report = await restoreInto(db, opened.collections, uniqueKeysOf());
  await record(db, {
    at: Date.now(),
    kind: 'restore',
    outcome: 'ok',
    facts: { fingerprint, restored: report.restored, skipped: report.skipped },
    ...(await actor(db)),
    reason: cause,
  });
  return report;
}

/** `drill "<reason>"`: restore into a scratch world, read back, compare the digest. */
export async function drill(
  client: MongoClient,
  dbName: string,
  opened: OpenedCopy,
  fingerprint: string,
  reason: string,
): Promise<{ passed: boolean; failure?: string }> {
  const db = client.db(dbName);
  const write = async (passed: boolean, failure?: string) =>
    record(db, {
      at: Date.now(),
      kind: 'drill',
      outcome: passed ? 'ok' : 'failed',
      facts: { fingerprint, passed, ...(failure ? { failure } : {}) },
      ...(await actor(db)),
      reason,
    });
  if ((await clusterCollections(client)) > DRILL_COLLECTION_LIMIT) {
    await write(false, 'too-many-collections');
    return { passed: false, failure: 'too-many-collections' };
  }
  const scratch = client.db(DRILL_DATABASE);
  await scratch.dropDatabase();
  try {
    await restoreInto(scratch, opened.collections, {});
    const back = await readBack(scratch, opened.collections);
    const passed = RecordCopy.digestOf(back) === opened.digest;
    await write(passed, passed ? undefined : 'digest-mismatch');
    return passed ? { passed } : { passed, failure: 'digest-mismatch' };
  } finally {
    await scratch.dropDatabase();
  }
}

async function main(): Promise<void> {
  const [verb, ...rest] = process.argv.slice(2);
  const fromAt = rest.indexOf('--from');
  const from = fromAt >= 0 ? rest[fromAt + 1] : undefined;
  // ⚠ Only drop `--from <file>` when it was given: `fromAt` is −1 otherwise,
  // and `i !== fromAt + 1` would drop the first word (the drive found it).
  const words = (fromAt >= 0 ? rest.filter((_, i) => i !== fromAt && i !== fromAt + 1) : rest).join(' ').trim();
  if (verb !== 'restore' && verb !== 'drill') {
    throw new Error('archive: restore "<cause>" [--from <file>]  |  drill "<reason>" [--from <file>]');
  }
  if (!words) throw new Error(`archive ${verb}: say why — archive ${verb} "<${verb === 'restore' ? 'cause' : 'reason'}>"`);
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DATABASE ?? 'saxonberg';
  if (!uri) throw new Error('archive: MONGODB_URI is not set');
  const keyFile = process.env.ARCHIVE_IDENTITY_FILE;
  if (!keyFile) throw new Error('archive: ARCHIVE_IDENTITY_FILE (the private key\'s file) is not set');
  if (verb === 'restore' && (await worldIsUp(process.env.PORT ?? '2010'))) {
    throw new Error('archive restore: the world is up — stop the server first (a standing world would not see what is put back)');
  }

  const file = copyFile(from, process.env.ARCHIVE_DIR);
  const bytes = readFileSync(file);
  const fingerprint = RecordCopy.sha256(bytes);
  let opened: OpenedCopy;
  try {
    opened = await RecordCopy.open(bytes, identityFrom(keyFile));
  } catch (err) {
    throw new Error(`archive: ${file} could not be opened with that key: ${(err as Error).message}`);
  }

  const client = new MongoClient(uri);
  await client.connect();
  try {
    if (verb === 'restore') {
      const r = await restore(client, dbName, opened, fingerprint, words);
      const put = Object.entries(r.restored).filter(([, n]) => n > 0);
      console.info(
        `archive restore: ${put.length ? put.map(([c, n]) => `${n} ${c}`).join(', ') : 'nothing was missing'}; ` +
          `${r.skipped} already present, left alone. From ${file} (${fingerprint}).`,
      );
    } else {
      const r = await drill(client, dbName, opened, fingerprint, words);
      console.info(`archive drill: ${r.passed ? 'passed' : `FAILED (${r.failure})`} — ${file} (${fingerprint}).`);
      if (!r.passed) process.exitCode = 1;
    }
  } finally {
    await client.close();
  }
}

if (process.argv[1]?.endsWith('archive.ts')) {
  main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  });
}
