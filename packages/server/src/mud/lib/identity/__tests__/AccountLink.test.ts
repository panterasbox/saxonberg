/**
 * AccountLink tests — ciphertext-at-rest, decrypt-on-read, the
 * `applyRefreshedToken` write-back (the grant's own fields only), and the
 * rule that a sign-in never narrows a stored grant (standing plan D31).
 *
 * PersistenceManager is stubbed (no Mongo). The `EncryptedStringMarshaller`
 * singleton is registered in StuffApi via the test helper, and the
 * Document marshaller-resolution seam is wired to StuffApi exactly as
 * `AppBootstrap` does at boot — so `toDocument` / `fromDocument` run the
 * marshaller and we can assert the raw doc holds an envelope, not the
 * plaintext token.
 */

import "../../../../test-bootstrap";
import { spySaveMany } from '../../persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as crypto from 'crypto';
import { AccountLink } from '../AccountLink';
import { Document } from '../../persistence/Document';
import { Marshaller } from '../../persistence/Marshaller';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { StuffApi } from '../../../api/stuff';
import { PersistApi, type BatchWrite } from '../../../api/persist';
import { installEncryptedStringMarshaller } from '../../persistence/__tests__/encrypted-string-marshaller-test-helpers';
import { MixinApi } from '../../../api/mixin';

const VALID_KEY = crypto.randomBytes(32).toString('base64');

interface EnvelopeShape {
  v: number;
  iv: string;
  tag: string;
  ct: string;
}

describe('AccountLink', () => {
  const ORIG = process.env.TOKEN_ENC_KEY;
  let saves: Array<{ collection: string; doc: Record<string, unknown> }>;

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.TOKEN_ENC_KEY = VALID_KEY;
    // The key cache is process-wide (it lives on PersistApi, not on the
    // marshaller instance), so clearAll() no longer drops it. Without
    // this the suite passes only by vitest's per-file module isolation.
    PersistApi._resetEncryptionKeyForTest();
    installEncryptedStringMarshaller();
    // Wire the marshaller-resolution seam to StuffApi (mirrors
    // AppBootstrap). Both sync + async resolvers hit the in-memory
    // registry the helper just populated.
    Document.setMarshallerResolver(
      (path) =>
        StuffApi.findByTemplatePath<Marshaller<unknown, unknown>>(path),
      async (path) =>
        StuffApi.findByTemplatePath<Marshaller<unknown, unknown>>(path)
    );

    saves = [];
    const pm = PersistenceManager.get();
    vi.spyOn(pm, 'save').mockImplementation(async (collection, doc) => {
      saves.push({ collection, doc: doc as Record<string, unknown> });
      return doc._id ? (doc._id as string) : 'tp-inserted';
    });
    spySaveMany(pm);
  });

  afterEach(() => {
    StuffApi.clearAll();
    vi.restoreAllMocks();
    if (ORIG === undefined) delete process.env.TOKEN_ENC_KEY;
    else process.env.TOKEN_ENC_KEY = ORIG;
  });

  function seed(): AccountLink {
    const p = new AccountLink();
    p.userId = 'u-1';
    p.provider = 'twitch';
    p.externalId = '12345';
    p.handle = 'streamer';
    p.displayName = 'Streamer';
    p.emails = ['streamer@example.com'];
    p.purposes = ['login', 'broadcast'];
    p.accessToken = 'access-token-plaintext';
    p.refreshToken = 'refresh-token-plaintext';
    p.expiresAt = 1000;
    p.scopes = ['user:read:email'];
    return p;
  }

  it('collection + persistent fields + marshaller declarations', () => {
    expect(AccountLink.collectionName).toBe('account_links');
    expect(MixinApi.getAllPersistentFields(AccountLink)).toContain('accessToken');
    expect(MixinApi.getAllPersistentFields(AccountLink)).toContain('refreshToken');
    expect(MixinApi.getAllFieldMarshallers(AccountLink).accessToken).toBe(
      '/platform/idea/persistence/EncryptedStringMarshaller'
    );
    expect(MixinApi.getAllFieldMarshallers(AccountLink).refreshToken).toBe(
      '/platform/idea/persistence/EncryptedStringMarshaller'
    );
  });

  it('writes ciphertext (envelope) at rest for the token fields', async () => {
    const p = seed();
    await p.save();

    expect(saves).toHaveLength(1);
    const doc = saves[0]!.doc;
    expect(saves[0]!.collection).toBe('account_links');

    // The token fields are encrypted envelopes, NOT the plaintext.
    const at = doc.accessToken as EnvelopeShape;
    const rt = doc.refreshToken as EnvelopeShape;
    expect(at.v).toBe(1);
    expect(typeof at.ct).toBe('string');
    expect(JSON.stringify(doc)).not.toContain('access-token-plaintext');
    expect(JSON.stringify(doc)).not.toContain('refresh-token-plaintext');
    expect(rt.v).toBe(1);

    // Non-token identity fields stay plaintext.
    expect(doc.handle).toBe('streamer');
    expect(doc.externalId).toBe('12345');
  });

  it('decrypts the token fields transparently on read', async () => {
    const p = seed();
    await p.save();
    const storedDoc = { ...saves[0]!.doc, _id: 'tp-1' };

    const pm = PersistenceManager.get();
    vi.spyOn(pm, 'findById').mockResolvedValue(storedDoc);

    const loaded = await AccountLink.findById('tp-1');
    expect(loaded).not.toBeNull();
    expect(loaded!.accessToken).toBe('access-token-plaintext');
    expect(loaded!.refreshToken).toBe('refresh-token-plaintext');
    expect(loaded!.handle).toBe('streamer');
    expect(loaded!.scopes).toEqual(['user:read:email']);
  });

  it('applyRefreshedToken re-encrypts the rotated token (onRefresh write-back)', async () => {
    const p = seed();
    p._id = 'tp-1';
    await p.save();
    const batches: Array<{ collection: string; writes: readonly BatchWrite[] }> = [];
    vi.spyOn(PersistApi, 'saveMany').mockImplementation(async (collection, writes) => {
      batches.push({ collection, writes });
      return writes.length;
    });

    await p.applyRefreshedToken({
      accessToken: 'rotated-access',
      refreshToken: 'rotated-refresh',
      expiresAt: 5000,
      scopes: ['user:read:email'],
    });

    expect(batches).toHaveLength(1);
    expect(batches[0]!.collection).toBe('account_links');
    const write = batches[0]!.writes[0]!;
    // Only the grant's own fields are written, keyed on the identity and
    // never inserting — not the whole row from a possibly stale read (P24).
    expect(write.key).toEqual(['provider', 'externalId']);
    expect(write.insert).toBe(false);
    const doc = write.doc;
    expect(Object.keys(doc).sort()).toEqual(
      ['accessToken', 'expiresAt', 'externalId', 'provider', 'refreshToken', 'scopes', 'updatedAt'],
    );
    expect((doc.accessToken as EnvelopeShape).v).toBe(1);
    expect(JSON.stringify(doc)).not.toContain('rotated-access');
    expect(JSON.stringify(doc)).not.toContain('rotated-refresh');
    expect(doc.expiresAt).toBe(5000);

    // And reading it back yields the rotated plaintext.
    const pm = PersistenceManager.get();
    vi.spyOn(pm, 'findById').mockResolvedValue({ ...doc, _id: 'tp-1' });
    const reloaded = await AccountLink.findById('tp-1');
    expect(reloaded!.accessToken).toBe('rotated-access');
    expect(reloaded!.refreshToken).toBe('rotated-refresh');
  });

  it('a sign-in never narrows a stored grant; a wider one replaces it', () => {
    const p = seed();
    p.scopes = ['user:read:email', 'user:write:chat', 'moderator:read:followers'];
    // A plain sign-in: the identity scope only — the stored tokens stay.
    p.takeGrant({ accessToken: 'login-a', refreshToken: 'login-r', expiresAt: 9, scopes: ['user:read:email'] });
    expect(p.accessToken).toBe('access-token-plaintext');
    expect(p.scopes).toEqual(['user:read:email', 'user:write:chat', 'moderator:read:followers']);
    // A re-consent that carries them all and more replaces it.
    p.takeGrant({
      accessToken: 'wide-a',
      refreshToken: 'wide-r',
      expiresAt: 9,
      scopes: ['user:read:email', 'user:write:chat', 'moderator:read:followers', 'user:read:chat'],
    });
    expect(p.accessToken).toBe('wide-a');
    expect(p.hasScope('user:read:chat')).toBe(true);
  });

  it('a link with no stored token takes whatever it is given', () => {
    const p = new AccountLink();
    p.takeGrant({ accessToken: 'a', refreshToken: 'r', expiresAt: 1, scopes: ['read_user'] });
    expect(p.refreshToken).toBe('r');
    expect(p.isFor('contribution')).toBe(false);
  });
});
