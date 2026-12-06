/**
 * RecordCopy — **the archive's file format**: the one format the server
 * writes nightly and the box tool reads. ⚠ Not `RecordApi` (the per-player
 * frame store and the nightly wipe): the two share a word and nothing else.
 *
 * A copy is `{ format: 1, takenAt, collections, digest }` as **canonical
 * EJSON** (keys sorted, every collection's rows in `_id` order), gzipped,
 * then encrypted in the **age** format to a public key. So:
 *
 *   - the box that writes it holds only the PUBLIC key and cannot read what
 *     it wrote — the private key exists only as two shares, the Prime
 *     Minister's and the Archivist's, held off the box (`KeyShares`);
 *   - `digest` is SHA-256 of the canonical plaintext, inside the envelope:
 *     the drill re-derives it from what it reads back;
 *   - the **fingerprint** `archive` prints is SHA-256 of the ENCRYPTED file,
 *     so anyone holding the file can check it without the key;
 *   - the stock `age` CLI opens it (`age -d -i key.txt archive.age | gunzip`)
 *     — what a recovery ten years on will have.
 *
 * ⚠ Canonical EJSON keeps Mongo's types (an `ObjectId`, a `Date`) through
 * the round trip, so a restored row is the row that was copied.
 *
 * A backend class, outside the mudlib: it imports `zlib`, `crypto` and the
 * age library, and the box tool (`scripts/archive.ts`) needs it with no
 * world standing.
 */

import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { BSON, ObjectId } from 'mongodb';
import { Decrypter, Encrypter } from 'age-encryption';

/** The rows of each collection in a copy. */
export type CopiedCollections = Record<string, Array<Record<string, unknown>>>;

/** What a copy holds once opened. */
export interface OpenedCopy {
  format: 1;
  /** When the copy was made, epoch ms. */
  takenAt: number;
  collections: CopiedCollections;
  /** SHA-256 of the canonical plaintext of `collections`, as sealed. */
  digest: string;
}

/** A sealed copy: the encrypted bytes, their fingerprint, and the plaintext digest. */
export interface SealedCopy {
  bytes: Uint8Array;
  /** SHA-256 of `bytes` — checkable without the key. */
  fingerprint: string;
  /** SHA-256 of the canonical plaintext — checked by the drill. */
  digest: string;
}

export class RecordCopy {
  private constructor() {}

  /** Seal `collections`, taken at `takenAt`, to the age `recipient` (an `age1…` public key). */
  static async seal(
    collections: CopiedCollections,
    recipient: string,
    takenAt: number,
  ): Promise<SealedCopy> {
    const digest = RecordCopy.digestOf(collections);
    const plain = RecordCopy.canonical({ format: 1, takenAt, collections: RecordCopy.ordered(collections), digest });
    const encrypter = new Encrypter();
    encrypter.addRecipient(recipient);
    const bytes = await encrypter.encrypt(gzipSync(Buffer.from(plain, 'utf-8')));
    return { bytes, fingerprint: RecordCopy.sha256(bytes), digest };
  }

  /** Open a sealed copy with the age `identity` (an `AGE-SECRET-KEY-…` private key). */
  static async open(bytes: Uint8Array, identity: string): Promise<OpenedCopy> {
    const decrypter = new Decrypter();
    decrypter.addIdentity(identity);
    const zipped = await decrypter.decrypt(bytes);
    // Relaxed on the way in: numbers come back as numbers (the driver's own
    // shape), while an `ObjectId` and a `Date` keep their types.
    const parsed = BSON.EJSON.parse(gunzipSync(Buffer.from(zipped)).toString('utf-8'), {
      relaxed: true,
    }) as OpenedCopy;
    if (parsed.format !== 1) throw new Error(`RecordCopy: unknown format ${String(parsed.format)}`);
    return parsed;
  }

  /**
   * SHA-256 of the canonical plaintext of `collections` — the same
   * whatever order the rows were read in.
   */
  static digestOf(collections: CopiedCollections): string {
    return RecordCopy.sha256(Buffer.from(RecordCopy.canonical(RecordCopy.ordered(collections)), 'utf-8'));
  }

  /** SHA-256 of `bytes`, hex. */
  static sha256(bytes: Uint8Array): string {
    return createHash('sha256').update(bytes).digest('hex');
  }

  /** Collections by name, each one's rows in `_id` order. */
  private static ordered(collections: CopiedCollections): CopiedCollections {
    const out: CopiedCollections = {};
    for (const name of Object.keys(collections).sort()) {
      // ⚠ A guard: the copy reads raw (`ArchiveStore.readAll`), so `_id`
      // keeps its stored type. A row handed in through `PersistApi.find`
      // carries `_id` as a STRING, and a copy that kept it restored rows
      // `findById` could not find (!778's drive) — so a 24-hex string
      // becomes the ObjectId the database holds.
      const rows = (collections[name] ?? []).map((r) =>
        typeof r._id === 'string' && /^[0-9a-f]{24}$/.test(r._id) ? { ...r, _id: new ObjectId(r._id) } : r,
      );
      out[name] = [...rows].sort((a, b) => {
        // A narrowed record carries no `_id`: the whole row is its key.
        const ka = RecordCopy.canonical(a._id ?? a);
        const kb = RecordCopy.canonical(b._id ?? b);
        return ka < kb ? -1 : ka > kb ? 1 : 0;
      });
    }
    return out;
  }

  /** Canonical EJSON: Mongo's types kept, every object's keys sorted. */
  private static canonical(value: unknown): string {
    const ejson = BSON.EJSON.serialize(value, { relaxed: false });
    return JSON.stringify(RecordCopy.sortKeys(ejson));
  }

  private static sortKeys(value: unknown): unknown {
    if (Array.isArray(value)) return value.map((v) => RecordCopy.sortKeys(v));
    if (value === null || typeof value !== 'object') return value;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = RecordCopy.sortKeys((value as Record<string, unknown>)[key]);
    }
    return out;
  }
}
