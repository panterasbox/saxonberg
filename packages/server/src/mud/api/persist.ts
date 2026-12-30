/**
 * PersistApi — the single, call-security-decorated chokepoint over the
 * MongoDB `PersistenceManager`.
 *
 * `PersistenceManager` is an **ungated process singleton**: reaching it
 * via `PersistenceManager.get()` from domain / logic code bypasses the
 * security layer entirely. This facade is the sanctioned surface — all
 * non-framework persistence access flows through here, where it picks up
 * the Api security treatment (`decorateApiClass`).
 *
 * The lockdown is enforced by **`lint:pm`** (`scripts/check-pm-access.ts`,
 * CI-gating): `PersistenceManager.get()` is forbidden everywhere except
 *   - the backend (`backend/**`) — it owns PM's lifecycle (connect /
 *     seed / hooks),
 *   - `api/hot-reload` — the HMR hook-manifest reload (PM lifecycle, not
 *     data),
 *   - this facade, and tests.
 *
 * The anticipated `Document` migration has landed: `lib/persistence/
 * Document` and `lib/stuff/Template` used to hold the last framework
 * carve-out and now route through here, so **the mudlib has no other
 * path to persistence at all**. The import boundary
 * (docs/architecture.md) is what closed it — a mudlib module may not
 * import `backend/` under any justification.
 *
 * This face also owns **encrypt-at-rest** ({@link PersistApi.sealString} /
 * {@link PersistApi.unsealString}), for the same reason: `crypto` is
 * outside `src/mud/`, and `EncryptedStringMarshaller` is the field-level
 * adapter over these two — and the **keyed digest** a stored key is made
 * with when the row must not name what it keys ({@link PersistApi.keyedDigest},
 * a secret, changeable ballot's slip — privacy-holes D9).
 *
 * ⭐⭐ **Closed to `eval`** (privacy-holes D1): the class policy refuses a
 * call whose caller is an `EvalScript` — eval'd code, reads and writes
 * alike, including `row.constructor.find(…)` on a record an Api handed
 * back. Every kernel caller arrives from another frame (an Api, a logic
 * singleton, a Stuff's method), so nothing else is refused. The caller is
 * the script because the sandbox runs inside `EvalScript.enterSandbox`.
 * Pack code is held by a census gate instead (`lint:record-reads`), since
 * a caller policy cannot tell a pack class inheriting a kernel read from
 * the kernel.
 */

import * as crypto from 'crypto';
import { PersistenceManager } from '../../backend/PersistenceManager';
import type {
  BatchWrite,
  FindOptions,
  PersistStats,
} from '../../backend/PersistenceManager';
import { SecurityApi } from './security';
import { CallSecurity, TestOnly } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import { Unavailable } from '../lib/errors';

export type { BatchWrite, FindOptions, PersistStats };

/**
 * Stored shape for an encrypted string field. A structured object (not a
 * concatenated blob) so the field stays greppable in Mongo, and the
 * version tag supports a future re-key / algorithm migration.
 */
export interface EncryptedEnvelope {
  /** Format version (for future re-key / algorithm migration). */
  v: 1;
  /** Base64-encoded 12-byte GCM nonce, fresh per seal. */
  iv: string;
  /** Base64-encoded 16-byte GCM authentication tag. */
  tag: string;
  /** Base64-encoded ciphertext. */
  ct: string;
}

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const KEY_BYTES = 32;

/**
 * Decoded 32-byte key, cached after the first successful load. Module
 * scope holds only the `null` initialiser; the load is lazy.
 */
let cachedKey: Buffer | null = null;

/**
 * Load + validate `TOKEN_ENC_KEY` once, lazily. Accepts base64 or hex;
 * both must decode to exactly 32 bytes. Throws a clear, key-free error
 * on absence or wrong length. Lazy so environments that never touch an
 * encrypted field (CI without Twitch, the Google-only suite) boot
 * without the key.
 */
function encryptionKey(): Buffer {
  if (cachedKey) return cachedKey;
  const raw = process.env.TOKEN_ENC_KEY;
  if (!raw) {
    throw new Error(
      'PersistApi: TOKEN_ENC_KEY is not set — cannot encrypt/decrypt ' +
        'token fields. Set a 32-byte key (e.g. `openssl rand -base64 32`).'
    );
  }
  let key = Buffer.from(raw, 'base64');
  if (key.length !== KEY_BYTES && /^[0-9a-fA-F]+$/.test(raw)) {
    const hex = Buffer.from(raw, 'hex');
    if (hex.length === KEY_BYTES) key = hex;
  }
  if (key.length !== KEY_BYTES) {
    throw new Error(
      `PersistApi: TOKEN_ENC_KEY must decode to ${KEY_BYTES} bytes ` +
        `(got ${key.length}). Generate with \`openssl rand -base64 32\`.`
    );
  }
  cachedKey = key;
  return key;
}

/**
 * The keyed-digest key, derived from `SESSION_SECRET` on first use and
 * cached (module scope holds only the `null` initialiser). `SESSION_SECRET`
 * because it is the one secret every boot requires (`index.ts`);
 * `TOKEN_ENC_KEY` is absent from dev, CI and test worlds.
 */
let cachedDigestKey: Buffer | null = null;

/**
 * Derive the keyed-digest key once, lazily: HKDF-SHA256 over
 * `SESSION_SECRET`, so the digest key is never the session secret itself.
 * Throws a clear, key-free error when the secret is absent (P3).
 */
function digestKey(): Buffer {
  if (cachedDigestKey) return cachedDigestKey;
  const raw = process.env.SESSION_SECRET;
  if (!raw) {
    throw new Error(
      'PersistApi: SESSION_SECRET is not set — cannot make a keyed digest.'
    );
  }
  cachedDigestKey = Buffer.from(
    crypto.hkdfSync('sha256', raw, '', 'saxonberg keyed digest v1', KEY_BYTES)
  );
  return cachedDigestKey;
}

/** The Mongo driver's errors that mean the records cannot be reached. */
const OUTAGE_ERRORS: ReadonlySet<string> = new Set([
  'MongoNetworkError',
  'MongoNetworkTimeoutError',
  'MongoServerSelectionError',
  'MongoNotConnectedError',
  'MongoPoolClearedError',
  'MongoTopologyClosedError',
]);

/** Staged outages left (`failNext`) — a test world's seam, never the game's. */
let stagedOutages = 0;

/**
 * ⭐⭐ Every read and write goes through here (failure-model D8): a lost
 * connection to the records is converted to {@link Unavailable} — *not
 * now, try again*, a refusal the player is told and a script may handle
 * — with the driver's error as its cause. Nothing else is converted: a
 * write conflict or a bad query stays a bug. Module-private (not a
 * `#`-static) so the class can carry its eval policy as a class decorator.
 */
async function reach<T>(run: () => Promise<T>): Promise<T> {
  if (stagedOutages > 0) {
    stagedOutages--;
    throw new Unavailable('the records', { cause: new Error('a staged outage (PersistApi.failNext)') });
  }
  try {
    return await run();
  } catch (err) {
    if (isOutage(err)) {
      throw new Unavailable('the records', { cause: err, message: err instanceof Error ? err.message : String(err) });
    }
    throw err;
  }
}

/** The driver's connectivity failures, by name — and the manager's own "not connected". */
function isOutage(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (OUTAGE_ERRORS.has(err.name)) return true;
  return err.message.startsWith('PersistenceManager: Not connected');
}

@CallSecurity(SecurityPolicies.Not(SecurityPolicies.FromModule('/platform/idea/EvalScript')))
export class PersistApi {
  /**
   * Drop the memoised keys — `TOKEN_ENC_KEY`'s and the keyed digest's —
   * forcing the next seal, unseal or digest to re-read `process.env`.
   * Test-only seam: the keys are process-wide config, so the caches are
   * process-wide too, and a suite that mutates the env between cases has
   * to invalidate them.
   *
   * @internal
   */
  static _resetEncryptionKeyForTest(): void {
    cachedKey = null;
    cachedDigestKey = null;
  }

  /**
   * ⭐ A keyed digest of `value` for `purpose` — HMAC-SHA256, hex, under a
   * key derived from `SESSION_SECRET` (privacy-holes D9). The same purpose
   * and value always give the same digest, so a row can be found again by
   * it; without the server's secret nobody can compute it, so the row does
   * not name what it keys. `purpose` separates uses: one value digested for
   * two purposes gives two unrelated digests.
   *
   * ⚠ Rotating `SESSION_SECRET` changes every digest — a key made before
   * no longer finds its row. Throws, naming no key material, when the
   * secret is not set; throws on an empty purpose.
   *
   * ⭐ Gated to its one caller, the vote logic (D101): a digest under the
   * server's secret is an oracle — anyone who may compute one can pair an
   * account with an open secret ballot's slip.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/VoteLogic#VoteLogic'))
  static keyedDigest(purpose: string, value: string): string {
    if (typeof purpose !== 'string' || purpose === '') {
      throw new TypeError('PersistApi.keyedDigest expects a purpose');
    }
    if (typeof value !== 'string') {
      throw new TypeError('PersistApi.keyedDigest expects a string value');
    }
    return crypto
      .createHmac('sha256', digestKey())
      .update(`${purpose}\u0000${value}`, 'utf8')
      .digest('hex');
  }

  /**
   * ⭐ The fingerprint of a stored thing's preimage — the first `digits`
   * hex digits of its sha256 (cms D6: a `ContentVersion`). Unkeyed, so it
   * is no oracle: it names a stored thing's state, never who wrote it, and
   * anyone who may read the thing could compute it. Here because `crypto`
   * is outside `src/mud/` and only the Api tier may import it — the
   * `sealString` precedent: a fingerprint of what is stored is this
   * subsystem's face.
   */
  @CallSecurity(SecurityPolicies.Not(SecurityPolicies.FromModule('/platform/idea/EvalScript')))
  static fingerprint(preimage: string, digits: number): string {
    return crypto.createHash('sha256').update(preimage).digest('hex').slice(0, digits);
  }

  /**
   * Encrypt a string for storage — AES-256-GCM under `TOKEN_ENC_KEY`,
   * with a fresh random IV per call. Plaintext lives only in memory;
   * Mongo only ever sees the {@link EncryptedEnvelope}.
   *
   * The cipher lives here because `crypto` is outside `src/mud/` and
   * only the Api tier may import it (docs/architecture.md § The import
   * boundary). Encrypt-at-rest is a persistence concern, so this is its
   * subsystem's face — `EncryptedStringMarshaller` is the field-level
   * adapter over it. (A standalone `CryptoApi` was considered and
   * rejected; see that marshaller's class docs.)
   */
  static sealString(plaintext: string): EncryptedEnvelope {
    if (typeof plaintext !== 'string') {
      throw new TypeError('PersistApi.sealString expects a string');
    }
    const iv = crypto.randomBytes(IV_BYTES);
    const cipher = crypto.createCipheriv(ALGORITHM, encryptionKey(), iv);
    const ct = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    return {
      v: 1,
      iv: iv.toString('base64'),
      tag: cipher.getAuthTag().toString('base64'),
      ct: ct.toString('base64'),
    };
  }

  /**
   * Inverse of {@link PersistApi.sealString}. Throws a deliberately
   * detail-free error on authentication failure (tampered ciphertext,
   * IV or tag, or the wrong key) — the underlying message could leak
   * key or ciphertext detail.
   */
  static unsealString(envelope: EncryptedEnvelope): string {
    // Resolved OUTSIDE the try: a missing or wrong-length TOKEN_ENC_KEY is
    // an operator error and must keep its own diagnostic. Folding it into
    // the catch below would rebrand "you forgot the env var" as "the
    // ciphertext was tampered with" and send the reader after a phantom
    // data corruption.
    const key = encryptionKey();
    try {
      const decipher = crypto.createDecipheriv(
        ALGORITHM,
        key,
        Buffer.from(envelope.iv, 'base64')
      );
      decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
      const pt = Buffer.concat([
        decipher.update(Buffer.from(envelope.ct, 'base64')),
        decipher.final(),
      ]);
      return pt.toString('utf8');
    } catch {
      throw new Error(
        'PersistApi: token decryption failed (tampered or wrong key).'
      );
    }
  }

  /**
   * ⭐ Make the next `calls` reads or writes through this door fail as an
   * outage would (failure-model D8) — what a test world stages to see the
   * `unavailable` refusal end to end.
   */
  @TestOnly('Nothing in the game takes the records offline.')
  static failNext(calls = 1): void {
    stagedOutages = Math.max(0, Math.trunc(calls));
  }


  /** Whether the Mongo connection is live (the no-op-when-offline guard). */
  static isConnected(): boolean {
    return PersistenceManager.get().isConnected();
  }

  /**
   * Resolve when the database has had nothing in flight for `quietMs`, or
   * `false` after `timeoutMs` — what a test-world clock jump waits on
   * (`TestHarnessApi.advanceClock`) so the next jump does not stack on
   * this one's backlog.
   */
  static whenQuiet(quietMs = 500, timeoutMs = 300_000): Promise<boolean> {
    return PersistenceManager.get().whenQuiet(quietMs, timeoutMs);
  }

  /**
   * The database's numbers: the pool (in use, waiting, how often a
   * request waited and for how long), round trips, and op counts and time
   * per `<op> <collection>` — cumulative since boot except the two
   * right-now pool figures. `/stats` serves it as `db`; see
   * `PersistenceManager.stats()`.
   */
  static dbStats(): PersistStats {
    return PersistenceManager.get().stats();
  }

  /** Documents in `collection` matching `query`, optionally sorted/limited. */
  static async find(
    collection: string,
    query: Record<string, unknown>,
    options?: FindOptions
  ): Promise<Record<string, unknown>[]> {
    return reach(() => PersistenceManager.get().find(collection, query, options));
  }

  /** How many documents in `collection` match `query` — counted there, none fetched. */
  @CallSecurity(SecurityPolicies.Not(SecurityPolicies.FromModule('/platform/idea/EvalScript')))
  static async count(collection: string, query: Record<string, unknown>): Promise<number> {
    return reach(() => PersistenceManager.get().count(collection, query));
  }

  /** The distinct values of `field` across `collection`. */
  static async distinct(collection: string, field: string): Promise<unknown[]> {
    return reach(() => PersistenceManager.get().distinct(collection, field));
  }

  /** One document by Mongo `_id`, or `null`. */
  static async findById(
    collection: string,
    id: string
  ): Promise<Record<string, unknown> | null> {
    return reach(() => PersistenceManager.get().findById(collection, id));
  }

  /** Upsert `doc` into `collection`; returns its id. */
  static async save(
    collection: string,
    doc: Record<string, unknown>
  ): Promise<string> {
    return reach(() => PersistenceManager.get().save(collection, doc));
  }

  /**
   * ⭐ Write many rows of `collection` in ONE round trip — each
   * {@link BatchWrite} keyed (update-or-insert by named fields, or a
   * partial update with `insert: false`), by `_id`, or an insert. Returns
   * the rows written or matched. ⚠ Refused on a collection with an
   * around-save hook (`BatchOnHookedCollectionError`), before anything is
   * sent; the sandbox policy is the same as `save`'s. A `Document` makes
   * its write with `toBatchWrite()`. See `PersistenceManager.saveMany`.
   */
  static async saveMany(
    collection: string,
    writes: readonly BatchWrite[]
  ): Promise<number> {
    return PersistenceManager.get().saveMany(collection, writes);
  }

  /** Delete the document with `id` from `collection`. */
  static async delete(collection: string, id: string): Promise<void> {
    return reach(() => PersistenceManager.get().delete(collection, id));
  }

  /**
   * Delete every document in `collection` matching `filter`; returns the
   * delete count. Bulk maintenance — ⚠ refused on a collection with an
   * around-delete hook (`BatchOnHookedCollectionError`), before anything
   * is sent (see `PersistenceManager.deleteMany`).
   */
  static async deleteMany(
    collection: string,
    filter: Record<string, unknown>
  ): Promise<number> {
    return reach(() => PersistenceManager.get().deleteMany(collection, filter));
  }
}

SecurityApi.decorateApiClass(PersistApi);
