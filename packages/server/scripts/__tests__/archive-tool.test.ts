/**
 * The Record's box tool (durable-record W3, D12–D13): a restore inserts
 * only what is missing and never overwrites; a drill reads back what it
 * restored and compares the sealed digest — and a tampered copy fails it.
 * Over a small in-memory stand-in for a database; the drive runs the tool
 * against the real one (steps 9 and 10).
 */

import { describe, it, expect } from 'vitest';
import { ObjectId, type Db } from 'mongodb';
import { generateX25519Identity, identityToRecipient } from 'age-encryption';
import { RecordCopy } from '../../src/backend/RecordCopy';
import { readBack, restoreInto, uniqueKeysOf } from '../archive';

/** Just enough of `Db` for the tool: findOne by equality, insertOne, find().toArray(). */
function fakeDb(seed: Record<string, Array<Record<string, unknown>>> = {}): Db & { rows: typeof seed } {
  const rows: Record<string, Array<Record<string, unknown>>> = JSON.parse(JSON.stringify({})) as never;
  for (const [k, v] of Object.entries(seed)) rows[k] = v.map((r) => ({ ...r }));
  const eq = (a: unknown, b: unknown) =>
    a instanceof ObjectId && b instanceof ObjectId ? a.equals(b) : JSON.stringify(a) === JSON.stringify(b);
  const db = {
    rows,
    collection(name: string) {
      rows[name] ??= [];
      const b = rows[name]!;
      return {
        findOne: async (f: Record<string, unknown>) => b.find((r) => Object.entries(f).every(([k, v]) => eq(r[k], v))) ?? null,
        insertOne: async (doc: Record<string, unknown>) => {
          const row = { ...doc };
          row._id ??= new ObjectId();
          b.push(row);
          return { insertedId: row._id };
        },
        find: () => ({ toArray: async () => b.map((r) => ({ ...r })) }),
      };
    },
  };
  return db as unknown as Db & { rows: typeof seed };
}

const NEWER_NAME = 'Wren (renamed since the copy)';

const COPY = {
  users: [
    { _id: new ObjectId('64b000000000000000000001'), playerIds: ['p-1'], googleProfileId: 'g-1' },
    { _id: new ObjectId('64b000000000000000000002'), playerIds: ['p-2'], googleProfileId: 'g-2' },
  ],
  holder_snapshots: [
    { scope: '/platform/agent/Avatar/p-1', owner: '/platform/agent/Avatar/p-1', writtenAt: 5, shed: true,
      state: { NamedMixin: { fields: { name: 'Wren' } } } },
  ],
};

describe('restore — insert what is missing, never overwrite (D12)', () => {
  it('puts back every row into an empty database', async () => {
    const db = fakeDb();
    const r = await restoreInto(db, COPY, uniqueKeysOf());
    expect(r).toEqual({ restored: { users: 2, holder_snapshots: 1 }, skipped: 0 });
  });

  it('leaves a present row alone — by _id, and by a unique key — and never changes it', async () => {
    const db = fakeDb({
      users: [{ _id: new ObjectId('64b000000000000000000001'), playerIds: ['p-1', 'p-9'], googleProfileId: 'g-1' }],
      holder_snapshots: [{ scope: '/platform/agent/Avatar/p-1', owner: '/platform/agent/Avatar/p-1',
        state: { NamedMixin: { fields: { name: NEWER_NAME } } } }],
    });
    const r = await restoreInto(db, COPY, uniqueKeysOf());
    expect(r.restored).toEqual({ users: 1, holder_snapshots: 0 });
    expect(r.skipped).toBe(2);
    // ⭐ The newer record stands: a restore never undoes a later act.
    expect(db.rows.users![0]!.playerIds).toEqual(['p-1', 'p-9']);
    expect(JSON.stringify(db.rows.holder_snapshots)).toContain(NEWER_NAME);
  });

  it('run twice, the second puts back nothing', async () => {
    const db = fakeDb();
    await restoreInto(db, COPY, uniqueKeysOf());
    const again = await restoreInto(db, COPY, uniqueKeysOf());
    expect(again.restored).toEqual({ users: 0, holder_snapshots: 0 });
    expect(again.skipped).toBe(3);
  });

  it('knows each collection\'s unique keys from its schema doc', () => {
    const keys = uniqueKeysOf();
    expect(keys.holder_snapshots).toContainEqual(['scope', 'owner']);
  });
});

describe('the drill — restore, read back, compare (D13)', () => {
  it('a sound copy reads back to its sealed digest', async () => {
    const identity = await generateX25519Identity();
    const sealed = await RecordCopy.seal(COPY, await identityToRecipient(identity), 1);
    const opened = await RecordCopy.open(sealed.bytes, identity);
    const scratch = fakeDb();
    await restoreInto(scratch, opened.collections, {});
    expect(RecordCopy.digestOf(await readBack(scratch, opened.collections))).toBe(opened.digest);
  });

  it('⭐ a tampered copy fails the drill', async () => {
    const identity = await generateX25519Identity();
    const sealed = await RecordCopy.seal(COPY, await identityToRecipient(identity), 1);
    const opened = await RecordCopy.open(sealed.bytes, identity);
    // Someone edits a row inside the copy; the digest sealed with it no longer matches.
    opened.collections.users![0]!.playerIds = ['p-1', 'p-intruder'];
    const scratch = fakeDb();
    await restoreInto(scratch, opened.collections, {});
    expect(RecordCopy.digestOf(await readBack(scratch, opened.collections))).not.toBe(opened.digest);
  });
});
