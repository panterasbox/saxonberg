/**
 * archive — **the archive's box tool** (archive plan D20–D23): the
 * ceremonies over the copy key's two shares, run on the box, outside the
 * game.
 *
 *   pnpm -C packages/server archive keygen [--env <file>]
 *   pnpm -C packages/server archive drill --shares <pm> <archivist> [--from <copy>]
 *   pnpm -C packages/server archive restore "<cause>" --shares <pm> <archivist> [--from <copy>]
 *   pnpm -C packages/server archive resplit --shares <pm> <archivist>
 *   pnpm -C packages/server archive rekey "<reason>" [--env <file>]
 *   pnpm -C packages/server archive copy
 *
 * The nightly copy is the running server's (`ArchiveApi`). Every act here
 * that OPENS a copy takes both shares — the Prime Minister's and the
 * Archivist's — and the key they make exists only in this process's
 * memory: never written, logged or passed on. Every act is written to the
 * archive's log (`archive_events`), which `archive` and `archive log` show.
 *
 *   - `keygen` makes the key and splits it, once; `rekey` makes a new one
 *     (after a dismissal or a lost share) and makes one copy at once under
 *     it. Both write the PUBLIC key into the box's env file and print the
 *     one SSM command to store it from a trusted machine — the box holds
 *     no SSM credentials (its one AWS key may only add copies to the
 *     bucket), and the next deploy renders the env from SSM.
 *   - `drill` opens the newest copy into the scratch database
 *     `<database>_drill`, reads it back, compares the sealed digest, and
 *     drops the scratch (the one exception to *one worktree, one database*).
 *   - ⭐⭐ `restore` adds what is missing and NEVER overwrites: a row goes in
 *     only when neither its `_id` nor any unique key of its collection is
 *     present. It refuses while the world answers, and logs last.
 *   - `resplit` splits the same key afresh (after an appointment), writing
 *     the new pair beside the old and renaming, so a failure leaves the old
 *     pair whole.
 *   - `copy` makes the nightly copy now: reads everything, seals it to the
 *     public key in `ARCHIVE_RECIPIENT`, lands it on the box and off it, and
 *     logs a `copy`. It takes no share and opens nothing, and runs with the
 *     world up or stopped (stopped, the copy is complete). It refuses a
 *     public key that is not the log's newest re-key — the server's
 *     `key-mismatch`, a refusal here because a person is watching. Its body
 *     is the same `copyNow` that `rekey` runs.
 *
 * Reads `MONGODB_URI`, `MONGODB_DATABASE`, `ARCHIVE_DIR`, `ARCHIVE_OFFBOX_URL`,
 * `ARCHIVE_RECIPIENT` (for `copy`) and `PORT` from the env. Outside the mud taxonomy, like `record-sizes.ts`:
 * a script.
 */

import 'dotenv/config';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { MongoClient, type Db } from 'mongodb';
import { generateX25519Identity } from 'age-encryption';
import { RecordCopy, type CopiedCollections, type OpenedCopy } from '../src/backend/RecordCopy';
import { ArchiveStore, type LandingFailure } from '../src/backend/ArchiveStore';
import { KeyShares, KeySharesError, type KeyShare } from '../src/backend/KeyShares';
import { loadDocs } from './gen-schema';

/** The drill refuses when the cluster plus the copy would pass this many collections (the free tier holds 500). */
export const DRILL_COLLECTION_LIMIT = 490;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const BOTH = 'Opening a copy takes both shares.';

/** A refusal the tool prints as one line and exits 1 on. */
export class ToolRefusal extends Error {}

/** What a restore put back. */
export interface RestoreReport {
  perCollection: Record<string, number>;
  added: number;
  skipped: number;
}

/** What the tool needs from its surroundings — the env, and where to print. */
export interface ToolContext {
  env: NodeJS.ProcessEnv;
  /** The directory share files are written to when no path is given. */
  cwd: string;
  out: (line: string) => void;
  /** How to reach the database; by default a driver client on `MONGODB_URI`. */
  connect?: () => Promise<MongoClient>;
}

/* ─────────────────────────── restore and read-back ─────────────────────────── */

/** Every collection's unique keys, from its schema doc. */
export function uniqueKeysOf(): Record<string, string[][]> {
  const out: Record<string, string[][]> = {};
  for (const doc of loadDocs()) {
    out[doc.collection] = doc.indexes.filter((i) => i.unique).map((i) => Object.keys(i.keys));
  }
  return out;
}

async function present(db: Db, name: string, row: Record<string, unknown>, unique: string[][]): Promise<boolean> {
  const col = db.collection(name);
  if (row._id !== undefined && (await col.findOne({ _id: row._id as never })) !== null) return true;
  for (const key of unique) {
    if (!key.every((f) => row[f] !== undefined)) continue;
    if ((await col.findOne(Object.fromEntries(key.map((f) => [f, row[f]])))) !== null) return true;
  }
  return false;
}

/**
 * ⭐ Insert every row of `collections` missing from `db`: never an update,
 * never a delete. A duplicate the index refuses is a counted skip.
 */
export async function restoreInto(
  db: Db,
  collections: CopiedCollections,
  unique: Record<string, string[][]>,
): Promise<RestoreReport> {
  const report: RestoreReport = { perCollection: {}, added: 0, skipped: 0 };
  for (const [name, rows] of Object.entries(collections)) {
    report.perCollection[name] = 0;
    for (const row of rows) {
      if (await present(db, name, row, unique[name] ?? [])) {
        report.skipped += 1;
        continue;
      }
      try {
        await db.collection(name).insertOne({ ...row });
        report.perCollection[name] += 1;
        report.added += 1;
      } catch (err) {
        if ((err as { code?: number }).code !== 11000) throw err;
        report.skipped += 1;
      }
    }
  }
  return report;
}

/** Read back every collection a copy names, from `db`. */
export async function readBack(db: Db, copy: CopiedCollections): Promise<CopiedCollections> {
  const out: CopiedCollections = {};
  for (const name of Object.keys(copy)) {
    out[name] = (await db.collection(name).find({}).toArray()) as Array<Record<string, unknown>>;
  }
  return out;
}

/* ─────────────────────────────── helpers ─────────────────────────────── */

/** `6 Dec 04:00`, local. */
function copyWords(at: number): string {
  const d = new Date(at);
  return `${d.getDate()} ${MONTHS[d.getMonth()]!} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** `2026-12-11 03:12`, local. */
function copyStamp(at: number): string {
  const d = new Date(at);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** `14.2 MB`, `1.2 GB`. */
function sizeWords(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

/** True when something answers on the server's port. */
async function worldIsUp(port: string): Promise<boolean> {
  try {
    const res = await fetch(`http://localhost:${port}/auth/status`, { signal: AbortSignal.timeout(1500) });
    return res.status > 0;
  } catch {
    // Nothing answered: the world is down, which is what a restore needs.
    return false;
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

/** Who holds the Archivist's seat now, read raw: the player id and the stored name. */
async function archivistOf(db: Db): Promise<{ archivist: string | null; archivistName: string | null }> {
  const seat = (await db.collection('office_holders').findOne({ path: '/compact/offices/archivist' })) as { holderId?: string } | null;
  const id = seat?.holderId ?? null;
  if (!id) return { archivist: null, archivistName: null };
  const snaps = await db.collection('holder_snapshots').find({ scope: `/platform/agent/Avatar/${id}` }).toArray();
  for (const s of snaps) {
    const name = (s as { state?: Record<string, { fields?: { name?: unknown } }> }).state?.NamedMixin?.fields?.name;
    if (typeof name === 'string' && name) return { archivist: id, archivistName: name };
  }
  return { archivist: id, archivistName: null };
}

/** Write one act to the archive's log — the shape `ArchiveEvent` reads. */
async function record(db: Db, row: Record<string, unknown>): Promise<void> {
  const now = new Date();
  await db.collection('archive_events').insertOne({ ...row, createdAt: now, updatedAt: now });
}

/** The newest re-key row, or null. */
async function newestReKey(db: Db): Promise<{ facts: { key: string; recipient?: string } } | null> {
  const rows = await db
    .collection<{ kind: string; at: number; facts: { key: string; recipient?: string } }>('archive_events')
    .find({ kind: 're-key' })
    .sort({ at: -1 })
    .limit(1)
    .toArray();
  return rows[0] ?? null;
}

/** Read two share files; refuses anything but two. */
function readShares(paths: string[], ctx: ToolContext): Array<{ share: KeyShare; path: string }> {
  if (paths.length !== 2) throw new ToolRefusal(BOTH);
  return paths.map((p) => {
    const path = resolve(ctx.cwd, p);
    if (!existsSync(path)) throw new ToolRefusal(`No share at ${p}.`);
    try {
      return { share: KeyShares.read(readFileSync(path, 'utf-8')), path };
    } catch (err) {
      if (err instanceof KeySharesError) throw new ToolRefusal(`${p} is not an archive share.`);
      throw err;
    }
  });
}

/** The identity two shares make, worded on refusal. */
async function combine(shares: Array<{ share: KeyShare }>): Promise<string> {
  try {
    return await KeyShares.combine(shares[0]!.share, shares[1]!.share);
  } catch (err) {
    if (!(err instanceof KeySharesError)) throw err;
    if (err.code === 'same-seat') throw new ToolRefusal(BOTH);
    throw new ToolRefusal('These shares are not two halves of one key.');
  }
}

/** Write the public key into the env file (replacing any earlier line). */
function writeEnvLine(file: string, recipient: string): void {
  const line = `ARCHIVE_RECIPIENT=${recipient}`;
  const before = existsSync(file) ? readFileSync(file, 'utf-8') : '';
  const lines = before.split('\n').filter((l) => l !== '' && !l.startsWith('ARCHIVE_RECIPIENT='));
  writeFileSync(file, `${[...lines, line].join('\n')}\n`);
}

/** Write a new pair of share files; refuses to replace an old one (older copies still need it). */
function writeNewPair(dir: string, pm: KeyShare, archivist: KeyShare): { pm: string; archivist: string } {
  const paths = { pm: join(dir, 'pm.share'), archivist: join(dir, 'archivist.share') };
  for (const p of Object.values(paths)) {
    if (existsSync(p)) {
      throw new ToolRefusal(`./${basename(p)} already exists here; move the old shares away first — older copies still need them.`);
    }
  }
  writeFileSync(paths.pm, KeyShares.write(pm), { mode: 0o600, flag: 'wx' });
  writeFileSync(paths.archivist, KeyShares.write(archivist), { mode: 0o600, flag: 'wx' });
  return paths;
}

/** The line that says where the Archivist's share goes. */
function archivistShareWords(path: string, hands: { archivist: string | null; archivistName: string | null }): string {
  return hands.archivist === null
    ? `${path} — the Archivist's seat is vacant, so this is the Prime Minister's to keep`
    : `${path} — hand it to ${hands.archivistName ?? 'the Archivist'}`;
}

/**
 * The one SSM command, run from a trusted machine, for the tree THIS box's
 * deploy renders (#282): `DEPLOY_ENV` from the environment, else the line
 * `materialize-env.sh` writes into the env file. Never a guess — the old
 * fallback to `production` printed a path no deploy of the dev box reads.
 */
function ssmLine(env: NodeJS.ProcessEnv, envFile: string, recipient: string): string {
  const tree = env.DEPLOY_ENV ?? envFileValue(envFile, 'DEPLOY_ENV');
  if (!tree) {
    return (
      `Store it for the next deploy (from a trusted machine), under the tree this box's deploy renders — ` +
      `${envFile} names no DEPLOY_ENV, so put it in for <env>: ` +
      `aws ssm put-parameter --name /saxonberg/<env>/ARCHIVE_RECIPIENT --type String --overwrite --value ${recipient}`
    );
  }
  return `Store it for the next deploy (from a trusted machine): aws ssm put-parameter --name /saxonberg/${tree}/ARCHIVE_RECIPIENT --type String --overwrite --value ${recipient}`;
}

/** One `KEY=value` line's value from an env file, or `null`. */
function envFileValue(file: string, key: string): string | null {
  if (!existsSync(file)) return null;
  const line = readFileSync(file, 'utf-8')
    .split('\n')
    .find((l) => l.startsWith(`${key}=`));
  const value = line?.slice(key.length + 1).trim();
  return value ? value : null;
}

/** The copy a drill or a restore opens: `--from`, else the newest on the box. */
function copyPath(from: string | undefined, ctx: ToolContext): string {
  if (from) return resolve(ctx.cwd, from);
  const store = ArchiveStore.fromEnv(ctx.env);
  const newest = store?.boxCopies()[0];
  if (!store || !newest) throw new ToolRefusal('There is no copy on the box.');
  return join(store.boxDir(), newest);
}

/** Open a copy with the identity; a wrong key is the drill's `unreadable`. */
async function openCopy(path: string, identity: string): Promise<{ opened: OpenedCopy; fingerprint: string } | null> {
  const bytes = readFileSync(path);
  try {
    return { opened: await RecordCopy.open(bytes, identity), fingerprint: RecordCopy.sha256(bytes) };
  } catch {
    // A copy sealed to another key, or a damaged file — the caller words it.
    return null;
  }
}

/* ─────────────────────────────── the acts ─────────────────────────────── */

async function keygen(db: Db, ctx: ToolContext, envFile: string): Promise<void> {
  if (await newestReKey(db)) {
    throw new ToolRefusal('The archive already has a key; a new one is `archive rekey "<reason>"`.');
  }
  await makeKey(db, ctx, envFile, null, 'Made the archive key and split it in two.');
}

async function makeKey(db: Db, ctx: ToolContext, envFile: string, reason: string | null, head: string): Promise<string> {
  const identity = await generateX25519Identity();
  const { recipient, key, pm, archivist } = await KeyShares.split(identity);
  const hands = await archivistOf(db);
  const paths = writeNewPair(ctx.cwd, pm, archivist);
  writeEnvLine(envFile, recipient);
  await record(db, {
    at: Date.now(),
    kind: 're-key',
    outcome: 'ok',
    facts: { key, recipient, ...hands },
    ...(reason ? { reason } : {}),
  });
  ctx.out(head);
  ctx.out(`  Prime Minister's share:  written to ./${basename(paths.pm)} — keep it on your USB key and in your password manager`);
  ctx.out(`  Archivist's share:       written to ${archivistShareWords(`./${basename(paths.archivist)}`, hands)}`);
  ctx.out("The public key is in the box's config. Logged: re-key.");
  ctx.out(ssmLine(ctx.env, envFile, recipient));
  return recipient;
}

async function drill(client: MongoClient, db: Db, dbName: string, ctx: ToolContext, sharePaths: string[], from?: string): Promise<boolean> {
  const identity = await combine(readShares(sharePaths, ctx));
  const path = copyPath(from, ctx);
  const hands = await archivistOf(db);
  const write = async (passed: boolean, fingerprint: string, copyAt: number, failure?: string) =>
    record(db, {
      at: Date.now(),
      kind: 'drill',
      outcome: passed ? 'ok' : 'failed',
      facts: { fingerprint, copyAt, passed, ...(failure ? { failure } : {}), ...hands },
    });
  const copy = await openCopy(path, identity);
  if (!copy) {
    await write(false, RecordCopy.sha256(readFileSync(path)), ArchiveStore.timeOf(path) ?? 0, 'unreadable');
    ctx.out('Drill FAILED: the copy could not be opened with these shares. Logged.');
    return false;
  }
  const { opened, fingerprint } = copy;
  const count = Object.keys(opened.collections).length;
  if ((await clusterCollections(client)) + count > DRILL_COLLECTION_LIMIT) {
    await write(false, fingerprint, opened.takenAt, 'too-many-collections');
    ctx.out('Drill FAILED: the cluster has no room for a scratch database. Logged.');
    return false;
  }
  const scratch = client.db(`${dbName}_drill`);
  await scratch.dropDatabase();
  let passed = false;
  try {
    // The scratch database starts empty: one batched insert per collection,
    // not the live restore's row-by-row presence check.
    for (const [name, rows] of Object.entries(opened.collections)) {
      if (rows.length > 0) await scratch.collection(name).insertMany(rows.map((r) => ({ ...r })), { ordered: false });
    }
    passed = RecordCopy.digestOf(await readBack(scratch, opened.collections)) === opened.digest;
  } finally {
    await scratch.dropDatabase();
  }
  await write(passed, fingerprint, opened.takenAt, passed ? undefined : 'digest-mismatch');
  if (!passed) {
    ctx.out(`Opened ${copyWords(opened.takenAt)}'s copy into a scratch database · ${count} collections · the digest does NOT match · scratch dropped.`);
    ctx.out('Drill FAILED. Logged.');
    return false;
  }
  ctx.out(`Opened ${copyWords(opened.takenAt)}'s copy into a scratch database · ${count} collections · digest matches · scratch dropped.`);
  ctx.out('Drill passed. Logged.');
  return true;
}

async function restore(db: Db, ctx: ToolContext, cause: string, sharePaths: string[], from?: string): Promise<void> {
  if (!cause) throw new ToolRefusal('Say why: archive restore "<cause>" --shares <pm> <archivist>.');
  const shares = readShares(sharePaths, ctx);
  if (await worldIsUp(ctx.env.PORT ?? '2010')) throw new ToolRefusal('The world must be stopped first.');
  const identity = await combine(shares);
  const path = copyPath(from, ctx);
  const copy = await openCopy(path, identity);
  if (!copy) throw new ToolRefusal(`${basename(path)} could not be opened with these shares.`);
  const report = await restoreInto(db, copy.opened.collections, uniqueKeysOf());
  // Logged LAST, after `office_holders` is back, so the Archivist it names is the restored seat's.
  await record(db, {
    at: Date.now(),
    kind: 'restore',
    outcome: 'ok',
    facts: {
      fingerprint: copy.fingerprint,
      copyAt: copy.opened.takenAt,
      added: report.added,
      perCollection: report.perCollection,
      skipped: report.skipped,
      ...(await archivistOf(db)),
    },
    reason: cause,
  });
  ctx.out(`Restored from ${copyWords(copy.opened.takenAt)}'s copy: ${report.added.toLocaleString('en-US')} rows added, 0 overwritten. Logged.`);
}

async function resplit(db: Db, ctx: ToolContext, sharePaths: string[]): Promise<void> {
  const shares = readShares(sharePaths, ctx);
  // ⭐ Only the key in force is re-split: a former Archivist's old pair
  // re-split would log a re-split the key line could not tell from the real one.
  const current = await newestReKey(db);
  if (!current || shares[0]!.share.key !== current.facts.key) {
    throw new ToolRefusal("These shares are not the archive's current key.");
  }
  const identity = await combine(shares);
  const { key, pm, archivist } = await KeyShares.split(identity);
  const pathOf = (seat: KeyShare['seat']) => shares.find((s) => s.share.seat === seat)!.path;
  const next = [
    { path: pathOf('prime-minister'), share: pm },
    { path: pathOf('archivist'), share: archivist },
  ];
  // Both new halves are written beside the old before either is renamed, so a
  // failure leaves the old pair whole.
  for (const n of next) writeFileSync(`${n.path}.new`, KeyShares.write(n.share), { mode: 0o600 });
  for (const n of next) renameSync(`${n.path}.new`, n.path);
  const hands = await archivistOf(db);
  await record(db, { at: Date.now(), kind: 're-split', outcome: 'ok', facts: { key, ...hands } });
  const shown = `./${basename(pathOf('archivist'))}`;
  ctx.out(`Split the key afresh. The Archivist's new share: ${archivistShareWords(shown, hands)}. Logged: re-split.`);
}

async function rekey(db: Db, ctx: ToolContext, reason: string, envFile: string): Promise<void> {
  if (!reason) throw new ToolRefusal('Say why: archive rekey "<reason>".');
  const store = ArchiveStore.fromEnv(ctx.env);
  if (!store) throw new ToolRefusal('ARCHIVE_DIR and ARCHIVE_OFFBOX_URL must be set: a re-key makes a copy at once.');
  const recipient = await makeKey(
    db, ctx, envFile, reason,
    'Made a new key and split it in two. Copies from tonight use it; older copies keep the old key.',
  );
  // ⭐ One copy at once under the new key: safety never waits on the restart.
  const made = await copyNow(db, store, recipient);
  ctx.out(`Made a copy under the new key${made.failure ? ` — FAILED (${made.failure})` : ''}. Restart the server so tonight's copy uses it.`);
}

/** What one immediate copy was. */
interface MadeCopy {
  at: number;
  collections: number;
  bytes: number;
  failure?: LandingFailure;
}

/**
 * ⭐ The one immediate copy, shared by `rekey` and `copy`: read everything,
 * seal it to `recipient`, land it on the box and off it, and log a `copy`
 * with the same facts as the server's nightly copy. A failed landing is
 * logged `failed` and returned, never thrown.
 */
async function copyNow(db: Db, store: ArchiveStore, recipient: string): Promise<MadeCopy> {
  const at = Date.now();
  const collections = await ArchiveStore.readAll(db);
  const sealed = await RecordCopy.seal(collections, recipient, at);
  // A person made this copy, not the night: kept under its own count, so it
  // never pushes a nightly copy off the box (#255).
  const landing = await store.land(sealed.bytes, at, { byHand: true });
  const count = Object.keys(collections).length;
  await record(db, {
    at,
    kind: 'copy',
    outcome: landing.failure ? 'failed' : 'ok',
    facts: {
      collections: count,
      bytes: sealed.bytes.byteLength,
      fingerprint: sealed.fingerprint,
      key: KeyShares.keyOf(recipient),
      box: landing.box,
      offBox: landing.offBox,
      ...(landing.failure ? { failure: landing.failure } : {}),
    },
  });
  return { at, collections: count, bytes: sealed.bytes.byteLength, ...(landing.failure ? { failure: landing.failure } : {}) };
}

/** `copy`: the nightly copy, now. Returns false when the landing failed. */
async function copy(db: Db, ctx: ToolContext): Promise<boolean> {
  const missing = ['ARCHIVE_RECIPIENT', 'ARCHIVE_DIR', 'ARCHIVE_OFFBOX_URL'].filter((name) => !ctx.env[name]);
  if (missing.length > 0) {
    throw new ToolRefusal(`${missing.join(', ')} must be set: a copy seals to the public key and lands on the box and off it.`);
  }
  const recipient = ctx.env.ARCHIVE_RECIPIENT!;
  const store = ArchiveStore.fromEnv(ctx.env)!;
  const current = await newestReKey(db);
  if (!current) throw new ToolRefusal('The archive has no key yet; make one with `archive keygen`.');
  if (KeyShares.keyOf(recipient) !== current.facts.key) {
    throw new ToolRefusal(
      `ARCHIVE_RECIPIENT is not the archive's newest key; set it to the newest re-key's public key${current.facts.recipient ? `, ${current.facts.recipient}` : ''}.`,
    );
  }
  const made = await copyNow(db, store, recipient);
  const head = `copy ${copyStamp(made.at)} · ${made.collections.toLocaleString('en-US')} collections · ${sizeWords(made.bytes)}`;
  if (made.failure) {
    ctx.out(`${head} · FAILED (${made.failure}) · logged`);
    return false;
  }
  ctx.out(`${head} · on the box and off it · logged`);
  return true;
}

/* ─────────────────────────────── the entry ─────────────────────────────── */

/** Split argv into words and `--name value(s)` options. */
function parse(argv: string[]): { verb: string; words: string; shares: string[]; from?: string; env?: string } {
  const [verb = '', ...rest] = argv;
  const words: string[] = [];
  const shares: string[] = [];
  let from: string | undefined;
  let env: string | undefined;
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]!;
    if (a === '--shares') {
      while (i + 1 < rest.length && !rest[i + 1]!.startsWith('--')) shares.push(rest[++i]!);
    } else if (a === '--from') from = rest[++i];
    else if (a === '--env') env = rest[++i];
    else words.push(a);
  }
  return { verb, words: words.join(' ').trim(), shares, ...(from ? { from } : {}), ...(env ? { env } : {}) };
}

/** Run one act; 0 on success, 1 on a refusal, a failed drill or a failed copy. */
export async function run(argv: string[], ctx: ToolContext): Promise<number> {
  const args = parse(argv);
  const acts = ['keygen', 'drill', 'restore', 'resplit', 'rekey', 'copy'];
  try {
    if (!acts.includes(args.verb)) {
      throw new ToolRefusal(`archive: one of ${acts.join(', ')}.`);
    }
    const uri = ctx.env.MONGODB_URI;
    const dbName = ctx.env.MONGODB_DATABASE ?? 'saxonberg';
    if (!uri && !ctx.connect) throw new ToolRefusal('archive: MONGODB_URI is not set.');
    const envFile = resolve(ctx.cwd, args.env ?? '.env');
    const client = ctx.connect ? await ctx.connect() : await new MongoClient(uri!).connect();
    try {
      const db = client.db(dbName);
      switch (args.verb) {
        case 'keygen':
          await keygen(db, ctx, envFile);
          return 0;
        case 'drill':
          return (await drill(client, db, dbName, ctx, args.shares, args.from)) ? 0 : 1;
        case 'restore':
          await restore(db, ctx, args.words, args.shares, args.from);
          return 0;
        case 'resplit':
          await resplit(db, ctx, args.shares);
          return 0;
        case 'copy':
          return (await copy(db, ctx)) ? 0 : 1;
        default:
          await rekey(db, ctx, args.words, envFile);
          return 0;
      }
    } finally {
      await client.close();
    }
  } catch (err) {
    if (err instanceof ToolRefusal) {
      ctx.out(err.message);
      return 1;
    }
    throw err;
  }
}

if (process.argv[1]?.endsWith('archive.ts')) {
  run(process.argv.slice(2), { env: process.env, cwd: process.cwd(), out: (l) => console.info(l) })
    .then((code) => {
      process.exitCode = code;
    })
    .catch((err: unknown) => {
      console.error(err instanceof Error ? err.message : String(err));
      process.exitCode = 1;
    });
}

