/**
 * The archive's copy format: sealed to a public key,
 * opened only with the private one, types kept, the digest stable whatever
 * order the rows were read in — and readable by the stock `age` CLI.
 */

import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { ObjectId } from 'mongodb';
import { generateX25519Identity, identityToRecipient } from 'age-encryption';
import { RecordCopy } from '../RecordCopy';

const ROWS = {
  users: [
    { _id: new ObjectId('64b000000000000000000002'), playerIds: ['p-2'], createdAt: new Date(2) },
    { _id: new ObjectId('64b000000000000000000001'), playerIds: ['p-1'], createdAt: new Date(1) },
  ],
  renown_events: [{ _id: 'r-1', subject: '/platform/agent/Avatar/p-1', weight: 3 }],
};

function hasAge(): boolean {
  try {
    execFileSync('age', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

describe('the copy', () => {
  it('opens with the private key and gives back the rows, types and all', async () => {
    const identity = await generateX25519Identity();
    const sealed = await RecordCopy.seal(ROWS, await identityToRecipient(identity), 1234);
    const opened = await RecordCopy.open(sealed.bytes, identity);
    expect(opened.takenAt).toBe(1234);
    expect(opened.digest).toBe(sealed.digest);
    expect(opened.collections.users![0]!._id).toBeInstanceOf(ObjectId);
    expect(opened.collections.users![0]!.createdAt).toBeInstanceOf(Date);
    expect(RecordCopy.digestOf(opened.collections)).toBe(sealed.digest);
  });

  it('is not readable without the key: not JSON, not gzip', async () => {
    const identity = await generateX25519Identity();
    const sealed = await RecordCopy.seal(ROWS, await identityToRecipient(identity), 1);
    const text = Buffer.from(sealed.bytes).toString('utf-8');
    expect(() => JSON.parse(text)).toThrow();
    expect(() => gunzipSync(Buffer.from(sealed.bytes))).toThrow();
    expect(text).not.toContain('p-1');
    const other = await generateX25519Identity();
    await expect(RecordCopy.open(sealed.bytes, other)).rejects.toThrow();
  });

  it('a 24-hex STRING _id comes back a string (the copy keeps every stored type)', async () => {
    const identity = await generateX25519Identity();
    const rows = { keyed: [{ _id: '64b0000000000000000000ff', v: 1 }] };
    const opened = await RecordCopy.open((await RecordCopy.seal(rows, await identityToRecipient(identity), 1)).bytes, identity);
    expect(opened.collections.keyed![0]!._id).toBe('64b0000000000000000000ff');
  });

  it('the digest is the same whatever order the rows were read in', () => {
    const shuffled = { renown_events: ROWS.renown_events, users: [...ROWS.users].reverse() };
    expect(RecordCopy.digestOf(shuffled)).toBe(RecordCopy.digestOf(ROWS));
  });

  it('the fingerprint is the encrypted file\'s, checkable without the key', async () => {
    const identity = await generateX25519Identity();
    const sealed = await RecordCopy.seal(ROWS, await identityToRecipient(identity), 1);
    expect(sealed.fingerprint).toBe(RecordCopy.sha256(sealed.bytes));
    expect(sealed.fingerprint).toMatch(/^[0-9a-f]{64}$/);
  });

  it.skipIf(!hasAge())('⭐ the stock `age` CLI opens it (a recovery with nothing but age and gunzip)', async () => {
    const identity = await generateX25519Identity();
    const sealed = await RecordCopy.seal(ROWS, await identityToRecipient(identity), 77);
    const dir = mkdtempSync(join(tmpdir(), 'record-copy-'));
    writeFileSync(join(dir, 'key.txt'), `${identity}\n`);
    writeFileSync(join(dir, 'record.age'), sealed.bytes);
    const zipped = execFileSync('age', ['-d', '-i', join(dir, 'key.txt'), join(dir, 'record.age')]);
    const plain = JSON.parse(gunzipSync(zipped).toString('utf-8')) as { takenAt: { $numberLong?: string } | number; digest: string };
    expect(plain.digest).toBe(sealed.digest);
  });
});
