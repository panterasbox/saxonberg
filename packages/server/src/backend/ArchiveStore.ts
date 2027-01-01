/**
 * ArchiveStore — **where the archive's copies are read from and landed**
 * (archive plan D9, D10). One class so the server's nightly copy and the box
 * tool (`scripts/archive.ts`) read and land the same way.
 *
 *   - {@link ArchiveStore.readAll} reads **every collection** of the database
 *     raw, with the driver: no list and no schema lookup, so a collection
 *     added next month is copied with no change, and `_id` keeps its stored
 *     type.
 *   - {@link ArchiveStore.land} writes one sealed copy to the box
 *     (`<dir>/copies/`, never over a name already there; the newest
 *     {@link KEEP_ON_BOX} nightly copies kept, and the newest
 *     {@link KEEP_ON_BOX} hand-made ones under their own count, so a copy
 *     made by hand never pushes a nightly copy off the box) and then puts
 *     the same file **off the box**, at `offBoxUrl`:
 *       - `s3://<bucket>[/<prefix>]` — a `PutObject` with write-only
 *         credentials. The bucket's own Object Lock default retention
 *         (compliance mode, 30 days) and its lifecycle rule do the keeping
 *         and the expiry; nothing here sets either, and the credentials can
 *         do nothing else (deployment.md § standup).
 *       - `file://<dir>` — the **stand-in** for dev, tests and the drive: a
 *         directory that refuses to overwrite a name, and drops a copy only
 *         once it is older than `offBoxDays` (the soak drive's arithmetic).
 *
 * A failed landing is an answer (`failure`), never a throw: the caller
 * records it on the archive's log.
 *
 * A backend class, outside the mudlib: it touches the filesystem, the
 * network and the driver.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from 'mongodb';
import type { CopiedCollections } from './RecordCopy';

/** How many copies the box keeps — of the nightly copies, and of the hand-made ones, each. */
export const KEEP_ON_BOX = 14;
/** How long the off-box stand-in keeps a copy, by default (S3's retention is the bucket's). */
export const OFF_BOX_DAYS = 30;

/** Why a landing did not reach somewhere. */
export type LandingFailure = 'box-write' | 'off-box-refused' | 'off-box-unreachable';

/** Where one copy landed. */
export interface Landing {
  /** The copy's file name, `archive-<date>T<hhmmss>Z.age` (`…Z-hand.age` made by hand). */
  name: string;
  box: boolean;
  offBox: boolean;
  failure?: LandingFailure;
}

/** What the store needs to know. */
export interface ArchiveStoreConfig {
  /** The box's archive directory; copies land in `<dir>/copies`. */
  dir: string;
  /** `s3://bucket[/prefix]` or `file:///abs/dir`. */
  offBoxUrl: string;
  /** The stand-in's retention in days. */
  offBoxDays?: number;
  /** S3's region and write-only credentials. */
  aws?: { region?: string; accessKeyId?: string; secretAccessKey?: string };
}

const DAY_MS = 86_400_000;
/**
 * A copy's name: to the second since live-ops (#255), to the minute before —
 * the minute-grained copies already under Object Lock cannot be renamed, so
 * both grains are read. `-hand` marks a copy made by hand.
 */
const NAME = /^archive-(\d{4})-(\d{2})-(\d{2})T(\d{2})(\d{2})(\d{2})?Z(-hand)?\.age$/;

export class ArchiveStore {
  readonly #config: ArchiveStoreConfig;

  constructor(config: ArchiveStoreConfig) {
    this.#config = config;
  }

  /**
   * The store this process's env configures — `ARCHIVE_DIR` and
   * `ARCHIVE_OFFBOX_URL` both set — or null.
   */
  static fromEnv(env: NodeJS.ProcessEnv = process.env): ArchiveStore | null {
    const dir = env.ARCHIVE_DIR;
    const offBoxUrl = env.ARCHIVE_OFFBOX_URL;
    if (!dir || !offBoxUrl) return null;
    const days = Number(env.ARCHIVE_OFFBOX_DAYS);
    return new ArchiveStore({
      dir,
      offBoxUrl,
      offBoxDays: Number.isFinite(days) && days > 0 ? days : OFF_BOX_DAYS,
      aws: {
        region: env.ARCHIVE_AWS_REGION,
        accessKeyId: env.ARCHIVE_AWS_ACCESS_KEY_ID,
        secretAccessKey: env.ARCHIVE_AWS_SECRET_ACCESS_KEY,
      },
    });
  }

  /** Every row of every collection in `db`, read raw (`system.*` skipped). */
  static async readAll(db: Db): Promise<CopiedCollections> {
    const out: CopiedCollections = {};
    const listed = await db.listCollections({ type: 'collection' }, { nameOnly: true }).toArray();
    for (const { name } of listed) {
      if (name.startsWith('system.')) continue;
      out[name] = (await db.collection(name).find({}).toArray()) as Array<Record<string, unknown>>;
    }
    return out;
  }

  /**
   * Every row of the world's own database — the server's nightly read. The
   * persistence manager is loaded on use, so the box tool (which brings its
   * own driver) never loads it.
   */
  static async readWorld(): Promise<CopiedCollections> {
    const { PersistenceManager } = await import('./PersistenceManager');
    const db = PersistenceManager.get().getDatabase();
    if (!db) throw new Error('ArchiveStore.readWorld: the world has no database');
    return ArchiveStore.readAll(db);
  }

  /**
   * The file name of a copy taken at `at` (UTC, to the second), marked
   * `-hand` when a person made it rather than the night.
   */
  static nameFor(at: number, opts: { byHand?: boolean } = {}): string {
    const iso = new Date(at).toISOString(); // 2026-12-06T04:00:12.345Z
    const hms = `${iso.slice(11, 13)}${iso.slice(14, 16)}${iso.slice(17, 19)}`;
    return `archive-${iso.slice(0, 10)}T${hms}Z${opts.byHand ? '-hand' : ''}.age`;
  }

  /** When the copy named `name` was taken (either grain), or null for any other file. */
  static timeOf(name: string): number | null {
    const m = NAME.exec(basename(name));
    if (!m) return null;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? 0));
  }

  /** Was the copy named `name` made by hand? */
  static isByHand(name: string): boolean {
    return NAME.exec(basename(name))?.[7] === '-hand';
  }

  /** The box's copies directory. */
  boxDir(): string {
    return join(this.#config.dir, 'copies');
  }

  /** The copies on the box, newest first (by when each was taken, either grain). */
  boxCopies(): string[] {
    const dir = this.boxDir();
    if (!existsSync(dir)) return [];
    return readdirSync(dir)
      .filter((n) => ArchiveStore.timeOf(n) !== null)
      .sort((a, b) => ArchiveStore.timeOf(b)! - ArchiveStore.timeOf(a)! || b.localeCompare(a));
  }

  /** The bytes of a copy on the box, by name or path. */
  readBoxCopy(nameOrPath: string): Uint8Array {
    const path = nameOrPath.includes('/') ? nameOrPath : join(this.boxDir(), nameOrPath);
    return readFileSync(path);
  }

  /**
   * Land one sealed copy, taken at `at`: the box first, then off the box.
   * `byHand` — a person made it (the box tool's `copy` and `rekey`), not the
   * night: it is named so, and kept under its own count.
   */
  async land(bytes: Uint8Array, at: number, opts: { byHand?: boolean } = {}): Promise<Landing> {
    const name = ArchiveStore.nameFor(at, opts);
    let box = false;
    try {
      mkdirSync(this.boxDir(), { recursive: true });
      // ⭐ `wx`: a name already on the box is refused, never overwritten (#255).
      writeFileSync(join(this.boxDir(), name), bytes, { flag: 'wx', mode: 0o600 });
      box = true;
      this.#keepNewestOnBox();
    } catch (err) {
      console.error('[archive] the box would not take the copy', err);
    }
    const off = await this.#putOffBox(name, bytes, at);
    const failure: LandingFailure | undefined = !box ? 'box-write' : off === true ? undefined : off;
    return { name, box, offBox: off === true, ...(failure ? { failure } : {}) };
  }

  /** The newest {@link KEEP_ON_BOX} of each kind — nightly and by hand — counted apart. */
  #keepNewestOnBox(): void {
    const copies = this.boxCopies();
    for (const byHand of [false, true]) {
      const kind = copies.filter((n) => ArchiveStore.isByHand(n) === byHand);
      for (const old of kind.slice(KEEP_ON_BOX)) unlinkSync(join(this.boxDir(), old));
    }
  }

  async #putOffBox(name: string, bytes: Uint8Array, at: number): Promise<true | LandingFailure> {
    const url = this.#config.offBoxUrl;
    if (url.startsWith('file://')) return this.#putStandIn(fileURLToPath(url), name, bytes, at);
    if (url.startsWith('s3://')) return this.#putS3(url, name, bytes);
    console.error(`[archive] off-box storage is neither s3:// nor file://: ${url}`);
    return 'off-box-unreachable';
  }

  /** The stand-in: refuses an existing name, expires what is past its days. */
  #putStandIn(dir: string, name: string, bytes: Uint8Array, at: number): true | LandingFailure {
    if (!existsSync(dir)) return 'off-box-unreachable';
    try {
      writeFileSync(join(dir, name), bytes, { flag: 'wx', mode: 0o400 });
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === 'EEXIST' || code === 'EACCES' || code === 'EPERM') return 'off-box-refused';
      console.error('[archive] the off-box stand-in could not be reached', err);
      return 'off-box-unreachable';
    }
    ArchiveStore.expireStandIn(dir, at, this.#config.offBoxDays ?? OFF_BOX_DAYS);
    return true;
  }

  /**
   * Drop the stand-in's copies taken more than `days` before `now` — what
   * the bucket's retention and lifecycle rule do off the box.
   */
  static expireStandIn(dir: string, now: number, days: number = OFF_BOX_DAYS): string[] {
    const gone: string[] = [];
    for (const n of readdirSync(dir)) {
      const t = ArchiveStore.timeOf(n);
      if (t !== null && now - t > days * DAY_MS) {
        unlinkSync(join(dir, n));
        gone.push(n);
      }
    }
    return gone;
  }

  async #putS3(url: string, name: string, bytes: Uint8Array): Promise<true | LandingFailure> {
    const rest = url.slice('s3://'.length);
    const slash = rest.indexOf('/');
    const bucket = slash < 0 ? rest : rest.slice(0, slash);
    const prefix = slash < 0 ? '' : rest.slice(slash + 1).replace(/\/+$/, '');
    const aws = this.#config.aws ?? {};
    // ⭐ The storage library loads when a copy is put, never at the start.
    const { PutObjectCommand, S3Client } = await import('@aws-sdk/client-s3');
    const client = new S3Client({
      ...(aws.region ? { region: aws.region } : {}),
      ...(aws.accessKeyId && aws.secretAccessKey
        ? { credentials: { accessKeyId: aws.accessKeyId, secretAccessKey: aws.secretAccessKey } }
        : {}),
    });
    try {
      await client.send(
        new PutObjectCommand({ Bucket: bucket, Key: prefix ? `${prefix}/${name}` : name, Body: bytes }),
      );
      return true;
    } catch (err) {
      const status = (err as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
      console.error('[archive] off-box storage did not take the copy', err);
      return status !== undefined && status >= 400 && status < 500 ? 'off-box-refused' : 'off-box-unreachable';
    } finally {
      client.destroy();
    }
  }
}
