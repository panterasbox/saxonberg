/**
 * KeyShares — **the archive key as two halves** (archive plan D20): one age
 * X25519 identity split so that the Prime Minister's share and the
 * Archivist's share are both needed to open a copy, and either alone opens
 * nothing (constitution VI.5: no one may open, alter or erase the record
 * alone).
 *
 * Two of two, by XOR: a random pad as long as the identity's text, one half
 * the pad, the other `identity XOR pad`. Either half alone is uniformly
 * random; both give the identity back exactly. Shamir buys nothing at two of
 * two, and encrypting each copy to two nested recipients would leave old
 * copies behind a former Archivist's own key, which a re-split is meant to
 * avoid.
 *
 * A share file is text:
 *
 * ```
 * # saxonberg archive share — keep it secret; alone it opens nothing
 * # seat: archivist
 * # key: 3f9a61c2d04e7b18
 * # split: 7c21e0aa
 * SAXONBERG-ARCHIVE-SHARE-1 <hex>
 * ```
 *
 * `key` is the public key's fingerprint ({@link KeyShares.keyOf}); `split`
 * is random and the same in both halves of one split. Recombining by hand
 * needs only `xxd`: XOR the two hex strings and decode — the result is the
 * `AGE-SECRET-KEY-1…` line the stock `age` CLI reads (deployment.md's
 * runbook).
 *
 * ⚠ The identity exists only in memory: nothing here writes, logs or passes
 * it on. A backend class: the box tool (`scripts/archive.ts`) is its only
 * user, with no world standing.
 */

import { createHash, randomBytes } from 'node:crypto';
import { identityToRecipient } from 'age-encryption';

/** The two seats a share is cut for. */
export type ShareSeat = 'prime-minister' | 'archivist';

/** One half of the archive key. */
export interface KeyShare {
  seat: ShareSeat;
  /** The public key's fingerprint, the same in both halves. */
  key: string;
  /** This split's id, the same in both halves. */
  split: string;
  /** The half itself, hex. */
  hex: string;
}

/** Why two shares did not make a key. */
export type KeySharesFailure =
  | 'share-unreadable'
  | 'same-seat'
  | 'different-key'
  | 'different-split'
  | 'key-mismatch';

/** A refusal from {@link KeyShares} — the tool words it by `code`. */
export class KeySharesError extends Error {
  constructor(readonly code: KeySharesFailure) {
    super(`KeyShares: ${code}`);
    this.name = 'KeySharesError';
  }
}

const MAGIC = 'SAXONBERG-ARCHIVE-SHARE-1';

export class KeyShares {
  private constructor() {}

  /** The public key's fingerprint: the first 16 hex of SHA-256 of `recipient`. */
  static keyOf(recipient: string): string {
    return createHash('sha256').update(recipient, 'utf-8').digest('hex').slice(0, 16);
  }

  /** Split `identity` into the Prime Minister's half and the Archivist's. */
  static async split(
    identity: string,
  ): Promise<{ recipient: string; key: string; pm: KeyShare; archivist: KeyShare }> {
    const recipient = await identityToRecipient(identity);
    const key = KeyShares.keyOf(recipient);
    const split = randomBytes(4).toString('hex');
    const secret = Buffer.from(identity, 'utf-8');
    const pad = randomBytes(secret.length);
    const other = Buffer.alloc(secret.length);
    for (let i = 0; i < secret.length; i++) other[i] = secret[i]! ^ pad[i]!;
    return {
      recipient,
      key,
      pm: { seat: 'prime-minister', key, split, hex: pad.toString('hex') },
      archivist: { seat: 'archivist', key, split, hex: other.toString('hex') },
    };
  }

  /**
   * The identity two halves make. Refuses halves of one seat, of two keys
   * or of two splits, and a result whose public key is not the shares' own.
   */
  static async combine(a: KeyShare, b: KeyShare): Promise<string> {
    if (a.seat === b.seat) throw new KeySharesError('same-seat');
    if (a.key !== b.key) throw new KeySharesError('different-key');
    if (a.split !== b.split) throw new KeySharesError('different-split');
    const x = Buffer.from(a.hex, 'hex');
    const y = Buffer.from(b.hex, 'hex');
    if (x.length === 0 || x.length !== y.length) throw new KeySharesError('share-unreadable');
    const out = Buffer.alloc(x.length);
    for (let i = 0; i < x.length; i++) out[i] = x[i]! ^ y[i]!;
    const identity = out.toString('utf-8');
    let recipient: string;
    try {
      recipient = await identityToRecipient(identity);
    } catch {
      throw new KeySharesError('key-mismatch');
    }
    if (KeyShares.keyOf(recipient) !== a.key) throw new KeySharesError('key-mismatch');
    return identity;
  }

  /** A share file's text. */
  static write(share: KeyShare): string {
    return [
      '# saxonberg archive share — keep it secret; alone it opens nothing',
      `# seat: ${share.seat}`,
      `# key: ${share.key}`,
      `# split: ${share.split}`,
      `${MAGIC} ${share.hex}`,
      '',
    ].join('\n');
  }

  /** Read a share file's text; refuses anything that is not one. */
  static read(text: string): KeyShare {
    const field = (name: string): string | undefined =>
      new RegExp(`^# ${name}: (\\S+)\\s*$`, 'm').exec(text)?.[1];
    const seat = field('seat');
    const key = field('key');
    const split = field('split');
    const hex = new RegExp(`^${MAGIC} ([0-9a-f]+)\\s*$`, 'm').exec(text)?.[1];
    if ((seat !== 'prime-minister' && seat !== 'archivist') || !key || !split || !hex) {
      throw new KeySharesError('share-unreadable');
    }
    return { seat, key, split, hex };
  }
}
