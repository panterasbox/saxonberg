/**
 * AccessToken — the value over one `access-token` document (the MCP build):
 * `covers` is segment-wise, scopes answer `allows`, expiry is a moment, and
 * the words the `token` verb tells are real dates in UTC.
 */

import { describe, it, expect } from 'vitest';
import { AccessToken, type AccessTokenRecord } from '../AccessToken';

const JAN_12 = Date.UTC(2027, 0, 12, 9, 0, 0);

function token(over: Partial<AccessTokenRecord> = {}): AccessToken {
  return new AccessToken('a'.repeat(64), {
    playerId: 'ana',
    userId: 'u-ana',
    name: 'laptop',
    scopes: ['read', 'write:content', 'run'],
    extent: '/test/lot-7',
    issuedAt: JAN_12 - 30 * 86_400_000,
    expiresAt: JAN_12,
    lastUsedAt: null,
    revokedAt: null,
    ...over,
  });
}

describe('AccessToken', () => {
  it('covers its extent segment-wise: /test/lot-7 does not cover /test/lot-70', () => {
    const t = token();
    expect(t.covers('/test/lot-7')).toBe(true);
    expect(t.covers('/test/lot-7/thing/bench')).toBe(true);
    expect(t.covers('/test/lot-70')).toBe(false);
    expect(t.covers('/world')).toBe(false);
    expect(token({ extent: null }).covers('/anything/at/all')).toBe(true);
    expect(token({ extent: '/' }).covers('/world')).toBe(true);
  });

  it('allows exactly its scopes', () => {
    const t = token();
    expect(t.allows('read')).toBe(true);
    expect(t.allows('run')).toBe(true);
    expect(t.allows('write:source')).toBe(false);
    expect(t.allows('write:document')).toBe(false);
  });

  it('expires at its moment; revoked is a stamp', () => {
    const t = token();
    expect(t.isExpired(JAN_12 - 1)).toBe(false);
    expect(t.isExpired(JAN_12)).toBe(true);
    expect(t.isRevoked()).toBe(false);
    expect(token({ revokedAt: 1 }).isRevoked()).toBe(true);
  });

  it('words its expiry as a real date in UTC, and its last use', () => {
    const t = token();
    expect(t.expiryDate()).toBe('12 January');
    expect(t.expiryWords(JAN_12 - 1)).toBe('until 12 January');
    expect(t.expiryWords(JAN_12 + 1)).toBe('expired 12 January');
    expect(t.lastUsedWords(JAN_12)).toBe('never used');
    const used = token({ lastUsedAt: JAN_12 - 3 * 60_000 });
    expect(used.lastUsedWords(JAN_12)).toBe('last used 3 minutes ago');
    expect(used.lastUsedWords(JAN_12 - 2 * 60_000)).toBe('last used 1 minute ago');
    expect(token({ lastUsedAt: JAN_12 - 12 * 86_400_000 }).lastUsedWords(JAN_12)).toBe('last used 12 days ago');
    expect(token({ lastUsedAt: JAN_12 - 5 * 3_600_000 }).lastUsedWords(JAN_12)).toBe('last used 5 hours ago');
    expect(t.scopeWords()).toBe('read, write:content, run');
    expect(t.extentWords()).toBe('/test/lot-7');
    expect(token({ extent: null }).extentWords()).toBe('everywhere');
  });

  it('stops work it began with the Stopped: rows — the expiry as the stop line says it, "Dec 30" (cms D9)', () => {
    const DEC_30 = Date.UTC(2026, 11, 30, 18, 0, 0);
    const t = token({ expiresAt: DEC_30 });
    expect(t.stopRefusal(DEC_30 - 1)).toBeNull();
    const expired = t.stopRefusal(DEC_30);
    expect(expired?.reason).toBe('token-stopped-expired');
    expect(expired?.facts).toEqual({ name: 'laptop', date: 'Dec 30' });
    // The door's own refusal keeps its date as it shipped.
    expect(t.refusal(null, null, DEC_30)?.facts).toEqual({ name: 'laptop', date: '30 December' });
    const revoked = token({ revokedAt: 1 }).stopRefusal(JAN_12 - 1);
    expect(revoked?.reason).toBe('token-stopped-revoked');
    expect(revoked?.facts).toEqual({ name: 'laptop' });
  });

  it('marks an act with its name, grant and id — never the secret — frozen (cms D22)', () => {
    const mark = token().toMark();
    expect(mark).toMatchObject({
      id: 'a'.repeat(64),
      token: 'laptop',
      scopes: ['read', 'write:content', 'run'],
      extent: '/test/lot-7',
    });
    expect(Object.keys(mark).sort()).toEqual(['allows', 'bounded', 'covers', 'extent', 'id', 'refusal', 'scopes', 'token']);
    expect(Object.isFrozen(mark)).toBe(true);
    expect(Object.isFrozen(mark.scopes)).toBe(true);
  });

  it('the mark answers with the token\'s own rules: scope first, then extent', () => {
    const mark = token().toMark();
    expect(mark.allows('write:content')).toBe(true);
    expect(mark.allows('write:source')).toBe(false);
    expect(mark.covers('/test/lot-7/bench')).toBe(true);
    expect(mark.covers('/test/lot-70')).toBe(false);
    expect(mark.refusal('write:content', '/test/lot-7/bench')).toBeNull();
    expect(mark.refusal('write:source', '/test/lot-7/bench')?.reason).toBe('token-scope-code');
    expect(mark.refusal('write:document', '/test/lot-7')?.reason).toBe('token-scope-documents');
    // A scope it holds, a path it does not reach.
    const outside = mark.refusal('write:content', '/test/lot-70');
    expect(outside?.reason).toBe('token-extent-path');
    expect(outside?.facts).toEqual({ extent: '/test/lot-7' });
    // `need` null asks the extent alone (a read).
    expect(mark.refusal(null, '/test/lot-7')).toBeNull();
    expect(mark.refusal(null, '/elsewhere')?.reason).toBe('token-extent-path');
  });
});
