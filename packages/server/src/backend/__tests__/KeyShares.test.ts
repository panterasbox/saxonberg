/**
 * The archive key as two halves (archive plan D20): both halves give the
 * key back exactly; one half, two halves of one seat, or halves of two
 * different splits never do.
 */

import { describe, it, expect } from 'vitest';
import { generateX25519Identity, identityToRecipient } from 'age-encryption';
import { KeyShares, KeySharesError } from '../KeyShares';

async function refusal(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (err) {
    if (err instanceof KeySharesError) return err.code;
    throw err;
  }
  throw new Error('expected a refusal');
}

describe('KeyShares', () => {
  it('split then combine gives the identity back exactly, in either order', async () => {
    const identity = await generateX25519Identity();
    const { pm, archivist, recipient, key } = await KeyShares.split(identity);
    expect(recipient).toBe(await identityToRecipient(identity));
    expect(key).toBe(KeyShares.keyOf(recipient));
    expect(await KeyShares.combine(pm, archivist)).toBe(identity);
    expect(await KeyShares.combine(archivist, pm)).toBe(identity);
  });

  it('a half alone is not the identity, and neither half contains it', async () => {
    const identity = await generateX25519Identity();
    const { pm, archivist } = await KeyShares.split(identity);
    const plainHex = Buffer.from(identity, 'utf-8').toString('hex');
    expect(pm.hex).not.toBe(plainHex);
    expect(archivist.hex).not.toBe(plainHex);
    expect(KeyShares.write(pm)).not.toContain(identity);
    expect(KeyShares.write(archivist)).not.toContain(identity);
  });

  it('refuses two halves of one seat', async () => {
    const { pm } = await KeyShares.split(await generateX25519Identity());
    expect(await refusal(KeyShares.combine(pm, pm))).toBe('same-seat');
  });

  it('refuses halves of two splits of the same key', async () => {
    const identity = await generateX25519Identity();
    const first = await KeyShares.split(identity);
    const second = await KeyShares.split(identity);
    expect(await refusal(KeyShares.combine(first.pm, second.archivist))).toBe('different-split');
  });

  it('refuses halves of two different keys', async () => {
    const a = await KeyShares.split(await generateX25519Identity());
    const b = await KeyShares.split(await generateX25519Identity());
    expect(await refusal(KeyShares.combine(a.pm, b.archivist))).toBe('different-key');
  });

  it('refuses a result whose public key is not the shares\' own', async () => {
    const { pm, archivist } = await KeyShares.split(await generateX25519Identity());
    const tampered = { ...archivist, hex: archivist.hex.replace(/^../, (h) => (h === '00' ? '01' : '00')) };
    expect(await refusal(KeyShares.combine(pm, tampered))).toBe('key-mismatch');
  });

  it('a share file reads back as the share it was written from', async () => {
    const { archivist } = await KeyShares.split(await generateX25519Identity());
    const text = KeyShares.write(archivist);
    expect(text).toContain('# seat: archivist');
    expect(KeyShares.read(text)).toEqual(archivist);
  });

  it('refuses a file that is not a share', () => {
    expect(() => KeyShares.read('AGE-SECRET-KEY-1ABC\n')).toThrow(KeySharesError);
  });
});
